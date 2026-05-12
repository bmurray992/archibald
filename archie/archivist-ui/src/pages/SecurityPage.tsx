import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Lock,
  Unlock,
  Key,
  Smartphone,
  MapPin,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Ban,
  Eye,
  Download,
  ChevronDown,
  ChevronRight,
  LogIn,
  LogOut,
  UserX,
  Globe,
  Activity,
  Settings,
} from 'lucide-react';

// Types
interface SecurityOverview {
  last_login: {
    timestamp: string;
    ip: string;
    geo_city?: string;
    geo_country?: string;
  } | null;
  failed_attempts_24h: number;
  suspicious_events_7d: number;
  current_state: 'normal' | 'elevated' | 'lockdown';
  lockdown_enabled: boolean;
  active_sessions: number;
  blocked_ips_count: number;
  unread_notifications: number;
}

interface AuditEvent {
  id: number;
  timestamp: string;
  event_type: string;
  ip_address: string;
  device_id?: string;
  geo_city?: string;
  geo_country?: string;
  suspicious: boolean;
  rules_triggered: string[];
  details?: string;
  reviewed: boolean;
}

interface SecurityDevice {
  id: string;
  name: string;
  trust_level: 'trusted' | 'known' | 'new' | 'blocked';
  last_seen_at?: string;
  last_known_ip?: string;
  created_at: string;
}

interface Session {
  id: string;
  device_name?: string;
  ip_address: string;
  geo_city?: string;
  geo_country?: string;
  last_activity?: string;
  is_current: boolean;
}

interface SecurityRule {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
}

interface BlockedIP {
  ip_address: string;
  reason?: string;
  blocked_at: string;
  blocked_by?: string;
  expires_at?: string;
}

interface LockdownStatus {
  enabled: boolean;
  reason?: string;
  started_at?: string;
  expires_at?: string;
  whitelist_ips: string[];
  whitelist_devices: string[];
}

// API functions
async function fetchSecurityOverview(): Promise<SecurityOverview> {
  const res = await fetch('/api/security/overview');
  if (!res.ok) throw new Error('Failed to fetch overview');
  return res.json();
}

async function fetchAuditEvents(page = 1, limit = 20): Promise<{ events: AuditEvent[]; total: number; has_more: boolean }> {
  const res = await fetch(`/api/security/events?page=${page}&limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch events');
  return res.json();
}

async function fetchSuspiciousEvents(limit = 10): Promise<AuditEvent[]> {
  const res = await fetch(`/api/security/suspicious?limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch suspicious events');
  return res.json();
}

async function fetchSecurityDevices(): Promise<SecurityDevice[]> {
  const res = await fetch('/api/security/devices');
  if (!res.ok) throw new Error('Failed to fetch devices');
  return res.json();
}

async function fetchSessions(): Promise<Session[]> {
  const res = await fetch('/api/security/sessions');
  if (!res.ok) throw new Error('Failed to fetch sessions');
  return res.json();
}

async function fetchSecurityRules(): Promise<SecurityRule[]> {
  const res = await fetch('/api/security/rules');
  if (!res.ok) throw new Error('Failed to fetch rules');
  return res.json();
}

async function fetchLockdownStatus(): Promise<LockdownStatus> {
  const res = await fetch('/api/security/lockdown');
  if (!res.ok) throw new Error('Failed to fetch lockdown status');
  return res.json();
}

async function fetchBlockedIPs(): Promise<BlockedIP[]> {
  const res = await fetch('/api/security/blocked-ips');
  if (!res.ok) throw new Error('Failed to fetch blocked IPs');
  return res.json();
}

// Helper functions
function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function getStateColor(state: string): { bg: string; text: string; border: string } {
  switch (state) {
    case 'lockdown':
      return { bg: 'bg-red-500/20', text: 'text-red-400', border: 'border-red-500/30' };
    case 'elevated':
      return { bg: 'bg-amber-500/20', text: 'text-amber-400', border: 'border-amber-500/30' };
    default:
      return { bg: 'bg-archie-success-glow/20', text: 'text-archie-success-glow', border: 'border-archie-success-glow/30' };
  }
}

// Components
function OverviewCard({
  title,
  value,
  subtitle,
  icon: Icon,
  status = 'normal',
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: any;
  status?: 'normal' | 'warning' | 'critical';
}) {
  const statusColors = {
    normal: 'border-border',
    warning: 'border-amber-500/50',
    critical: 'border-red-500/50',
  };

  const iconColors = {
    normal: 'text-archie-purple bg-archie-purple/20',
    warning: 'text-amber-400 bg-amber-500/20',
    critical: 'text-red-400 bg-red-500/20',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`
        relative overflow-hidden rounded-vault p-5
        bg-surface backdrop-blur-sm
        border ${statusColors[status]}
        shadow-lg
      `}
    >
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2.5 rounded-vault ${iconColors[status]}`}>
          <Icon className="w-5 h-5" />
        </div>
        <span className="text-xs text-ink-muted uppercase tracking-wider">{title}</span>
      </div>
      <div className="text-2xl font-bold text-white mb-1">{value}</div>
      {subtitle && <div className="text-sm text-ink-secondary">{subtitle}</div>}
    </motion.div>
  );
}

function SuspiciousEventCard({
  event,
  onBlockIP,
  onDismiss,
}: {
  event: AuditEvent;
  onBlockIP: (ip: string) => void;
  onDismiss: (id: number) => void;
}) {
  const time = new Date(event.timestamp);
  const rules = event.rules_triggered?.join(', ').toUpperCase() || 'UNKNOWN';
  const location = event.geo_city
    ? `${event.geo_city}, ${event.geo_country}`
    : event.geo_country || event.ip_address;

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="p-4 rounded-vault bg-red-500/10 border border-red-500/30"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-medium text-red-400 bg-red-500/20 px-2 py-0.5 rounded">
              {rules}
            </span>
          </div>
          <p className="text-sm text-white">{event.details || event.event_type}</p>
          <div className="flex items-center gap-3 mt-2 text-xs text-ink-muted">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {formatRelativeTime(time)}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {location}
            </span>
            <span className="flex items-center gap-1">
              <Globe className="w-3 h-3" />
              {event.ip_address}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onBlockIP(event.ip_address)}
            className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-400 text-xs transition-colors"
          >
            Block IP
          </button>
          <button
            onClick={() => onDismiss(event.id)}
            className="px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-surface-elevated text-ink-secondary text-xs transition-colors"
          >
            Dismiss
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function ActivityTable({
  events,
  isLoading,
}: {
  events: AuditEvent[];
  isLoading: boolean;
}) {
  const getStatusBadge = (event: AuditEvent) => {
    if (event.event_type.includes('failure')) {
      return <span className="px-2 py-0.5 rounded text-xs bg-red-500/20 text-red-400">Failed</span>;
    }
    if (event.suspicious) {
      return <span className="px-2 py-0.5 rounded text-xs bg-amber-500/20 text-amber-400">Suspicious</span>;
    }
    return <span className="px-2 py-0.5 rounded text-xs bg-archie-success-glow/20 text-archie-success-glow">Success</span>;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <RefreshCw className="w-6 h-6 text-archie-purple animate-spin" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="text-center py-12 text-ink-muted">
        No authentication events found
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="text-left text-xs text-ink-muted uppercase border-b border-border">
            <th className="pb-3 font-medium">Time</th>
            <th className="pb-3 font-medium">Event</th>
            <th className="pb-3 font-medium">Status</th>
            <th className="pb-3 font-medium">IP Address</th>
            <th className="pb-3 font-medium">Location</th>
            <th className="pb-3 font-medium">Device</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-700/30">
          {events.map((event) => {
            const time = new Date(event.timestamp);
            const location = event.geo_city
              ? `${event.geo_city}, ${event.geo_country}`
              : event.geo_country || '-';

            return (
              <tr key={event.id} className="text-sm">
                <td className="py-3 text-ink-secondary">{formatRelativeTime(time)}</td>
                <td className="py-3 text-white">
                  {event.event_type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </td>
                <td className="py-3">{getStatusBadge(event)}</td>
                <td className="py-3">
                  <code className="text-xs text-ink-secondary bg-surface-elevated px-2 py-0.5 rounded">
                    {event.ip_address}
                  </code>
                </td>
                <td className="py-3 text-ink-secondary">{location}</td>
                <td className="py-3 text-ink-secondary">
                  {event.device_id ? event.device_id.substring(0, 8) + '...' : '-'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DeviceCard({ device }: { device: SecurityDevice }) {
  const trustConfig: Record<string, { color: string; bg: string; icon: any }> = {
    trusted: { color: 'text-archie-success-glow', bg: 'bg-archie-success-glow/20', icon: ShieldCheck },
    known: { color: 'text-blue-400', bg: 'bg-blue-500/20', icon: Shield },
    new: { color: 'text-amber-400', bg: 'bg-amber-500/20', icon: ShieldAlert },
    blocked: { color: 'text-red-400', bg: 'bg-red-500/20', icon: ShieldOff },
  };

  const config = trustConfig[device.trust_level] || trustConfig.new;
  const TrustIcon = config.icon;

  return (
    <div className="p-4 rounded-vault bg-surface-elevated border border-border">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <Smartphone className="w-5 h-5 text-ink-secondary" />
          <div>
            <h4 className="font-medium text-white">{device.name}</h4>
            <span className="text-xs text-ink-muted">
              {device.last_seen_at
                ? `Last seen: ${formatRelativeTime(new Date(device.last_seen_at))}`
                : 'Never seen'}
            </span>
          </div>
        </div>
        <span className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs ${config.bg} ${config.color}`}>
          <TrustIcon className="w-3 h-3" />
          {device.trust_level}
        </span>
      </div>
      {device.last_known_ip && (
        <div className="text-xs text-ink-muted">
          IP: <code className="text-ink-secondary">{device.last_known_ip}</code>
        </div>
      )}
    </div>
  );
}

function SessionCard({
  session,
  onRevoke,
}: {
  session: Session;
  onRevoke: (id: string) => void;
}) {
  const location = session.geo_city
    ? `${session.geo_city}, ${session.geo_country}`
    : session.ip_address || '-';

  return (
    <div className={`p-4 rounded-vault border ${session.is_current ? 'bg-archie-purple/10 border-archie-purple/30' : 'bg-surface-elevated border-border'}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Key className={`w-5 h-5 ${session.is_current ? 'text-archie-purple' : 'text-ink-secondary'}`} />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-white">{session.device_name || 'Unknown Device'}</span>
              {session.is_current && (
                <span className="text-xs text-archie-purple bg-archie-purple/20 px-2 py-0.5 rounded">Current</span>
              )}
            </div>
            <div className="text-xs text-ink-muted mt-1">
              {session.last_activity
                ? `Active: ${formatRelativeTime(new Date(session.last_activity))}`
                : 'Unknown'} | {location}
            </div>
          </div>
        </div>
        {!session.is_current && (
          <button
            onClick={() => onRevoke(session.id)}
            className="px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-red-500/20 hover:text-red-400 text-ink-secondary text-xs transition-colors"
          >
            Revoke
          </button>
        )}
      </div>
    </div>
  );
}

function RuleToggle({
  rule,
  onToggle,
}: {
  rule: SecurityRule;
  onToggle: (id: string, enabled: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between p-4 rounded-vault bg-surface-elevated border border-border">
      <div>
        <h4 className="font-medium text-white">{rule.name}</h4>
        {rule.description && (
          <p className="text-xs text-ink-muted mt-1">{rule.description}</p>
        )}
      </div>
      <button
        onClick={() => onToggle(rule.id, !rule.enabled)}
        className={`relative w-12 h-6 rounded-full transition-colors ${
          rule.enabled ? 'bg-archie-purple' : 'bg-surface-elevated'
        }`}
      >
        <span
          className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
            rule.enabled ? 'left-7' : 'left-1'
          }`}
        />
      </button>
    </div>
  );
}

export default function SecurityPage() {
  const [overview, setOverview] = useState<SecurityOverview | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [suspiciousEvents, setSuspiciousEvents] = useState<AuditEvent[]>([]);
  const [devices, setDevices] = useState<SecurityDevice[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [rules, setRules] = useState<SecurityRule[]>([]);
  const [lockdown, setLockdown] = useState<LockdownStatus | null>(null);
  const [blockedIPs, setBlockedIPs] = useState<BlockedIP[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [eventsPage, setEventsPage] = useState(1);
  const [hasMoreEvents, setHasMoreEvents] = useState(false);

  const [expandedSections, setExpandedSections] = useState({
    activity: true,
    suspicious: true,
    devices: false,
    sessions: false,
    rules: false,
    lockdown: false,
  });

  const loadData = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setIsRefreshing(true);

    try {
      const [
        overviewRes,
        eventsRes,
        suspiciousRes,
        devicesRes,
        sessionsRes,
        rulesRes,
        lockdownRes,
        blockedRes,
      ] = await Promise.allSettled([
        fetchSecurityOverview(),
        fetchAuditEvents(1, 20),
        fetchSuspiciousEvents(10),
        fetchSecurityDevices(),
        fetchSessions(),
        fetchSecurityRules(),
        fetchLockdownStatus(),
        fetchBlockedIPs(),
      ]);

      if (overviewRes.status === 'fulfilled') setOverview(overviewRes.value);
      if (eventsRes.status === 'fulfilled') {
        setEvents(eventsRes.value.events);
        setHasMoreEvents(eventsRes.value.has_more);
      }
      if (suspiciousRes.status === 'fulfilled') setSuspiciousEvents(suspiciousRes.value);
      if (devicesRes.status === 'fulfilled') setDevices(devicesRes.value);
      if (sessionsRes.status === 'fulfilled') setSessions(sessionsRes.value);
      if (rulesRes.status === 'fulfilled') setRules(rulesRes.value);
      if (lockdownRes.status === 'fulfilled') setLockdown(lockdownRes.value);
      if (blockedRes.status === 'fulfilled') setBlockedIPs(blockedRes.value);

      setLastRefresh(new Date());
    } catch (error) {
      console.error('Failed to load security data:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleBlockIP = async (ip: string) => {
    const reason = prompt('Enter reason for blocking this IP:', 'Suspicious activity');
    if (!reason) return;

    try {
      const res = await fetch('/api/security/ip/block', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip_address: ip, reason }),
      });
      if (!res.ok) throw new Error('Failed to block IP');
      loadData(true);
    } catch (error) {
      console.error('Failed to block IP:', error);
    }
  };

  const handleUnblockIP = async (ip: string) => {
    if (!confirm(`Unblock ${ip}?`)) return;

    try {
      const res = await fetch('/api/security/ip/unblock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip_address: ip }),
      });
      if (!res.ok) throw new Error('Failed to unblock IP');
      loadData(true);
    } catch (error) {
      console.error('Failed to unblock IP:', error);
    }
  };

  const handleDismissEvent = async (eventId: number) => {
    try {
      const res = await fetch(`/api/security/events/${eventId}/review`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to dismiss event');
      setSuspiciousEvents((prev) => prev.filter((e) => e.id !== eventId));
      loadData(true);
    } catch (error) {
      console.error('Failed to dismiss event:', error);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    if (!confirm('Revoke this session?')) return;

    try {
      const res = await fetch(`/api/security/sessions/${sessionId}/revoke`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to revoke session');
      loadData(true);
    } catch (error) {
      console.error('Failed to revoke session:', error);
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!confirm('Revoke all other sessions?')) return;

    try {
      const res = await fetch('/api/security/sessions/revoke-all', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to revoke sessions');
      loadData(true);
    } catch (error) {
      console.error('Failed to revoke sessions:', error);
    }
  };

  const handleToggleRule = async (ruleId: string, enabled: boolean) => {
    try {
      const res = await fetch(`/api/security/rules/${ruleId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error('Failed to update rule');
      setRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, enabled } : r)));
    } catch (error) {
      console.error('Failed to toggle rule:', error);
      loadData(true);
    }
  };

  const handleEnableLockdown = async () => {
    const reason = prompt('Enter lockdown reason:', 'Manual lockdown');
    if (!reason) return;
    if (!confirm('Enable lockdown mode? This will block access from unknown IPs.')) return;

    try {
      const res = await fetch('/api/security/lockdown/enable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, whitelist_ips: [], whitelist_devices: [] }),
      });
      if (!res.ok) throw new Error('Failed to enable lockdown');
      loadData(true);
    } catch (error) {
      console.error('Failed to enable lockdown:', error);
    }
  };

  const handleDisableLockdown = async () => {
    if (!confirm('Disable lockdown mode?')) return;

    try {
      const res = await fetch('/api/security/lockdown/disable', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to disable lockdown');
      loadData(true);
    } catch (error) {
      console.error('Failed to disable lockdown:', error);
    }
  };

  const handleExport = async (format: 'json' | 'csv') => {
    try {
      const res = await fetch(`/api/security/export?format=${format}`);
      if (!res.ok) throw new Error('Failed to export');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `archie_audit_log.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export:', error);
    }
  };

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 text-archie-purple animate-spin mx-auto mb-4" />
          <p className="text-ink-secondary">Loading security data...</p>
        </div>
      </div>
    );
  }

  const stateColors = getStateColor(overview?.current_state || 'normal');

  return (
    <div className="p-6 space-y-6 min-h-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <ShieldAlert className="w-7 h-7 text-archie-purple" />
            Security Center
          </h1>
          {lastRefresh && (
            <p className="text-sm text-ink-muted mt-1">
              Last updated: {lastRefresh.toLocaleTimeString()}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-2">
            <button
              onClick={() => handleExport('json')}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface border border-border text-ink-secondary hover:text-ink hover:border-archie-purple/30 transition-colors text-sm"
            >
              <Download className="w-4 h-4" />
              JSON
            </button>
            <button
              onClick={() => handleExport('csv')}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface border border-border text-ink-secondary hover:text-ink hover:border-archie-purple/30 transition-colors text-sm"
            >
              <Download className="w-4 h-4" />
              CSV
            </button>
          </div>
          <motion.button
            onClick={() => loadData(true)}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface border border-border text-ink-secondary hover:text-ink hover:border-archie-purple/30 transition-colors disabled:opacity-50"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </motion.button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <OverviewCard
          title="Last Login"
          value={overview?.last_login ? formatRelativeTime(new Date(overview.last_login.timestamp)) : 'Never'}
          subtitle={
            overview?.last_login
              ? overview.last_login.geo_city
                ? `${overview.last_login.geo_city}, ${overview.last_login.geo_country}`
                : overview.last_login.ip
              : undefined
          }
          icon={LogIn}
        />
        <OverviewCard
          title="Failed Attempts"
          value={overview?.failed_attempts_24h || 0}
          subtitle="Last 24 hours"
          icon={XCircle}
          status={overview?.failed_attempts_24h && overview.failed_attempts_24h > 5 ? 'critical' : overview?.failed_attempts_24h && overview.failed_attempts_24h > 0 ? 'warning' : 'normal'}
        />
        <OverviewCard
          title="Suspicious Events"
          value={overview?.suspicious_events_7d || 0}
          subtitle="Last 7 days"
          icon={AlertTriangle}
          status={overview?.suspicious_events_7d && overview.suspicious_events_7d > 0 ? 'critical' : 'normal'}
        />
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`relative overflow-hidden rounded-vault p-5 bg-surface backdrop-blur-sm border shadow-lg ${stateColors.border}`}
        >
          <div className="flex items-start justify-between mb-3">
            <div className={`p-2.5 rounded-vault ${stateColors.bg}`}>
              <Shield className={`w-5 h-5 ${stateColors.text}`} />
            </div>
            <span className="text-xs text-ink-muted uppercase tracking-wider">System State</span>
          </div>
          <div className={`text-2xl font-bold mb-1 ${stateColors.text}`}>
            {overview?.current_state?.charAt(0).toUpperCase()}
            {overview?.current_state?.slice(1) || 'Normal'}
          </div>
          <div className="text-sm text-ink-secondary">
            {overview?.lockdown_enabled ? 'Lockdown active' : 'System normal'}
          </div>
        </motion.div>
      </div>

      {/* Suspicious Events */}
      {suspiciousEvents.length > 0 && (
        <div className="bg-surface backdrop-blur-sm rounded-vault border border-red-500/30 overflow-hidden">
          <button
            onClick={() => toggleSection('suspicious')}
            className="w-full flex items-center justify-between p-4 hover:bg-surface-elevated transition-colors"
          >
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400" />
              <span className="font-semibold text-white">Suspicious Activity</span>
              <span className="text-xs text-red-400 bg-red-500/20 px-2 py-0.5 rounded-full">
                {suspiciousEvents.length} alert{suspiciousEvents.length !== 1 ? 's' : ''}
              </span>
            </div>
            {expandedSections.suspicious ? (
              <ChevronDown className="w-5 h-5 text-ink-secondary" />
            ) : (
              <ChevronRight className="w-5 h-5 text-ink-secondary" />
            )}
          </button>
          <AnimatePresence>
            {expandedSections.suspicious && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="border-t border-border"
              >
                <div className="p-4 space-y-3">
                  {suspiciousEvents.map((event) => (
                    <SuspiciousEventCard
                      key={event.id}
                      event={event}
                      onBlockIP={handleBlockIP}
                      onDismiss={handleDismissEvent}
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Authentication Activity */}
      <div className="bg-surface backdrop-blur-sm rounded-vault border border-border overflow-hidden">
        <button
          onClick={() => toggleSection('activity')}
          className="w-full flex items-center justify-between p-4 hover:bg-surface-elevated transition-colors"
        >
          <div className="flex items-center gap-3">
            <Activity className="w-5 h-5 text-archie-purple" />
            <span className="font-semibold text-white">Authentication Activity</span>
          </div>
          {expandedSections.activity ? (
            <ChevronDown className="w-5 h-5 text-ink-secondary" />
          ) : (
            <ChevronRight className="w-5 h-5 text-ink-secondary" />
          )}
        </button>
        <AnimatePresence>
          {expandedSections.activity && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="border-t border-border"
            >
              <div className="p-4">
                <ActivityTable events={events} isLoading={false} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Devices */}
        <div className="bg-surface backdrop-blur-sm rounded-vault border border-border overflow-hidden">
          <button
            onClick={() => toggleSection('devices')}
            className="w-full flex items-center justify-between p-4 hover:bg-surface-elevated transition-colors"
          >
            <div className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-archie-purple" />
              <span className="font-semibold text-white">Devices</span>
              <span className="text-xs text-ink-muted bg-surface-elevated px-2 py-0.5 rounded-full">
                {devices.length}
              </span>
            </div>
            {expandedSections.devices ? (
              <ChevronDown className="w-5 h-5 text-ink-secondary" />
            ) : (
              <ChevronRight className="w-5 h-5 text-ink-secondary" />
            )}
          </button>
          <AnimatePresence>
            {expandedSections.devices && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="border-t border-border"
              >
                <div className="p-4 space-y-3">
                  {devices.length === 0 ? (
                    <p className="text-sm text-ink-muted text-center py-4">No devices</p>
                  ) : (
                    devices.map((device) => <DeviceCard key={device.id} device={device} />)
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Sessions */}
        <div className="bg-surface backdrop-blur-sm rounded-vault border border-border overflow-hidden">
          <button
            onClick={() => toggleSection('sessions')}
            className="w-full flex items-center justify-between p-4 hover:bg-surface-elevated transition-colors"
          >
            <div className="flex items-center gap-3">
              <Key className="w-5 h-5 text-archie-purple" />
              <span className="font-semibold text-white">Active Sessions</span>
              <span className="text-xs text-ink-muted bg-surface-elevated px-2 py-0.5 rounded-full">
                {sessions.length}
              </span>
            </div>
            {expandedSections.sessions ? (
              <ChevronDown className="w-5 h-5 text-ink-secondary" />
            ) : (
              <ChevronRight className="w-5 h-5 text-ink-secondary" />
            )}
          </button>
          <AnimatePresence>
            {expandedSections.sessions && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="border-t border-border"
              >
                <div className="p-4 space-y-3">
                  {sessions.length === 0 ? (
                    <p className="text-sm text-ink-muted text-center py-4">No active sessions</p>
                  ) : (
                    <>
                      {sessions.map((session) => (
                        <SessionCard key={session.id} session={session} onRevoke={handleRevokeSession} />
                      ))}
                      {sessions.filter((s) => !s.is_current).length > 0 && (
                        <button
                          onClick={handleRevokeAllSessions}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-vault bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 font-medium transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                          Revoke All Other Sessions
                        </button>
                      )}
                    </>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Security Rules */}
      <div className="bg-surface backdrop-blur-sm rounded-vault border border-border overflow-hidden">
        <button
          onClick={() => toggleSection('rules')}
          className="w-full flex items-center justify-between p-4 hover:bg-surface-elevated transition-colors"
        >
          <div className="flex items-center gap-3">
            <Settings className="w-5 h-5 text-archie-purple" />
            <span className="font-semibold text-white">Security Rules</span>
          </div>
          {expandedSections.rules ? (
            <ChevronDown className="w-5 h-5 text-ink-secondary" />
          ) : (
            <ChevronRight className="w-5 h-5 text-ink-secondary" />
          )}
        </button>
        <AnimatePresence>
          {expandedSections.rules && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="border-t border-border"
            >
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                {rules.map((rule) => (
                  <RuleToggle key={rule.id} rule={rule} onToggle={handleToggleRule} />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Danger Zone: Lockdown & Blocked IPs */}
      <div className="bg-surface backdrop-blur-sm rounded-vault border border-red-500/30 overflow-hidden">
        <button
          onClick={() => toggleSection('lockdown')}
          className="w-full flex items-center justify-between p-4 hover:bg-surface-elevated transition-colors"
        >
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-red-400" />
            <span className="font-semibold text-white">Danger Zone</span>
          </div>
          {expandedSections.lockdown ? (
            <ChevronDown className="w-5 h-5 text-ink-secondary" />
          ) : (
            <ChevronRight className="w-5 h-5 text-ink-secondary" />
          )}
        </button>
        <AnimatePresence>
          {expandedSections.lockdown && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="border-t border-border"
            >
              <div className="p-4 space-y-6">
                {/* Lockdown Controls */}
                <div>
                  <h3 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
                    <Lock className="w-5 h-5 text-red-400" />
                    Lockdown Mode
                  </h3>
                  <div className="flex items-center justify-between p-4 rounded-vault bg-surface-elevated border border-border">
                    <div>
                      <span className="text-white font-medium">System Lockdown</span>
                      <p className="text-xs text-ink-muted mt-1">Block access from unknown IPs and devices</p>
                      {lockdown?.enabled && lockdown.reason && (
                        <p className="text-xs text-red-400 mt-1">Reason: {lockdown.reason}</p>
                      )}
                    </div>
                    <span
                      className={`px-3 py-1.5 rounded-full text-sm font-medium ${
                        lockdown?.enabled
                          ? 'bg-red-500/20 text-red-400'
                          : 'bg-surface-elevated text-ink-secondary'
                      }`}
                    >
                      {lockdown?.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <div className="mt-3 flex gap-3">
                    {!lockdown?.enabled ? (
                      <button
                        onClick={handleEnableLockdown}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-vault bg-red-500 hover:bg-red-400 text-white font-medium transition-colors"
                      >
                        <Lock className="w-4 h-4" />
                        Enable Lockdown
                      </button>
                    ) : (
                      <button
                        onClick={handleDisableLockdown}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-vault bg-emerald-500 hover:bg-emerald-400 text-white font-medium transition-colors"
                      >
                        <Unlock className="w-4 h-4" />
                        Disable Lockdown
                      </button>
                    )}
                  </div>
                </div>

                {/* Blocked IPs */}
                <div>
                  <h3 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
                    <Ban className="w-5 h-5 text-red-400" />
                    Blocked IPs
                    <span className="text-xs text-ink-muted bg-surface-elevated px-2 py-0.5 rounded-full">
                      {blockedIPs.length}
                    </span>
                  </h3>
                  <div className="space-y-2">
                    {blockedIPs.length === 0 ? (
                      <p className="text-sm text-ink-muted text-center py-4">No blocked IPs</p>
                    ) : (
                      blockedIPs.map((ip) => (
                        <div
                          key={ip.ip_address}
                          className="flex items-center justify-between p-3 rounded-vault bg-surface-elevated"
                        >
                          <div>
                            <code className="text-white">{ip.ip_address}</code>
                            {ip.reason && <span className="text-xs text-ink-muted ml-2">{ip.reason}</span>}
                          </div>
                          <button
                            onClick={() => handleUnblockIP(ip.ip_address)}
                            className="px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-archie-success-glow/20 hover:text-archie-success-glow text-ink-secondary text-xs transition-colors"
                          >
                            Unblock
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
