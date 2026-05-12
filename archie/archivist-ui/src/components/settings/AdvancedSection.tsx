import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Wrench,
  Activity,
  Shield,
  Search,
  AlertTriangle,
  CheckCircle,
  Loader2,
  Code,
  Bug,
  Beaker,
  RefreshCw,
  Terminal,
  Zap,
} from 'lucide-react';

type LogLevel = 'normal' | 'verbose' | 'debug';

interface DiagnosticResult {
  name: string;
  status: 'passed' | 'failed' | 'warning';
  message: string;
}

export function AdvancedSection() {
  const [logLevel, setLogLevel] = useState<LogLevel>('normal');
  const [developerMode, setDeveloperMode] = useState(false);
  const [debugOverlays, setDebugOverlays] = useState(false);
  const [isRunningDiagnostics, setIsRunningDiagnostics] = useState(false);
  const [diagnosticResults, setDiagnosticResults] = useState<DiagnosticResult[] | null>(null);

  const [experimentalFeatures, setExperimentalFeatures] = useState({
    memoryClustering: false,
    searchVisualization: false,
    aiInsights: true,
  });

  const runDiagnostics = async () => {
    setIsRunningDiagnostics(true);
    setDiagnosticResults(null);

    // Simulate diagnostic checks
    await new Promise(r => setTimeout(r, 2000));

    setDiagnosticResults([
      { name: 'Database Connection', status: 'passed', message: 'Connected to SQLite' },
      { name: 'Memory Index', status: 'passed', message: 'FTS5 index healthy' },
      { name: 'Backup Integrity', status: 'passed', message: 'Last 5 backups verified' },
      { name: 'Storage Health', status: 'warning', message: '78% capacity used' },
      { name: 'API Response Time', status: 'passed', message: 'Avg 45ms' },
    ]);

    setIsRunningDiagnostics(false);
  };

  const getStatusIcon = (status: DiagnosticResult['status']) => {
    switch (status) {
      case 'passed': return <CheckCircle className="w-4 h-4 text-archie-success-glow" />;
      case 'failed': return <AlertTriangle className="w-4 h-4 text-archie-error-glow" />;
      case 'warning': return <AlertTriangle className="w-4 h-4 text-amber-400" />;
    }
  };

  const getStatusColor = (status: DiagnosticResult['status']) => {
    switch (status) {
      case 'passed': return 'text-archie-success-glow';
      case 'failed': return 'text-archie-error-glow';
      case 'warning': return 'text-amber-400';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Advanced</h1>
        <p className="text-sm text-ink-secondary mt-1">
          Diagnostics, logs, and experimental options.
        </p>
      </div>

      {/* Diagnostics */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Activity className="w-4 h-4 text-archie-purple" />
          Diagnostics
        </h3>

        <div className="flex flex-wrap gap-2 mb-4">
          <motion.button
            onClick={runDiagnostics}
            disabled={isRunningDiagnostics}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-archie-purple hover:bg-archie-purple text-white text-sm font-medium transition-colors disabled:opacity-50"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            {isRunningDiagnostics ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Activity className="w-4 h-4" />
            )}
            Run full health check
          </motion.button>
          <motion.button
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-white text-sm font-medium hover:bg-surface-elevated transition-colors"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <Shield className="w-4 h-4" />
            Verify backup integrity
          </motion.button>
          <motion.button
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-white text-sm font-medium hover:bg-surface-elevated transition-colors"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <Search className="w-4 h-4" />
            Verify search index
          </motion.button>
        </div>

        <AnimatePresence>
          {diagnosticResults && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-2"
            >
              {diagnosticResults.map((result, i) => (
                <motion.div
                  key={result.name}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="flex items-center justify-between p-3 rounded-vault bg-surface"
                >
                  <div className="flex items-center gap-3">
                    {getStatusIcon(result.status)}
                    <span className="text-sm font-medium text-white">{result.name}</span>
                  </div>
                  <span className={`text-xs ${getStatusColor(result.status)}`}>
                    {result.message}
                  </span>
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Logging Levels */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Terminal className="w-4 h-4 text-archie-purple" />
          Logging Level
        </h3>

        <div className="flex gap-2 p-1 rounded-vault bg-surface mb-3">
          {[
            { id: 'normal' as const, label: 'Normal' },
            { id: 'verbose' as const, label: 'Verbose' },
            { id: 'debug' as const, label: 'Debug' },
          ].map((option) => {
            const isSelected = logLevel === option.id;
            return (
              <button
                key={option.id}
                onClick={() => setLogLevel(option.id)}
                className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  isSelected
                    ? 'bg-archie-purple/20 text-white'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {logLevel !== 'normal' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20"
          >
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-400">
              {logLevel === 'verbose'
                ? 'Verbose logging may impact performance slightly.'
                : 'Debug logging includes sensitive information and significantly impacts performance.'}
            </p>
          </motion.div>
        )}
      </motion.div>

      {/* Dev Tools */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="bg-surface border border-border rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Code className="w-4 h-4 text-archie-purple" />
          Developer Tools
        </h3>

        <div className="space-y-3">
          <div className="flex items-center justify-between p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-3">
              <Code className="w-5 h-5 text-ink-secondary" />
              <div>
                <span className="text-sm font-medium text-white">Developer mode</span>
                <p className="text-xs text-ink-muted mt-0.5">
                  Show additional UI elements and options
                </p>
              </div>
            </div>
            <button
              onClick={() => setDeveloperMode(!developerMode)}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                developerMode ? 'bg-archie-purple' : 'bg-surface-elevated'
              }`}
            >
              <motion.div
                className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white"
                animate={{ x: developerMode ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-3">
              <Bug className="w-5 h-5 text-ink-secondary" />
              <div>
                <span className="text-sm font-medium text-white">Debug overlays</span>
                <p className="text-xs text-ink-muted mt-0.5">
                  Show latency, memory usage, and render stats
                </p>
              </div>
            </div>
            <button
              onClick={() => setDebugOverlays(!debugOverlays)}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                debugOverlays ? 'bg-archie-purple' : 'bg-surface-elevated'
              }`}
            >
              <motion.div
                className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white"
                animate={{ x: debugOverlays ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            </button>
          </div>

          <div className="p-4 rounded-vault bg-surface">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <RefreshCw className="w-5 h-5 text-ink-secondary" />
                <div>
                  <span className="text-sm font-medium text-white">Clear local cache</span>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Reset cached data and reload from server
                  </p>
                </div>
              </div>
            </div>
            <motion.button
              className="text-xs text-archie-purple hover:text-archie-purple transition-colors"
              whileHover={{ scale: 1.02 }}
            >
              Clear cache →
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* Experimental Features */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-surface border border-archie-purple/30 rounded-vault p-6"
      >
        <h3 className="text-sm font-semibold text-ink mb-4 flex items-center gap-2">
          <Beaker className="w-4 h-4 text-archie-purple" />
          Experimental Features
          <span className="px-1.5 py-0.5 rounded text-xs bg-archie-purple/20 text-archie-purple">
            exp
          </span>
        </h3>

        <p className="text-xs text-ink-secondary mb-4">
          These features are under development and may not work as expected.
        </p>

        <div className="space-y-3">
          <div className="flex items-center justify-between p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-3">
              <Zap className="w-5 h-5 text-amber-400" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-white">Memory clustering</span>
                  <span className="px-1.5 py-0.5 rounded text-xs bg-amber-500/20 text-amber-400">
                    exp
                  </span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Automatically group related memories
                </p>
              </div>
            </div>
            <button
              onClick={() => setExperimentalFeatures(prev => ({
                ...prev,
                memoryClustering: !prev.memoryClustering
              }))}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                experimentalFeatures.memoryClustering ? 'bg-archie-purple' : 'bg-surface-elevated'
              }`}
            >
              <motion.div
                className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white"
                animate={{ x: experimentalFeatures.memoryClustering ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-3">
              <Search className="w-5 h-5 text-blue-400" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-white">Search visualizations</span>
                  <span className="px-1.5 py-0.5 rounded text-xs bg-blue-500/20 text-blue-400">
                    exp
                  </span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Visual graph view of search results
                </p>
              </div>
            </div>
            <button
              onClick={() => setExperimentalFeatures(prev => ({
                ...prev,
                searchVisualization: !prev.searchVisualization
              }))}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                experimentalFeatures.searchVisualization ? 'bg-archie-purple' : 'bg-surface-elevated'
              }`}
            >
              <motion.div
                className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white"
                animate={{ x: experimentalFeatures.searchVisualization ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 rounded-vault bg-surface">
            <div className="flex items-center gap-3">
              <Zap className="w-5 h-5 text-archie-success-glow" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-white">AI-powered insights</span>
                  <span className="px-1.5 py-0.5 rounded text-xs bg-archie-success-glow/20 text-archie-success-glow">
                    beta
                  </span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Generate insights from your memories
                </p>
              </div>
            </div>
            <button
              onClick={() => setExperimentalFeatures(prev => ({
                ...prev,
                aiInsights: !prev.aiInsights
              }))}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                experimentalFeatures.aiInsights ? 'bg-archie-purple' : 'bg-surface-elevated'
              }`}
            >
              <motion.div
                className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white"
                animate={{ x: experimentalFeatures.aiInsights ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
