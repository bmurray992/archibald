import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, FileText, BookOpen, Loader2 } from 'lucide-react';
import {
  universalSearch,
  formatFileSize,
  formatDate,
  type UniversalSearchResponse,
  type FileSearchResult,
  type MemorySearchResult,
} from '../../lib/universalSearch';

interface UniversalSearchBarProps {
  className?: string;
}

export function UniversalSearchBar({ className = '' }: UniversalSearchBarProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<UniversalSearchResponse | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Total result items for keyboard navigation
  const allResults: (FileSearchResult | MemorySearchResult)[] = [
    ...(results?.files || []),
    ...(results?.memories || []),
  ];

  // Debounced search
  const performSearch = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setResults(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const response = await universalSearch(searchQuery);
      setResults(response);
      setHighlightedIndex(-1);
    } catch (error) {
      console.error('Search error:', error);
      setResults({
        query: searchQuery,
        files: [],
        memories: [],
        hasMoreFiles: false,
        hasMoreMemories: false,
        error: 'Search failed',
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Handle query changes with debounce
  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (!query.trim()) {
      setResults(null);
      setIsOpen(false);
      return;
    }

    setIsOpen(true);
    debounceRef.current = setTimeout(() => {
      performSearch(query);
    }, 300);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query, performSearch]);

  // Click outside to close
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Navigate to result
  const navigateToResult = (result: FileSearchResult | MemorySearchResult) => {
    setIsOpen(false);
    setQuery('');
    if (result.type === 'file') {
      navigate(`/files?selected=${result.id}`);
    } else {
      navigate(`/memories?selected=${result.id}`);
    }
  };

  // Navigate to full search page
  const navigateToSearchPage = () => {
    setIsOpen(false);
    navigate(`/search?q=${encodeURIComponent(query)}`);
  };

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev < allResults.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0 && highlightedIndex < allResults.length) {
          navigateToResult(allResults[highlightedIndex]);
        } else if (query.trim()) {
          navigateToSearchPage();
        }
        break;
      case 'Escape':
        setIsOpen(false);
        inputRef.current?.blur();
        break;
    }
  };

  const clearQuery = () => {
    setQuery('');
    setResults(null);
    setIsOpen(false);
    inputRef.current?.focus();
  };

  const hasResults = results && (results.files.length > 0 || results.memories.length > 0);
  const showDropdown = isOpen && query.trim();

  return (
    <div className={`relative ${className}`}>
      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-secondary" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => query.trim() && setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search files and memories..."
          className="w-full pl-10 pr-10 py-2 bg-surface border border-border rounded-lg text-white placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-archie-orange focus:border-transparent transition-all"
        />
        {query && (
          <button
            onClick={clearQuery}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-secondary hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        {isLoading && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-secondary animate-spin" />
        )}
      </div>

      {/* Dropdown */}
      {showDropdown && (
        <div
          ref={dropdownRef}
          className="absolute top-full left-0 right-0 mt-2 bg-surface border border-border rounded-lg shadow-xl z-50 max-h-[400px] overflow-y-auto"
        >
          {isLoading && !results && (
            <div className="px-4 py-6 text-center text-ink-secondary">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
              Searching...
            </div>
          )}

          {results?.error && (
            <div className="px-4 py-3 text-red-400 text-sm">{results.error}</div>
          )}

          {results && !hasResults && !results.error && (
            <div className="px-4 py-6 text-center text-ink-secondary">
              No results found for "{query}"
            </div>
          )}

          {hasResults && (
            <>
              {/* Files Section */}
              {results.files.length > 0 && (
                <div>
                  <div className="px-3 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider bg-surface border-b border-border">
                    Files ({results.files.length}{results.hasMoreFiles ? '+' : ''})
                  </div>
                  {results.files.map((file, index) => (
                    <button
                      key={file.id}
                      onClick={() => navigateToResult(file)}
                      className={`w-full px-3 py-2.5 flex items-start gap-3 hover:bg-surface-elevated transition-colors text-left ${
                        highlightedIndex === index ? 'bg-surface-elevated' : ''
                      }`}
                    >
                      <FileText className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-white truncate">{file.name}</div>
                        <div className="text-xs text-ink-secondary flex items-center gap-2 mt-0.5">
                          {file.plugin && <span>{file.plugin}</span>}
                          {file.tier && <span className="text-ink-muted">/ {file.tier}</span>}
                          {file.sizeBytes && (
                            <span className="text-ink-muted">{formatFileSize(file.sizeBytes)}</span>
                          )}
                          {file.updatedAt && (
                            <span className="text-ink-muted">{formatDate(file.updatedAt)}</span>
                          )}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Memories Section */}
              {results.memories.length > 0 && (
                <div>
                  <div className="px-3 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider bg-surface border-b border-border">
                    Memories ({results.memories.length}{results.hasMoreMemories ? '+' : ''})
                  </div>
                  {results.memories.map((memory, index) => {
                    const actualIndex = results.files.length + index;
                    return (
                      <button
                        key={memory.id}
                        onClick={() => navigateToResult(memory)}
                        className={`w-full px-3 py-2.5 flex items-start gap-3 hover:bg-surface-elevated transition-colors text-left ${
                          highlightedIndex === actualIndex ? 'bg-surface-elevated' : ''
                        }`}
                      >
                        <BookOpen className="w-5 h-5 text-archie-purple flex-shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-white line-clamp-2">
                            {memory.snippet || memory.title || 'Memory'}
                          </div>
                          <div className="text-xs text-ink-secondary flex items-center gap-2 mt-0.5">
                            {memory.memoryType && <span>{memory.memoryType}</span>}
                            {memory.createdAt && (
                              <span className="text-ink-muted">{formatDate(memory.createdAt)}</span>
                            )}
                            {memory.tags && memory.tags.length > 0 && (
                              <span className="text-ink-muted">
                                {memory.tags.slice(0, 2).join(', ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* View all results */}
              <button
                onClick={navigateToSearchPage}
                className="w-full px-3 py-3 text-sm text-archie-purple hover:bg-surface-elevated transition-colors border-t border-border flex items-center justify-center gap-2"
              >
                <Search className="w-4 h-4" />
                View all results for "{query}"
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default UniversalSearchBar;
