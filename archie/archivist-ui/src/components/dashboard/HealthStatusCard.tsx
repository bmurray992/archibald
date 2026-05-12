import { motion } from 'framer-motion';
import { Activity, Wifi, WifiOff, CheckCircle, AlertTriangle, XCircle } from 'lucide-react';

interface HealthStatusCardProps {
  status: 'healthy' | 'degraded' | 'down';
  uptime: number;
  percyConnected: boolean;
  percyLastSeen?: string;
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function getStatusConfig(status: 'healthy' | 'degraded' | 'down') {
  switch (status) {
    case 'healthy':
      return {
        icon: CheckCircle,
        color: 'text-archie-success-glow',
        bg: 'bg-archie-success-glow/20',
        border: 'border-archie-success-glow/30',
        glow: 'shadow-emerald-500/20',
        label: 'All Systems Operational'
      };
    case 'degraded':
      return {
        icon: AlertTriangle,
        color: 'text-amber-400',
        bg: 'bg-amber-500/20',
        border: 'border-amber-500/30',
        glow: 'shadow-amber-500/20',
        label: 'System Degraded'
      };
    case 'down':
      return {
        icon: XCircle,
        color: 'text-red-400',
        bg: 'bg-red-500/20',
        border: 'border-red-500/30',
        glow: 'shadow-red-500/20',
        label: 'System Down'
      };
  }
}

export function HealthStatusCard({ status, uptime, percyConnected, percyLastSeen }: HealthStatusCardProps) {
  const config = getStatusConfig(status);
  const StatusIcon = config.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`
        relative overflow-hidden rounded-vault p-6
        bg-surface 
        border ${config.border}
        shadow-lg ${config.glow}
      `}
    >
      {/* Status indicator glow */}
      <div className={`absolute top-0 left-0 w-full h-1 ${config.bg}`} />

      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          {/* Main status icon */}
          <div className={`p-3 rounded-vault ${config.bg}`}>
            <StatusIcon className={`w-8 h-8 ${config.color}`} />
          </div>

          <div>
            <h3 className="text-lg font-semibold text-ink">{config.label}</h3>
            <div className="flex items-center gap-2 mt-1 text-sm text-ink-secondary">
              <Activity className="w-4 h-4" />
              <span>Uptime: {formatUptime(uptime)}</span>
            </div>
          </div>
        </div>

        {/* Percy connection status */}
        <div className="flex flex-col items-end gap-1">
          <div className={`
            flex items-center gap-2 px-3 py-1.5 rounded-full text-sm
            ${percyConnected
              ? 'bg-archie-purple/20 text-archie-purple border border-archie-purple/30'
              : 'bg-surface-elevated text-ink-secondary border border-border'
            }
          `}>
            {percyConnected ? (
              <>
                <Wifi className="w-4 h-4" />
                <span>Percy Connected</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4" />
                <span>Percy Offline</span>
              </>
            )}
          </div>
          {percyLastSeen && !percyConnected && (
            <span className="text-xs text-ink-muted">Last seen: {percyLastSeen}</span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
