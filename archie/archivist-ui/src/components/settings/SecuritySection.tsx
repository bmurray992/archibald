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
        <p className="text-sm text-slate-400 mt-1">
          Protect access to Archie and your archived data.
        </p>
      </div>

      {/* Password Management */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <h3 className="text-sm font-semibold text-slate-100 mb-4 flex items-center gap-2">
          <Lock className="w-4 h-4 text-purple-400" />
          Password
        </h3>

        <div className="space-y-4 max-w-md">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Current Password</label>
            <div className="relative">
              <input
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full bg-slate-800/60 border border-slate-700/70 rounded-md px-3 py-2 text-sm text-white focus:border-purple-500 focus:shadow-[0_0_0_1px_rgba(168,85,247,0.4)] focus:outline-none transition-all pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPasswords(!showPasswords)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">New Password</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full bg-slate-800/60 border border-slate-700/70 rounded-md px-3 py-2 text-sm text-white focus:border-purple-500 focus:shadow-[0_0_0_1px_rgba(168,85,247,0.4)] focus:outline-none transition-all"
            />
            {newPassword && (
              <div className="mt-2">
                <div className="flex gap-1 mb-1">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className={`h-1 flex-1 rounded-full transition-colors ${
                        i < passwordStrength ? strengthColors[passwordStrength - 1] : 'bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs text-slate-400">
                  Strength: {strengthLabels[passwordStrength - 1] || 'Too Weak'}
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Confirm New Password</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-slate-800/60 border border-slate-700/70 rounded-md px-3 py-2 text-sm text-white focus:border-purple-500 focus:shadow-[0_0_0_1px_rgba(168,85,247,0.4)] focus:outline-none transition-all"
            />
          </div>

          <ul className="text-xs text-slate-500 space-y-1">
            <li className={newPassword.length >= 8 ? 'text-emerald-400' : ''}>• At least 8 characters</li>
            <li className={/[A-Z]/.test(newPassword) ? 'text-emerald-400' : ''}>• One uppercase letter</li>
            <li className={/[0-9]/.test(newPassword) ? 'text-emerald-400' : ''}>• One number</li>
            <li className={/[^A-Za-z0-9]/.test(newPassword) ? 'text-emerald-400' : ''}>• One special character</li>
          </ul>

          <AnimatePresence>
            {passwordError && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-2 text-sm text-rose-400"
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
                className="flex items-center gap-2 text-sm text-emerald-400"
              >
                <CheckCircle className="w-4 h-4" />
                Password updated successfully
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            onClick={handleUpdatePassword}
            disabled={isUpdating || !currentPassword || !newPassword || !confirmPassword}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium transition-colors disabled:opacity-50"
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
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Fingerprint className="w-4 h-4 text-purple-400" />
            Passkeys & Biometric Login
          </h3>
          <span className="px-2 py-1 rounded-full text-xs bg-emerald-500/20 text-emerald-400">
            Enabled
          </span>
        </div>

        <p className="text-xs text-slate-400 mb-4">
          Passkeys let you sign in with Touch ID or your device passcode instead of a password.
        </p>

        <div className="space-y-2 mb-4">
          {passkeys.map((passkey) => (
            <div
              key={passkey.id}
              className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40"
            >
              <div className="flex items-center gap-3">
                <Key className="w-5 h-5 text-slate-400" />
                <div>
                  <span className="text-sm font-medium text-white block">{passkey.name}</span>
                  <span className="text-xs text-slate-500">
                    Created {passkey.createdAt} • Last used {passkey.lastUsed}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button className="text-xs text-slate-400 hover:text-white transition-colors">
                  Rename
                </button>
                <button className="text-xs text-rose-400 hover:text-rose-300 transition-colors">
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        <motion.button
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800/60 border border-slate-700/50 text-white text-sm font-medium hover:bg-slate-700/60 transition-colors"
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
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <h3 className="text-sm font-semibold text-slate-100 mb-4 flex items-center gap-2">
          <Shield className="w-4 h-4 text-purple-400" />
          Two-Factor Authentication
        </h3>

        <div className="flex items-center justify-between p-4 rounded-xl bg-slate-800/40">
          <div>
            <span className="text-sm font-medium text-white">Two-factor authentication</span>
            <p className="text-xs text-slate-400 mt-0.5">Add an extra layer of security</p>
          </div>
          <span className="px-2 py-1 rounded-full text-xs bg-slate-700 text-slate-400">
            Not configured
          </span>
        </div>

        <motion.button
          className="mt-4 flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800/60 border border-slate-700/50 text-white text-sm font-medium hover:bg-slate-700/60 transition-colors"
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
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Monitor className="w-4 h-4 text-purple-400" />
            Active Sessions
          </h3>
          <span className="text-xs text-slate-400">{sessions.length} active</span>
        </div>

        <div className="space-y-2 mb-4">
          {sessions.map((session) => (
            <div
              key={session.id}
              className={`flex items-center justify-between p-3 rounded-xl ${
                session.current ? 'bg-purple-500/10 border border-purple-500/30' : 'bg-slate-800/40'
              }`}
            >
              <div className="flex items-center gap-3">
                {session.device.includes('iPhone') ? (
                  <Smartphone className="w-5 h-5 text-slate-400" />
                ) : (
                  <Monitor className="w-5 h-5 text-slate-400" />
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-white">{session.device}</span>
                    {session.current && (
                      <span className="px-1.5 py-0.5 rounded text-xs bg-purple-500/20 text-purple-400">
                        Current
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-500">
                    {session.browser} • {session.location}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 text-xs text-slate-400">
                  <Globe className="w-3 h-3" />
                  {session.lastActive}
                </div>
                {!session.current && (
                  <button className="text-xs text-rose-400 hover:text-rose-300 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <motion.button
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800/60 border border-slate-700/50 text-slate-300 text-sm font-medium hover:bg-rose-500/10 hover:text-rose-400 hover:border-rose-500/30 transition-colors"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          Sign out of all other sessions
        </motion.button>
      </motion.div>
    </div>
  );
}
