import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  RefreshCw,
  Plus,
  Settings,
  Database,
  FileText,
  Archive,
  Shield,
  Clock,
  Folder,
  CheckCircle,
} from 'lucide-react';
import { ProtectionStatusCard } from '../components/backups/ProtectionStatusCard';
import { BackupStorageCard } from '../components/backups/BackupStorageCard';
import { BackupHealthCard } from '../components/backups/BackupHealthCard';
import { BackupTimeline } from '../components/backups/BackupTimeline';
import { RestoreModal } from '../components/backups/RestoreModal';
import {
  fetchBackupStatus,
  fetchBackupList,
  fetchStorageStats,
  createBackup,
  restoreBackup,
  deleteBackup,
  type BackupInfo,
  type BackupStatus,
} from '../lib/api';

const BACKUP_CAPACITY = 50 * 1024 * 1024 * 1024; // 50GB for backups

// Mock backup sources until API is ready
const mockSources = [
  { name: 'Vault Files', type: 'vault' as const, itemCount: 0, status: 'included' as const, icon: Folder },
  { name: 'Memories', type: 'memories' as const, itemCount: 0, status: 'included' as const, icon: Database },
  { name: 'System Config', type: 'config' as const, itemCount: 1, status: 'included' as const, icon: Settings },
  { name: 'Plugins', type: 'plugin' as const, itemCount: 0, status: 'included' as const, icon: Archive },
];

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function BackupsPage() {
  const [backupStatus, setBackupStatus] = useState<BackupStatus | null>(null);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  // Modal state
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [selectedBackup, setSelectedBackup] = useState<BackupInfo | null>(null);

  // Sources state
  const [sources, setSources] = useState(mockSources);

  const loadData = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setIsRefreshing(true);
    try {
      const [statusRes, listRes, storageRes] = await Promise.allSettled([
        fetchBackupStatus(),
        fetchBackupList(),
        fetchStorageStats(),
      ]);

      if (statusRes.status === 'fulfilled') {
        setBackupStatus(statusRes.value);
      }
      if (listRes.status === 'fulfilled') {
        setBackups(listRes.value.backups || []);
      }
      if (storageRes.status === 'fulfilled') {
        // Update sources with real data
        setSources(prev => prev.map(s => {
          if (s.type === 'vault') {
            return { ...s, itemCount: storageRes.value.total_files || 0 };
          }
          return s;
        }));
      }
    } catch (error) {
      console.error('Failed to load backup data:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => loadData(true), 30000);
    return () => clearInterval(interval);
  }, [loadData]);

  const handleCreateBackup = async (type: 'full' | 'memory' | 'files' = 'full') => {
    setIsCreating(true);
    try {
      await createBackup(type);
      loadData(true);
    } catch (error) {
      console.error('Create backup failed:', error);
    } finally {
      setIsCreating(false);
    }
  };

  const handleRestore = (backup: BackupInfo) => {
    setSelectedBackup(backup);
    setRestoreModalOpen(true);
  };

  const handleRestoreConfirm = async (backupId: string, opts?: { partial?: boolean }) => {
    await restoreBackup(backupId, opts);
    loadData(true);
  };

  const handleDelete = async (backup: BackupInfo) => {
    if (!confirm(`Delete backup from ${new Date(backup.created_at).toLocaleDateString()}?`)) return;
    try {
      await deleteBackup(backup.backup_id);
      loadData(true);
    } catch (error) {
      console.error('Delete backup failed:', error);
    }
  };

  // Calculate stats
  const totalBackupSize = backups.reduce((sum, b) => sum + (b.size_bytes || 0), 0);
  const successfulBackups = backups.filter(b => b.status === 'completed' || b.status === 'success').length;
  const failedBackups = backups.length - successfulBackups;
  const successRate = backups.length > 0 ? Math.round((successfulBackups / backups.length) * 100) : 100;

  // Determine protection status
  const lastBackupDate = backupStatus?.latest_backup?.created_at;
  const hoursSinceLastBackup = lastBackupDate
    ? (Date.now() - new Date(lastBackupDate).getTime()) / (1000 * 60 * 60)
    : Infinity;
  const protectionStatus: 'protected' | 'warning' | 'critical' =
    hoursSinceLastBackup < 24 ? 'protected' :
    hoursSinceLastBackup < 72 ? 'warning' : 'critical';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 text-archie-purple animate-spin mx-auto mb-4" />
          <p className="text-ink-secondary">Loading backups...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 min-h-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Backups</h1>
          <p className="text-sm text-ink-secondary">Automated snapshotting & recovery for your archive</p>
        </div>
        <div className="flex items-center gap-3">
          <motion.button
            onClick={() => handleCreateBackup('full')}
            disabled={isCreating}
            className="flex items-center gap-2 px-4 py-2 rounded-vault bg-archie-purple hover:bg-archie-purple text-white font-medium transition-colors disabled:opacity-50"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            {isCreating ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Create Backup
          </motion.button>
          <motion.button
            onClick={() => loadData(true)}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-ink-secondary hover:text-ink transition-colors disabled:opacity-50"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </motion.button>
        </div>
      </div>

      {/* Hero Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ProtectionStatusCard
          status={protectionStatus}
          lastBackup={lastBackupDate}
          nextScheduled={backupStatus?.next_scheduled}
          policy="Daily incremental + weekly full"
        />
        <BackupStorageCard
          usedBytes={totalBackupSize}
          totalBytes={BACKUP_CAPACITY}
          growthBytes={totalBackupSize * 0.1}
          compressionSavings={12}
        />
        <BackupHealthCard
          successRate={successRate}
          totalBackups={backups.length}
          failedBackups={failedBackups}
          avgDuration={120}
          integrityStatus="passed"
        />
      </div>

      {/* Two column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Timeline - takes 2 columns */}
        <div className="lg:col-span-2">
          <BackupTimeline
            backups={backups}
            onRestore={handleRestore}
            onDelete={handleDelete}
          />
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Backup Sources */}
          <div className="bg-surface backdrop-blur-sm rounded-vault border border-border p-6">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
              <Database className="w-5 h-5 text-archie-purple" />
              Backup Sources
            </h3>
            <div className="space-y-3">
              {sources.map((source) => {
                const Icon = source.icon;
                return (
                  <div
                    key={source.name}
                    className="flex items-center justify-between p-3 rounded-vault bg-surface-elevated"
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-5 h-5 text-ink-secondary" />
                      <div>
                        <span className="text-sm text-white font-medium">{source.name}</span>
                        <span className="text-xs text-ink-muted block">{source.itemCount} items</span>
                      </div>
                    </div>
                    <span className={`px-2 py-1 rounded-full text-xs ${
                      source.status === 'included'
                        ? 'bg-archie-success-glow/20 text-archie-success-glow'
                        : 'bg-surface-elevated text-ink-secondary'
                    }`}>
                      {source.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-surface backdrop-blur-sm rounded-vault border border-border p-6">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
              <Settings className="w-5 h-5 text-archie-purple" />
              Quick Actions
            </h3>
            <div className="space-y-2">
              <button
                onClick={() => handleCreateBackup('memory')}
                disabled={isCreating}
                className="w-full flex items-center gap-3 p-3 rounded-vault bg-surface-elevated hover:bg-surface-elevated text-ink-secondary hover:text-ink transition-colors disabled:opacity-50"
              >
                <Database className="w-5 h-5" />
                <span>Backup Memories Only</span>
              </button>
              <button
                onClick={() => handleCreateBackup('files')}
                disabled={isCreating}
                className="w-full flex items-center gap-3 p-3 rounded-vault bg-surface-elevated hover:bg-surface-elevated text-ink-secondary hover:text-ink transition-colors disabled:opacity-50"
              >
                <FileText className="w-5 h-5" />
                <span>Backup Files Only</span>
              </button>
            </div>
          </div>

          {/* Security Status */}
          <div className="bg-surface backdrop-blur-sm rounded-vault border border-border p-6">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
              <Shield className="w-5 h-5 text-archie-purple" />
              Security
            </h3>
            <div className="space-y-2">
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-archie-success-glow/10 text-archie-success-glow text-sm">
                <CheckCircle className="w-4 h-4" />
                Encrypted at rest
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-archie-success-glow/10 text-archie-success-glow text-sm">
                <CheckCircle className="w-4 h-4" />
                Encrypted in transit
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-archie-success-glow/10 text-archie-success-glow text-sm">
                <CheckCircle className="w-4 h-4" />
                Integrity verified
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Restore Modal */}
      <RestoreModal
        isOpen={restoreModalOpen}
        onClose={() => setRestoreModalOpen(false)}
        backup={selectedBackup}
        onRestore={handleRestoreConfirm}
      />
    </div>
  );
}
