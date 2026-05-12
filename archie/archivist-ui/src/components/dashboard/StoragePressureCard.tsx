import { motion } from 'framer-motion';
import { HardDrive, Flame, Snowflake, Archive, Shield } from 'lucide-react';

interface TierData {
  files: number;
  size_bytes: number;
}

interface StoragePressureCardProps {
  totalSizeBytes: number;
  capacityBytes: number;
  byTier: {
    hot: TierData;
    warm: TierData;
    cold: TierData;
    vault: TierData;
  };
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

const tierConfig = {
  hot: {
    label: 'Hot',
    color: 'bg-orange-500',
    icon: Flame,
    description: 'Active files'
  },
  warm: {
    label: 'Warm',
    color: 'bg-amber-500',
    icon: HardDrive,
    description: 'Recent files'
  },
  cold: {
    label: 'Cold',
    color: 'bg-blue-500',
    icon: Snowflake,
    description: 'Archived'
  },
  vault: {
    label: 'Vault',
    color: 'bg-archie-purple',
    icon: Shield,
    description: 'Encrypted'
  },
};

export function StoragePressureCard({ totalSizeBytes, capacityBytes, byTier }: StoragePressureCardProps) {
  const usagePercent = capacityBytes > 0 ? (totalSizeBytes / capacityBytes) * 100 : 0;
  const totalBytes = Object.values(byTier).reduce((sum, t) => sum + t.size_bytes, 0) || 1;

  // Calculate percentages for donut chart
  const tiers = ['hot', 'warm', 'cold', 'vault'] as const;
  let cumulativePercent = 0;

  const segments = tiers.map(tier => {
    const percent = (byTier[tier].size_bytes / totalBytes) * 100;
    const offset = cumulativePercent;
    cumulativePercent += percent;
    return { tier, percent, offset };
  }).filter(s => s.percent > 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1 }}
      className="relative overflow-hidden rounded-vault p-6 bg-surface border border-border"
    >
      <div className="flex items-center gap-2 mb-4">
        <Archive className="w-5 h-5 text-ink-secondary" />
        <h3 className="text-lg font-semibold text-ink">Storage Pressure</h3>
      </div>

      <div className="flex items-center gap-6">
        {/* Donut Chart */}
        <div className="relative w-28 h-28 flex-shrink-0">
          <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
            {/* Background circle */}
            <circle
              cx="18"
              cy="18"
              r="15.9"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              className="text-ink-muted"
            />
            {/* Tier segments */}
            {segments.map(({ tier, percent, offset }) => (
              <circle
                key={tier}
                cx="18"
                cy="18"
                r="15.9"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeDasharray={`${percent} ${100 - percent}`}
                strokeDashoffset={-offset}
                className={tierConfig[tier].color.replace('bg-', 'text-')}
              />
            ))}
          </svg>
          {/* Center text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-bold text-ink">{usagePercent.toFixed(0)}%</span>
            <span className="text-xs text-ink-secondary">Used</span>
          </div>
        </div>

        {/* Tier breakdown */}
        <div className="flex-1 space-y-2">
          {tiers.map(tier => {
            const data = byTier[tier];
            const TierIcon = tierConfig[tier].icon;
            return (
              <div key={tier} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${tierConfig[tier].color}`} />
                  <TierIcon className="w-4 h-4 text-ink-muted" />
                  <span className="text-ink-secondary">{tierConfig[tier].label}</span>
                </div>
                <div className="text-right">
                  <span className="text-ink font-medium">{formatBytes(data.size_bytes)}</span>
                  <span className="text-ink-muted ml-2">({data.files})</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Total */}
      <div className="mt-4 pt-4 border-t border-border flex justify-between items-center">
        <span className="text-ink-secondary text-sm">Total Storage</span>
        <span className="text-ink font-semibold">
          {formatBytes(totalSizeBytes)} / {formatBytes(capacityBytes)}
        </span>
      </div>
    </motion.div>
  );
}
