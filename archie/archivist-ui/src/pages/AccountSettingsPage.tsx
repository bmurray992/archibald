import { useEffect, useState } from 'react';

type Device = { id: string; name: string; last_seen?: number };

export default function AccountSettingsPage() {
  const [profile, setProfile] = useState<any>(null);
  const [devices, setDevices] = useState<Device[]>([]);

  useEffect(() => {
    fetch('/auth/profile', { credentials: 'same-origin' })
      .then((res) => res.json())
      .then(setProfile)
      .catch(() => {});

    fetch('/api/auth/devices', { credentials: 'same-origin' })
      .then((res) => res.json())
      .then((data) => setDevices((data.devices as Device[]) || []))
      .catch(() => {});
  }, []);

  return (
    <div className="px-6 pt-6 space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-white">Account Settings</h1>
        <p className="text-sm text-ink-secondary">Manage your profile and approved devices.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-vault border border-border bg-surface p-4 shadow-lg">
          <h2 className="text-sm font-semibold text-white mb-2">Profile</h2>
          {profile ? (
            <div className="space-y-2 text-sm text-ink-secondary">
              <Row label="Name" value={profile.full_name || profile.username || '—'} />
              <Row label="Email" value={profile.email || '—'} />
              <Row label="Role" value={profile.permissions?.includes('delete') ? 'Administrator' : 'User'} />
            </div>
          ) : (
            <div className="text-ink-muted text-sm">Loading profile…</div>
          )}
        </div>

        <div className="rounded-vault border border-border bg-surface p-4 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-white">Approved Devices</h2>
            <a
              href="/web/archivist#devices"
              className="text-xs font-semibold text-archie-purple hover:text-archie-purple underline"
            >
              Manage
            </a>
          </div>
          <div className="space-y-2 text-sm text-ink-secondary">
            {devices.length === 0 && <div className="text-ink-muted">No devices registered.</div>}
            {devices.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-lg bg-surface px-3 py-2">
                <div>
                  <div className="font-semibold text-white">{d.name}</div>
                  <div className="text-xs text-ink-muted">
                    Last seen: {d.last_seen ? new Date(d.last_seen * 1000).toLocaleString() : '—'}
                  </div>
                </div>
                <span className="text-xs text-ink-muted">{d.id.slice(0, 6)}…</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1 last:border-b-0">
      <span className="text-ink-muted">{label}</span>
      <span className="font-medium text-white">{value}</span>
    </div>
  );
}
