import { motion } from 'framer-motion';
import { Palette, Sun, Moon, Monitor, Check, Sparkles, Layout, Accessibility, Loader2 } from 'lucide-react';
import { useAppearance } from '../../contexts/SettingsContext';

type Theme = 'dark' | 'light' | 'system';
type Density = 'cozy' | 'comfortable' | 'compact';

const accentColors = [
  { name: 'Purple', value: 'purple', class: 'bg-archie-purple' },
  { name: 'Blue', value: 'blue', class: 'bg-blue-500' },
  { name: 'Teal', value: 'teal', class: 'bg-teal-500' },
  { name: 'Emerald', value: 'emerald', class: 'bg-emerald-500' },
  { name: 'Amber', value: 'amber', class: 'bg-amber-500' },
  { name: 'Rose', value: 'rose', class: 'bg-rose-500' },
];

export function AppearanceSection() {
  const {
    themeMode: theme,
    accentColor,
    density,
    reduceMotion,
    highContrast,
    setThemeMode: setTheme,
    setAccentColor,
    setDensity,
    setReduceMotion,
    setHighContrast,
    isLoading,
    isSaving,
  } = useAppearance();

  const handleThemeChange = async (newTheme: Theme) => {
    try {
      await setTheme(newTheme);
    } catch (error) {
      console.error('Failed to update theme:', error);
    }
  };

  const handleAccentChange = async (color: string) => {
    try {
      await setAccentColor(color);
    } catch (error) {
      console.error('Failed to update accent color:', error);
    }
  };

  const handleDensityChange = async (newDensity: Density) => {
    try {
      await setDensity(newDensity);
    } catch (error) {
      console.error('Failed to update density:', error);
    }
  };

  const handleReduceMotionToggle = async () => {
    try {
      await setReduceMotion(!reduceMotion);
    } catch (error) {
      console.error('Failed to update reduce motion:', error);
    }
  };

  const handleHighContrastToggle = async () => {
    try {
      await setHighContrast(!highContrast);
    } catch (error) {
      console.error('Failed to update high contrast:', error);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-archie-purple animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Appearance</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Customize how Archie looks and feels.
          </p>
        </div>
        {isSaving && (
          <div className="flex items-center gap-2 text-sm text-archie-purple">
            <Loader2 className="w-4 h-4 animate-spin" />
            Saving...
          </div>
        )}
      </div>

      {/* Theme & Mode */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Sun className="w-4 h-4 text-archie-purple" />
          Theme
        </h3>

        <div className="grid grid-cols-3 gap-3">
          {[
            { id: 'light' as const, label: 'Light', icon: Sun },
            { id: 'dark' as const, label: 'Dark', icon: Moon },
            { id: 'system' as const, label: 'System', icon: Monitor },
          ].map((option) => {
            const Icon = option.icon;
            const isSelected = theme === option.id;
            return (
              <motion.button
                key={option.id}
                onClick={() => handleThemeChange(option.id)}
                disabled={isSaving}
                className={`relative p-4 rounded-vault border transition-all ${
                  isSelected
                    ? 'border-archie-purple bg-archie-purple/10'
                    : 'border-border bg-surface hover:border-border'
                } ${isSaving ? 'opacity-50 cursor-not-allowed' : ''}`}
                whileHover={{ scale: isSaving ? 1 : 1.02 }}
                whileTap={{ scale: isSaving ? 1 : 0.98 }}
              >
                {isSelected && (
                  <div className="absolute top-2 right-2">
                    <Check className="w-4 h-4 text-archie-purple" />
                  </div>
                )}
                <Icon className={`w-6 h-6 mx-auto mb-2 ${isSelected ? 'text-archie-purple' : 'text-ink-secondary'}`} />
                <span className={`text-sm font-medium ${isSelected ? 'text-ink' : 'text-ink-secondary'}`}>
                  {option.label}
                </span>
              </motion.button>
            );
          })}
        </div>

        <p className="text-xs text-ink-muted mt-3">
          {theme === 'system' && 'Archie will follow your system appearance settings.'}
          {theme === 'dark' && 'Dark mode is easier on the eyes in low-light environments.'}
          {theme === 'light' && 'Light mode for brighter environments.'}
        </p>
      </motion.div>

      {/* Accent Color */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Palette className="w-4 h-4 text-archie-purple" />
          Accent Color
        </h3>

        <div className="flex flex-wrap gap-3">
          {accentColors.map((color) => {
            const isSelected = accentColor === color.value;
            return (
              <motion.button
                key={color.value}
                onClick={() => handleAccentChange(color.value)}
                disabled={isSaving}
                className={`relative w-12 h-12 rounded-vault ${color.class} transition-all ${
                  isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-surface' : ''
                } ${isSaving ? 'opacity-50 cursor-not-allowed' : ''}`}
                whileHover={{ scale: isSaving ? 1 : 1.1 }}
                whileTap={{ scale: isSaving ? 1 : 0.95 }}
                title={color.name}
              >
                {isSelected && (
                  <Check className="w-5 h-5 text-white absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                )}
              </motion.button>
            );
          })}
        </div>

        <p className="text-xs text-ink-muted mt-3">
          Accent color affects highlights, focus rings, and active states.
        </p>
      </motion.div>

      {/* Density & Layout */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Layout className="w-4 h-4 text-archie-purple" />
          Interface Density
        </h3>

        <div className="flex gap-2 p-1 rounded-vault bg-surface">
          {[
            { id: 'cozy' as const, label: 'Cozy' },
            { id: 'comfortable' as const, label: 'Comfortable' },
            { id: 'compact' as const, label: 'Compact' },
          ].map((option) => {
            const isSelected = density === option.id;
            return (
              <button
                key={option.id}
                onClick={() => handleDensityChange(option.id)}
                disabled={isSaving}
                className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  isSelected
                    ? 'bg-archie-purple/20 text-white'
                    : 'text-ink-secondary hover:text-ink'
                } ${isSaving ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-ink-muted mt-3">
          {density === 'cozy' && 'More spacing for a relaxed feel.'}
          {density === 'comfortable' && 'Balanced spacing for everyday use.'}
          {density === 'compact' && 'Tighter spacing to fit more content.'}
        </p>
      </motion.div>

      {/* Motion & Accessibility */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Accessibility className="w-4 h-4 text-archie-purple" />
          Motion & Accessibility
        </h3>

        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-ink-secondary" />
              <div>
                <span className="text-sm font-medium text-white">Reduce motion</span>
                <p className="text-xs text-ink-muted mt-0.5">
                  Minimize animations and transitions
                </p>
              </div>
            </div>
            <button
              onClick={handleReduceMotionToggle}
              disabled={isSaving}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                reduceMotion ? 'bg-archie-purple' : 'bg-surface-elevated'
              } ${isSaving ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <motion.div
                className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white"
                animate={{ x: reduceMotion ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-3">
              <Accessibility className="w-5 h-5 text-ink-secondary" />
              <div>
                <span className="text-sm font-medium text-white">High contrast mode</span>
                <p className="text-xs text-ink-muted mt-0.5">
                  Increase contrast for better visibility
                </p>
              </div>
            </div>
            <button
              onClick={handleHighContrastToggle}
              disabled={isSaving}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                highContrast ? 'bg-archie-purple' : 'bg-surface-elevated'
              } ${isSaving ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <motion.div
                className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white"
                animate={{ x: highContrast ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
