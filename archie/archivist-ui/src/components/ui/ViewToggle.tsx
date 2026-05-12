import { LayoutGrid, List } from 'lucide-react';

interface ViewToggleProps {
  view: 'grid' | 'list';
  onChange: (view: 'grid' | 'list') => void;
}

export function ViewToggle({ view, onChange }: ViewToggleProps) {
  return (
    <div className="flex items-center bg-surface rounded-lg p-1 border border-border">
      <button
        onClick={() => onChange('grid')}
        className={`p-2 rounded-vault transition-colors ${
          view === 'grid'
            ? 'bg-archie-purple text-white'
            : 'text-ink-secondary hover:text-ink hover:bg-surface-elevated'
        }`}
        title="Grid view"
      >
        <LayoutGrid className="w-4 h-4" />
      </button>
      <button
        onClick={() => onChange('list')}
        className={`p-2 rounded-vault transition-colors ${
          view === 'list'
            ? 'bg-archie-purple text-white'
            : 'text-ink-secondary hover:text-ink hover:bg-surface-elevated'
        }`}
        title="List view"
      >
        <List className="w-4 h-4" />
      </button>
    </div>
  );
}
