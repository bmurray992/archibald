import { useState, useEffect, useCallback } from 'react';
import {
  AccountSettings,
  AppearanceSettings,
  NotificationSettings,
  PrivacySettings,
  AdvancedSettings,
  SecuritySettings,
  AllSettings,
  fetchAllSettings,
  fetchAccountSettings,
  updateAccountSettings,
  fetchAppearanceSettings,
  updateAppearanceSettings,
  fetchNotificationSettings,
  updateNotificationSettings,
  fetchPrivacySettings,
  updatePrivacySettings,
  fetchAdvancedSettings,
  updateAdvancedSettings,
  fetchSecuritySettings,
} from '../lib/api';

// ============================================
// Generic Settings Hook
// ============================================

type SettingsSection =
  | 'account'
  | 'appearance'
  | 'notifications'
  | 'privacy'
  | 'advanced'
  | 'security';

type SettingsTypeMap = {
  account: AccountSettings;
  appearance: AppearanceSettings;
  notifications: NotificationSettings;
  privacy: PrivacySettings;
  advanced: AdvancedSettings;
  security: SecuritySettings;
};

type UseSettingsResult<T> = {
  data: T | null;
  isLoading: boolean;
  error: Error | null;
  save: (updates: Partial<T>) => Promise<T>;
  refresh: () => Promise<void>;
  isSaving: boolean;
};

/**
 * Hook for managing a specific settings section
 */
export function useSettings<K extends SettingsSection>(
  section: K
): UseSettingsResult<SettingsTypeMap[K]> {
  const [data, setData] = useState<SettingsTypeMap[K] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchFn = useCallback(() => {
    switch (section) {
      case 'account':
        return fetchAccountSettings();
      case 'appearance':
        return fetchAppearanceSettings();
      case 'notifications':
        return fetchNotificationSettings();
      case 'privacy':
        return fetchPrivacySettings();
      case 'advanced':
        return fetchAdvancedSettings();
      case 'security':
        return fetchSecuritySettings();
      default:
        throw new Error(`Unknown settings section: ${section}`);
    }
  }, [section]);

  const updateFn = useCallback(
    (updates: Partial<SettingsTypeMap[K]>) => {
      switch (section) {
        case 'account':
          return updateAccountSettings(updates as Partial<AccountSettings>);
        case 'appearance':
          return updateAppearanceSettings(updates as Partial<AppearanceSettings>);
        case 'notifications':
          return updateNotificationSettings(updates as Partial<NotificationSettings>);
        case 'privacy':
          return updatePrivacySettings(updates as Partial<PrivacySettings>);
        case 'advanced':
          return updateAdvancedSettings(updates as Partial<AdvancedSettings>);
        case 'security':
          throw new Error('Security settings are read-only via this hook');
        default:
          throw new Error(`Unknown settings section: ${section}`);
      }
    },
    [section]
  );

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchFn();
      setData(result as SettingsTypeMap[K]);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to load settings'));
    } finally {
      setIsLoading(false);
    }
  }, [fetchFn]);

  const save = useCallback(
    async (updates: Partial<SettingsTypeMap[K]>): Promise<SettingsTypeMap[K]> => {
      setIsSaving(true);
      setError(null);
      try {
        const result = await updateFn(updates);
        setData(result as SettingsTypeMap[K]);
        return result as SettingsTypeMap[K];
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Failed to save settings');
        setError(error);
        throw error;
      } finally {
        setIsSaving(false);
      }
    },
    [updateFn]
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    data,
    isLoading,
    error,
    save,
    refresh,
    isSaving,
  };
}

// ============================================
// All Settings Hook
// ============================================

type UseAllSettingsResult = {
  data: AllSettings | null;
  isLoading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
};

/**
 * Hook for loading all settings at once
 */
export function useAllSettings(): UseAllSettingsResult {
  const [data, setData] = useState<AllSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchAllSettings();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to load settings'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    data,
    isLoading,
    error,
    refresh,
  };
}

// ============================================
// Specialized Hooks (convenience wrappers)
// ============================================

export function useAccountSettings() {
  return useSettings('account');
}

export function useAppearanceSettings() {
  return useSettings('appearance');
}

export function useNotificationSettings() {
  return useSettings('notifications');
}

export function usePrivacySettings() {
  return useSettings('privacy');
}

export function useAdvancedSettings() {
  return useSettings('advanced');
}

export function useSecuritySettings() {
  return useSettings('security');
}
