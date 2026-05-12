import { motion } from 'framer-motion';
import {
  Activity,
  FileUp,
  FileDown,
  Brain,
  Database,
  Shield,
  Trash2,
  RefreshCw,
  Settings,
  AlertCircle
} from 'lucide-react';

interface ActivityLogEntry {
  id: string;
  timestamp: string;
  action: string;
  entity_type: 'file' | 'memory' | 'backup' | 'system';
  entity_id?: string;
  details?: string;
}

interface ActivityLogCardProps {
  activities: ActivityLogEntry[];
  isLoading?: boolean;
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m`;
  if (diffHours < 24) return `${diffHours}h`;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getActivityIcon(action: string, entityType: string) {
  const actionLower = (action || '').toLowerCase();

  if (actionLower.includes('upload') || actionLower.includes('create')) return FileUp;
  if (actionLower.includes('download')) return FileDown;
  if (actionLower.includes('delete') || actionLower.includes('remove')) return Trash2;
  if (actionLower.includes('backup')) return Database;
  if (actionLower.includes('sync') || actionLower.includes('refresh')) return RefreshCw;
  if (actionLower.includes('config') || actionLower.includes('settings')) return Settings;
  if (actionLower.includes('error') || actionLower.includes('fail')) return AlertCircle;

  switch (entityType) {
    case 'memory': return Brain;
    case 'backup': return Database;
    case 'file': return FileUp;
    case 'system': return Shield;
    default: return Activity;
  }
}

function getActivityColor(action: string, entityType: string): string {
  const actionLower = (action || '').toLowerCase();

  if (actionLower.includes('error') || actionLower.includes('fail')) return 'text-red-400';
  if (actionLower.includes('delete') || actionLower.includes('remove')) return 'text-amber-400';
  if (actionLower.includes('backup') || actionLower.includes('restore')) return 'text-blue-400';

  switch (entityType) {
    case 'memory': return 'text-archie-purple';
    case 'backup': return 'text-blue-400';
    case 'file': return 'text-archie-success-glow';
    case 'system': return 'text-ink-secondary';
    default: return 'text-ink-secondary';
  }
}

export function ActivityLogCard({ activities, isLoading }: ActivityLogCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.45 }}
      className="relative overflow-hidden rounded-vault p-6 bg-surface border border-border"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-ink-secondary" />
          <h3 className="text-lg font-semibold text-ink">Recent Activity</h3>
        </div>
        {isLoading && (
          <RefreshCw className="w-4 h-4 text-ink-muted animate-spin" />
        )}
      </div>

      <div className="space-y-1 max-h-48 overflow-y-auto">
        {activities.length === 0 ? (
          <div className="text-center text-ink-muted py-8 text-sm">
            No recent activity
          </div>
        ) : (
          activities.map((activity, i) => {
            const Icon = getActivityIcon(activity.action, activity.entity_type);
            const color = getActivityColor(activity.action, activity.entity_type);

            return (
              <motion.div
                key={activity.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + i * 0.03 }}
                className="flex items-center gap-3 py-2 px-2 rounded-lg hover:bg-surface-elevated/40 transition-colors"
              >
                <Icon className={`w-4 h-4 flex-shrink-0 ${color}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-ink-secondary truncate">
                    {activity.action}
                    {activity.details && (
                      <span className="text-ink-muted"> - {activity.details}</span>
                    )}
                  </p>
                </div>
                <span className="text-xs text-ink-muted flex-shrink-0">
                  {formatTime(activity.timestamp)}
                </span>
              </motion.div>
            );
          })
        )}
      </div>

      {/* Fade at bottom for overflow indication */}
      {activities.length > 5 && (
        <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-surface to-transparent pointer-events-none" />
      )}
    </motion.div>
  );
}
