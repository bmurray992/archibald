import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import {
  HealthStatusCard,
  StoragePressureCard,
  BackupStatusCard,
  MemoryActivityCard,
  StorageIndexCard,
  DevicesCard,
  ActivityLogCard,
  DataInsightsCard,
} from '../components/dashboard';
import {
  fetchHealth,
  fetchStorageStats,
  fetchBackupStatus,
  fetchBackupList,
  fetchDevices,
  fetchMemoryStats,
  fetchActivityLog,
  fetchPruneStats,
  type StorageStats,
  type BackupInfo,
  type Device,
  type MemoryStats,
  type ActivityLogEntry,
} from '../lib/api';

interface DashboardData {
  health: {
    status: 'healthy' | 'degraded' | 'down';
    uptime: number;
    storage: { total_files: number; total_size_bytes: number };
    memory: { total_entries: number; recent_entries: number };
  } | null;
  storage: StorageStats | null;
  backup: {
    latest?: BackupInfo;
    count: number;
    totalSize: number;
    autoEnabled: boolean;
    nextScheduled?: string;
  } | null;
  devices: Device[];
  memoryStats: MemoryStats | null;
  activities: ActivityLogEntry[];
  pruneStats: { candidates: number; last_prune?: string } | null;
}

const REFRESH_INTERVAL = 30000; // 30 seconds
const STORAGE_CAPACITY = 128 * 1024 * 1024 * 1024; // 128GB default capacity

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>({
    health: null,
    storage: null,
    backup: null,
    devices: [],
    memoryStats: null,
    activities: [],
    pruneStats: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const loadDashboardData = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setIsRefreshing(true);

    try {
      // Fetch all data in parallel
      const [
        healthRes,
        storageRes,
        backupStatusRes,
        backupListRes,
        devicesRes,
        memoryRes,
        activityRes,
        pruneRes,
      ] = await Promise.allSettled([
        fetchHealth(),
        fetchStorageStats(),
        fetchBackupStatus(),
        fetchBackupList(),
        fetchDevices(),
        fetchMemoryStats(),
        fetchActivityLog(15),
        fetchPruneStats(),
      ]);

      // Process results with fallbacks
      const health = healthRes.status === 'fulfilled' ? healthRes.value : null;
      const storage = storageRes.status === 'fulfilled' ? storageRes.value : null;
      const backupStatus = backupStatusRes.status === 'fulfilled' ? backupStatusRes.value : null;
      const backupList = backupListRes.status === 'fulfilled' ? backupListRes.value : { backups: [] };
      const devices = devicesRes.status === 'fulfilled' ? devicesRes.value : { devices: [] };
      const memoryStats = memoryRes.status === 'fulfilled' ? memoryRes.value : null;
      const activities = activityRes.status === 'fulfilled' ? activityRes.value : { activities: [] };
      const pruneStats = pruneRes.status === 'fulfilled' ? pruneRes.value : null;

      // Health response is wrapped: { success, message, data, archie_says }
      const healthData = health?.data || health;
      setData({
        health: health ? {
          status: health.success === true ? 'healthy' : 'degraded',
          uptime: healthData?.uptime || 0,
          storage: healthData?.storage || { total_files: 0, total_size_bytes: 0 },
          memory: healthData?.memory || { total_entries: 0, recent_entries: 0 },
        } : null,
        storage,
        backup: backupStatus ? {
          latest: backupStatus.latest_backup,
          count: backupStatus.backup_count || backupList.backups.length,
          totalSize: backupStatus.total_size_bytes || 0,
          autoEnabled: backupStatus.auto_backup_enabled || false,
          nextScheduled: backupStatus.next_scheduled,
        } : {
          count: backupList.backups.length,
          totalSize: 0,
          autoEnabled: false,
        },
        devices: devices.devices || [],
        memoryStats,
        activities: activities.activities || [],
        pruneStats,
      });

      setLastRefresh(new Date());
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Auto-refresh
  useEffect(() => {
    const interval = setInterval(() => {
      loadDashboardData(true);
    }, REFRESH_INTERVAL);

    return () => clearInterval(interval);
  }, [loadDashboardData]);

  // Check if Percy is connected (look for Percy device that's been seen recently)
  const percyDevice = data.devices.find(d =>
    d.name?.toLowerCase().includes('percy')
  );
  const percyConnected = percyDevice?.status === 'active';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 text-archie-purple animate-spin mx-auto mb-4" />
          <p className="text-ink-secondary">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 min-h-full">
      {/* Header with refresh */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          {lastRefresh && (
            <p className="text-sm text-ink-muted">
              Last updated: {lastRefresh.toLocaleTimeString()}
            </p>
          )}
        </div>
        <motion.button
          onClick={() => loadDashboardData(true)}
          disabled={isRefreshing}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-ink-secondary hover:text-ink hover:border-archie-purple/30 transition-colors disabled:opacity-50"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </motion.button>
      </div>

      {/* Row 1: Hero Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <HealthStatusCard
          status={data.health?.status || 'healthy'}
          uptime={data.health?.uptime || 0}
          percyConnected={percyConnected}
          percyLastSeen={percyDevice?.last_seen}
        />

        <StoragePressureCard
          totalSizeBytes={data.storage?.total_size_bytes || 0}
          capacityBytes={STORAGE_CAPACITY}
          byTier={data.storage?.by_tier || {
            hot: { files: 0, size_bytes: 0 },
            warm: { files: 0, size_bytes: 0 },
            cold: { files: 0, size_bytes: 0 },
            vault: { files: 0, size_bytes: 0 },
          }}
        />

        <BackupStatusCard
          lastBackup={data.backup?.latest ? {
            timestamp: data.backup.latest.created_at,
            size_bytes: data.backup.latest.size_bytes,
            type: data.backup.latest.type,
            status: data.backup.latest.status,
          } : undefined}
          backupCount={data.backup?.count || 0}
          nextScheduled={data.backup?.nextScheduled}
          autoBackupEnabled={data.backup?.autoEnabled || false}
        />
      </div>

      {/* Row 2: Primary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MemoryActivityCard
          totalMemories={data.memoryStats?.total_entries || data.health?.memory?.total_entries || 0}
          recent24h={data.memoryStats?.recent_24h || 0}
          recent7d={data.memoryStats?.recent_7d || 0}
          archived={data.memoryStats?.archived || 0}
          byType={data.memoryStats?.by_type || {}}
        />

        <StorageIndexCard
          totalFiles={data.storage?.total_files || data.health?.storage?.total_files || 0}
          totalSizeBytes={data.storage?.total_size_bytes || data.health?.storage?.total_size_bytes || 0}
          byPlugin={data.storage?.by_plugin || {}}
        />
      </div>

      {/* Row 3: Secondary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <DevicesCard devices={data.devices} />

        <ActivityLogCard
          activities={data.activities}
          isLoading={isRefreshing}
        />

        <DataInsightsCard
          data={{
            totalMemories: data.memoryStats?.total_entries || 0,
            archivedCount: data.memoryStats?.archived || 0,
            recent7d: data.memoryStats?.recent_7d || 0,
            byAssistant: data.memoryStats?.by_assistant || {},
            pruneStats: data.pruneStats || undefined,
          }}
        />
      </div>
    </div>
  );
}
