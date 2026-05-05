import { motion } from 'framer-motion';
import { Brain, TrendingUp, Clock, Archive } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface MemoryActivityCardProps {
  totalMemories: number;
  recent24h: number;
  recent7d: number;
  archived: number;
  byType: Record<string, number>;
}

function MiniSparkline({ values, color = 'purple' }: { values: number[]; color?: string }) {
  if (values.length === 0) return null;

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const width = 120;
  const height = 40;
  const padding = 4;

  const points = values.map((v, i) => ({
    x: padding + (i / (values.length - 1 || 1)) * (width - 2 * padding),
    y: height - padding - ((v - min) / range) * (height - 2 * padding)
  }));

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');

  const colorMap: Record<string, string> = {
    purple: '#a855f7',
    emerald: '#10b981',
    blue: '#3b82f6'
  };

  return (
    <svg width={width} height={height} className="opacity-80">
      <defs>
        <linearGradient id={`sparkGrad-${color}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colorMap[color]} stopOpacity="0.3" />
          <stop offset="100%" stopColor={colorMap[color]} stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Fill area */}
      <path
        d={`${pathD} L ${width - padding} ${height - padding} L ${padding} ${height - padding} Z`}
        fill={`url(#sparkGrad-${color})`}
      />
      {/* Line */}
      <path
        d={pathD}
        fill="none"
        stroke={colorMap[color]}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Latest point */}
      {points.length > 0 && (
        <circle
          cx={points[points.length - 1].x}
          cy={points[points.length - 1].y}
          r="3"
          fill={colorMap[color]}
        />
      )}
    </svg>
  );
}

export function MemoryActivityCard({
  totalMemories,
  recent24h,
  recent7d,
  archived,
  byType
}: MemoryActivityCardProps) {
  const navigate = useNavigate();

  // Generate mock sparkline data (in production, this would come from API)
  const sparklineData = Array.from({ length: 7 }, (_, i) =>
    Math.floor(recent7d / 7 + Math.random() * (recent7d / 14) - recent7d / 28)
  );

  const topTypes = Object.entries(byType)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="relative overflow-hidden rounded-2xl p-6 bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 cursor-pointer hover:border-purple-500/30 transition-colors"
      onClick={() => navigate('/memories')}
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Brain className="w-5 h-5 text-purple-400" />
          <h3 className="text-lg font-semibold text-white">Memory Activity</h3>
        </div>
        <MiniSparkline values={sparklineData} color="purple" />
      </div>

      {/* Main stats */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <div className="text-3xl font-bold text-white">{totalMemories.toLocaleString()}</div>
          <div className="text-sm text-slate-400">Total Memories</div>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-1">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span className="text-2xl font-bold text-emerald-400">+{recent24h}</span>
          </div>
          <div className="text-sm text-slate-400">Last 24h</div>
        </div>
      </div>

      {/* Quick stats */}
      <div className="flex items-center justify-between text-sm py-2 border-t border-slate-700/50">
        <div className="flex items-center gap-2 text-slate-400">
          <Clock className="w-4 h-4" />
          <span>Last 7 days</span>
        </div>
        <span className="text-white font-medium">{recent7d} new</span>
      </div>

      <div className="flex items-center justify-between text-sm py-2">
        <div className="flex items-center gap-2 text-slate-400">
          <Archive className="w-4 h-4" />
          <span>Archived</span>
        </div>
        <span className="text-white font-medium">{archived}</span>
      </div>

      {/* Top types */}
      {topTypes.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-700/50">
          <div className="text-xs text-slate-500 mb-2">Top Types</div>
          <div className="flex flex-wrap gap-2">
            {topTypes.map(([type, count]) => (
              <span
                key={type}
                className="px-2 py-1 text-xs rounded-full bg-slate-700/50 text-slate-300"
              >
                {type}: {count}
              </span>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
