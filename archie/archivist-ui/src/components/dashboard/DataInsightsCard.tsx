import { motion } from 'framer-motion';
import { Lightbulb, TrendingUp, Archive, Clock, Sparkles } from 'lucide-react';

interface InsightData {
  totalMemories: number;
  archivedCount: number;
  recent7d: number;
  byAssistant: Record<string, number>;
  pruneStats?: {
    candidates: number;
    last_prune?: string;
  };
}

interface DataInsightsCardProps {
  data: InsightData;
}

function generateInsights(data: InsightData): Array<{ icon: typeof Lightbulb; text: string; type: 'info' | 'success' | 'warning' }> {
  const insights: Array<{ icon: typeof Lightbulb; text: string; type: 'info' | 'success' | 'warning' }> = [];

  // Activity trend
  const avgDaily = data.recent7d / 7;
  if (avgDaily > 10) {
    insights.push({
      icon: TrendingUp,
      text: `High activity: ~${Math.round(avgDaily)} memories/day`,
      type: 'success'
    });
  } else if (avgDaily > 0) {
    insights.push({
      icon: TrendingUp,
      text: `Steady activity: ~${Math.round(avgDaily)} memories/day`,
      type: 'info'
    });
  }

  // Archive ratio
  const archiveRatio = data.totalMemories > 0
    ? (data.archivedCount / data.totalMemories) * 100
    : 0;

  if (archiveRatio > 50) {
    insights.push({
      icon: Archive,
      text: `${archiveRatio.toFixed(0)}% of memories archived`,
      type: 'info'
    });
  }

  // Prune candidates
  if (data.pruneStats?.candidates && data.pruneStats.candidates > 10) {
    insights.push({
      icon: Clock,
      text: `${data.pruneStats.candidates} memories ready for pruning`,
      type: 'warning'
    });
  }

  // Assistant usage
  const assistants = Object.entries(data.byAssistant);
  if (assistants.length > 0) {
    const topAssistant = assistants.sort(([,a], [,b]) => b - a)[0];
    insights.push({
      icon: Sparkles,
      text: `${topAssistant[0]} has stored ${topAssistant[1]} memories`,
      type: 'info'
    });
  }

  // Default insight if none
  if (insights.length === 0) {
    insights.push({
      icon: Lightbulb,
      text: 'Your archive is ready for memories',
      type: 'info'
    });
  }

  return insights.slice(0, 4);
}

const typeColors = {
  info: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  success: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  warning: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
};

export function DataInsightsCard({ data }: DataInsightsCardProps) {
  const insights = generateInsights(data);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.5 }}
      className="relative overflow-hidden rounded-2xl p-6 bg-slate-800/50 backdrop-blur-sm border border-slate-700/50"
    >
      <div className="flex items-center gap-2 mb-4">
        <Lightbulb className="w-5 h-5 text-amber-400" />
        <h3 className="text-lg font-semibold text-white">Data Insights</h3>
      </div>

      <div className="space-y-3">
        {insights.map((insight, i) => {
          const Icon = insight.icon;
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.55 + i * 0.05 }}
              className={`
                flex items-center gap-3 p-3 rounded-xl border
                ${typeColors[insight.type]}
              `}
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm">{insight.text}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Quick stats at bottom */}
      <div className="mt-4 pt-4 border-t border-slate-700/50 grid grid-cols-2 gap-4">
        <div className="text-center">
          <div className="text-xl font-bold text-white">{data.totalMemories}</div>
          <div className="text-xs text-slate-500">Total Memories</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-bold text-white">{data.archivedCount}</div>
          <div className="text-xs text-slate-500">Archived</div>
        </div>
      </div>
    </motion.div>
  );
}
