import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Search, FileText, BookOpen, Loader2, Filter, X } from 'lucide-react';
import {
  universalSearch,
  formatFileSize,
  formatDate,
  SEARCH_PAGE_LIMIT,
  type UniversalSearchResponse,
  type FileSearchResult,
  type MemorySearchResult,
} from '../lib/universalSearch';

type FilterType = 'all' | 'files' | 'memories';

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialQuery = searchParams.get('q') || '';

  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<FilterType>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<UniversalSearchResponse | null>(null);
  const [selectedResult, setSelectedResult] = useState<FileSearchResult | MemorySearchResult | null>(null);

  // Perform search
  const performSearch = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setResults(null);
      setSelectedResult(null);
      return;
    }

    setIsLoading(true);
    try {
      const response = await universalSearch(searchQuery, SEARCH_PAGE_LIMIT);
      setResults(response);
      setSelectedResult(null);
    } catch (error) {
      console.error('Search error:', error);
      setResults({
        query: searchQuery,
        files: [],
        memories: [],
        hasMoreFiles: false,
        hasMoreMemories: false,
        error: 'Search failed. Please try again.',
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Search on initial load and URL change
  useEffect(() => {
    const q = searchParams.get('q');
    if (q) {
      setQuery(q);
      performSearch(q);
    }
  }, [searchParams, performSearch]);

  // Handle search submit
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      setSearchParams({ q: query });
      performSearch(query);
    }
  };

  // Navigate to item page
  const navigateToItem = (result: FileSearchResult | MemorySearchResult) => {
    if (result.type === 'file') {
      navigate(`/files?selected=${result.id}`);
    } else {
      navigate(`/memories?selected=${result.id}`);
    }
  };

  // Get filtered results
  const getFilteredResults = () => {
    if (!results) return [];
    const items: (FileSearchResult | MemorySearchResult)[] = [];

    if (filter === 'all' || filter === 'files') {
      items.push(...results.files);
    }
    if (filter === 'all' || filter === 'memories') {
      items.push(...results.memories);
    }

    return items;
  };

  const filteredResults = getFilteredResults();
  const hasResults = results && (results.files.length > 0 || results.memories.length > 0);

  return (
    <div className="flex h-full">
      {/* Main search area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Search header */}
        <div className="p-6 border-b border-border">
          <form onSubmit={handleSearch} className="max-w-2xl">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-ink-secondary" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search files and memories..."
                className="w-full pl-12 pr-4 py-3 bg-surface border border-border rounded-lg text-white placeholder-slate-400 text-base focus:outline-none focus:ring-2 focus:ring-archie-orange focus:border-transparent"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setResults(null);
                    setSelectedResult(null);
                    setSearchParams({});
                  }}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-secondary hover:text-ink"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          </form>

          {/* Filter chips */}
          {results && (
            <div className="flex items-center gap-2 mt-4">
              <Filter className="w-4 h-4 text-ink-secondary" />
              <button
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  filter === 'all'
                    ? 'bg-archie-purple text-white'
                    : 'bg-surface text-ink-secondary hover:bg-surface-elevated'
                }`}
              >
                All ({results.files.length + results.memories.length})
              </button>
              <button
                onClick={() => setFilter('files')}
                className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  filter === 'files'
                    ? 'bg-blue-600 text-white'
                    : 'bg-surface text-ink-secondary hover:bg-surface-elevated'
                }`}
              >
                Files ({results.files.length}{results.hasMoreFiles ? '+' : ''})
              </button>
              <button
                onClick={() => setFilter('memories')}
                className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  filter === 'memories'
                    ? 'bg-archie-purple text-white'
                    : 'bg-surface text-ink-secondary hover:bg-surface-elevated'
                }`}
              >
                Memories ({results.memories.length}{results.hasMoreMemories ? '+' : ''})
              </button>
            </div>
          )}
        </div>

        {/* Results list */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Initial state */}
          {!query && !isLoading && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <Search className="w-16 h-16 text-ink-muted mb-4" />
              <h2 className="text-xl font-semibold text-white mb-2">Search Archie</h2>
              <p className="text-ink-secondary max-w-md">
                Search across all your files and memories. Use the search bar above or type in the header.
              </p>
            </div>
          )}

          {/* Loading state */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center h-64">
              <Loader2 className="w-8 h-8 text-archie-purple animate-spin mb-4" />
              <p className="text-ink-secondary">Searching...</p>
            </div>
          )}

          {/* Error state */}
          {results?.error && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 text-red-400">
              {results.error}
            </div>
          )}

          {/* No results */}
          {!isLoading && results && !hasResults && !results.error && (
            <div className="flex flex-col items-center justify-center h-64 text-center">
              <Search className="w-12 h-12 text-ink-muted mb-4" />
              <h3 className="text-lg font-semibold text-white mb-2">No results found</h3>
              <p className="text-ink-secondary">
                Try different keywords or check your spelling.
              </p>
            </div>
          )}

          {/* Results */}
          {!isLoading && hasResults && (
            <div className="space-y-2">
              {filteredResults.map((result) => (
                <button
                  key={`${result.type}-${result.id}`}
                  onClick={() => setSelectedResult(result)}
                  onDoubleClick={() => navigateToItem(result)}
                  className={`w-full text-left p-4 rounded-lg border transition-all ${
                    selectedResult?.id === result.id
                      ? 'bg-archie-purple/20 border-archie-purple/50'
                      : 'bg-surface border-border hover:bg-surface hover:border-border'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {result.type === 'file' ? (
                      <FileText className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                    ) : (
                      <BookOpen className="w-5 h-5 text-archie-purple flex-shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs px-2 py-0.5 rounded uppercase font-medium ${
                          result.type === 'file'
                            ? 'bg-blue-500/20 text-blue-400'
                            : 'bg-archie-purple/20 text-archie-purple'
                        }`}>
                          {result.type}
                        </span>
                        {result.type === 'file' && result.tier && (
                          <span className="text-xs text-ink-muted">{result.tier}</span>
                        )}
                        {result.type === 'memory' && result.memoryType && (
                          <span className="text-xs text-ink-muted">{result.memoryType}</span>
                        )}
                      </div>
                      <div className="text-white font-medium truncate">
                        {result.type === 'file' ? result.name : (result.snippet || result.title || 'Memory')}
                      </div>
                      <div className="text-sm text-ink-secondary flex items-center gap-2 mt-1">
                        {result.type === 'file' && (
                          <>
                            {result.plugin && <span>{result.plugin}</span>}
                            {result.sizeBytes && <span>{formatFileSize(result.sizeBytes)}</span>}
                            {result.updatedAt && <span>{formatDate(result.updatedAt)}</span>}
                          </>
                        )}
                        {result.type === 'memory' && (
                          <>
                            {result.createdAt && <span>{formatDate(result.createdAt)}</span>}
                            {result.tags && result.tags.length > 0 && (
                              <span>{result.tags.slice(0, 3).join(', ')}</span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              ))}

              {/* Load more indicators */}
              {(results?.hasMoreFiles || results?.hasMoreMemories) && (
                <div className="text-center py-4 text-ink-secondary text-sm">
                  {results.hasMoreFiles && filter !== 'memories' && (
                    <span>More files available. Refine your search for better results.</span>
                  )}
                  {results.hasMoreMemories && filter !== 'files' && (
                    <span>More memories available. Refine your search for better results.</span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Preview panel */}
      {selectedResult && (
        <div className="w-96 border-l border-border bg-surface flex flex-col">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h3 className="font-semibold text-white">Preview</h3>
            <button
              onClick={() => setSelectedResult(null)}
              className="text-ink-secondary hover:text-ink"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {selectedResult.type === 'file' ? (
              <FilePreview file={selectedResult} onNavigate={() => navigateToItem(selectedResult)} />
            ) : (
              <MemoryPreview memory={selectedResult} onNavigate={() => navigateToItem(selectedResult)} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// File preview component
function FilePreview({ file, onNavigate }: { file: FileSearchResult; onNavigate: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-lg bg-blue-500/20 flex items-center justify-center">
          <FileText className="w-6 h-6 text-blue-400" />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-white truncate">{file.name}</h4>
          <p className="text-sm text-ink-secondary">{file.plugin || 'General'}</p>
        </div>
      </div>

      <div className="space-y-2 text-sm">
        {file.tier && (
          <div className="flex justify-between">
            <span className="text-ink-secondary">Tier</span>
            <span className="text-white">{file.tier}</span>
          </div>
        )}
        {file.sizeBytes && (
          <div className="flex justify-between">
            <span className="text-ink-secondary">Size</span>
            <span className="text-white">{formatFileSize(file.sizeBytes)}</span>
          </div>
        )}
        {file.updatedAt && (
          <div className="flex justify-between">
            <span className="text-ink-secondary">Updated</span>
            <span className="text-white">{formatDate(file.updatedAt)}</span>
          </div>
        )}
        {file.tags && file.tags.length > 0 && (
          <div>
            <span className="text-ink-secondary block mb-1">Tags</span>
            <div className="flex flex-wrap gap-1">
              {file.tags.map((tag, i) => (
                <span key={i} className="px-2 py-0.5 bg-surface-elevated rounded text-xs text-ink-secondary">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <button
        onClick={onNavigate}
        className="w-full mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
      >
        Open in Files
      </button>
    </div>
  );
}

// Memory preview component
function MemoryPreview({ memory, onNavigate }: { memory: MemorySearchResult; onNavigate: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-lg bg-archie-purple/20 flex items-center justify-center">
          <BookOpen className="w-6 h-6 text-archie-purple" />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-white">{memory.memoryType || 'Memory'}</h4>
          <p className="text-sm text-ink-secondary">{formatDate(memory.createdAt)}</p>
        </div>
      </div>

      <div className="bg-surface rounded-lg p-3">
        <p className="text-ink-secondary text-sm whitespace-pre-wrap">{memory.snippet}</p>
      </div>

      {memory.tags && memory.tags.length > 0 && (
        <div>
          <span className="text-ink-secondary text-sm block mb-1">Tags</span>
          <div className="flex flex-wrap gap-1">
            {memory.tags.map((tag, i) => (
              <span key={i} className="px-2 py-0.5 bg-archie-purple/20 rounded text-xs text-archie-purple">
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {memory.source && (
        <div className="text-sm">
          <span className="text-ink-secondary">Source: </span>
          <span className="text-ink-secondary">{memory.source}</span>
        </div>
      )}

      <button
        onClick={onNavigate}
        className="w-full mt-4 px-4 py-2 bg-archie-purple hover:bg-purple-700 text-white rounded-lg font-medium transition-colors"
      >
        Open in Memories
      </button>
    </div>
  );
}
