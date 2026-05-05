import { LayoutGrid, List } from 'lucide-react';

interface ViewToggleProps {
  view: 'grid' | 'list';
  onChange: (view: 'grid' | 'list') => void;
}

export function ViewToggle({ view, onChange }: ViewToggleProps) {
  return (
    <div className="flex items-center bg-slate-800/50 rounded-lg p-1 border border-slate-700/50">
      <button
        onClick={() => onChange('grid')}
        className={`p-2 rounded-md transition-colors ${
          view === 'grid'
            ? 'bg-purple-600 text-white'
            : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
        }`}
        title="Grid view"
      >
        <LayoutGrid className="w-4 h-4" />
      </button>
      <button
        onClick={() => onChange('list')}
        className={`p-2 rounded-md transition-colors ${
          view === 'list'
            ? 'bg-purple-600 text-white'
            : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
        }`}
        title="List view"
      >
        <List className="w-4 h-4" />
      </button>
    </div>
  );
}
