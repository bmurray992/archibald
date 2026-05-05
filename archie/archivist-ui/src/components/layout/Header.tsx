import { UniversalSearchBar } from '../search';

export default function Header() {
  return (
    <header className="flex items-center justify-between h-14 border-b border-slate-800 bg-slate-900/85 backdrop-blur-sm px-5 sticky top-0 z-20">
      {/* Left side - can add breadcrumb or page title here */}
      <div className="flex items-center gap-3 min-w-[200px]">
        {/* Placeholder for future breadcrumbs or context */}
      </div>

      {/* Center - Universal Search */}
      <div className="flex-1 max-w-2xl mx-auto px-4">
        <UniversalSearchBar />
      </div>

      {/* Right side - Status and user actions */}
      <div className="flex items-center gap-3 min-w-[200px] justify-end">
        <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400 border border-emerald-500/20">
          Online
        </span>
      </div>
    </header>
  );
}
