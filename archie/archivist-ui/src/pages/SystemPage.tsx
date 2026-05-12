import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RefreshCw,
  Activity,
  Cpu,
  HardDrive,
  Wifi,
  Thermometer,
  Server,
  Database,
  Shield,
  Bell,
  Clock,
  ChevronDown,
  ChevronRight,
  Play,
  Square,
  RotateCcw,
  Download,
  Search,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Info,
  Zap,
  MemoryStick,
  Network,
  FileText,
  Archive,
  Lock,
  Key,
  Smartphone,
  Check,
  X,
} from 'lucide-react';
import {
  fetchHealth,
  fetchStorageStats,
  fetchBackupStatus,
  fetchBackupList,
  fetchDevices,
  fetchActivityLog,
  fetchSystemMetrics,
  fetchSecurityOverview,
  createBackup,
  type StorageStats,
  type BackupInfo,
  type Device,
  type ActivityLogEntry,
  type SystemMetrics,
  type SecurityOverview,
} from '../lib/api';

interface ServiceStatus {
  name: string;
  displayName: string;
  status: 'running' | 'stopped' | 'degraded' | 'restarting';
  uptime: number;
  cpu: number;
  memory: number;
  version?: string;
}

interface SystemAlert {
  id: string;
  type: 'warning' | 'error' | 'info';
  title: string;
  message: string;
  timestamp: string;
  acknowledged: boolean;
}

const REFRESH_INTERVAL = 10000; // 10 seconds for system metrics
const DEFAULT_STORAGE_CAPACITY = 128 * 1024 * 1024 * 1024; // 128GB fallback

// Default metrics when API hasn't responded yet
const defaultMetrics: SystemMetrics = {
  cpu: { usage: 0, cores: 4, load_avg: [0, 0, 0] },
  memory: { total: 4 * 1024 * 1024 * 1024, used: 0, free: 0, available: 0, swap_total: 0, swap_used: 0 },
  disk: { total: DEFAULT_STORAGE_CAPACITY, used: 0, free: DEFAULT_STORAGE_CAPACITY, percent: 0 },
  network: { bytes_in: 0, bytes_out: 0, latency: 0, connected: true },
  hardware: { cpu_temp: 0, throttled: false, voltage: 'OK', disk_health: 'Healthy' },
};

const mockServices: ServiceStatus[] = [
  { name: 'api', displayName: 'Memory API', status: 'running', uptime: 0, cpu: 0, memory: 0, version: '1.0.0' },
  { name: 'storage', displayName: 'Storage Engine', status: 'running', uptime: 0, cpu: 0, memory: 0, version: '1.0.0' },
  { name: 'backup', displayName: 'Backup Daemon', status: 'running', uptime: 0, cpu: 0, memory: 0, version: '1.0.0' },
  { name: 'indexer', displayName: 'Indexer', status: 'running', uptime: 0, cpu: 0, memory: 0, version: '1.0.0' },
  { name: 'webui', displayName: 'Web UI', status: 'running', uptime: 0, cpu: 0, memory: 0, version: '1.0.0' },
];

// Utility functions
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatUptime(seconds: number): string {
  if (seconds === 0) return '—';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

// Components
function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  status = 'normal',
  children
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: any;
  status?: 'normal' | 'warning' | 'critical';
  children?: React.ReactNode;
}) {
  const statusColors = {
    normal: 'border-border',
    warning: 'border-amber-500/50',
    critical: 'border-red-500/50',
  };

  const iconColors = {
    normal: 'text-archie-purple bg-archie-purple/20',
    warning: 'text-amber-400 bg-amber-500/20',
    critical: 'text-red-400 bg-red-500/20',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`
        relative overflow-hidden rounded-vault p-5
        bg-surface backdrop-blur-sm
        border ${statusColors[status]}
        shadow-lg
      `}
    >
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2.5 rounded-vault ${iconColors[status]}`}>
          <Icon className="w-5 h-5" />
        </div>
        <span className="text-xs text-ink-muted uppercase tracking-wider">{title}</span>
      </div>
      <div className="text-2xl font-bold text-white mb-1">{value}</div>
      {subtitle && <div className="text-sm text-ink-secondary">{subtitle}</div>}
      {children}
    </motion.div>
  );
}

function ProgressBar({ value, max, color = 'purple' }: { value: number; max: number; color?: string }) {
  const percentage = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  const colorClasses: Record<string, string> = {
    purple: 'bg-archie-purple',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    red: 'bg-red-500',
    blue: 'bg-blue-500',
  };

  return (
    <div className="h-2 bg-surface-elevated rounded-full overflow-hidden">
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${percentage}%` }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className={`h-full ${colorClasses[color]} rounded-full`}
      />
    </div>
  );
}

function ServiceCard({ service }: { service: ServiceStatus }) {
  const statusConfig: Record<string, { color: string; bg: string; label: string }> = {
    running: { color: 'text-archie-success-glow', bg: 'bg-archie-success-glow/20', label: 'Running' },
    stopped: { color: 'text-red-400', bg: 'bg-red-500/20', label: 'Stopped' },
    degraded: { color: 'text-amber-400', bg: 'bg-amber-500/20', label: 'Degraded' },
    restarting: { color: 'text-blue-400', bg: 'bg-blue-500/20', label: 'Restarting' },
  };

  const config = statusConfig[service.status];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="bg-surface backdrop-blur-sm rounded-vault p-4 border border-border"
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <Server className="w-5 h-5 text-ink-secondary" />
          <div>
            <h4 className="font-medium text-white">{service.displayName}</h4>
            {service.version && (
              <span className="text-xs text-ink-muted">v{service.version}</span>
            )}
          </div>
        </div>
        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${config.bg} ${config.color}`}>
          {config.label}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3 text-sm">
        <div>
          <span className="text-ink-muted block">Uptime</span>
          <span className="text-white font-medium">{formatDuration(service.uptime)}</span>
        </div>
        <div>
          <span className="text-ink-muted block">CPU</span>
          <span className="text-white font-medium">{service.cpu.toFixed(1)}%</span>
        </div>
        <div>
          <span className="text-ink-muted block">Memory</span>
          <span className="text-white font-medium">{formatBytes(service.memory)}</span>
        </div>
      </div>

      <div className="flex gap-2 mt-4">
        <button className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-surface-elevated text-ink-secondary text-xs transition-colors">
          <RotateCcw className="w-3.5 h-3.5" />
          Restart
        </button>
        <button className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-surface-elevated text-ink-secondary text-xs transition-colors">
          <FileText className="w-3.5 h-3.5" />
          Logs
        </button>
      </div>
    </motion.div>
  );
}

function StorageBreakdownBar({
  data
}: {
  data: {
    memories: number;
    documents: number;
    media: number;
    backups: number;
    temp: number;
    system: number;
  };
}) {
  const total = Object.values(data).reduce((a, b) => a + b, 0);
  const segments = [
    { key: 'memories', label: 'Memories', color: 'bg-blue-500', value: data.memories },
    { key: 'documents', label: 'Documents', color: 'bg-archie-purple', value: data.documents },
    { key: 'media', label: 'Media', color: 'bg-emerald-500', value: data.media },
    { key: 'backups', label: 'Backups', color: 'bg-amber-500', value: data.backups },
    { key: 'temp', label: 'Temp', color: 'bg-ink-muted', value: data.temp },
    { key: 'system', label: 'System', color: 'bg-surface-elevated', value: data.system },
  ];

  return (
    <div className="space-y-3">
      {/* Bar */}
      <div className="h-4 bg-surface-elevated rounded-full overflow-hidden flex">
        {segments.map((seg) => {
          const width = total > 0 ? (seg.value / total) * 100 : 0;
          if (width === 0) return null;
          return (
            <motion.div
              key={seg.key}
              initial={{ width: 0 }}
              animate={{ width: `${width}%` }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className={`${seg.color} h-full`}
              title={`${seg.label}: ${formatBytes(seg.value)}`}
            />
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {segments.map((seg) => (
          <div key={seg.key} className="flex items-center gap-2">
            <div className={`w-3 h-3 rounded-full ${seg.color}`} />
            <span className="text-xs text-ink-secondary">{seg.label}</span>
            <span className="text-xs text-ink-muted">{formatBytes(seg.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LogPanel({
  title,
  logs,
  expanded,
  onToggle
}: {
  title: string;
  logs: ActivityLogEntry[];
  expanded: boolean;
  onToggle: () => void;
}) {
  const getLogIcon = (action: string) => {
    if (action.includes('error')) return <XCircle className="w-4 h-4 text-red-400" />;
    if (action.includes('warn')) return <AlertTriangle className="w-4 h-4 text-amber-400" />;
    if (action.includes('success') || action.includes('complete')) return <CheckCircle className="w-4 h-4 text-archie-success-glow" />;
    return <Info className="w-4 h-4 text-ink-secondary" />;
  };

  return (
    <div className="bg-surface backdrop-blur-sm rounded-vault border border-border overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-4 hover:bg-surface-elevated transition-colors"
      >
        <div className="flex items-center gap-3">
          <FileText className="w-5 h-5 text-ink-secondary" />
          <span className="font-medium text-white">{title}</span>
          <span className="text-xs text-ink-muted bg-surface-elevated px-2 py-0.5 rounded-full">
            {logs.length}
          </span>
        </div>
        {expanded ? (
          <ChevronDown className="w-5 h-5 text-ink-secondary" />
        ) : (
          <ChevronRight className="w-5 h-5 text-ink-secondary" />
        )}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="border-t border-border p-4 space-y-2 max-h-64 overflow-y-auto">
              {logs.length === 0 ? (
                <p className="text-sm text-ink-muted text-center py-4">No logs available</p>
              ) : (
                logs.map((log) => (
                  <div key={log.id} className="flex items-start gap-3 text-sm">
                    {getLogIcon(log.action)}
                    <div className="flex-1 min-w-0">
                      <span className="text-ink-secondary">{log.action}</span>
                      {log.details && (
                        <p className="text-ink-muted text-xs truncate">{log.details}</p>
                      )}
                    </div>
                    <span className="text-xs text-ink-muted whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AlertCard({ alert, onAcknowledge }: { alert: SystemAlert; onAcknowledge: (id: string) => void }) {
  const typeConfig = {
    warning: { icon: AlertTriangle, color: 'text-amber-400', bg: 'bg-amber-500/20', border: 'border-amber-500/30' },
    error: { icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/20', border: 'border-red-500/30' },
    info: { icon: Info, color: 'text-blue-400', bg: 'bg-blue-500/20', border: 'border-blue-500/30' },
  };

  const config = typeConfig[alert.type];
  const Icon = config.icon;

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className={`p-4 rounded-vault ${config.bg} border ${config.border} ${alert.acknowledged ? 'opacity-50' : ''}`}
    >
      <div className="flex items-start gap-3">
        <Icon className={`w-5 h-5 ${config.color} flex-shrink-0 mt-0.5`} />
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-white">{alert.title}</h4>
          <p className="text-sm text-ink-secondary mt-1">{alert.message}</p>
          <span className="text-xs text-ink-muted mt-2 block">
            {new Date(alert.timestamp).toLocaleString()}
          </span>
        </div>
        {!alert.acknowledged && (
          <button
            onClick={() => onAcknowledge(alert.id)}
            className="px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-surface-elevated text-ink-secondary text-xs transition-colors"
          >
            Acknowledge
          </button>
        )}
      </div>
    </motion.div>
  );
}

export default function SystemPage() {
  const [metrics, setMetrics] = useState<SystemMetrics>(defaultMetrics);
  const [services, setServices] = useState<ServiceStatus[]>(mockServices);
  const [storage, setStorage] = useState<StorageStats | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [activities, setActivities] = useState<ActivityLogEntry[]>([]);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [backupStatus, setBackupStatus] = useState<any>(null);
  const [uptime, setUptime] = useState(0);
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [securityOverview, setSecurityOverview] = useState<SecurityOverview | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  // Log panel states
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({
    system: false,
    ingestion: false,
    error: false,
  });

  const loadData = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setIsRefreshing(true);

    try {
      const [
        healthRes,
        storageRes,
        backupStatusRes,
        backupListRes,
        devicesRes,
        activityRes,
        metricsRes,
        securityRes,
      ] = await Promise.allSettled([
        fetchHealth(),
        fetchStorageStats(),
        fetchBackupStatus(),
        fetchBackupList(),
        fetchDevices(),
        fetchActivityLog(50),
        fetchSystemMetrics(),
        fetchSecurityOverview(),
      ]);

      // Process system metrics
      if (metricsRes.status === 'fulfilled' && metricsRes.value) {
        setMetrics(metricsRes.value);
      }

      // Process health data
      if (healthRes.status === 'fulfilled') {
        const health = healthRes.value;
        const data = health?.data || health;
        setUptime(data?.uptime || 0);

        // Update services with actual uptime
        setServices(prev => prev.map(s => ({
          ...s,
          uptime: data?.uptime || 0,
          status: health?.success ? 'running' : 'degraded',
        })));
      }

      if (storageRes.status === 'fulfilled') {
        setStorage(storageRes.value);
      }

      if (backupStatusRes.status === 'fulfilled') {
        setBackupStatus(backupStatusRes.value);
      }

      if (backupListRes.status === 'fulfilled') {
        setBackups(backupListRes.value.backups || []);
      }

      if (devicesRes.status === 'fulfilled') {
        setDevices(devicesRes.value.devices || []);
      }

      if (activityRes.status === 'fulfilled') {
        setActivities(activityRes.value.activities || []);
      }

      if (securityRes.status === 'fulfilled' && securityRes.value) {
        setSecurityOverview(securityRes.value);
      }

      setLastRefresh(new Date());
    } catch (error) {
      console.error('Failed to load system data:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const interval = setInterval(() => {
      loadData(true);
    }, REFRESH_INTERVAL);
    return () => clearInterval(interval);
  }, [loadData]);

  const handleAcknowledgeAlert = (id: string) => {
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, acknowledged: true } : a));
  };

  const handleRunBackup = async () => {
    if (isBackingUp) return;
    setIsBackingUp(true);
    try {
      const result = await createBackup('full');
      if (result.success) {
        // Refresh backup list after successful backup
        loadData(true);
      } else {
        console.error('Backup failed:', result.message);
      }
    } catch (error) {
      console.error('Backup error:', error);
    } finally {
      setIsBackingUp(false);
    }
  };

  // Calculate storage breakdown
  const storageBreakdown = {
    memories: (storage?.by_plugin?.['memories']?.size_bytes || 0) + (storage?.by_plugin?.['journal']?.size_bytes || 0),
    documents: storage?.by_plugin?.['research']?.size_bytes || 0,
    media: storage?.by_plugin?.['media']?.size_bytes || 0,
    backups: backups.reduce((sum, b) => sum + (b.size_bytes || 0), 0),
    temp: 0,
    system: storage?.total_size_bytes ? storage.total_size_bytes * 0.05 : 0, // Estimate 5% system overhead
  };

  // Filter logs by category
  const systemLogs = activities.filter(a => a.entity_type === 'system');
  const errorLogs = activities.filter(a => (a.action || '').toLowerCase().includes('error') || (a.action || '').toLowerCase().includes('fail'));

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 text-archie-purple animate-spin mx-auto mb-4" />
          <p className="text-ink-secondary">Loading system status...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 min-h-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">System Status</h1>
          {lastRefresh && (
            <p className="text-sm text-ink-muted">
              Last updated: {lastRefresh.toLocaleTimeString()}
            </p>
          )}
        </div>
        <motion.button
          onClick={() => loadData(true)}
          disabled={isRefreshing}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-ink-secondary hover:text-ink hover:border-archie-purple/30 transition-colors disabled:opacity-50"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </motion.button>
      </div>

      {/* Section 1: Hero Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard
          title="Uptime"
          value={formatUptime(uptime)}
          subtitle="Since last restart"
          icon={Clock}
        />
        <MetricCard
          title="CPU"
          value={`${metrics.cpu.usage.toFixed(1)}%`}
          subtitle={`${metrics.cpu.cores} cores`}
          icon={Cpu}
          status={metrics.cpu.usage > 80 ? 'critical' : metrics.cpu.usage > 60 ? 'warning' : 'normal'}
        >
          <div className="mt-3">
            <ProgressBar
              value={metrics.cpu.usage}
              max={100}
              color={metrics.cpu.usage > 80 ? 'red' : metrics.cpu.usage > 60 ? 'amber' : 'purple'}
            />
          </div>
        </MetricCard>
        <MetricCard
          title="Memory"
          value={formatBytes(metrics.memory.used)}
          subtitle={`of ${formatBytes(metrics.memory.total)}`}
          icon={MemoryStick}
          status={metrics.memory.total > 0 && metrics.memory.used / metrics.memory.total > 0.9 ? 'critical' : metrics.memory.total > 0 && metrics.memory.used / metrics.memory.total > 0.7 ? 'warning' : 'normal'}
        >
          <div className="mt-3">
            <ProgressBar
              value={metrics.memory.used}
              max={metrics.memory.total || 1}
              color={metrics.memory.total > 0 && metrics.memory.used / metrics.memory.total > 0.9 ? 'red' : 'purple'}
            />
          </div>
        </MetricCard>
        <MetricCard
          title="Storage"
          value={formatBytes(metrics.disk.used || storage?.total_size_bytes || 0)}
          subtitle={`of ${formatBytes(metrics.disk.total || DEFAULT_STORAGE_CAPACITY)}`}
          icon={HardDrive}
        >
          <div className="mt-3">
            <ProgressBar
              value={metrics.disk.used || storage?.total_size_bytes || 0}
              max={metrics.disk.total || DEFAULT_STORAGE_CAPACITY}
              color="purple"
            />
          </div>
        </MetricCard>
        <MetricCard
          title="Network"
          value={metrics.network.connected ? 'Online' : 'Offline'}
          subtitle={metrics.network.latency > 0 ? `${metrics.network.latency}ms latency` : '—'}
          icon={Network}
          status={metrics.network.connected ? 'normal' : 'critical'}
        />
      </div>

      {/* Section 2: Service Runtime Grid */}
      <div>
        <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <Server className="w-5 h-5 text-archie-purple" />
          Service Runtime Status
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {services.map(service => (
            <ServiceCard key={service.name} service={service} />
          ))}
        </div>
      </div>

      {/* Section 3: Storage Visualization */}
      <div className="bg-surface backdrop-blur-sm rounded-vault p-6 border border-border">
        <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <Database className="w-5 h-5 text-archie-purple" />
          Storage Distribution
        </h2>
        <StorageBreakdownBar data={storageBreakdown} />
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-ink-secondary">
            Total: {formatBytes(Object.values(storageBreakdown).reduce((a, b) => a + b, 0))}
          </span>
          <span className="text-ink-secondary">
            Free: {formatBytes((metrics.disk.total || DEFAULT_STORAGE_CAPACITY) - (storage?.total_size_bytes || 0))}
          </span>
        </div>
      </div>

      {/* Section 4 & 5: Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Connected Devices */}
        <div className="bg-surface backdrop-blur-sm rounded-vault p-6 border border-border">
          <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-archie-purple" />
            Connected Clients
          </h2>
          <div className="space-y-3">
            {devices.length === 0 ? (
              <p className="text-sm text-ink-muted text-center py-4">No devices connected</p>
            ) : (
              devices.map(device => (
                <div
                  key={device.device_id}
                  className="flex items-center justify-between p-3 rounded-vault bg-surface-elevated"
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${device.status === 'active' ? 'bg-emerald-400' : 'bg-ink-muted'}`} />
                    <div>
                      <span className="text-white font-medium">{device.name}</span>
                      <span className="text-xs text-ink-muted block">
                        {device.last_seen ? `Last seen: ${new Date(device.last_seen).toLocaleString()}` : 'Never connected'}
                      </span>
                    </div>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-xs ${
                    device.status === 'active'
                      ? 'bg-archie-success-glow/20 text-archie-success-glow'
                      : 'bg-surface-elevated text-ink-secondary'
                  }`}>
                    {device.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Backup Status */}
        <div className="bg-surface backdrop-blur-sm rounded-vault p-6 border border-border">
          <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <Archive className="w-5 h-5 text-archie-purple" />
            Backup Status
          </h2>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 rounded-vault bg-surface-elevated">
                <span className="text-xs text-ink-muted uppercase">Last Backup</span>
                <p className="text-white font-medium mt-1">
                  {backupStatus?.latest_backup
                    ? new Date(backupStatus.latest_backup.created_at).toLocaleDateString()
                    : '—'
                  }
                </p>
              </div>
              <div className="p-3 rounded-vault bg-surface-elevated">
                <span className="text-xs text-ink-muted uppercase">Total Backups</span>
                <p className="text-white font-medium mt-1">{backups.length}</p>
              </div>
              <div className="p-3 rounded-vault bg-surface-elevated">
                <span className="text-xs text-ink-muted uppercase">Total Size</span>
                <p className="text-white font-medium mt-1">
                  {formatBytes(backups.reduce((sum, b) => sum + (b.size_bytes || 0), 0))}
                </p>
              </div>
              <div className="p-3 rounded-vault bg-surface-elevated">
                <span className="text-xs text-ink-muted uppercase">Auto Backup</span>
                <p className="text-white font-medium mt-1">
                  {backupStatus?.auto_backup_enabled ? 'Enabled' : 'Disabled'}
                </p>
              </div>
            </div>
            <button
              onClick={handleRunBackup}
              disabled={isBackingUp}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-vault bg-archie-purple hover:bg-archie-purple disabled:bg-archie-purple/50 disabled:cursor-not-allowed text-white font-medium transition-colors"
            >
              {isBackingUp ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Running Backup...
                </>
              ) : (
                <>
                  <Archive className="w-4 h-4" />
                  Run Backup Now
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Section 6: Hardware Sensors (Pi Telemetry) */}
      <div className="bg-surface backdrop-blur-sm rounded-vault p-6 border border-border">
        <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <Thermometer className="w-5 h-5 text-archie-purple" />
          Hardware Sensors
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-vault bg-surface-elevated text-center">
            <Thermometer className={`w-8 h-8 mx-auto mb-2 ${
              metrics.hardware.cpu_temp > 70 ? 'text-red-400' :
              metrics.hardware.cpu_temp > 55 ? 'text-amber-400' : 'text-archie-success-glow'
            }`} />
            <span className="text-2xl font-bold text-white">{metrics.hardware.cpu_temp}°C</span>
            <span className="text-xs text-ink-muted block mt-1">CPU Temperature</span>
          </div>
          <div className="p-4 rounded-vault bg-surface-elevated text-center">
            <Zap className={`w-8 h-8 mx-auto mb-2 ${metrics.hardware.throttled ? 'text-amber-400' : 'text-archie-success-glow'}`} />
            <span className="text-lg font-bold text-white">{metrics.hardware.throttled ? 'Throttled' : 'Normal'}</span>
            <span className="text-xs text-ink-muted block mt-1">Throttle Status</span>
          </div>
          <div className="p-4 rounded-vault bg-surface-elevated text-center">
            <Activity className="w-8 h-8 mx-auto mb-2 text-archie-success-glow" />
            <span className="text-lg font-bold text-white">{metrics.hardware.voltage}</span>
            <span className="text-xs text-ink-muted block mt-1">Voltage Status</span>
          </div>
          <div className="p-4 rounded-vault bg-surface-elevated text-center">
            <HardDrive className="w-8 h-8 mx-auto mb-2 text-archie-success-glow" />
            <span className="text-lg font-bold text-white">{metrics.hardware.disk_health}</span>
            <span className="text-xs text-ink-muted block mt-1">Disk Status</span>
          </div>
        </div>
      </div>

      {/* Section 7: Logs & Diagnostics */}
      <div>
        <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <FileText className="w-5 h-5 text-archie-purple" />
          Logs & Diagnostics
        </h2>
        <div className="space-y-3">
          <LogPanel
            title="System Logs"
            logs={systemLogs}
            expanded={expandedLogs.system}
            onToggle={() => setExpandedLogs(prev => ({ ...prev, system: !prev.system }))}
          />
          <LogPanel
            title="Error Logs"
            logs={errorLogs}
            expanded={expandedLogs.error}
            onToggle={() => setExpandedLogs(prev => ({ ...prev, error: !prev.error }))}
          />
          <LogPanel
            title="Activity Log"
            logs={activities}
            expanded={expandedLogs.ingestion}
            onToggle={() => setExpandedLogs(prev => ({ ...prev, ingestion: !prev.ingestion }))}
          />
        </div>
      </div>

      {/* Section 8: Security & Identity */}
      <div className="bg-surface backdrop-blur-sm rounded-vault p-6 border border-border">
        <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <Shield className="w-5 h-5 text-archie-purple" />
          Security & Identity
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-3 rounded-vault bg-surface-elevated">
            <div className="flex items-center gap-2 mb-2">
              <Shield className={`w-4 h-4 ${
                securityOverview?.lockdown_enabled ? 'text-red-400' :
                securityOverview?.current_state === 'normal' ? 'text-archie-success-glow' : 'text-amber-400'
              }`} />
              <span className="text-xs text-ink-muted uppercase">Status</span>
            </div>
            <p className="text-white font-medium capitalize">
              {securityOverview?.lockdown_enabled ? 'Lockdown' : (securityOverview?.current_state || 'Normal')}
            </p>
          </div>
          <div className="p-3 rounded-vault bg-surface-elevated">
            <div className="flex items-center gap-2 mb-2">
              <Lock className={`w-4 h-4 ${
                (securityOverview?.blocked_ips_count || 0) > 0 ? 'text-amber-400' : 'text-archie-success-glow'
              }`} />
              <span className="text-xs text-ink-muted uppercase">Blocked IPs</span>
            </div>
            <p className="text-white font-medium">{securityOverview?.blocked_ips_count ?? 0}</p>
          </div>
          <div className="p-3 rounded-vault bg-surface-elevated">
            <div className="flex items-center gap-2 mb-2">
              <Key className={`w-4 h-4 ${
                (securityOverview?.failed_attempts_24h || 0) > 5 ? 'text-red-400' :
                (securityOverview?.failed_attempts_24h || 0) > 0 ? 'text-amber-400' : 'text-archie-success-glow'
              }`} />
              <span className="text-xs text-ink-muted uppercase">Auth Failures (24h)</span>
            </div>
            <p className="text-white font-medium">{securityOverview?.failed_attempts_24h ?? 0}</p>
          </div>
          <div className="p-3 rounded-vault bg-surface-elevated">
            <div className="flex items-center gap-2 mb-2">
              <Smartphone className="w-4 h-4 text-archie-success-glow" />
              <span className="text-xs text-ink-muted uppercase">Active Sessions</span>
            </div>
            <p className="text-white font-medium">{securityOverview?.active_sessions ?? devices.length}</p>
          </div>
        </div>
      </div>

      {/* Section 9: Notifications & Alerts */}
      {alerts.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <Bell className="w-5 h-5 text-archie-purple" />
            Alerts
            <span className="text-xs text-ink-muted bg-surface-elevated px-2 py-0.5 rounded-full">
              {alerts.filter(a => !a.acknowledged).length} unread
            </span>
          </h2>
          <div className="space-y-3">
            <AnimatePresence>
              {alerts.map(alert => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  onAcknowledge={handleAcknowledgeAlert}
                />
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}
    </div>
  );
}
