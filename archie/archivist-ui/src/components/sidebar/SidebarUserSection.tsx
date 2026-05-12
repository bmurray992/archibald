import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Settings, LogOut, ChevronUp } from 'lucide-react';

interface UserInfo {
  name: string;
  role?: string;
  avatarUrl?: string;
}

interface SidebarUserSectionProps {
  user: UserInfo;
  collapsed: boolean;
  loading?: boolean;
  onOpenAccountSettings: () => void;
  onLogout: () => void;
}

export function SidebarUserSection({
  user,
  collapsed,
  loading = false,
  onOpenAccountSettings,
  onLogout,
}: SidebarUserSectionProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [showDevices, setShowDevices] = useState(false);
  const [devices, setDevices] = useState<{ id: string; name: string; last_seen?: string }[]>([]);

  // Close menu on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    async function fetchDevices() {
      try {
        const res = await fetch('/api/auth/devices', { credentials: 'same-origin' });
        const data = await res.json();
        const list = data.devices || [];
        setDevices(list.map((d: any) => ({ id: d.id, name: d.name, last_seen: d.last_seen })));
      } catch (e) {
        // swallow errors silently for now
      }
    }
    if (showDevices) fetchDevices();
  }, [showDevices]);

  // Get initials for avatar fallback
  const initials = (user.name && user.name.trim().length > 0
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
    : 'A'
  ).slice(0, 2);

  return (
    <div ref={menuRef} className="relative border-t border-white/10 p-2.5">
      {/* User button */}
      <button
        onClick={() => setMenuOpen(!menuOpen)}
        className={`w-full flex items-center gap-2 p-2 rounded-vault hover:bg-white/10 transition-colors ${
          collapsed ? 'justify-center' : ''
        }`}
      >
        {/* Avatar */}
        <div className="relative flex-shrink-0">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="w-9 h-9 rounded-full object-cover"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
              <span className="text-sm font-semibold text-white">{initials}</span>
            </div>
          )}
          {/* Online indicator */}
          <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-400 rounded-full border-2 border-archie-purple" />
        </div>

        {/* User info - hidden when collapsed */}
        <motion.div
          initial={false}
          animate={{
            opacity: collapsed ? 0 : 1,
            width: collapsed ? 0 : 'auto',
          }}
          transition={{ duration: 0.2 }}
          className="flex-1 overflow-hidden text-left"
        >
          {loading ? (
            <div className="space-y-1">
              <div className="h-4 w-24 bg-white/15 rounded animate-pulse" />
              <div className="h-3 w-16 bg-white/10 rounded animate-pulse" />
            </div>
          ) : (
            <>
              <p className="text-sm font-medium text-white truncate">{user.name}</p>
              <p className="text-[11px] text-white/60 truncate">{user.role || ''}</p>
            </>
          )}
        </motion.div>

        {/* Chevron - hidden when collapsed */}
        {!collapsed && (
          <ChevronUp
            className={`w-4 h-4 text-white/60 transition-transform ${
              menuOpen ? '' : 'rotate-180'
            }`}
          />
        )}
      </button>

      {/* Dropdown menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className={`absolute bottom-full mb-2 ${
              collapsed ? 'left-full ml-2' : 'left-3 right-3'
            } bg-surface rounded-vault border border-border shadow-glow-orange overflow-hidden z-50`}
          >
            <div className="py-1">
              <button
                onClick={() => setShowDevices((v) => !v)}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-ink-secondary hover:bg-surface-elevated hover:text-ink transition-colors"
              >
                <User className="w-4 h-4" />
                Approved Devices
              </button>
              {showDevices && (
                <div className="px-4 pb-2 text-xs text-ink-secondary space-y-1">
                  {devices.length === 0 ? (
                    <div className="text-ink-muted">No devices found.</div>
                  ) : (
                    devices.map((d) => (
                      <div key={d.id} className="flex items-center justify-between">
                        <span>{d.name}</span>
                        <span className="text-ink-muted">
                          {typeof d.last_seen === 'number'
                            ? new Date(d.last_seen * 1000).toLocaleDateString()
                            : ''}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
              <button
                onClick={() => {
                  onOpenAccountSettings();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-ink-secondary hover:bg-surface-elevated hover:text-ink transition-colors"
              >
                <Settings className="w-4 h-4" />
                All Settings
              </button>
              <button
                onClick={() => {
                  onLogout();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-ink-secondary hover:bg-surface-elevated hover:text-archie-error-glow transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
