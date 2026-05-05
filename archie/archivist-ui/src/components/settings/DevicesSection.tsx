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
        <p className="text-sm text-slate-400 mt-1">
          Review and manage devices that can access Archie.
        </p>
      </div>

      {/* Percy Link Panel */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-br from-purple-900/30 to-slate-900/60 border border-purple-500/30 rounded-2xl p-6"
      >
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-purple-500/20">
              <Link2 className="w-6 h-6 text-purple-400" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">Link Percy</h3>
              <p className="text-sm text-slate-400">
                Connect your main assistant so it can use Archie for long-term memory and storage.
              </p>
            </div>
          </div>
        </div>

        {/* Connection Status */}
        <div className="flex items-center gap-3 p-4 rounded-xl bg-slate-800/40 mb-4">
          <div className="flex items-center gap-2">
            {percyDevice ? (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-sm font-medium text-emerald-400">Connected</span>
              </>
            ) : (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                <span className="text-sm font-medium text-slate-400">Not connected</span>
              </>
            )}
          </div>
          {percyDevice && (
            <span className="text-sm text-slate-500">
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
              className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-medium transition-colors disabled:opacity-50"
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
              className="w-full flex items-center justify-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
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
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800/60 border border-slate-700/50 text-rose-400 text-sm font-medium hover:bg-rose-500/10 hover:border-rose-500/30 transition-colors"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <XCircle className="w-4 h-4" />
              Disconnect
            </motion.button>
            <motion.button
              onClick={loadDevices}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800/60 border border-slate-700/50 text-slate-300 text-sm font-medium hover:bg-slate-700/60 transition-colors"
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
              className="mt-4 pt-4 border-t border-slate-700/50"
            >
              <h4 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                <Terminal className="w-4 h-4 text-purple-400" />
                Manual Setup
              </h4>

              <div className="space-y-4">
                {/* Step 1: Archie URL */}
                <div className="p-3 rounded-lg bg-slate-800/40">
                  <span className="text-xs text-slate-500 block mb-1">Archie URL</span>
                  <code className="text-sm text-white font-mono">{archieUrl}</code>
                </div>

                {/* Step 2: Generate Token */}
                <div className="p-3 rounded-lg bg-slate-800/40">
                  <span className="text-xs text-slate-500 block mb-2">Device Token</span>
                  {manualToken ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <code className="flex-1 text-xs text-emerald-400 font-mono bg-slate-900/60 p-2 rounded truncate">
                          {manualToken}
                        </code>
                        <motion.button
                          onClick={handleCopyToken}
                          className="p-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                        >
                          {copiedToken ? (
                            <CheckCircle className="w-4 h-4 text-emerald-400" />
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
                      className="text-sm text-purple-400 hover:text-purple-300 transition-colors disabled:opacity-50"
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
                <div className="p-3 rounded-lg bg-slate-800/40">
                  <span className="text-xs text-slate-500 block mb-2">Percy config snippet</span>
                  <pre className="text-xs text-slate-300 font-mono bg-slate-900/60 p-2 rounded overflow-x-auto">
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
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Monitor className="w-4 h-4 text-purple-400" />
            All Devices
          </h3>
          <span className="text-xs text-slate-400">
            {isLoading ? 'Loading...' : `${devices.length} device${devices.length !== 1 ? 's' : ''}`}
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
          </div>
        ) : devices.length === 0 ? (
          <div className="text-center py-8">
            <Monitor className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-400">No devices connected yet</p>
            <p className="text-sm text-slate-500 mt-1">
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
                  className={`flex items-center justify-between p-4 rounded-xl transition-colors ${
                    isPercy
                      ? 'bg-purple-500/10 border border-purple-500/30'
                      : 'bg-slate-800/40 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div className={`p-2 rounded-lg ${isPercy ? 'bg-purple-500/20' : 'bg-slate-700/50'}`}>
                      <Icon className={`w-5 h-5 ${isPercy ? 'text-purple-400' : 'text-slate-400'}`} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-white">{device.device_name}</span>
                        {isPercy && (
                          <span className="px-1.5 py-0.5 rounded text-xs bg-purple-500/20 text-purple-400">
                            Assistant
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs ${
                            device.status === 'active'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : device.status === 'blocked'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-slate-600/50 text-slate-400'
                          }`}
                        >
                          {device.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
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
                      <div className="flex items-center gap-1.5 text-xs text-slate-400">
                        <Clock className="w-3 h-3" />
                        {device.last_seen === 'Now'
                          ? 'Now'
                          : new Date(device.last_seen).toLocaleDateString()}
                      </div>
                    )}
                    <button
                      onClick={() => handleRevokeDevice(device.device_id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 transition-colors"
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
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <h3 className="text-sm font-semibold text-slate-100 mb-4 flex items-center gap-2">
          <Shield className="w-4 h-4 text-purple-400" />
          Device Permissions
        </h3>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-lg bg-slate-800/40">
            <span className="text-xs text-slate-500 block mb-1">Assistant Devices</span>
            <p className="text-sm text-slate-300">Full memory & storage access</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-800/40">
            <span className="text-xs text-slate-500 block mb-1">Client Devices</span>
            <p className="text-sm text-slate-300">Read-only access</p>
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
