import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  FileText,
  Image,
  Film,
  Music,
  Archive,
  File,
  Download,
  Trash2,
  ArrowRight,
  Tag,
  Calendar,
  HardDrive,
  Folder,
  Shield,
  X,
} from 'lucide-react';
import { SlideOverPanel } from '../ui/SlideOverPanel';
import type { ArchieFile } from '../../lib/api';

interface VaultPreviewPanelProps {
  file: ArchieFile | null;
  isOpen: boolean;
  onClose: () => void;
  onDownload: (file: ArchieFile) => void;
  onDelete: (file: ArchieFile) => void;
  onMoveTier: (file: ArchieFile, tier: string) => void;
}

const tierColors: Record<string, { bg: string; text: string }> = {
  hot: { bg: 'bg-orange-500/20', text: 'text-orange-400' },
  warm: { bg: 'bg-amber-500/20', text: 'text-amber-400' },
  cold: { bg: 'bg-blue-500/20', text: 'text-blue-400' },
  vault: { bg: 'bg-archie-purple/20', text: 'text-archie-purple' },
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
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isImageFile(filename: string): boolean {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext);
}

export function VaultPreviewPanel({
  file,
  isOpen,
  onClose,
  onDownload,
  onDelete,
  onMoveTier,
}: VaultPreviewPanelProps) {
  const [showTierMenu, setShowTierMenu] = useState(false);

  if (!file) return null;

  const FileIcon = getFileIcon(file.filename);
  const tier = file.tier || 'hot';
  const tierStyle = tierColors[tier] || tierColors.hot;

  return (
    <SlideOverPanel
      isOpen={isOpen}
      onClose={onClose}
      title={file.filename}
      subtitle={file.plugin ? `From ${file.plugin}` : undefined}
      width="lg"
    >
      <div className="p-6 space-y-6">
        {/* Preview area */}
        <div className="rounded-vault bg-surface border border-border p-8 flex items-center justify-center min-h-[200px]">
          {isImageFile(file.filename) ? (
            <img
              src={`/storage/download/${file.id}`}
              alt={file.filename}
              className="max-w-full max-h-[300px] rounded-lg object-contain"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="text-center">
              <FileIcon className="w-16 h-16 text-ink-muted mx-auto mb-3" />
              <p className="text-sm text-ink-secondary">Preview not available</p>
            </div>
          )}
        </div>

        {/* Metadata */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Details</h3>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center gap-3 p-3 rounded-vault bg-surface">
              <HardDrive className="w-5 h-5 text-ink-muted" />
              <div>
                <p className="text-xs text-ink-muted">Size</p>
                <p className="text-sm text-white font-medium">{formatBytes(file.size_bytes)}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-vault bg-surface">
              <Shield className="w-5 h-5 text-ink-muted" />
              <div>
                <p className="text-xs text-ink-muted">Tier</p>
                <span className={`text-sm font-medium px-2 py-0.5 rounded-full ${tierStyle.bg} ${tierStyle.text}`}>
                  {tier}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-vault bg-surface">
              <Calendar className="w-5 h-5 text-ink-muted" />
              <div>
                <p className="text-xs text-ink-muted">Created</p>
                <p className="text-sm text-white font-medium">{formatDate(file.created_at)}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-vault bg-surface">
              <Calendar className="w-5 h-5 text-ink-muted" />
              <div>
                <p className="text-xs text-ink-muted">Updated</p>
                <p className="text-sm text-white font-medium">{formatDate(file.updated_at)}</p>
              </div>
            </div>
          </div>

          {file.plugin && (
            <div className="flex items-center gap-3 p-3 rounded-vault bg-surface">
              <Folder className="w-5 h-5 text-ink-muted" />
              <div>
                <p className="text-xs text-ink-muted">Plugin / Source</p>
                <p className="text-sm text-white font-medium">{file.plugin}</p>
              </div>
            </div>
          )}

          {/* Tags */}
          {file.tags && file.tags.length > 0 && (
            <div className="p-3 rounded-vault bg-surface">
              <div className="flex items-center gap-2 mb-2">
                <Tag className="w-4 h-4 text-ink-muted" />
                <p className="text-xs text-ink-muted">Tags</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {file.tags.map((tag, i) => (
                  <span key={i} className="px-2 py-1 rounded-vault text-xs bg-surface-elevated text-ink-secondary">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Security badges */}
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-full text-xs bg-archie-success-glow/20 text-archie-success-glow flex items-center gap-1.5">
            <Shield className="w-3 h-3" />
            Encrypted at rest
          </span>
          <span className="px-3 py-1.5 rounded-full text-xs bg-archie-success-glow/20 text-archie-success-glow flex items-center gap-1.5">
            <Shield className="w-3 h-3" />
            Encrypted in transit
          </span>
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-4 border-t border-border">
          <button
            onClick={() => onDownload(file)}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-vault bg-archie-purple hover:bg-archie-purple text-white font-medium transition-colors"
          >
            <Download className="w-5 h-5" />
            Download
          </button>

          <div className="relative">
            <button
              onClick={() => setShowTierMenu(!showTierMenu)}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-vault bg-surface hover:bg-surface-elevated text-white font-medium transition-colors"
            >
              <ArrowRight className="w-5 h-5" />
              Move to Tier
            </button>

            {showTierMenu && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute bottom-full left-0 right-0 mb-2 p-2 rounded-vault bg-surface border border-border shadow-xl"
              >
                {['hot', 'warm', 'cold', 'vault'].filter(t => t !== tier).map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      onMoveTier(file, t);
                      setShowTierMenu(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-surface-elevated transition-colors ${tierColors[t].text}`}
                  >
                    Move to {t}
                  </button>
                ))}
              </motion.div>
            )}
          </div>

          <button
            onClick={() => onDelete(file)}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-vault bg-red-600/20 hover:bg-red-600/30 text-red-400 font-medium transition-colors"
          >
            <Trash2 className="w-5 h-5" />
            Delete
          </button>
        </div>
      </div>
    </SlideOverPanel>
  );
}
