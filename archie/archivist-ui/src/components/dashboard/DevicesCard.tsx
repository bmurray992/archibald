import { motion } from 'framer-motion';
import { Smartphone, Monitor, Laptop, Server, Wifi, WifiOff, Clock } from 'lucide-react';

interface Device {
  name: string;
  device_id: string;
  created_at: string;
  last_seen?: string;
  status: 'active' | 'inactive';
}

interface DevicesCardProps {
  devices: Device[];
}

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function getDeviceIcon(name: string) {
  const nameLower = (name || '').toLowerCase();
  if (nameLower.includes('percy')) return Monitor;
  if (nameLower.includes('phone') || nameLower.includes('mobile')) return Smartphone;
  if (nameLower.includes('laptop') || nameLower.includes('macbook')) return Laptop;
  if (nameLower.includes('server') || nameLower.includes('pi')) return Server;
  return Monitor;
}

export function DevicesCard({ devices }: DevicesCardProps) {
  const activeDevices = devices.filter(d => d.status === 'active');
  const inactiveDevices = devices.filter(d => d.status === 'inactive');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4 }}
      className="relative overflow-hidden rounded-2xl p-6 bg-slate-800/50 backdrop-blur-sm border border-slate-700/50"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-slate-400" />
          <h3 className="text-lg font-semibold text-white">Connected Devices</h3>
        </div>
        <span className="text-sm text-slate-400">
          {activeDevices.length} active
        </span>
      </div>

      <div className="space-y-3 max-h-48 overflow-y-auto">
        {devices.length === 0 ? (
          <div className="text-center text-slate-500 py-8 text-sm">
            No devices registered
          </div>
        ) : (
          devices.map((device, i) => {
            const DeviceIcon = getDeviceIcon(device.name);
            const isActive = device.status === 'active';

            return (
              <motion.div
                key={device.device_id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.45 + i * 0.05 }}
                className={`
                  flex items-center justify-between p-3 rounded-xl
                  ${isActive
                    ? 'bg-slate-700/30 border border-emerald-500/20'
                    : 'bg-slate-800/30 border border-slate-700/30'
                  }
                `}
              >
                <div className="flex items-center gap-3">
                  <div className={`
                    p-2 rounded-lg
                    ${isActive ? 'bg-emerald-500/20' : 'bg-slate-700/50'}
                  `}>
                    <DeviceIcon className={`
                      w-5 h-5
                      ${isActive ? 'text-emerald-400' : 'text-slate-500'}
                    `} />
                  </div>
                  <div>
                    <div className="text-white font-medium">{device.name}</div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Clock className="w-3 h-3" />
                      <span>
                        {device.last_seen
                          ? formatRelativeTime(device.last_seen)
                          : 'Never connected'
                        }
                      </span>
                    </div>
                  </div>
                </div>

                <div className={`
                  flex items-center gap-1.5 px-2 py-1 rounded-full text-xs
                  ${isActive
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-slate-700/50 text-slate-500'
                  }
                `}>
                  {isActive ? (
                    <>
                      <Wifi className="w-3 h-3" />
                      <span>Online</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3 h-3" />
                      <span>Offline</span>
                    </>
                  )}
                </div>
              </motion.div>
            );
          })
        )}
      </div>
    </motion.div>
  );
}
