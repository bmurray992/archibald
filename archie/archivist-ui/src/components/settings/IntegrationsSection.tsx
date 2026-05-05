import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Plug,
  Link2,
  CheckCircle,
  XCircle,
  RefreshCw,
  Settings,
  ExternalLink,
  Key,
  Webhook,
  Calendar,
  FileText,
  DollarSign,
  BookOpen,
  Film,
} from 'lucide-react';

interface Integration {
  id: string;
  name: string;
  description: string;
  icon: React.ElementType;
  status: 'connected' | 'disconnected';
  lastSync?: string;
}

interface ApiKey {
  id: string;
  name: string;
  created: string;
  lastUsed: string;
  prefix: string;
}

export function IntegrationsSection() {
  // TODO: Fetch real Percy device status from API
  const [percyStatus] = useState({
    connected: false,
    name: null,
    id: null,
    lastHeartbeat: null,
    lastDataSync: null,
  });

  // TODO: Fetch real integrations from API
  const [integrations] = useState<Integration[]>([]);

  // TODO: Fetch real API keys from API
  const [apiKeys] = useState<ApiKey[]>([]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Integrations</h1>
        <p className="text-sm text-slate-400 mt-1">
          Manage connections to Percy, plugins, and external services.
        </p>
      </div>

      {/* Percy Connection */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <h3 className="text-sm font-semibold text-slate-100 mb-4 flex items-center gap-2">
          <Link2 className="w-4 h-4 text-purple-400" />
          Percy Connection
        </h3>

        <div className="p-4 rounded-xl bg-slate-800/40 mb-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center text-xl font-bold text-blue-400">
                P
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-white">{percyStatus.name}</span>
                  {percyStatus.connected ? (
                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-emerald-500/20 text-emerald-400">
                      <CheckCircle className="w-3 h-3" />
                      Connected
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-rose-500/20 text-rose-400">
                      <XCircle className="w-3 h-3" />
                      Disconnected
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-500">ID: {percyStatus.id}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-slate-700/30">
              <span className="text-xs text-slate-500 block mb-1">Last heartbeat</span>
              <span className="text-sm text-white">{percyStatus.lastHeartbeat}</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-700/30">
              <span className="text-xs text-slate-500 block mb-1">Last data sync</span>
              <span className="text-sm text-white">{percyStatus.lastDataSync}</span>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <motion.button
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800/60 border border-slate-700/50 text-white text-sm font-medium hover:bg-slate-700/60 transition-colors"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <RefreshCw className="w-4 h-4" />
            Re-link Percy
          </motion.button>
          <motion.button
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800/60 border border-slate-700/50 text-rose-400 text-sm font-medium hover:bg-rose-500/10 hover:border-rose-500/30 transition-colors"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            Disconnect
          </motion.button>
        </div>
      </motion.div>

      {/* Plugin Integrations */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <h3 className="text-sm font-semibold text-slate-100 mb-4 flex items-center gap-2">
          <Plug className="w-4 h-4 text-purple-400" />
          Plugin Integrations
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {integrations.map((integration) => {
            const Icon = integration.icon;
            const isConnected = integration.status === 'connected';
            return (
              <motion.div
                key={integration.id}
                className={`p-4 rounded-xl border transition-colors ${
                  isConnected
                    ? 'bg-slate-800/40 border-slate-700/50'
                    : 'bg-slate-800/20 border-slate-700/30'
                }`}
                whileHover={{ scale: 1.01 }}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${isConnected ? 'bg-purple-500/20' : 'bg-slate-700/50'}`}>
                      <Icon className={`w-5 h-5 ${isConnected ? 'text-purple-400' : 'text-slate-500'}`} />
                    </div>
                    <div>
                      <span className="text-sm font-medium text-white">{integration.name}</span>
                      <p className="text-xs text-slate-500 mt-0.5">{integration.description}</p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-700/50">
                  {isConnected ? (
                    <>
                      <span className="text-xs text-slate-400">
                        Synced {integration.lastSync}
                      </span>
                      <button className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1">
                        <Settings className="w-3 h-3" />
                        Configure
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-xs text-slate-500">Not connected</span>
                      <button className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1">
                        <ExternalLink className="w-3 h-3" />
                        Connect
                      </button>
                    </>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* API Keys & Webhooks */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Key className="w-4 h-4 text-purple-400" />
            API Keys
          </h3>
          <motion.button
            className="flex items-center gap-1 text-xs text-purple-400 hover:text-purple-300"
            whileHover={{ scale: 1.05 }}
          >
            + Create new key
          </motion.button>
        </div>

        <div className="space-y-2 mb-4">
          {apiKeys.map((key) => (
            <div
              key={key.id}
              className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40"
            >
              <div className="flex items-center gap-3">
                <Key className="w-4 h-4 text-slate-400" />
                <div>
                  <span className="text-sm font-medium text-white">{key.name}</span>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono">{key.prefix}</span>
                    <span>•</span>
                    <span>Created {key.created}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500">Used {key.lastUsed}</span>
                <button className="text-xs text-rose-400 hover:text-rose-300">Revoke</button>
              </div>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-xl bg-slate-800/40 border border-dashed border-slate-700">
          <div className="flex items-center gap-3">
            <Webhook className="w-5 h-5 text-slate-500" />
            <div>
              <span className="text-sm font-medium text-white">Webhooks</span>
              <p className="text-xs text-slate-500 mt-0.5">
                Notify external services of backup and memory events
              </p>
            </div>
          </div>
          <button className="mt-3 text-xs text-purple-400 hover:text-purple-300">
            Configure webhooks →
          </button>
        </div>
      </motion.div>
    </div>
  );
}
