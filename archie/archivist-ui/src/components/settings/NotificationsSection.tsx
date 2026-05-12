import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Bell, Mail, Monitor, AlertTriangle, CheckCircle, HardDrive, Shield, Calendar, Clock, Loader2 } from 'lucide-react';
import { useNotificationSettings } from '../../hooks/useSettings';

interface NotificationToggle {
  id: string;
  key: 'backup_failures' | 'backup_success' | 'low_storage' | 'security_alerts';
  label: string;
  description: string;
  icon: React.ElementType;
}

const notificationTypes: NotificationToggle[] = [
  { id: 'backup_failure', key: 'backup_failures', label: 'Backup failures', description: 'Get notified when a backup fails', icon: AlertTriangle },
  { id: 'backup_success', key: 'backup_success', label: 'Backup successes', description: 'Confirmation when backups complete', icon: CheckCircle },
  { id: 'low_storage', key: 'low_storage', label: 'Low disk space', description: 'Warning when storage is running low', icon: HardDrive },
  { id: 'security_alert', key: 'security_alerts', label: 'Security alerts', description: 'New device logins and suspicious activity', icon: Shield },
];

export function NotificationsSection() {
  const { data, isLoading, error, save, isSaving, refresh } = useNotificationSettings();

  // Local state
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [inAppEnabled, setInAppEnabled] = useState(true);
  const [backupFailures, setBackupFailures] = useState(true);
  const [backupSuccess, setBackupSuccess] = useState(false);
  const [lowStorage, setLowStorage] = useState(true);
  const [securityAlerts, setSecurityAlerts] = useState(true);
  const [digestFrequency, setDigestFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'never'>('weekly');
  const [digestTime, setDigestTime] = useState('09:00');

  // Sync with loaded data
  useEffect(() => {
    if (data) {
      setEmailEnabled(data.email_enabled);
      setInAppEnabled(data.in_app_enabled);
      setBackupFailures(data.backup_failures);
      setBackupSuccess(data.backup_success);
      setLowStorage(data.low_storage);
      setSecurityAlerts(data.security_alerts);
      setDigestFrequency(data.digest_frequency);
      setDigestTime(data.digest_time);
    }
  }, [data]);

  const getNotificationValue = (key: string): boolean => {
    switch (key) {
      case 'backup_failures': return backupFailures;
      case 'backup_success': return backupSuccess;
      case 'low_storage': return lowStorage;
      case 'security_alerts': return securityAlerts;
      default: return false;
    }
  };

  const handleToggle = async (key: string, value: boolean) => {
    // Optimistic update
    switch (key) {
      case 'backup_failures': setBackupFailures(value); break;
      case 'backup_success': setBackupSuccess(value); break;
      case 'low_storage': setLowStorage(value); break;
      case 'security_alerts': setSecurityAlerts(value); break;
      case 'email_enabled': setEmailEnabled(value); break;
      case 'in_app_enabled': setInAppEnabled(value); break;
    }

    try {
      await save({ [key]: value });
    } catch (err) {
      console.error('Failed to update notification setting:', err);
      // Revert on error
      refresh();
    }
  };

  const handleDigestChange = async (frequency: 'daily' | 'weekly' | 'monthly' | 'never') => {
    setDigestFrequency(frequency);
    try {
      await save({ digest_frequency: frequency });
    } catch (err) {
      console.error('Failed to update digest frequency:', err);
      refresh();
    }
  };

  const handleTimeChange = async (time: string) => {
    setDigestTime(time);
    try {
      await save({ digest_time: time });
    } catch (err) {
      console.error('Failed to update digest time:', err);
      refresh();
    }
  };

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
        <p className="text-red-400 mb-4">Failed to load notification settings</p>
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
          <h1 className="text-2xl font-bold text-white">Notifications</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Configure alerts for backups, storage, and system health.
          </p>
        </div>
        {isSaving && (
          <div className="flex items-center gap-2 text-sm text-archie-purple">
            <Loader2 className="w-4 h-4 animate-spin" />
            Saving...
          </div>
        )}
      </div>

      {/* Global Channels */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Bell className="w-4 h-4 text-archie-purple" />
          Notification Channels
        </h3>

        <div className="space-y-3">
          <div className="flex items-center justify-between p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-3">
              <Mail className="w-5 h-5 text-ink-secondary" />
              <div>
                <span className="text-sm font-medium text-white">Email notifications</span>
                <p className="text-xs text-ink-muted mt-0.5">Receive alerts via email</p>
              </div>
            </div>
            <button
              onClick={() => handleToggle('email_enabled', !emailEnabled)}
              disabled={isSaving}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                emailEnabled ? 'bg-archie-purple' : 'bg-surface-elevated'
              } ${isSaving ? 'opacity-50' : ''}`}
            >
              <motion.div
                className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white"
                animate={{ x: emailEnabled ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-3">
              <Monitor className="w-5 h-5 text-ink-secondary" />
              <div>
                <span className="text-sm font-medium text-white">In-app notifications</span>
                <p className="text-xs text-ink-muted mt-0.5">Show alerts within Archie</p>
              </div>
            </div>
            <button
              onClick={() => handleToggle('in_app_enabled', !inAppEnabled)}
              disabled={isSaving}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                inAppEnabled ? 'bg-archie-purple' : 'bg-surface-elevated'
              } ${isSaving ? 'opacity-50' : ''}`}
            >
              <motion.div
                className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white"
                animate={{ x: inAppEnabled ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            </button>
          </div>
        </div>
      </motion.div>

      {/* System Notifications */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-archie-purple" />
          Alert Types
        </h3>

        <div className="space-y-2">
          {notificationTypes.map((notification) => {
            const Icon = notification.icon;
            const isEnabled = getNotificationValue(notification.key);
            return (
              <div
                key={notification.id}
                className="flex items-center justify-between p-4 rounded-vault bg-surface"
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-5 h-5 text-ink-secondary" />
                  <div>
                    <span className="text-sm font-medium text-white">{notification.label}</span>
                    <p className="text-xs text-ink-muted mt-0.5">{notification.description}</p>
                  </div>
                </div>
                <button
                  onClick={() => handleToggle(notification.key, !isEnabled)}
                  disabled={isSaving}
                  className={`relative w-11 h-6 rounded-full transition-colors ${
                    isEnabled ? 'bg-archie-purple' : 'bg-surface-elevated'
                  } ${isSaving ? 'opacity-50' : ''}`}
                >
                  <motion.div
                    className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white"
                    animate={{ x: isEnabled ? 20 : 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* Digest & Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-archie-purple" />
          Digest & Summary
        </h3>

        <div className="space-y-4">
          <div className="p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-3 mb-3">
              <Calendar className="w-5 h-5 text-ink-secondary" />
              <span className="text-sm font-medium text-white">Summary frequency</span>
            </div>
            <div className="flex gap-2">
              {(['daily', 'weekly', 'monthly', 'never'] as const).map((freq) => (
                <button
                  key={freq}
                  onClick={() => handleDigestChange(freq)}
                  disabled={isSaving}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all capitalize ${
                    digestFrequency === freq
                      ? 'bg-archie-purple/20 text-white'
                      : 'text-ink-secondary hover:text-ink bg-surface'
                  } ${isSaving ? 'opacity-50' : ''}`}
                >
                  {freq}
                </button>
              ))}
            </div>
          </div>

          {digestFrequency !== 'never' && (
            <div className="p-4 rounded-vault bg-surface">
              <div className="flex items-center gap-3 mb-3">
                <Clock className="w-5 h-5 text-ink-secondary" />
                <span className="text-sm font-medium text-white">Delivery time</span>
              </div>
              <select
                value={digestTime}
                onChange={(e) => handleTimeChange(e.target.value)}
                disabled={isSaving}
                className={`w-full bg-surface border border-border rounded-vault px-3 py-2 text-sm text-white focus:border-archie-purple focus:outline-none ${
                  isSaving ? 'opacity-50' : ''
                }`}
              >
                <option value="06:00">6:00 AM</option>
                <option value="09:00">9:00 AM</option>
                <option value="12:00">12:00 PM</option>
                <option value="18:00">6:00 PM</option>
                <option value="21:00">9:00 PM</option>
              </select>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
