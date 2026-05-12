import { Sun, Moon, Monitor } from 'lucide-react';
import { UniversalSearchBar } from '../search';
import { useTheme } from '../../contexts/SettingsContext';

const NEXT_MODE: Record<'light' | 'dark' | 'system', 'light' | 'dark' | 'system'> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
};

const ICON: Record<'light' | 'dark' | 'system', typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

const LABEL: Record<'light' | 'dark' | 'system', string> = {
  light: 'Light theme — click to switch to dark',
  dark: 'Dark theme — click to switch to system',
  system: 'System theme — click to switch to light',
};

function ThemeToggle() {
  const { themeMode, setThemeMode, isSaving } = useTheme();
  const Icon = ICON[themeMode];
  return (
    <button
      type="button"
      onClick={() => {
        if (!isSaving) void setThemeMode(NEXT_MODE[themeMode]);
      }}
      title={LABEL[themeMode]}
      aria-label={LABEL[themeMode]}
      className="p-2 rounded-vault text-ink-secondary hover:text-archie-orange hover:bg-soft transition-colors duration-300 ease-archie disabled:opacity-50"
      disabled={isSaving}
    >
      <Icon className="w-4 h-4" />
    </button>
  );
}

export default function Header() {
  return (
    <header className="flex items-center justify-between h-14 border-b border-border bg-bg/85 backdrop-blur-sm px-5 sticky top-0 z-20">
      {/* Left side - reserved for breadcrumb/page title */}
      <div className="flex items-center gap-3 min-w-[200px]" />

      {/* Center - Universal Search */}
      <div className="flex-1 max-w-2xl mx-auto px-4">
        <UniversalSearchBar />
      </div>

      {/* Right side - Status + theme toggle */}
      <div className="flex items-center gap-2 min-w-[200px] justify-end">
        <span className="rounded-full bg-archie-success-glow/10 px-3 py-1 text-xs font-medium text-archie-success-glow border border-archie-success-glow/20">
          Online
        </span>
        <ThemeToggle />
      </div>
    </header>
  );
}
