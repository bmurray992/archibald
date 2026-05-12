import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Lock,
  Key,
  Fingerprint,
  Shield,
  Monitor,
  Smartphone,
  Globe,
  Trash2,
  Plus,
  CheckCircle,
  AlertTriangle,
  Eye,
  EyeOff,
} from 'lucide-react';

interface Passkey {
  id: string;
  name: string;
  createdAt: string;
  lastUsed: string;
}

interface Session {
  id: string;
  device: string;
  browser: string;
  location: string;
  lastActive: string;
  current: boolean;
}

export function SecuritySection() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  const [passkeys] = useState<Passkey[]>([
    { id: '1', name: 'Mac mini – Touch ID', createdAt: 'Jan 15, 2024', lastUsed: 'Today' },
    { id: '2', name: 'MacBook Pro – Touch ID', createdAt: 'Feb 3, 2024', lastUsed: 'Yesterday' },
  ]);

  const [sessions] = useState<Session[]>([
    { id: '1', device: 'Mac mini', browser: 'Safari', location: 'San Francisco, CA', lastActive: 'Now', current: true },
    { id: '2', device: 'MacBook Pro', browser: 'Chrome', location: 'San Francisco, CA', lastActive: '2 hours ago', current: false },
    { id: '3', device: 'iPhone 15 Pro', browser: 'Safari', location: 'San Francisco, CA', lastActive: 'Yesterday', current: false },
  ]);

  // Password strength calculation
  const getPasswordStrength = (pwd: string) => {
    let strength = 0;
    if (pwd.length >= 8) strength++;
    if (pwd.length >= 12) strength++;
    if (/[A-Z]/.test(pwd)) strength++;
    if (/[0-9]/.test(pwd)) strength++;
    if (/[^A-Za-z0-9]/.test(pwd)) strength++;
    return strength;
  };

  const passwordStrength = getPasswordStrength(newPassword);
  const strengthLabels = ['Very Weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const strengthColors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500'];

  const handleUpdatePassword = async () => {
    setPasswordError(null);
    setPasswordSuccess(false);

    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters');
      return;
    }

    setIsUpdating(true);
    await new Promise((r) => setTimeout(r, 1500));
    setIsUpdating(false);
    setPasswordSuccess(true);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Security & Biometrics</h1>
        <p className="text-sm text-ink-secondary mt-1">
          Protect access to Archie and your archived data.
        </p>
      </div>

      {/* Password Management */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Lock className="w-4 h-4 text-archie-purple" />
          Password
        </h3>

        <div className="space-y-4 max-w-md">
          <div>
            <label className="block text-xs text-ink-secondary mb-1.5">Current Password</label>
            <div className="relative">
              <input
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full bg-surface border border-border rounded-vault px-3 py-2 text-sm text-white focus:border-archie-purple focus:shadow-[0_0_0_1px_rgba(168,85,247,0.4)] focus:outline-none transition-all pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPasswords(!showPasswords)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-secondary"
              >
                {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs text-ink-secondary mb-1.5">New Password</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full bg-surface border border-border rounded-vault px-3 py-2 text-sm text-white focus:border-archie-purple focus:shadow-[0_0_0_1px_rgba(168,85,247,0.4)] focus:outline-none transition-all"
            />
            {newPassword && (
              <div className="mt-2">
                <div className="flex gap-1 mb-1">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className={`h-1 flex-1 rounded-full transition-colors ${
                        i < passwordStrength ? strengthColors[passwordStrength - 1] : 'bg-surface-elevated'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs text-ink-secondary">
                  Strength: {strengthLabels[passwordStrength - 1] || 'Too Weak'}
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs text-ink-secondary mb-1.5">Confirm New Password</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-surface border border-border rounded-vault px-3 py-2 text-sm text-white focus:border-archie-purple focus:shadow-[0_0_0_1px_rgba(168,85,247,0.4)] focus:outline-none transition-all"
            />
          </div>

          <ul className="text-xs text-ink-muted space-y-1">
            <li className={newPassword.length >= 8 ? 'text-archie-success-glow' : ''}>• At least 8 characters</li>
            <li className={/[A-Z]/.test(newPassword) ? 'text-archie-success-glow' : ''}>• One uppercase letter</li>
            <li className={/[0-9]/.test(newPassword) ? 'text-archie-success-glow' : ''}>• One number</li>
            <li className={/[^A-Za-z0-9]/.test(newPassword) ? 'text-archie-success-glow' : ''}>• One special character</li>
          </ul>

          <AnimatePresence>
            {passwordError && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-2 text-sm text-archie-error-glow"
              >
                <AlertTriangle className="w-4 h-4" />
                {passwordError}
              </motion.div>
            )}
            {passwordSuccess && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-2 text-sm text-archie-success-glow"
              >
                <CheckCircle className="w-4 h-4" />
                Password updated successfully
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            onClick={handleUpdatePassword}
            disabled={isUpdating || !currentPassword || !newPassword || !confirmPassword}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-archie-purple hover:bg-archie-purple text-white text-sm font-medium transition-colors disabled:opacity-50"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <Lock className="w-4 h-4" />
            {isUpdating ? 'Updating...' : 'Update password'}
          </motion.button>
        </div>
      </motion.div>

      {/* Passkeys / Biometric Login */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Fingerprint className="w-4 h-4 text-archie-purple" />
            Passkeys & Biometric Login
          </h3>
          <span className="px-2 py-1 rounded-full text-xs bg-archie-success-glow/20 text-archie-success-glow">
            Enabled
          </span>
        </div>

        <p className="text-xs text-ink-secondary mb-4">
          Passkeys let you sign in with Touch ID or your device passcode instead of a password.
        </p>

        <div className="space-y-2 mb-4">
          {passkeys.map((passkey) => (
            <div
              key={passkey.id}
              className="flex items-center justify-between p-3 rounded-vault bg-surface"
            >
              <div className="flex items-center gap-3">
                <Key className="w-5 h-5 text-ink-secondary" />
                <div>
                  <span className="text-sm font-medium text-white block">{passkey.name}</span>
                  <span className="text-xs text-ink-muted">
                    Created {passkey.createdAt} • Last used {passkey.lastUsed}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button className="text-xs text-ink-secondary hover:text-ink transition-colors">
                  Rename
                </button>
                <button className="text-xs text-archie-error-glow hover:text-archie-error-glow transition-colors">
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        <motion.button
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-white text-sm font-medium hover:bg-surface-elevated transition-colors"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          <Plus className="w-4 h-4" />
          Add new passkey
        </motion.button>
      </motion.div>

      {/* Two-Factor Authentication */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Shield className="w-4 h-4 text-archie-purple" />
          Two-Factor Authentication
        </h3>

        <div className="flex items-center justify-between p-4 rounded-vault bg-surface">
          <div>
            <span className="text-sm font-medium text-white">Two-factor authentication</span>
            <p className="text-xs text-ink-secondary mt-0.5">Add an extra layer of security</p>
          </div>
          <span className="px-2 py-1 rounded-full text-xs bg-surface-elevated text-ink-secondary">
            Not configured
          </span>
        </div>

        <motion.button
          className="mt-4 flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-white text-sm font-medium hover:bg-surface-elevated transition-colors"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          Configure 2FA
        </motion.button>
      </motion.div>

      {/* Session Management */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Monitor className="w-4 h-4 text-archie-purple" />
            Active Sessions
          </h3>
          <span className="text-xs text-ink-secondary">{sessions.length} active</span>
        </div>

        <div className="space-y-2 mb-4">
          {sessions.map((session) => (
            <div
              key={session.id}
              className={`flex items-center justify-between p-3 rounded-vault ${
                session.current ? 'bg-archie-purple/10 border border-archie-purple/30' : 'bg-surface'
              }`}
            >
              <div className="flex items-center gap-3">
                {session.device.includes('iPhone') ? (
                  <Smartphone className="w-5 h-5 text-ink-secondary" />
                ) : (
                  <Monitor className="w-5 h-5 text-ink-secondary" />
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-white">{session.device}</span>
                    {session.current && (
                      <span className="px-1.5 py-0.5 rounded text-xs bg-archie-purple/20 text-archie-purple">
                        Current
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-ink-muted">
                    {session.browser} • {session.location}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 text-xs text-ink-secondary">
                  <Globe className="w-3 h-3" />
                  {session.lastActive}
                </div>
                {!session.current && (
                  <button className="text-xs text-archie-error-glow hover:text-archie-error-glow transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <motion.button
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-ink-secondary text-sm font-medium hover:bg-archie-error-glow/10 hover:text-archie-error-glow hover:border-archie-error-glow/30 transition-colors"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          Sign out of all other sessions
        </motion.button>
      </motion.div>
    </div>
  );
}
