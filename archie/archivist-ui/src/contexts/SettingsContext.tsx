import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import {
  AppearanceSettings,
  fetchAppearanceSettings,
  updateAppearanceSettings,
} from '../lib/api';

// ============================================
// Types
// ============================================

type ThemeMode = 'dark' | 'light' | 'system';
type Density = 'cozy' | 'comfortable' | 'compact';

interface SettingsContextValue {
  // Appearance
  themeMode: ThemeMode;
  resolvedTheme: 'dark' | 'light';
  accentColor: string;
  density: Density;
  reduceMotion: boolean;
  highContrast: boolean;

  // Actions
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setAccentColor: (color: string) => Promise<void>;
  setDensity: (density: Density) => Promise<void>;
  setReduceMotion: (enabled: boolean) => Promise<void>;
  setHighContrast: (enabled: boolean) => Promise<void>;

  // State
  isLoading: boolean;
  isSaving: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

const THEME_STORAGE_KEY = 'archie-theme';

function readThemeFromStorage(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored;
    }
  } catch { /* localStorage unavailable */ }
  return 'light';
}

const defaultSettings: AppearanceSettings = {
  theme_mode: readThemeFromStorage(),
  accent_color: 'purple',
  density: 'comfortable',
  reduce_motion: false,
  high_contrast: false,
};

// ============================================
// Context
// ============================================

const SettingsContext = createContext<SettingsContextValue | null>(null);

// ============================================
// Provider
// ============================================

interface SettingsProviderProps {
  children: ReactNode;
}

export function SettingsProvider({ children }: SettingsProviderProps) {
  const [settings, setSettings] = useState<AppearanceSettings>(defaultSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [systemTheme, setSystemTheme] = useState<'dark' | 'light'>('dark');

  // Listen for system theme changes
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemTheme(mediaQuery.matches ? 'dark' : 'light');

    const handler = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };

    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  // Load settings from backend
  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchAppearanceSettings();
      setSettings(result);
    } catch (err) {
      console.error('Failed to load appearance settings:', err);
      // Use defaults on error
      setError(err instanceof Error ? err : new Error('Failed to load settings'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Resolve the actual theme based on mode
  const resolvedTheme = settings.theme_mode === 'system' ? systemTheme : settings.theme_mode;

  // Apply theme to document
  useEffect(() => {
    const root = document.documentElement;

    // Theme
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }

    // Persist mode for inline-script bootstrap on next load and for
    // pre-auth surfaces (login) that don't fetch backend settings.
    try {
      localStorage.setItem(THEME_STORAGE_KEY, settings.theme_mode);
    } catch { /* localStorage unavailable */ }

    // Accent color as CSS variable
    root.style.setProperty('--accent-color', settings.accent_color);

    // Density classes
    root.classList.remove('density-cozy', 'density-comfortable', 'density-compact');
    root.classList.add(`density-${settings.density}`);

    // Reduce motion
    if (settings.reduce_motion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }

    // High contrast
    if (settings.high_contrast) {
      root.classList.add('high-contrast');
    } else {
      root.classList.remove('high-contrast');
    }
  }, [resolvedTheme, settings]);

  // Update helpers
  const updateSetting = useCallback(
    async <K extends keyof AppearanceSettings>(
      key: K,
      value: AppearanceSettings[K]
    ): Promise<void> => {
      setIsSaving(true);
      setError(null);

      // Optimistic update
      const previous = settings;
      setSettings((prev) => ({ ...prev, [key]: value }));

      try {
        const result = await updateAppearanceSettings({ [key]: value });
        setSettings(result);
      } catch (err) {
        // Revert on error
        setSettings(previous);
        const error = err instanceof Error ? err : new Error('Failed to save settings');
        setError(error);
        throw error;
      } finally {
        setIsSaving(false);
      }
    },
    [settings]
  );

  const setThemeMode = useCallback(
    (mode: ThemeMode) => updateSetting('theme_mode', mode),
    [updateSetting]
  );

  const setAccentColor = useCallback(
    (color: string) => updateSetting('accent_color', color),
    [updateSetting]
  );

  const setDensity = useCallback(
    (density: Density) => updateSetting('density', density),
    [updateSetting]
  );

  const setReduceMotion = useCallback(
    (enabled: boolean) => updateSetting('reduce_motion', enabled),
    [updateSetting]
  );

  const setHighContrast = useCallback(
    (enabled: boolean) => updateSetting('high_contrast', enabled),
    [updateSetting]
  );

  const value: SettingsContextValue = {
    themeMode: settings.theme_mode,
    resolvedTheme,
    accentColor: settings.accent_color,
    density: settings.density,
    reduceMotion: settings.reduce_motion,
    highContrast: settings.high_contrast,
    setThemeMode,
    setAccentColor,
    setDensity,
    setReduceMotion,
    setHighContrast,
    isLoading,
    isSaving,
    error,
    refresh,
  };

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

// ============================================
// Hook
// ============================================

export function useSettingsContext() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettingsContext must be used within a SettingsProvider');
  }
  return context;
}

// Export convenience hook for just appearance
export function useTheme() {
  const { themeMode, resolvedTheme, setThemeMode, isLoading, isSaving } = useSettingsContext();
  return { themeMode, resolvedTheme, setThemeMode, isLoading, isSaving };
}

export function useAppearance() {
  const {
    themeMode,
    resolvedTheme,
    accentColor,
    density,
    reduceMotion,
    highContrast,
    setThemeMode,
    setAccentColor,
    setDensity,
    setReduceMotion,
    setHighContrast,
    isLoading,
    isSaving,
  } = useSettingsContext();

  return {
    themeMode,
    resolvedTheme,
    accentColor,
    density,
    reduceMotion,
    highContrast,
    setThemeMode,
    setAccentColor,
    setDensity,
    setReduceMotion,
    setHighContrast,
    isLoading,
    isSaving,
  };
}
