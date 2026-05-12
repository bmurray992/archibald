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
        <p className="text-sm text-ink-secondary mt-1">
          Manage connections to Percy, plugins, and external services.
        </p>
      </div>

      {/* Percy Connection */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Link2 className="w-4 h-4 text-archie-purple" />
          Percy Connection
        </h3>

        <div className="p-4 rounded-vault bg-surface mb-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center text-xl font-bold text-blue-400">
                P
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-white">{percyStatus.name}</span>
                  {percyStatus.connected ? (
                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-archie-success-glow/20 text-archie-success-glow">
                      <CheckCircle className="w-3 h-3" />
                      Connected
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-archie-error-glow/20 text-archie-error-glow">
                      <XCircle className="w-3 h-3" />
                      Disconnected
                    </span>
                  )}
                </div>
                <span className="text-xs text-ink-muted">ID: {percyStatus.id}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-surface-elevated">
              <span className="text-xs text-ink-muted block mb-1">Last heartbeat</span>
              <span className="text-sm text-white">{percyStatus.lastHeartbeat}</span>
            </div>
            <div className="p-3 rounded-lg bg-surface-elevated">
              <span className="text-xs text-ink-muted block mb-1">Last data sync</span>
              <span className="text-sm text-white">{percyStatus.lastDataSync}</span>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <motion.button
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-white text-sm font-medium hover:bg-surface-elevated transition-colors"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <RefreshCw className="w-4 h-4" />
            Re-link Percy
          </motion.button>
          <motion.button
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-archie-error-glow text-sm font-medium hover:bg-archie-error-glow/10 hover:border-archie-error-glow/30 transition-colors"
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
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Plug className="w-4 h-4 text-archie-purple" />
          Plugin Integrations
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {integrations.map((integration) => {
            const Icon = integration.icon;
            const isConnected = integration.status === 'connected';
            return (
              <motion.div
                key={integration.id}
                className={`p-4 rounded-vault border transition-colors ${
                  isConnected
                    ? 'bg-surface border-border'
                    : 'bg-surface border-border'
                }`}
                whileHover={{ scale: 1.01 }}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${isConnected ? 'bg-archie-purple/20' : 'bg-surface-elevated'}`}>
                      <Icon className={`w-5 h-5 ${isConnected ? 'text-archie-purple' : 'text-ink-muted'}`} />
                    </div>
                    <div>
                      <span className="text-sm font-medium text-white">{integration.name}</span>
                      <p className="text-xs text-ink-muted mt-0.5">{integration.description}</p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
                  {isConnected ? (
                    <>
                      <span className="text-xs text-ink-secondary">
                        Synced {integration.lastSync}
                      </span>
                      <button className="text-xs text-archie-purple hover:text-archie-purple flex items-center gap-1">
                        <Settings className="w-3 h-3" />
                        Configure
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-xs text-ink-muted">Not connected</span>
                      <button className="text-xs text-archie-purple hover:text-archie-purple flex items-center gap-1">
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
        className="bg-surface border border-border rounded-vault p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Key className="w-4 h-4 text-archie-purple" />
            API Keys
          </h3>
          <motion.button
            className="flex items-center gap-1 text-xs text-archie-purple hover:text-archie-purple"
            whileHover={{ scale: 1.05 }}
          >
            + Create new key
          </motion.button>
        </div>

        <div className="space-y-2 mb-4">
          {apiKeys.map((key) => (
            <div
              key={key.id}
              className="flex items-center justify-between p-3 rounded-vault bg-surface"
            >
              <div className="flex items-center gap-3">
                <Key className="w-4 h-4 text-ink-secondary" />
                <div>
                  <span className="text-sm font-medium text-white">{key.name}</span>
                  <div className="flex items-center gap-2 text-xs text-ink-muted">
                    <span className="font-mono">{key.prefix}</span>
                    <span>•</span>
                    <span>Created {key.created}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-ink-muted">Used {key.lastUsed}</span>
                <button className="text-xs text-archie-error-glow hover:text-archie-error-glow">Revoke</button>
              </div>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-vault bg-surface border border-dashed border-border">
          <div className="flex items-center gap-3">
            <Webhook className="w-5 h-5 text-ink-muted" />
            <div>
              <span className="text-sm font-medium text-white">Webhooks</span>
              <p className="text-xs text-ink-muted mt-0.5">
                Notify external services of backup and memory events
              </p>
            </div>
          </div>
          <button className="mt-3 text-xs text-archie-purple hover:text-archie-purple">
            Configure webhooks →
          </button>
        </div>
      </motion.div>
    </div>
  );
}
