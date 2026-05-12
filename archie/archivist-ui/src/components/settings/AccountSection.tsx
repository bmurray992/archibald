import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { User, Mail, Building, Calendar, Clock, CheckCircle, Save, RotateCcw, Globe, Loader2 } from 'lucide-react';
import { useAccountSettings } from '../../hooks/useSettings';

const timezones = [
  { value: 'UTC', label: 'UTC' },
  { value: 'America/New_York', label: 'Eastern Time (ET)' },
  { value: 'America/Chicago', label: 'Central Time (CT)' },
  { value: 'America/Denver', label: 'Mountain Time (MT)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  { value: 'Europe/London', label: 'London (GMT)' },
  { value: 'Europe/Paris', label: 'Central European (CET)' },
  { value: 'Asia/Tokyo', label: 'Japan (JST)' },
];

const languages = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'ja', label: 'Japanese' },
];

export function AccountSection() {
  const { data, isLoading, error, save, isSaving, refresh } = useAccountSettings();

  // Local form state
  const [displayName, setDisplayName] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [language, setLanguage] = useState('en');
  const [originalValues, setOriginalValues] = useState({ displayName: '', timezone: 'UTC', language: 'en' });

  // Sync local state with loaded data
  useEffect(() => {
    if (data) {
      const name = data.display_name || '';
      const tz = data.timezone || 'UTC';
      const lang = data.language || 'en';
      setDisplayName(name);
      setTimezone(tz);
      setLanguage(lang);
      setOriginalValues({ displayName: name, timezone: tz, language: lang });
    }
  }, [data]);

  const hasChanges =
    displayName !== originalValues.displayName ||
    timezone !== originalValues.timezone ||
    language !== originalValues.language;

  const handleSave = async () => {
    try {
      await save({
        display_name: displayName || null,
        timezone,
        language,
      });
      setOriginalValues({ displayName, timezone, language });
    } catch (err) {
      console.error('Failed to save account settings:', err);
    }
  };

  const handleRevert = () => {
    setDisplayName(originalValues.displayName);
    setTimezone(originalValues.timezone);
    setLanguage(originalValues.language);
  };

  // Get initials from display name
  const avatarInitials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'U';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-archie-purple animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-400 mb-4">Failed to load account settings</p>
        <button
          onClick={refresh}
          className="px-4 py-2 rounded-lg bg-surface text-white hover:bg-surface-elevated transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Account</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Manage your profile and basic account details.
          </p>
        </div>
        {isSaving && (
          <div className="flex items-center gap-2 text-sm text-archie-purple">
            <Loader2 className="w-4 h-4 animate-spin" />
            Saving...
          </div>
        )}
      </div>

      {/* Profile Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <User className="w-4 h-4 text-archie-purple" />
          Profile
        </h3>

        <div className="flex items-start gap-6">
          {/* Avatar */}
          <div className="flex flex-col items-center gap-2">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center text-2xl font-bold text-white">
              {avatarInitials}
            </div>
            <button className="text-xs text-archie-purple hover:text-archie-purple transition-colors">
              Change avatar
            </button>
          </div>

          {/* Fields */}
          <div className="flex-1 space-y-4">
            <div>
              <label className="block text-xs text-ink-secondary mb-1.5">Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Enter your name"
                className="w-full bg-surface border border-border rounded-vault px-3 py-2 text-sm text-white placeholder:text-ink-muted focus:border-archie-purple focus:shadow-[0_0_0_1px_rgba(168,85,247,0.4)] focus:outline-none transition-all"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-ink-secondary mb-1.5">Timezone</label>
                <div className="relative">
                  <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted pointer-events-none" />
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full bg-surface border border-border rounded-vault pl-10 pr-3 py-2 text-sm text-white focus:border-archie-purple focus:shadow-[0_0_0_1px_rgba(168,85,247,0.4)] focus:outline-none transition-all appearance-none cursor-pointer"
                  >
                    {timezones.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1.5">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full bg-surface border border-border rounded-vault px-3 py-2 text-sm text-white focus:border-archie-purple focus:shadow-[0_0_0_1px_rgba(168,85,247,0.4)] focus:outline-none transition-all appearance-none cursor-pointer"
                >
                  {languages.map((lang) => (
                    <option key={lang.value} value={lang.value}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        {hasChanges && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="flex items-center gap-3 mt-6 pt-4 border-t border-border"
          >
            <motion.button
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-archie-purple hover:bg-archie-purple text-white text-sm font-medium transition-colors disabled:opacity-50"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Saving...' : 'Save changes'}
            </motion.button>
            <button
              onClick={handleRevert}
              disabled={isSaving}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-ink-secondary hover:text-ink text-sm font-medium transition-colors disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              Revert
            </button>
          </motion.div>
        )}
      </motion.div>

      {/* Account Status Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-archie-purple" />
          Account Status
        </h3>

        <div className="grid grid-cols-2 gap-4">
          <div className="p-4 rounded-vault bg-surface">
            <span className="text-xs text-ink-muted block mb-1">Status</span>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="text-sm font-medium text-archie-success-glow">Active</span>
            </div>
          </div>
          <div className="p-4 rounded-vault bg-surface">
            <span className="text-xs text-ink-muted block mb-1">Role</span>
            <span className="text-sm font-medium text-white">Owner</span>
          </div>
          <div className="p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-2 mb-1">
              <Calendar className="w-3 h-3 text-ink-muted" />
              <span className="text-xs text-ink-muted">Account Created</span>
            </div>
            <span className="text-sm font-medium text-white">January 15, 2024</span>
          </div>
          <div className="p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-2 mb-1">
              <Clock className="w-3 h-3 text-ink-muted" />
              <span className="text-xs text-ink-muted">Last Login</span>
            </div>
            <span className="text-sm font-medium text-white">Today</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
