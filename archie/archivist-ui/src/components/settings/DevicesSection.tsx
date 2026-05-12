import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Monitor,
  Smartphone,
  Server,
  CheckCircle,
  XCircle,
  Clock,
  Globe,
  MoreVertical,
  Link2,
  RefreshCw,
  Zap,
  ChevronDown,
  ChevronRight,
  Copy,
  Terminal,
  Trash2,
  Shield,
  Loader2,
} from 'lucide-react';
import { PairingModal } from './PairingModal';
import {
  startPairing,
  listDevices,
  revokeDevice,
  registerDeviceManually,
  type PairingSession,
  type DeviceInfo,
} from '../../lib/api';

export function DevicesSection() {
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [percyDevice, setPercyDevice] = useState<DeviceInfo | null>(null);

  // Pairing state
  const [isPairingModalOpen, setIsPairingModalOpen] = useState(false);
  const [pairingSession, setPairingSession] = useState<PairingSession | null>(null);
  const [isStartingPairing, setIsStartingPairing] = useState(false);

  // Manual setup state
  const [showManualSetup, setShowManualSetup] = useState(false);
  const [isGeneratingToken, setIsGeneratingToken] = useState(false);
  const [manualToken, setManualToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const loadDevices = useCallback(async () => {
    try {
      const deviceList = await listDevices();
      setDevices(deviceList);
      // Find Percy device - safely check for device_name
      const percy = deviceList.find(
        (d) => d.device_type === 'assistant' && d.device_name?.toLowerCase().includes('percy')
      );
      setPercyDevice(percy || null);
    } catch (error) {
      console.error('Failed to load devices:', error);
      setDevices([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const handleStartPairing = async () => {
    setIsStartingPairing(true);
    try {
      const session = await startPairing('assistant', 'Percy');
      setPairingSession(session);
      setIsPairingModalOpen(true);
    } catch (error) {
      console.error('Failed to start pairing:', error);
    } finally {
      setIsStartingPairing(false);
    }
  };

  const handlePairingComplete = (device: DeviceInfo) => {
    setPercyDevice(device);
    loadDevices();
  };

  const handleGenerateManualToken = async () => {
    setIsGeneratingToken(true);
    try {
      const device = await registerDeviceManually('Percy (manual)', 'assistant');
      setManualToken(device.device_token || null);
    } catch (error) {
      console.error('Failed to generate token:', error);
    } finally {
      setIsGeneratingToken(false);
    }
  };

  const handleCopyToken = async () => {
    if (!manualToken) return;
    await navigator.clipboard.writeText(manualToken);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  const handleRevokeDevice = async (deviceId: string) => {
    if (!confirm('Are you sure you want to revoke access for this device?')) return;
    try {
      await revokeDevice(deviceId);
      if (percyDevice?.device_id === deviceId) {
        setPercyDevice(null);
      }
      loadDevices();
    } catch (error) {
      console.error('Failed to revoke device:', error);
    }
  };

  const getDeviceIcon = (type: DeviceInfo['device_type']) => {
    switch (type) {
      case 'assistant':
        return Server;
      case 'client':
        return Monitor;
      case 'service':
        return Server;
      default:
        return Monitor;
    }
  };

  const archieUrl = typeof window !== 'undefined' ? window.location.origin : 'http://archie.local';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Devices</h1>
        <p className="text-sm text-ink-secondary mt-1">
          Review and manage devices that can access Archie.
        </p>
      </div>

      {/* Percy Link Panel */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-br from-purple-900/30 to-surface border border-archie-purple/30 rounded-vault p-6"
      >
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-vault bg-archie-purple/20">
              <Link2 className="w-6 h-6 text-archie-purple" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">Link Percy</h3>
              <p className="text-sm text-ink-secondary">
                Connect your main assistant so it can use Archie for long-term memory and storage.
              </p>
            </div>
          </div>
        </div>

        {/* Connection Status */}
        <div className="flex items-center gap-3 p-4 rounded-vault bg-surface mb-4">
          <div className="flex items-center gap-2">
            {percyDevice ? (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-sm font-medium text-archie-success-glow">Connected</span>
              </>
            ) : (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-ink-muted" />
                <span className="text-sm font-medium text-ink-secondary">Not connected</span>
              </>
            )}
          </div>
          {percyDevice && (
            <span className="text-sm text-ink-muted">
              to {percyDevice.device_name}
            </span>
          )}
        </div>

        {/* Quick Pair Button */}
        {!percyDevice && (
          <div className="space-y-3">
            <motion.button
              onClick={handleStartPairing}
              disabled={isStartingPairing}
              className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-vault bg-archie-purple hover:bg-archie-purple text-white font-medium transition-colors disabled:opacity-50"
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
            >
              {isStartingPairing ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Zap className="w-5 h-5" />
              )}
              Start Quick Pairing
            </motion.button>

            {/* Manual Setup Toggle */}
            <button
              onClick={() => setShowManualSetup(!showManualSetup)}
              className="w-full flex items-center justify-center gap-2 text-sm text-ink-secondary hover:text-ink transition-colors"
            >
              {showManualSetup ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
              Show manual instructions
            </button>
          </div>
        )}

        {/* Connected Percy Actions */}
        {percyDevice && (
          <div className="flex gap-3">
            <motion.button
              onClick={() => handleRevokeDevice(percyDevice.device_id)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-archie-error-glow text-sm font-medium hover:bg-archie-error-glow/10 hover:border-archie-error-glow/30 transition-colors"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <XCircle className="w-4 h-4" />
              Disconnect
            </motion.button>
            <motion.button
              onClick={loadDevices}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-ink-secondary text-sm font-medium hover:bg-surface-elevated transition-colors"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </motion.button>
          </div>
        )}

        {/* Manual Setup Instructions */}
        <AnimatePresence>
          {showManualSetup && !percyDevice && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 pt-4 border-t border-border"
            >
              <h4 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                <Terminal className="w-4 h-4 text-archie-purple" />
                Manual Setup
              </h4>

              <div className="space-y-4">
                {/* Step 1: Archie URL */}
                <div className="p-3 rounded-lg bg-surface">
                  <span className="text-xs text-ink-muted block mb-1">Archie URL</span>
                  <code className="text-sm text-white font-mono">{archieUrl}</code>
                </div>

                {/* Step 2: Generate Token */}
                <div className="p-3 rounded-lg bg-surface">
                  <span className="text-xs text-ink-muted block mb-2">Device Token</span>
                  {manualToken ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <code className="flex-1 text-xs text-archie-success-glow font-mono bg-surface p-2 rounded truncate">
                          {manualToken}
                        </code>
                        <motion.button
                          onClick={handleCopyToken}
                          className="p-2 rounded-lg bg-surface-elevated hover:bg-surface-elevated text-ink-secondary transition-colors"
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                        >
                          {copiedToken ? (
                            <CheckCircle className="w-4 h-4 text-archie-success-glow" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </motion.button>
                      </div>
                      <p className="text-xs text-amber-400">
                        Save this token now - it won't be shown again.
                      </p>
                    </div>
                  ) : (
                    <motion.button
                      onClick={handleGenerateManualToken}
                      disabled={isGeneratingToken}
                      className="text-sm text-archie-purple hover:text-archie-purple transition-colors disabled:opacity-50"
                      whileHover={{ scale: 1.02 }}
                    >
                      {isGeneratingToken ? (
                        <span className="flex items-center gap-2">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Generating...
                        </span>
                      ) : (
                        'Generate manual device token'
                      )}
                    </motion.button>
                  )}
                </div>

                {/* Step 3: Config Example */}
                <div className="p-3 rounded-lg bg-surface">
                  <span className="text-xs text-ink-muted block mb-2">Percy config snippet</span>
                  <pre className="text-xs text-ink-secondary font-mono bg-surface p-2 rounded overflow-x-auto">
{`[archie]
base_url = "${archieUrl}"
device_token = "<paste your token here>"`}
                  </pre>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* All Devices List */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Monitor className="w-4 h-4 text-archie-purple" />
            All Devices
          </h3>
          <span className="text-xs text-ink-secondary">
            {isLoading ? 'Loading...' : `${devices.length} device${devices.length !== 1 ? 's' : ''}`}
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-6 h-6 text-archie-purple animate-spin" />
          </div>
        ) : devices.length === 0 ? (
          <div className="text-center py-8">
            <Monitor className="w-12 h-12 text-ink-muted mx-auto mb-3" />
            <p className="text-ink-secondary">No devices connected yet</p>
            <p className="text-sm text-ink-muted mt-1">
              Use Quick Pairing above to connect Percy
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {devices.map((device) => {
              const Icon = getDeviceIcon(device.device_type);
              const isPercy = device.device_type === 'assistant';
              return (
                <motion.div
                  key={device.device_id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={`flex items-center justify-between p-4 rounded-vault transition-colors ${
                    isPercy
                      ? 'bg-archie-purple/10 border border-archie-purple/30'
                      : 'bg-surface border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div className={`p-2 rounded-lg ${isPercy ? 'bg-archie-purple/20' : 'bg-surface-elevated'}`}>
                      <Icon className={`w-5 h-5 ${isPercy ? 'text-archie-purple' : 'text-ink-secondary'}`} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-white">{device.device_name}</span>
                        {isPercy && (
                          <span className="px-1.5 py-0.5 rounded text-xs bg-archie-purple/20 text-archie-purple">
                            Assistant
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs ${
                            device.status === 'active'
                              ? 'bg-archie-success-glow/20 text-archie-success-glow'
                              : device.status === 'blocked'
                              ? 'bg-archie-error-glow/20 text-archie-error-glow'
                              : 'bg-surface-elevated text-ink-secondary'
                          }`}
                        >
                          {device.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-ink-muted mt-0.5">
                        {device.platform && <span>{device.platform}</span>}
                        {device.ip_address && (
                          <>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Globe className="w-3 h-3" />
                              {device.ip_address}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    {device.last_seen && (
                      <div className="flex items-center gap-1.5 text-xs text-ink-secondary">
                        <Clock className="w-3 h-3" />
                        {device.last_seen === 'Now'
                          ? 'Now'
                          : new Date(device.last_seen).toLocaleDateString()}
                      </div>
                    )}
                    <button
                      onClick={() => handleRevokeDevice(device.device_id)}
                      className="p-1.5 rounded-lg hover:bg-archie-error-glow/10 text-ink-secondary hover:text-archie-error-glow transition-colors"
                      title="Revoke access"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* Permissions Info */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Shield className="w-4 h-4 text-archie-purple" />
          Device Permissions
        </h3>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-lg bg-surface">
            <span className="text-xs text-ink-muted block mb-1">Assistant Devices</span>
            <p className="text-sm text-ink-secondary">Full memory & storage access</p>
          </div>
          <div className="p-3 rounded-lg bg-surface">
            <span className="text-xs text-ink-muted block mb-1">Client Devices</span>
            <p className="text-sm text-ink-secondary">Read-only access</p>
          </div>
        </div>
      </motion.div>

      {/* Pairing Modal */}
      <PairingModal
        isOpen={isPairingModalOpen}
        onClose={() => {
          setIsPairingModalOpen(false);
          setPairingSession(null);
        }}
        pairingSession={pairingSession}
        onPairingComplete={handlePairingComplete}
      />
    </div>
  );
}
