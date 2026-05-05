import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Database,
  Download,
  Trash2,
  Shield,
  FileText,
  Brain,
  Archive,
  AlertTriangle,
  CheckCircle,
  Loader2,
  ExternalLink,
  Lock,
} from 'lucide-react';

export function DataPrivacySection() {
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const [stats] = useState({
    memories: 1247,
    files: 342,
    backups: 15,
    totalSize: '4.2 GB',
  });

  const [exportOptions, setExportOptions] = useState({
    memories: true,
    files: true,
    logs: false,
  });

  const handleExport = async () => {
    setIsExporting(true);
    setExportProgress(0);

    // Simulate export progress
    for (let i = 0; i <= 100; i += 10) {
      await new Promise(r => setTimeout(r, 200));
      setExportProgress(i);
    }

    setIsExporting(false);
    setExportProgress(0);
  };

  const handleDelete = () => {
    if (deleteConfirmText === 'DELETE ARCHIE DATA') {
      // Perform delete
      setShowDeleteConfirm(false);
      setDeleteConfirmText('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Data & Privacy</h1>
        <p className="text-sm text-slate-400 mt-1">
          See what Archie stores and control how it's retained.
        </p>
      </div>

      {/* Data Overview */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <h3 className="text-sm font-semibold text-slate-100 mb-4 flex items-center gap-2">
          <Database className="w-4 h-4 text-purple-400" />
          Data Overview
        </h3>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <div className="p-4 rounded-xl bg-slate-800/40">
            <Brain className="w-5 h-5 text-purple-400 mb-2" />
            <span className="text-2xl font-bold text-white">{stats.memories.toLocaleString()}</span>
            <span className="text-xs text-slate-500 block">Memories</span>
          </div>
          <div className="p-4 rounded-xl bg-slate-800/40">
            <FileText className="w-5 h-5 text-blue-400 mb-2" />
            <span className="text-2xl font-bold text-white">{stats.files}</span>
            <span className="text-xs text-slate-500 block">Files in Vault</span>
          </div>
          <div className="p-4 rounded-xl bg-slate-800/40">
            <Archive className="w-5 h-5 text-emerald-400 mb-2" />
            <span className="text-2xl font-bold text-white">{stats.backups}</span>
            <span className="text-xs text-slate-500 block">Backup Snapshots</span>
          </div>
          <div className="p-4 rounded-xl bg-slate-800/40">
            <Database className="w-5 h-5 text-amber-400 mb-2" />
            <span className="text-2xl font-bold text-white">{stats.totalSize}</span>
            <span className="text-xs text-slate-500 block">Total Size</span>
          </div>
        </div>

        <div className="flex gap-2">
          <button className="text-sm text-purple-400 hover:text-purple-300 transition-colors">
            View Vault →
          </button>
          <span className="text-slate-600">•</span>
          <button className="text-sm text-purple-400 hover:text-purple-300 transition-colors">
            View Backups →
          </button>
          <span className="text-slate-600">•</span>
          <button className="text-sm text-purple-400 hover:text-purple-300 transition-colors">
            Browse Memories →
          </button>
        </div>
      </motion.div>

      {/* Export Data */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <h3 className="text-sm font-semibold text-slate-100 mb-4 flex items-center gap-2">
          <Download className="w-4 h-4 text-purple-400" />
          Export Data
        </h3>

        <p className="text-xs text-slate-400 mb-4">
          Download a copy of your data. Choose what to include in your export.
        </p>

        <div className="space-y-2 mb-4">
          {[
            { key: 'memories', label: 'Memories', description: 'All stored memories and context' },
            { key: 'files', label: 'File metadata', description: 'Metadata for all vault files' },
            { key: 'logs', label: 'Activity logs', description: 'System and access logs' },
          ].map((option) => (
            <div
              key={option.key}
              className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40"
            >
              <div>
                <span className="text-sm font-medium text-white">{option.label}</span>
                <p className="text-xs text-slate-500 mt-0.5">{option.description}</p>
              </div>
              <button
                onClick={() => setExportOptions(prev => ({
                  ...prev,
                  [option.key]: !prev[option.key as keyof typeof prev]
                }))}
                className={`w-5 h-5 rounded border-2 transition-all flex items-center justify-center ${
                  exportOptions[option.key as keyof typeof exportOptions]
                    ? 'bg-purple-500 border-purple-500'
                    : 'border-slate-600 hover:border-slate-500'
                }`}
              >
                {exportOptions[option.key as keyof typeof exportOptions] && (
                  <CheckCircle className="w-3 h-3 text-white" />
                )}
              </button>
            </div>
          ))}
        </div>

        {isExporting ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-purple-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              Exporting data...
            </div>
            <div className="h-2 bg-slate-700/50 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-purple-500 rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${exportProgress}%` }}
              />
            </div>
          </div>
        ) : (
          <motion.button
            onClick={handleExport}
            disabled={!Object.values(exportOptions).some(v => v)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium transition-colors disabled:opacity-50"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <Download className="w-4 h-4" />
            Export my data
          </motion.button>
        )}
      </motion.div>

      {/* Delete Data */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="bg-slate-900/60 border border-rose-900/30 rounded-2xl p-6"
      >
        <h3 className="text-sm font-semibold text-slate-100 mb-4 flex items-center gap-2">
          <Trash2 className="w-4 h-4 text-rose-400" />
          Delete Data
        </h3>

        <div className="space-y-3">
          <div className="p-4 rounded-xl bg-slate-800/40">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-sm font-medium text-white">Delete specific memories</span>
                <p className="text-xs text-slate-500 mt-0.5">
                  Remove individual memories from your archive
                </p>
              </div>
              <button className="text-xs text-purple-400 hover:text-purple-300">
                Manage →
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
              <div>
                <span className="text-sm font-medium text-white">Delete all personal data</span>
                <p className="text-xs text-rose-300/70 mt-0.5">
                  This will permanently delete all memories, files, and backups. This action cannot be undone.
                </p>
                <motion.button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="mt-3 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium transition-colors"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Trash2 className="w-3 h-3" />
                  Delete all data
                </motion.button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Privacy Policy */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6"
      >
        <h3 className="text-sm font-semibold text-slate-100 mb-4 flex items-center gap-2">
          <Shield className="w-4 h-4 text-purple-400" />
          Privacy & Transparency
        </h3>

        <div className="space-y-3 mb-4">
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            All data stored locally on your devices
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            Backups encrypted with AES-256
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            Only your approved devices can access Archie
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <Lock className="w-4 h-4 text-emerald-400" />
            No data shared with third parties
          </div>
        </div>

        <button className="flex items-center gap-2 text-sm text-purple-400 hover:text-purple-300 transition-colors">
          <ExternalLink className="w-4 h-4" />
          View full privacy policy
        </button>
      </motion.div>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
              onClick={() => setShowDeleteConfirm(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md z-50"
            >
              <div className="bg-slate-900 border border-rose-500/30 rounded-2xl p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 rounded-xl bg-rose-500/20">
                    <AlertTriangle className="w-6 h-6 text-rose-400" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-white">Delete All Data</h3>
                    <p className="text-sm text-slate-400">This action is irreversible</p>
                  </div>
                </div>

                <p className="text-sm text-slate-300 mb-4">
                  To confirm, type <span className="font-mono text-rose-400">DELETE ARCHIE DATA</span> below:
                </p>

                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="Type confirmation phrase"
                  className="w-full bg-slate-800/60 border border-slate-700/70 rounded-md px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none mb-4"
                />

                <div className="flex gap-3">
                  <button
                    onClick={() => setShowDeleteConfirm(false)}
                    className="flex-1 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDelete}
                    disabled={deleteConfirmText !== 'DELETE ARCHIE DATA'}
                    className="flex-1 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Delete Everything
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
