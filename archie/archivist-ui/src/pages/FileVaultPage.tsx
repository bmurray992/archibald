import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArchieFile, fetchFiles } from '../lib/api';

type LoadState = 'idle' | 'loading' | 'error';
type ViewMode = 'list' | 'grid';
type SortKey = 'name' | 'size' | 'updated';
type SortDir = 'asc' | 'desc';

export default function FileVaultPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [files, setFiles] = useState<ArchieFile[]>([]);
  const [state, setState] = useState<LoadState>('idle');
  const [error, setError] = useState<string>('');
  const [pluginFilter, setPluginFilter] = useState<string>('');
  const [tierFilter, setTierFilter] = useState<string>('');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ViewMode>('list');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  // Handle URL selected param
  useEffect(() => {
    const selectedId = searchParams.get('selected');
    if (selectedId && files.length > 0) {
      const fileExists = files.some(f => f.id === selectedId);
      if (fileExists) {
        setSelectedIds([selectedId]);
        // Clear the URL param after selecting
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, files, setSearchParams]);

  const load = async () => {
    try {
      setState('loading');
      setError('');
      const data = await fetchFiles();
      setFiles(data.files || []);
      setState('idle');
    } catch (err: any) {
      setState('error');
      setError(err?.message || 'Failed to load files');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const byPlugin = (f: ArchieFile) => (pluginFilter ? f.plugin === pluginFilter : true);
    const byTier = (f: ArchieFile) => (tierFilter ? (f.tier || '').toLowerCase() === tierFilter.toLowerCase() : true);
    const byQuery = (f: ArchieFile) =>
      query
        ? (f.filename || '').toLowerCase().includes(query.toLowerCase()) ||
          (f.tags || []).some((t) => t.toLowerCase().includes(query.toLowerCase()))
        : true;
    let next = files.filter((f) => byPlugin(f) && byTier(f) && byQuery(f));

    next = next.slice().sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'name') {
        return (a.filename || '').localeCompare(b.filename || '') * dir;
      }
      if (sortKey === 'size') {
        return ((a.size_bytes || 0) - (b.size_bytes || 0)) * dir;
      }
      // updated
      const aDate = a.updated_at || a.created_at;
      const bDate = b.updated_at || b.created_at;
      return ((aDate ? Date.parse(aDate) : 0) - (bDate ? Date.parse(bDate) : 0)) * dir;
    });

    return next;
  }, [files, pluginFilter, tierFilter, sortKey, sortDir]);

  const visible = useMemo(() => filtered.slice(0, page * PAGE_SIZE), [filtered, page]);

  useEffect(() => {
    if (filtered.length > 0) {
      setSelectedIds((prev) => prev.filter((id) => filtered.some((f) => f.id === id)));
    } else {
      setSelectedIds([]);
    }
  }, [filtered]);

  const selected = filtered.find((f) => f.id === selectedIds[0]) || null;
  const plugins = Array.from(new Set(files.map((f) => f.plugin).filter(Boolean))) as string[];
  const tiers = Array.from(new Set(files.map((f) => (f.tier || '').toLowerCase()).filter(Boolean))) as string[];

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const clearSelection = () => setSelectedIds([]);

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Files</h1>
          <p className="text-sm text-ink-secondary">Browse Archie storage with filters, sort, and preview.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-ink-secondary shadow-sm hover:bg-surface-elevated"
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-3 shadow-sm">
        <div className="flex flex-1 items-center gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name or tag"
            className="w-full max-w-xs rounded-vault border border-border bg-surface px-3 py-2 text-sm text-white placeholder-slate-400 shadow-inner focus:border-archie-purple focus:outline-none focus:ring-1 focus:ring-archie-orange"
          />
        </div>
        <Select
            label="Plugin"
            value={pluginFilter}
            onChange={setPluginFilter}
            options={[{ value: '', label: 'All' }, ...plugins.map((p) => ({ value: p, label: p }))]}
          />
          <Select
            label="Tier"
            value={tierFilter}
            onChange={setTierFilter}
            options={[
              { value: '', label: 'All' },
              { value: 'hot', label: 'Hot' },
              { value: 'warm', label: 'Warm' },
              { value: 'cold', label: 'Cold' },
              { value: 'vault', label: 'Vault' },
              ...tiers
                .filter((t) => !['hot', 'warm', 'cold', 'vault'].includes(t))
                .map((t) => ({ value: t, label: t }))
            ]}
          />
          <Select
            label="Sort"
            value={`${sortKey}-${sortDir}`}
            onChange={(val) => {
              const [key, dir] = val.split('-') as [SortKey, SortDir];
              setSortKey(key);
              setSortDir(dir);
            }}
            options={[
              { value: 'name-asc', label: 'Name A→Z' },
              { value: 'name-desc', label: 'Name Z→A' },
              { value: 'size-asc', label: 'Size ↑' },
              { value: 'size-desc', label: 'Size ↓' },
              { value: 'updated-desc', label: 'Newest' },
              { value: 'updated-asc', label: 'Oldest' }
            ]}
          />
          <div className="ml-auto flex items-center gap-1">
            <button
              onClick={() => setView('list')}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${
                view === 'list' ? 'bg-archie-purple/20 text-archie-purple border border-archie-purple/30' : 'bg-surface text-ink-secondary border border-border hover:bg-surface-elevated'
              }`}
            >
              List
            </button>
            <button
              onClick={() => setView('grid')}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${
                view === 'grid' ? 'bg-archie-purple/20 text-archie-purple border border-archie-purple/30' : 'bg-surface text-ink-secondary border border-border hover:bg-surface-elevated'
              }`}
            >
              Grid
            </button>
          </div>
        </div>

      {state === 'loading' && (
        <div className="rounded-lg border border-border bg-surface p-4 text-sm text-ink-secondary shadow-sm">
          Loading files…
        </div>
      )}

      {state === 'error' && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400 shadow-sm">
          {error || 'Failed to load files'}
        </div>
      )}

      {state === 'idle' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-3">
            {selectedIds.length > 1 && (
              <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-2 text-sm text-ink-secondary">
                <div>{selectedIds.length} items selected</div>
                <button
                  onClick={clearSelection}
                  className="text-xs font-semibold text-archie-purple hover:text-archie-purple"
                >
                  Clear selection
                </button>
              </div>
            )}
            {view === 'list' ? (
              <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
                <table className="min-w-full divide-y divide-slate-700 text-sm">
                  <thead className="bg-surface">
                    <tr>
                      <Th>Name</Th>
                      <Th>Plugin</Th>
                      <Th>Tier</Th>
                      <Th>Size</Th>
                      <Th>Updated</Th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/50">
                    {filtered.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-ink-secondary">
                          No files match these filters.
                        </td>
                      </tr>
                    )}
                    {visible.map((file) => (
                    <tr
                      key={file.id}
                      onClick={() => toggleSelect(file.id)}
                      className={`cursor-pointer transition hover:bg-surface-elevated ${
                        selectedIds.includes(file.id) ? 'bg-archie-purple/20' : ''
                      }`}
                    >
                        <Td className="flex items-center gap-2 font-medium text-white">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(file.id)}
                            onChange={() => toggleSelect(file.id)}
                            className="h-4 w-4 rounded border-border bg-surface-elevated text-archie-purple focus:ring-archie-orange"
                            onClick={(e) => e.stopPropagation()}
                          />
                          {file.filename || 'Untitled'}
                        </Td>
                        <Td>{file.plugin || '—'}</Td>
                        <Td className="uppercase text-xs tracking-wide text-ink-secondary">{file.tier || '—'}</Td>
                        <Td>{formatSize(file.size_bytes)}</Td>
                        <Td>{formatDate(file.updated_at || file.created_at)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filtered.length > visible.length && (
                  <div className="border-t border-border bg-surface px-4 py-3 text-center">
                    <button
                      onClick={() => setPage((p) => p + 1)}
                      className="rounded-vault border border-border bg-surface-elevated px-3 py-2 text-sm font-medium text-ink-secondary shadow-sm hover:bg-surface-elevated"
                    >
                      Load more
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filtered.length === 0 && (
                  <div className="col-span-full rounded-lg border border-border bg-surface p-6 text-center text-ink-secondary shadow-sm">
                    No files match these filters.
                  </div>
                )}
                {visible.map((file) => (
                  <button
                    key={file.id}
                    onClick={() => toggleSelect(file.id)}
                    className={`flex flex-col items-start gap-2 rounded-lg border px-4 py-3 text-left shadow-sm transition hover:border-archie-purple/30 hover:bg-surface-elevated ${
                      selectedIds.includes(file.id) ? 'border-archie-purple/50 bg-archie-purple/20' : 'border-border bg-surface'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-white truncate">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(file.id)}
                          onChange={() => toggleSelect(file.id)}
                          className="h-4 w-4 rounded border-border bg-surface-elevated text-archie-purple focus:ring-archie-orange"
                          onClick={(e) => e.stopPropagation()}
                        />
                        {file.filename || 'Untitled'}
                      </div>
                      <span className="text-xs uppercase tracking-wide text-ink-secondary">{file.tier || '—'}</span>
                    </div>
                    <div className="text-sm text-ink-secondary">{file.plugin || 'General'}</div>
                    <div className="flex items-center gap-3 text-xs text-ink-muted">
                      <span>{formatSize(file.size_bytes)}</span>
                      <span>•</span>
                      <span>{formatDate(file.updated_at || file.created_at)}</span>
                    </div>
                  </button>
                ))}
                {filtered.length > visible.length && (
                  <div className="col-span-full text-center">
                    <button
                      onClick={() => setPage((p) => p + 1)}
                      className="rounded-vault border border-border bg-surface-elevated px-3 py-2 text-sm font-medium text-ink-secondary shadow-sm hover:bg-surface-elevated"
                    >
                      Load more
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-1">
            <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-white">Preview</h3>
              {!selected && (
                <p className="mt-3 text-sm text-ink-secondary">Select a file to see details.</p>
              )}
              {selected && (
                <div className="mt-3 space-y-2 text-sm text-ink-secondary">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-ink-muted">Name</div>
                    <div className="font-semibold text-white">{selected.filename || 'Untitled'}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <PreviewField label="Plugin" value={selected.plugin || '—'} />
                    <PreviewField label="Tier" value={selected.tier || '—'} />
                    <PreviewField label="Size" value={formatSize(selected.size_bytes)} />
                    <PreviewField label="Updated" value={formatDate(selected.updated_at || selected.created_at)} />
                  </div>
                  {selected.tags && selected.tags.length > 0 && (
                    <div>
                      <div className="text-xs uppercase tracking-wide text-ink-muted">Tags</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {selected.tags.map((tag) => (
                          <span key={tag} className="rounded-full bg-surface-elevated px-2 py-1 text-xs text-ink-secondary">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="pt-2 text-xs text-ink-muted">Preview actions coming soon.</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-ink-secondary">{children}</th>;
}

function Td({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-4 py-3 text-ink-secondary ${className}`}>{children}</td>;
}

function Select({
  label,
  value,
  onChange,
  options
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink-secondary">
      <span className="text-xs uppercase tracking-wide text-ink-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-vault border border-border bg-surface px-2 py-1 text-sm text-ink-secondary shadow-inner focus:border-archie-purple focus:outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function PreviewField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-ink-muted">{label}</div>
      <div className="text-sm text-ink-secondary">{value || '—'}</div>
    </div>
  );
}

function formatSize(bytes?: number) {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

function formatDate(input?: string) {
  if (!input) return '—';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}
