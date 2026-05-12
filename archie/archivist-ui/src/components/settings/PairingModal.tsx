import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Copy,
  CheckCircle,
  Clock,
  Link2,
  Terminal,
  Loader2,
  QrCode,
} from 'lucide-react';
import type { PairingSession, DeviceInfo } from '../../lib/api';
import { checkPairingStatus } from '../../lib/api';

interface PairingModalProps {
  isOpen: boolean;
  onClose: () => void;
  pairingSession: PairingSession | null;
  onPairingComplete: (device: DeviceInfo) => void;
}

function formatTimeRemaining(expiresAt: string): string {
  const remaining = new Date(expiresAt).getTime() - Date.now();
  if (remaining <= 0) return 'Expired';
  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function PairingModal({
  isOpen,
  onClose,
  pairingSession,
  onPairingComplete,
}: PairingModalProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState('');
  const [isPolling, setIsPolling] = useState(false);
  const [pairingStatus, setPairingStatus] = useState<'pending' | 'completed' | 'expired'>('pending');

  // Update time remaining
  useEffect(() => {
    if (!pairingSession || !isOpen) return;

    const updateTime = () => {
      setTimeRemaining(formatTimeRemaining(pairingSession.expires_at));
      if (new Date(pairingSession.expires_at).getTime() <= Date.now()) {
        setPairingStatus('expired');
      }
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [pairingSession, isOpen]);

  // Poll for pairing completion
  const pollStatus = useCallback(async () => {
    if (!pairingSession || pairingStatus !== 'pending') return;

    try {
      const result = await checkPairingStatus(pairingSession.pairing_id);
      if (result.status === 'completed' && result.device) {
        setPairingStatus('completed');
        onPairingComplete(result.device);
      } else if (result.status === 'expired') {
        setPairingStatus('expired');
      }
    } catch (error) {
      console.error('Failed to check pairing status:', error);
    }
  }, [pairingSession, pairingStatus, onPairingComplete]);

  useEffect(() => {
    if (!isOpen || !pairingSession || pairingStatus !== 'pending') return;

    setIsPolling(true);
    const interval = setInterval(pollStatus, 3000);
    return () => {
      clearInterval(interval);
      setIsPolling(false);
    };
  }, [isOpen, pairingSession, pairingStatus, pollStatus]);

  const handleCopyCode = async () => {
    if (!pairingSession) return;
    await navigator.clipboard.writeText(pairingSession.pairing_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyUrl = async () => {
    if (!pairingSession) return;
    await navigator.clipboard.writeText(pairingSession.pairing_url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleCopyCommand = async () => {
    if (!pairingSession) return;
    const archieUrl = window.location.origin;
    const command = `./scripts/link-archie.sh --url ${archieUrl} --code ${pairingSession.pairing_code}`;
    await navigator.clipboard.writeText(command);
  };

  if (!pairingSession) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
            onClick={onClose}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <div className="bg-surface backdrop-blur-xl border border-border rounded-vault shadow-2xl overflow-hidden w-full max-w-lg max-h-[90vh] overflow-y-auto">
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-border">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-vault bg-archie-purple/20">
                    <Link2 className="w-6 h-6 text-archie-purple" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-white">Quick Pairing</h2>
                    <p className="text-sm text-ink-secondary">Connect Percy to Archie</p>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  className="p-2 rounded-lg hover:bg-surface text-ink-secondary hover:text-ink transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Content */}
              <div className="p-6 space-y-6">
                {pairingStatus === 'completed' ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="text-center py-8"
                  >
                    <div className="w-16 h-16 rounded-full bg-archie-success-glow/20 flex items-center justify-center mx-auto mb-4">
                      <CheckCircle className="w-8 h-8 text-archie-success-glow" />
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-2">Percy Connected!</h3>
                    <p className="text-ink-secondary">
                      Percy is now linked to Archie and can access memory and storage.
                    </p>
                  </motion.div>
                ) : pairingStatus === 'expired' ? (
                  <div className="text-center py-8">
                    <div className="w-16 h-16 rounded-full bg-amber-500/20 flex items-center justify-center mx-auto mb-4">
                      <Clock className="w-8 h-8 text-amber-400" />
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-2">Code Expired</h3>
                    <p className="text-ink-secondary">
                      The pairing code has expired. Please close and start a new pairing session.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Pairing Code Display */}
                    <div className="text-center">
                      <p className="text-sm text-ink-secondary mb-3">
                        Enter this code on Percy to complete pairing:
                      </p>
                      <div className="relative inline-block">
                        <div className="text-4xl font-mono font-bold text-white tracking-wider bg-surface px-8 py-4 rounded-vault border border-border">
                          {pairingSession.pairing_code}
                        </div>
                        <motion.button
                          onClick={handleCopyCode}
                          className="absolute -right-12 top-1/2 -translate-y-1/2 p-2 rounded-lg bg-surface hover:bg-surface-elevated text-ink-secondary hover:text-ink transition-colors"
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                        >
                          {copiedCode ? (
                            <CheckCircle className="w-5 h-5 text-archie-success-glow" />
                          ) : (
                            <Copy className="w-5 h-5" />
                          )}
                        </motion.button>
                      </div>
                    </div>

                    {/* Timer */}
                    <div className="flex items-center justify-center gap-2 text-sm">
                      <Clock className="w-4 h-4 text-ink-muted" />
                      <span className="text-ink-secondary">
                        Code expires in <span className="text-white font-medium">{timeRemaining}</span>
                      </span>
                      {isPolling && (
                        <Loader2 className="w-3 h-3 text-archie-purple animate-spin ml-2" />
                      )}
                    </div>

                    {/* Instructions */}
                    <div className="p-4 rounded-vault bg-surface border border-border">
                      <h4 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                        <Terminal className="w-4 h-4 text-archie-purple" />
                        On Percy, run:
                      </h4>
                      <div className="relative">
                        <pre className="text-xs text-ink-secondary bg-surface p-3 rounded-lg overflow-x-auto font-mono">
                          ./scripts/link-archie.sh --url {window.location.origin} --code {pairingSession.pairing_code}
                        </pre>
                        <button
                          onClick={handleCopyCommand}
                          className="absolute top-2 right-2 p-1.5 rounded bg-surface-elevated hover:bg-surface-elevated text-ink-secondary hover:text-ink transition-colors"
                          title="Copy command"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Alternative: Copy URL */}
                    <div className="flex items-center justify-between p-3 rounded-lg bg-surface">
                      <div className="flex items-center gap-2 text-sm text-ink-secondary">
                        <QrCode className="w-4 h-4" />
                        <span>Or use pairing URL:</span>
                      </div>
                      <motion.button
                        onClick={handleCopyUrl}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-surface-elevated text-xs text-ink-secondary hover:text-ink transition-colors"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                      >
                        {copiedUrl ? (
                          <>
                            <CheckCircle className="w-3 h-3 text-archie-success-glow" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy URL
                          </>
                        )}
                      </motion.button>
                    </div>
                  </>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-3 p-6 border-t border-border">
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-vault bg-surface hover:bg-surface-elevated text-white font-medium transition-colors"
                >
                  {pairingStatus === 'completed' ? 'Done' : 'Cancel'}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
