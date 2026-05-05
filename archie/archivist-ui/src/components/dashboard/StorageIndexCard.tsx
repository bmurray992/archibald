import { motion } from 'framer-motion';
import { FolderOpen, FileText, Image, FileCode, File, Music, Video } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface StorageIndexCardProps {
  totalFiles: number;
  totalSizeBytes: number;
  byPlugin: Record<string, { files: number; size_bytes: number }>;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

const pluginIcons: Record<string, typeof File> = {
  media: Image,
  research: FileText,
  journal: FileText,
  calendar: FileText,
  reminders: FileText,
  health: FileText,
  tasks: FileCode,
  music: Music,
  video: Video,
};

const pluginColors: Record<string, string> = {
  media: 'text-pink-400',
  research: 'text-blue-400',
  journal: 'text-amber-400',
  calendar: 'text-emerald-400',
  reminders: 'text-orange-400',
  health: 'text-red-400',
  tasks: 'text-purple-400',
};

export function StorageIndexCard({ totalFiles, totalSizeBytes, byPlugin }: StorageIndexCardProps) {
  const navigate = useNavigate();

  const sortedPlugins = Object.entries(byPlugin)
    .sort(([, a], [, b]) => b.size_bytes - a.size_bytes)
    .slice(0, 5);

  const maxSize = Math.max(...sortedPlugins.map(([, p]) => p.size_bytes), 1);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.35 }}
      className="relative overflow-hidden rounded-2xl p-6 bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 cursor-pointer hover:border-purple-500/30 transition-colors"
      onClick={() => navigate('/files')}
    >
      <div className="flex items-center gap-2 mb-4">
        <FolderOpen className="w-5 h-5 text-slate-400" />
        <h3 className="text-lg font-semibold text-white">Storage Index</h3>
      </div>

      {/* Main stats */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <div className="text-3xl font-bold text-white">{totalFiles.toLocaleString()}</div>
          <div className="text-sm text-slate-400">Files Indexed</div>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-white">{formatBytes(totalSizeBytes)}</div>
          <div className="text-sm text-slate-400">Total Size</div>
        </div>
      </div>

      {/* Plugin breakdown with bars */}
      <div className="space-y-3 mt-4 pt-4 border-t border-slate-700/50">
        <div className="text-xs text-slate-500 mb-2">By Category</div>
        {sortedPlugins.map(([plugin, data]) => {
          const Icon = pluginIcons[plugin] || File;
          const color = pluginColors[plugin] || 'text-slate-400';
          const widthPercent = (data.size_bytes / maxSize) * 100;

          return (
            <div key={plugin} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 ${color}`} />
                  <span className="text-slate-300 capitalize">{plugin}</span>
                </div>
                <div className="text-right">
                  <span className="text-white font-medium">{formatBytes(data.size_bytes)}</span>
                  <span className="text-slate-500 ml-2">({data.files})</span>
                </div>
              </div>
              {/* Progress bar */}
              <div className="h-1.5 bg-slate-700/50 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${widthPercent}%` }}
                  transition={{ duration: 0.5, delay: 0.4 }}
                  className={`h-full rounded-full ${color.replace('text-', 'bg-')}`}
                />
              </div>
            </div>
          );
        })}

        {sortedPlugins.length === 0 && (
          <div className="text-center text-slate-500 py-4 text-sm">
            No files indexed yet
          </div>
        )}
      </div>
    </motion.div>
  );
}
