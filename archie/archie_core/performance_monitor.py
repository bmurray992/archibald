"""
Performance monitoring utilities for ArchieOS
Tracks performance metrics and identifies bottlenecks
"""
import time
import psutil
import logging
from typing import Dict, Any, Optional, List
from datetime import datetime, timedelta
import threading
from collections import deque, defaultdict
from contextlib import contextmanager
import sqlite3
from pathlib import Path

logger = logging.getLogger(__name__)


class PerformanceMetric:
    """Individual performance metric"""
    
    def __init__(self, name: str, value: float, unit: str = "", timestamp: datetime = None):
        self.name = name
        self.value = value
        self.unit = unit
        self.timestamp = timestamp or datetime.now()


class PerformanceTimer:
    """Context manager for timing operations"""
    
    def __init__(self, name: str, monitor: 'PerformanceMonitor'):
        self.name = name
        self.monitor = monitor
        self.start_time = None
        
    def __enter__(self):
        self.start_time = time.time()
        return self
        
    def __exit__(self, exc_type, exc_val, exc_tb):
        duration = time.time() - self.start_time
        self.monitor.record_timing(self.name, duration)


class PerformanceMonitor:
    """
    System performance monitoring and alerting
    """
    
    def __init__(self, db_path: str = None):
        if db_path is None:
            db_path = Path(__file__).parent.parent / "database" / "performance.db"
        
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        
        # In-memory metrics storage (recent data)
        self.recent_metrics = defaultdict(lambda: deque(maxlen=1000))
        self.timing_metrics = defaultdict(lambda: deque(maxlen=1000))
        
        # Performance thresholds
        self.thresholds = {
            'cpu_usage': 80.0,      # %
            'memory_usage': 85.0,   # %
            'disk_usage': 90.0,     # %
            'response_time': 2.0,   # seconds
            'db_query_time': 1.0,   # seconds
        }
        
        # Lock for thread safety
        self._lock = threading.RLock()
        
        self._init_database()
        self._start_system_monitoring()
    
    def _init_database(self):
        """Initialize performance metrics database"""
        with sqlite3.connect(self.db_path) as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS performance_metrics (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    metric_name TEXT NOT NULL,
                    metric_value REAL NOT NULL,
                    metric_unit TEXT,
                    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """)
            
            conn.execute("""
                CREATE TABLE IF NOT EXISTS performance_alerts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    alert_type TEXT NOT NULL,
                    message TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    metric_value REAL,
                    threshold_value REAL,
                    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                    resolved BOOLEAN DEFAULT FALSE,
                    resolved_at DATETIME
                )
            """)
            
            # Indexes for performance
            conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_metrics_name_time 
                ON performance_metrics(metric_name, timestamp)
            """)
            
            conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_alerts_unresolved 
                ON performance_alerts(resolved, timestamp)
            """)
    
    def _start_system_monitoring(self):
        """Start background system monitoring thread"""
        def monitor_system():
            while True:
                try:
                    # CPU usage
                    cpu_percent = psutil.cpu_percent(interval=1)
                    self.record_metric('cpu_usage', cpu_percent, '%')
                    
                    # Memory usage
                    memory = psutil.virtual_memory()
                    self.record_metric('memory_usage', memory.percent, '%')
                    self.record_metric('memory_available', memory.available / 1024**2, 'MB')
                    
                    # Disk usage
                    disk = psutil.disk_usage('/')
                    disk_percent = (disk.used / disk.total) * 100
                    self.record_metric('disk_usage', disk_percent, '%')
                    self.record_metric('disk_free', disk.free / 1024**3, 'GB')
                    
                    # Check thresholds
                    self._check_thresholds()
                    
                except Exception as e:
                    logger.error(f"System monitoring error: {e}")
                
                time.sleep(30)  # Monitor every 30 seconds
        
        monitor_thread = threading.Thread(target=monitor_system, daemon=True)
        monitor_thread.start()
    
    def record_metric(self, name: str, value: float, unit: str = ""):
        """Record a performance metric"""
        with self._lock:
            metric = PerformanceMetric(name, value, unit)
            self.recent_metrics[name].append(metric)
            
            # Persist to database (sampling)
            if len(self.recent_metrics[name]) % 10 == 0:  # Every 10th metric
                self._persist_metric(metric)
    
    def record_timing(self, operation: str, duration: float):
        """Record timing for an operation"""
        with self._lock:
            self.timing_metrics[operation].append(duration)
            
            # Check if this operation is slow
            threshold = self.thresholds.get(operation, self.thresholds['response_time'])
            if duration > threshold:
                self._create_alert(
                    'slow_operation',
                    f"Slow operation detected: {operation} took {duration:.2f}s",
                    'warning',
                    duration,
                    threshold
                )
    
    @contextmanager
    def time_operation(self, name: str):
        """Context manager for timing operations"""
        timer = PerformanceTimer(name, self)
        yield timer
    
    def _persist_metric(self, metric: PerformanceMetric):
        """Persist metric to database"""
        try:
            with sqlite3.connect(self.db_path) as conn:
                conn.execute("""
                    INSERT INTO performance_metrics (metric_name, metric_value, metric_unit, timestamp)
                    VALUES (?, ?, ?, ?)
                """, (metric.name, metric.value, metric.unit, metric.timestamp))
        except Exception as e:
            logger.error(f"Failed to persist metric: {e}")
    
    def _check_thresholds(self):
        """Check if any metrics exceed thresholds"""
        with self._lock:
            for metric_name, threshold in self.thresholds.items():
                if metric_name in self.recent_metrics:
                    recent_values = list(self.recent_metrics[metric_name])
                    if recent_values:
                        latest = recent_values[-1]
                        if latest.value > threshold:
                            self._create_alert(
                                'threshold_exceeded',
                                f"{metric_name} exceeded threshold: {latest.value}{latest.unit} > {threshold}{latest.unit}",
                                'warning',
                                latest.value,
                                threshold
                            )
    
    def _create_alert(self, alert_type: str, message: str, severity: str, 
                     metric_value: float = None, threshold_value: float = None):
        """Create a performance alert"""
        try:
            with sqlite3.connect(self.db_path) as conn:
                conn.execute("""
                    INSERT INTO performance_alerts 
                    (alert_type, message, severity, metric_value, threshold_value)
                    VALUES (?, ?, ?, ?, ?)
                """, (alert_type, message, severity, metric_value, threshold_value))
            
            logger.warning(f"Performance Alert [{severity.upper()}]: {message}")
        except Exception as e:
            logger.error(f"Failed to create alert: {e}")
    
    def get_metrics_summary(self, hours: int = 24) -> Dict[str, Any]:
        """Get performance metrics summary"""
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.cursor()
            
            # Get recent metrics
            cursor.execute("""
                SELECT metric_name, AVG(metric_value), MIN(metric_value), MAX(metric_value), COUNT(*)
                FROM performance_metrics 
                WHERE timestamp > datetime('now', '-{} hours')
                GROUP BY metric_name
            """.format(hours))
            
            metrics_stats = {}
            for row in cursor.fetchall():
                name, avg_val, min_val, max_val, count = row
                metrics_stats[name] = {
                    'average': round(avg_val, 2),
                    'minimum': min_val,
                    'maximum': max_val,
                    'sample_count': count
                }
        
        # Add timing statistics
        timing_stats = {}
        with self._lock:
            for operation, durations in self.timing_metrics.items():
                if durations:
                    durations_list = list(durations)
                    timing_stats[operation] = {
                        'average': sum(durations_list) / len(durations_list),
                        'minimum': min(durations_list),
                        'maximum': max(durations_list),
                        'count': len(durations_list)
                    }
        
        return {
            'system_metrics': metrics_stats,
            'timing_metrics': timing_stats,
            'thresholds': self.thresholds,
            'period_hours': hours
        }
    
    def get_active_alerts(self) -> List[Dict[str, Any]]:
        """Get active performance alerts"""
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT alert_type, message, severity, metric_value, threshold_value, timestamp
                FROM performance_alerts 
                WHERE resolved = FALSE 
                ORDER BY timestamp DESC 
                LIMIT 50
            """)
            
            alerts = []
            for row in cursor.fetchall():
                alerts.append({
                    'type': row[0],
                    'message': row[1],
                    'severity': row[2],
                    'metric_value': row[3],
                    'threshold_value': row[4],
                    'timestamp': row[5]
                })
        
        return alerts
    
    def resolve_alert(self, alert_id: int):
        """Mark an alert as resolved"""
        with sqlite3.connect(self.db_path) as conn:
            conn.execute("""
                UPDATE performance_alerts 
                SET resolved = TRUE, resolved_at = CURRENT_TIMESTAMP 
                WHERE id = ?
            """, (alert_id,))
    
    def cleanup_old_data(self, days: int = 30):
        """Clean up old performance data"""
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.cursor()
            
            # Clean old metrics
            cursor.execute("""
                DELETE FROM performance_metrics 
                WHERE timestamp < datetime('now', '-{} days')
            """.format(days))
            
            # Clean old resolved alerts
            cursor.execute("""
                DELETE FROM performance_alerts 
                WHERE resolved = TRUE AND resolved_at < datetime('now', '-{} days')
            """.format(days))
            
            conn.commit()
            logger.info(f"Cleaned up performance data older than {days} days")


# Global performance monitor instance
_performance_monitor = None
_monitor_lock = threading.RLock()


def get_performance_monitor() -> PerformanceMonitor:
    """Get the global performance monitor instance"""
    global _performance_monitor
    with _monitor_lock:
        if _performance_monitor is None:
            _performance_monitor = PerformanceMonitor()
        return _performance_monitor


def time_operation(operation_name: str):
    """Decorator for timing function execution"""
    def decorator(func):
        def wrapper(*args, **kwargs):
            monitor = get_performance_monitor()
            with monitor.time_operation(operation_name):
                return func(*args, **kwargs)
        return wrapper
    return decorator