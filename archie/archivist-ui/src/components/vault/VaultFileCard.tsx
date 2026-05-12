import { motion } from 'framer-motion';
import {
  FileText,
  Image,
  Film,
  Music,
  Archive,
  File,
  Download,
  Eye,
  Trash2,
  ArrowRight,
  Check,
} from 'lucide-react';
import type { ArchieFile } from '../../lib/api';

interface VaultFileCardProps {
  file: ArchieFile;
  selected: boolean;
  onSelect: (id: string) => void;
  onPreview: (file: ArchieFile) => void;
  onDownload: (file: ArchieFile) => void;
  onDelete: (file: ArchieFile) => void;
  onMoveTier: (file: ArchieFile) => void;
}

const tierColors: Record<string, { bg: string; text: string; border: string }> = {
  hot: { bg: 'bg-orange-500/20', text: 'text-orange-400', border: 'border-orange-500/30' },
  warm: { bg: 'bg-amber-500/20', text: 'text-amber-400', border: 'border-amber-500/30' },
  cold: { bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/30' },
  vault: { bg: 'bg-archie-purple/20', text: 'text-archie-purple', border: 'border-archie-purple/30' },
};

function getFileIcon(filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) return Image;
  if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) return Film;
  if (['mp3', 'wav', 'flac', 'ogg', 'm4a'].includes(ext)) return Music;
  if (['zip', 'tar', 'gz', 'rar', '7z'].includes(ext)) return Archive;
  if (['pdf', 'doc', 'docx', 'txt', 'md'].includes(ext)) return FileText;
  return File;
}

function formatBytes(bytes?: number): string {
  if (!bytes) return '—';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function VaultFileCard({
  file,
  selected,
  onSelect,
  onPreview,
  onDownload,
  onDelete,
  onMoveTier,
}: VaultFileCardProps) {
  const FileIcon = getFileIcon(file.filename);
  const tier = file.tier || 'hot';
  const tierStyle = tierColors[tier] || tierColors.hot;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ y: -2 }}
      className={`
        relative group rounded-vault p-4
        bg-surface backdrop-blur-sm
        border ${selected ? 'border-archie-purple' : 'border-border'}
        shadow-[0_0_0_1px_rgba(255,255,255,0.02)]
        hover:border-border hover:shadow-lg hover:shadow-purple-500/5
        transition-all duration-200 cursor-pointer
      `}
      onClick={() => onPreview(file)}
    >
      {/* Selection checkbox */}
      <div
        className={`
          absolute top-3 left-3 w-5 h-5 rounded-vault border-2 flex items-center justify-center
          transition-all duration-200 cursor-pointer z-10
          ${selected
            ? 'bg-archie-purple border-archie-purple'
            : 'border-border group-hover:border-archie-orange/60 bg-surface'
          }
        `}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(file.id);
        }}
      >
        {selected && <Check className="w-3 h-3 text-white" />}
      </div>

      {/* File icon */}
      <div className="flex justify-center mb-4 mt-4">
        <div className="p-4 rounded-vault bg-surface">
          <FileIcon className="w-10 h-10 text-ink-secondary" />
        </div>
      </div>

      {/* File name */}
      <h3 className="text-sm font-medium text-white truncate mb-1" title={file.filename}>
        {file.filename}
      </h3>

      {/* Metadata row */}
      <div className="flex items-center justify-between text-xs text-ink-muted mb-3">
        <span>{formatBytes(file.size_bytes)}</span>
        <span>{formatDate(file.updated_at || file.created_at)}</span>
      </div>

      {/* Tier badge */}
      <div className="flex items-center gap-2">
        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${tierStyle.bg} ${tierStyle.text}`}>
          {tier}
        </span>
        {file.plugin && (
          <span className="px-2 py-0.5 rounded-full text-xs bg-surface-elevated text-ink-secondary">
            {file.plugin}
          </span>
        )}
      </div>

      {/* Hover actions */}
      <div className="absolute bottom-0 left-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-t from-surface to-transparent rounded-b-xl">
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={(e) => { e.stopPropagation(); onPreview(file); }}
            className="p-2 rounded-lg bg-surface hover:bg-surface-elevated text-ink-secondary hover:text-ink transition-colors"
            title="Preview"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onDownload(file); }}
            className="p-2 rounded-lg bg-surface hover:bg-surface-elevated text-ink-secondary hover:text-ink transition-colors"
            title="Download"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onMoveTier(file); }}
            className="p-2 rounded-lg bg-surface hover:bg-surface-elevated text-ink-secondary hover:text-ink transition-colors"
            title="Move tier"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(file); }}
            className="p-2 rounded-lg bg-surface hover:bg-red-600/80 text-ink-secondary hover:text-ink transition-colors"
            title="Delete"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
