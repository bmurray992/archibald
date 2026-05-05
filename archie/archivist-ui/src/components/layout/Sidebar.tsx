type Section = 'dashboard' | 'files' | 'memories' | 'system';

interface Props {
  section: Section;
  onSectionChange: (s: Section) => void;
}

const NAV_ITEMS: { id: Section; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '📊' },
  { id: 'files', label: 'Files', icon: '📁' },
  { id: 'memories', label: 'Memories', icon: '🧠' },
  { id: 'system', label: 'System', icon: '⚙️' }
];

export default function Sidebar({ section, onSectionChange }: Props) {
  return (
    <aside className="flex w-60 flex-col border-r border-slate-200 bg-white/90 backdrop-blur">
      <div className="px-4 py-4">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Navigate</div>
        <nav className="mt-2 space-y-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => onSectionChange(item.id)}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                section === item.id
                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-100'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </aside>
  );
}
