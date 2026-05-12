import { motion } from 'framer-motion';
import { Database, Clock, CheckCircle, AlertCircle, Calendar } from 'lucide-react';

interface BackupStatusCardProps {
  lastBackup?: {
    timestamp: string;
    size_bytes: number;
    type: string;
    status: string;
  };
  backupCount: number;
  nextScheduled?: string;
  autoBackupEnabled: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function formatFutureTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = date.getTime() - now.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);

  if (diffMins < 60) return `in ${diffMins}m`;
  if (diffHours < 24) return `in ${diffHours}h`;
  return date.toLocaleDateString();
}

export function BackupStatusCard({ lastBackup, backupCount, nextScheduled, autoBackupEnabled }: BackupStatusCardProps) {
  const backupHealthy = lastBackup?.status === 'completed' || lastBackup?.status === 'success';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="relative overflow-hidden rounded-vault p-6 bg-surface border border-border"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Database className="w-5 h-5 text-ink-secondary" />
          <h3 className="text-lg font-semibold text-ink">Backup Status</h3>
        </div>

        {/* Health indicator */}
        <div className={`
          flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium
          ${backupHealthy
            ? 'bg-archie-success-glow/20 text-archie-success-glow border border-archie-success-glow/30'
            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
          }
        `}>
          {backupHealthy ? (
            <>
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Healthy</span>
            </>
          ) : (
            <>
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Needs Attention</span>
            </>
          )}
        </div>
      </div>

      {/* Last backup info */}
      {lastBackup ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-ink-secondary">
              <Clock className="w-4 h-4" />
              <span>Last Backup</span>
            </div>
            <span className="text-ink font-medium">
              {formatRelativeTime(lastBackup.timestamp)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-secondary">Size</span>
            <span className="text-ink font-medium">{formatBytes(lastBackup.size_bytes)}</span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-secondary">Type</span>
            <span className="text-ink font-medium capitalize">{lastBackup.type}</span>
          </div>
        </div>
      ) : (
        <div className="py-4 text-center text-ink-secondary text-sm">
          No backups yet
        </div>
      )}

      {/* Footer */}
      <div className="mt-4 pt-4 border-t border-border flex justify-between items-center">
        <div className="flex items-center gap-2 text-sm text-ink-secondary">
          <Calendar className="w-4 h-4" />
          <span>{backupCount} total backups</span>
        </div>

        {nextScheduled && autoBackupEnabled && (
          <span className="text-xs text-archie-purple">
            Next: {formatFutureTime(nextScheduled)}
          </span>
        )}
      </div>
    </motion.div>
  );
}
