import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArchieMemory, fetchMemories } from '../lib/api';

type LoadState = 'idle' | 'loading' | 'error';

export default function MemoriesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [memories, setMemories] = useState<ArchieMemory[]>([]);
  const [state, setState] = useState<LoadState>('idle');
  const [error, setError] = useState<string>('');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 30;

  // Handle URL selected param
  useEffect(() => {
    const selectedFromUrl = searchParams.get('selected');
    if (selectedFromUrl && memories.length > 0) {
      const memoryExists = memories.some(m => m.id === selectedFromUrl);
      if (memoryExists) {
        setSelectedId(selectedFromUrl);
        // Clear the URL param after selecting
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, memories, setSearchParams]);

  const load = async () => {
    try {
      setState('loading');
      setError('');
      const data = await fetchMemories({ query, type: typeFilter || undefined, limit: 100 });
      const list = data.memories || [];
      setMemories(list);
      setState('idle');
    } catch (err: any) {
      setState('error');
      setError(err?.message || 'Failed to load memories');
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const types = useMemo(
    () => Array.from(new Set(memories.map((m) => m.entry_type).filter(Boolean))) as string[],
    [memories]
  );

  const visible = useMemo(() => memories.slice(0, page * PAGE_SIZE), [memories, page]);
  const grouped = useMemo(() => groupByDay(visible), [visible]);

  const selected = useMemo(() => memories.find((m) => m.id === selectedId) || null, [memories, selectedId]);

  const handleSearch = async () => {
    await load();
  };

  return (
    <div className="space-y-4 px-6 pt-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Memories</h1>
          <p className="text-sm text-slate-400">Search and browse saved memories.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSearch}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-700"
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 shadow-lg">
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Search memories…"
            className="w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 shadow-inner focus:border-purple-500 focus:outline-none sm:max-w-sm"
          />
          <Select
            label="Type"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[{ value: '', label: 'All types' }, ...types.map((t) => ({ value: t, label: t }))]}
          />
          <button
            onClick={handleSearch}
            className="rounded-md bg-purple-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-purple-500"
          >
            Search
          </button>
        </div>
      </div>

      {state === 'loading' && (
        <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-4 text-sm text-slate-400 shadow-sm">
          Loading memories…
        </div>
      )}

      {state === 'error' && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400 shadow-sm">
          {error || 'Failed to load memories'}
        </div>
      )}

      {state === 'idle' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            {grouped.length === 0 && (
              <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-6 text-center text-slate-400 shadow-sm">
                No memories found.
              </div>
            )}
            {grouped.map((group) => (
              <div key={group.label} className="rounded-lg border border-slate-700 bg-slate-800/50 shadow-sm">
                <div className="border-b border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {group.label}
                </div>
                <div className="divide-y divide-slate-700/50">
                  {group.items.map((memory) => (
                    <button
                      key={memory.id}
                      onClick={() => setSelectedId(memory.id)}
                      className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition hover:bg-slate-700/50 ${
                        selectedId === memory.id ? 'bg-purple-600/20' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-semibold text-white">
                          {memory.entry_type || 'memory'}
                        </div>
                        <div className="text-xs text-slate-400">{formatDate(memory.created_at || memory.updated_at)}</div>
                      </div>
                      <div className="text-sm text-slate-300 line-clamp-2">{memory.content || '—'}</div>
                      {memory.tags && memory.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {memory.tags.map((tag) => (
                            <span key={tag} className="rounded-full bg-slate-700 px-2 py-1 text-xs text-slate-300">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {memories.length > visible.length && (
              <div className="text-center">
                <button
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-md border border-slate-600 bg-slate-700 px-3 py-2 text-sm font-medium text-slate-300 shadow-sm hover:bg-slate-600"
                >
                  Load more
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-1">
            <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-white">Preview</h3>
              {!selected && <p className="mt-3 text-sm text-slate-400">Select a memory to see details.</p>}
              {selected && (
                <div className="mt-3 space-y-2 text-sm text-slate-300">
                  <PreviewField label="Type" value={selected.entry_type || '—'} />
                  <PreviewField label="Created" value={formatDate(selected.created_at)} />
                  <PreviewField label="Updated" value={formatDate(selected.updated_at)} />
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-slate-500">Content</div>
                    <div className="mt-1 whitespace-pre-wrap rounded-md border border-slate-700 bg-slate-800 px-2 py-2 text-slate-300">
                      {selected.content || '—'}
                    </div>
                  </div>
                  {selected.tags && selected.tags.length > 0 && (
                    <div>
                      <div className="text-[11px] uppercase tracking-wide text-slate-500">Tags</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {selected.tags.map((tag) => (
                          <span key={tag} className="rounded-full bg-purple-500/20 px-2 py-1 text-xs text-purple-300">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="pt-2 text-xs text-slate-500">Preview actions coming soon.</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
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
    <label className="flex items-center gap-2 text-sm text-slate-400">
      <span className="text-xs uppercase tracking-wide text-slate-500">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-sm text-slate-300 shadow-inner focus:border-purple-500 focus:outline-none"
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
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-sm text-slate-300">{value || '—'}</div>
    </div>
  );
}

function formatDate(input?: string) {
  if (!input) return '—';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

function groupByDay(items: ArchieMemory[]) {
  const groups: Record<string, ArchieMemory[]> = {};
  for (const item of items) {
    const key = item.created_at ? new Date(item.created_at).toDateString() : 'Unknown';
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  }
  return Object.entries(groups).map(([label, arr]) => ({
    label,
    items: arr
  }));
}
