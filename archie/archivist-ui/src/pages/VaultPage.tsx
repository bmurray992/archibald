import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  RefreshCw,
  Upload,
  Shield,
  Clock,
  FileText,
  Star,
  HardDrive,
  Folder,
  ChevronDown,
  Download,
  Trash2,
  ArrowRight,
  Lock,
  Filter,
  SortAsc,
} from 'lucide-react';
import { VaultFileCard } from '../components/vault/VaultFileCard';
import { VaultPreviewPanel } from '../components/vault/VaultPreviewPanel';
import { ViewToggle } from '../components/ui/ViewToggle';
import { BulkActionsBar } from '../components/ui/BulkActionsBar';
import {
  fetchFiles,
  fetchStorageStats,
  uploadFile,
  downloadFile,
  deleteFile,
  moveFileToTier,
  type ArchieFile,
  type StorageStats,
} from '../lib/api';

type ViewMode = 'grid' | 'list';
type SortBy = 'name' | 'size' | 'updated';
type FilterTier = 'all' | 'hot' | 'warm' | 'cold' | 'vault';

const TIERS: { value: FilterTier; label: string; icon: React.ReactNode }[] = [
  { value: 'all', label: 'All Files', icon: <Folder className="w-4 h-4" /> },
  { value: 'hot', label: 'Hot', icon: <HardDrive className="w-4 h-4 text-orange-400" /> },
  { value: 'warm', label: 'Warm', icon: <HardDrive className="w-4 h-4 text-amber-400" /> },
  { value: 'cold', label: 'Cold', icon: <HardDrive className="w-4 h-4 text-blue-400" /> },
  { value: 'vault', label: 'Vault', icon: <Shield className="w-4 h-4 text-archie-purple" /> },
];

const SMART_FILTERS = [
  { value: 'all', label: 'All Files', icon: <Folder className="w-4 h-4" /> },
  { value: 'recent', label: 'Recent', icon: <Clock className="w-4 h-4" /> },
  { value: 'large', label: 'Large Files', icon: <HardDrive className="w-4 h-4" /> },
  { value: 'starred', label: 'Starred', icon: <Star className="w-4 h-4" /> },
];

function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null) return '—';
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function VaultPage() {
  const [files, setFiles] = useState<ArchieFile[]>([]);
  const [storage, setStorage] = useState<StorageStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // View and filter state
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [filterTier, setFilterTier] = useState<FilterTier>('all');
  const [smartFilter, setSmartFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortBy>('updated');
  const [sortDesc, setSortDesc] = useState(true);

  // Selection state
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());

  // Preview panel state
  const [previewFile, setPreviewFile] = useState<ArchieFile | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Upload state
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setIsRefreshing(true);
    try {
      const [filesRes, storageRes] = await Promise.allSettled([
        fetchFiles({ tier: filterTier === 'all' ? undefined : filterTier }),
        fetchStorageStats(),
      ]);

      if (filesRes.status === 'fulfilled') {
        setFiles(filesRes.value.files || []);
      }
      if (storageRes.status === 'fulfilled') {
        setStorage(storageRes.value);
      }
    } catch (error) {
      console.error('Failed to load vault data:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [filterTier]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sort and filter files
  const filteredFiles = files
    .filter(file => {
      if (smartFilter === 'recent') {
        const date = new Date(file.updated_at || file.created_at || '');
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        return date > weekAgo;
      }
      if (smartFilter === 'large') {
        return (file.size_bytes || 0) > 10 * 1024 * 1024; // > 10MB
      }
      return true;
    })
    .sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') {
        cmp = a.filename.localeCompare(b.filename);
      } else if (sortBy === 'size') {
        cmp = (a.size_bytes || 0) - (b.size_bytes || 0);
      } else {
        cmp = new Date(a.updated_at || a.created_at || '').getTime() -
              new Date(b.updated_at || b.created_at || '').getTime();
      }
      return sortDesc ? -cmp : cmp;
    });

  // Selection handlers
  const toggleSelect = (id: string) => {
    setSelectedFiles(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const clearSelection = () => setSelectedFiles(new Set());

  // File action handlers
  const handlePreview = (file: ArchieFile) => {
    setPreviewFile(file);
    setIsPreviewOpen(true);
  };

  const handleDownload = async (file: ArchieFile) => {
    try {
      const blob = await downloadFile(file.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download failed:', error);
    }
  };

  const handleDelete = async (file: ArchieFile) => {
    if (!confirm(`Delete "${file.filename}"?`)) return;
    try {
      await deleteFile(file.id);
      setFiles(prev => prev.filter(f => f.id !== file.id));
      setIsPreviewOpen(false);
    } catch (error) {
      console.error('Delete failed:', error);
    }
  };

  const handleMoveTier = async (file: ArchieFile, tier: string) => {
    try {
      await moveFileToTier(file.id, tier as 'hot' | 'warm' | 'cold' | 'vault');
      loadData(true);
    } catch (error) {
      console.error('Move tier failed:', error);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadFile(file, { tier: 'vault' });
      loadData(true);
    } catch (error) {
      console.error('Upload failed:', error);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Bulk actions
  const handleBulkDownload = async () => {
    for (const id of selectedFiles) {
      const file = files.find(f => f.id === id);
      if (file) await handleDownload(file);
    }
    clearSelection();
  };

  const handleBulkDelete = async () => {
    if (!confirm(`Delete ${selectedFiles.size} files?`)) return;
    for (const id of selectedFiles) {
      await deleteFile(id);
    }
    clearSelection();
    loadData(true);
  };

  const handleBulkMoveTier = async (tier: string) => {
    for (const id of selectedFiles) {
      await moveFileToTier(id, tier as 'hot' | 'warm' | 'cold' | 'vault');
    }
    clearSelection();
    loadData(true);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 text-archie-purple animate-spin mx-auto mb-4" />
          <p className="text-ink-secondary">Loading vault...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      {/* Sidebar */}
      <div className="w-64 border-r border-border p-4 space-y-6 flex-shrink-0">
        {/* Smart Filters */}
        <div>
          <h3 className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-2">Filters</h3>
          <div className="space-y-1">
            {SMART_FILTERS.map(filter => (
              <button
                key={filter.value}
                onClick={() => setSmartFilter(filter.value)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                  smartFilter === filter.value
                    ? 'bg-archie-purple/20 text-archie-purple'
                    : 'text-ink-secondary hover:bg-surface hover:text-ink'
                }`}
              >
                {filter.icon}
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tiers */}
        <div>
          <h3 className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-2">Storage Tiers</h3>
          <div className="space-y-1">
            {TIERS.map(tier => (
              <button
                key={tier.value}
                onClick={() => setFilterTier(tier.value)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                  filterTier === tier.value
                    ? 'bg-archie-purple/20 text-archie-purple'
                    : 'text-ink-secondary hover:bg-surface hover:text-ink'
                }`}
              >
                {tier.icon}
                {tier.label}
                {storage && tier.value !== 'all' && (
                  <span className="ml-auto text-xs text-ink-muted">
                    {storage.by_tier[tier.value]?.files || 0}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Storage Analytics */}
        <div className="p-4 rounded-vault bg-surface border border-border">
          <h3 className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-3">Storage</h3>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-ink-secondary">Used</span>
              <span className="text-white font-medium">{formatBytes(storage?.total_size_bytes || 0)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-ink-secondary">Files</span>
              <span className="text-white font-medium">{storage?.total_files || 0}</span>
            </div>
          </div>
        </div>

        {/* Security badges */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-archie-success-glow/10 text-archie-success-glow text-xs">
            <Lock className="w-4 h-4" />
            Encrypted at rest
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-archie-success-glow/10 text-archie-success-glow text-xs">
            <Shield className="w-4 h-4" />
            Encrypted in transit
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="p-6 border-b border-border">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-bold text-white">Vault</h1>
              <p className="text-sm text-ink-secondary">Your secure archived files</p>
            </div>
            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleUpload}
              />
              <motion.button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 px-4 py-2 rounded-vault bg-archie-purple hover:bg-archie-purple text-white font-medium transition-colors"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <Upload className="w-4 h-4" />
                Upload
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

          {/* Toolbar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {/* Sort dropdown */}
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  className="appearance-none px-3 py-2 pr-8 rounded-lg bg-surface border border-border text-sm text-ink-secondary cursor-pointer"
                >
                  <option value="updated">Date modified</option>
                  <option value="name">Name</option>
                  <option value="size">Size</option>
                </select>
                <SortAsc className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted pointer-events-none" />
              </div>

              <button
                onClick={() => setSortDesc(!sortDesc)}
                className="p-2 rounded-lg bg-surface border border-border text-ink-secondary hover:text-ink transition-colors"
              >
                <SortAsc className={`w-4 h-4 transition-transform ${sortDesc ? 'rotate-180' : ''}`} />
              </button>
            </div>

            <div className="flex items-center gap-3">
              {/* Info bar */}
              <span className="text-sm text-ink-secondary">
                {filteredFiles.length} files • {formatBytes(filteredFiles.reduce((sum, f) => sum + (f.size_bytes || 0), 0))}
              </span>

              <ViewToggle view={viewMode} onChange={setViewMode} />
            </div>
          </div>
        </div>

        {/* File grid/list */}
        <div className="flex-1 overflow-y-auto p-6">
          {filteredFiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-center">
              <FileText className="w-12 h-12 text-ink-muted mb-4" />
              <p className="text-ink-secondary">No files found</p>
              <p className="text-sm text-ink-muted">Upload files to your vault to get started</p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {filteredFiles.map(file => (
                <VaultFileCard
                  key={file.id}
                  file={file}
                  selected={selectedFiles.has(file.id)}
                  onSelect={toggleSelect}
                  onPreview={handlePreview}
                  onDownload={handleDownload}
                  onDelete={handleDelete}
                  onMoveTier={(f) => handleMoveTier(f, 'vault')}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-vault border border-border overflow-hidden">
              <table className="w-full">
                <thead className="bg-surface">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-ink-secondary uppercase">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-ink-secondary uppercase">Tier</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-ink-secondary uppercase">Size</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-ink-secondary uppercase">Modified</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-ink-secondary uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {filteredFiles.map(file => (
                    <tr
                      key={file.id}
                      className="hover:bg-surface cursor-pointer"
                      onClick={() => handlePreview(file)}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={selectedFiles.has(file.id)}
                            onChange={() => toggleSelect(file.id)}
                            onClick={e => e.stopPropagation()}
                            className="rounded border-border"
                          />
                          <span className="text-sm text-white truncate max-w-[200px]">{file.filename}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${
                          file.tier === 'vault' ? 'bg-archie-purple/20 text-archie-purple' :
                          file.tier === 'cold' ? 'bg-blue-500/20 text-blue-400' :
                          file.tier === 'warm' ? 'bg-amber-500/20 text-amber-400' :
                          'bg-orange-500/20 text-orange-400'
                        }`}>
                          {file.tier || 'hot'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-ink-secondary">{formatBytes(file.size_bytes)}</td>
                      <td className="px-4 py-3 text-sm text-ink-secondary">
                        {file.updated_at ? new Date(file.updated_at).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={e => { e.stopPropagation(); handleDownload(file); }}
                            className="p-1.5 rounded hover:bg-surface-elevated text-ink-secondary hover:text-ink"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            onClick={e => { e.stopPropagation(); handleDelete(file); }}
                            className="p-1.5 rounded hover:bg-red-600/20 text-ink-secondary hover:text-red-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Preview panel */}
      <VaultPreviewPanel
        file={previewFile}
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        onDownload={handleDownload}
        onDelete={handleDelete}
        onMoveTier={handleMoveTier}
      />

      {/* Bulk actions bar */}
      <BulkActionsBar
        selectedCount={selectedFiles.size}
        onClearSelection={clearSelection}
        actions={[
          { label: 'Download', icon: <Download className="w-4 h-4" />, onClick: handleBulkDownload },
          { label: 'Move to Vault', icon: <ArrowRight className="w-4 h-4" />, onClick: () => handleBulkMoveTier('vault') },
          { label: 'Delete', icon: <Trash2 className="w-4 h-4" />, onClick: handleBulkDelete, variant: 'danger' },
        ]}
      />
    </div>
  );
}
