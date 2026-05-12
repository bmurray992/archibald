import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  User,
  Shield,
  Monitor,
  Palette,
  Bell,
  Plug,
  Database,
  Wrench,
} from 'lucide-react';
import { AccountSection } from '../components/settings/AccountSection';
import { SecuritySection } from '../components/settings/SecuritySection';
import { DevicesSection } from '../components/settings/DevicesSection';
import { AppearanceSection } from '../components/settings/AppearanceSection';
import { NotificationsSection } from '../components/settings/NotificationsSection';
import { IntegrationsSection } from '../components/settings/IntegrationsSection';
import { DataPrivacySection } from '../components/settings/DataPrivacySection';
import { AdvancedSection } from '../components/settings/AdvancedSection';

type SettingsSection =
  | 'account'
  | 'security'
  | 'devices'
  | 'appearance'
  | 'notifications'
  | 'integrations'
  | 'data'
  | 'advanced';

const settingsNav = [
  { id: 'account' as const, label: 'Account', icon: User },
  { id: 'security' as const, label: 'Security & Biometrics', icon: Shield },
  { id: 'devices' as const, label: 'Devices', icon: Monitor },
  { id: 'appearance' as const, label: 'Appearance', icon: Palette },
  { id: 'notifications' as const, label: 'Notifications', icon: Bell },
  { id: 'integrations' as const, label: 'Integrations', icon: Plug },
  { id: 'data' as const, label: 'Data & Privacy', icon: Database },
  { id: 'advanced' as const, label: 'Advanced', icon: Wrench },
];

export default function SettingsPage() {
  const [activeSection, setActiveSection] = useState<SettingsSection>('account');

  const renderSection = () => {
    switch (activeSection) {
      case 'account':
        return <AccountSection />;
      case 'security':
        return <SecuritySection />;
      case 'devices':
        return <DevicesSection />;
      case 'appearance':
        return <AppearanceSection />;
      case 'notifications':
        return <NotificationsSection />;
      case 'integrations':
        return <IntegrationsSection />;
      case 'data':
        return <DataPrivacySection />;
      case 'advanced':
        return <AdvancedSection />;
      default:
        return <AccountSection />;
    }
  };

  return (
    <div className="flex h-full">
      {/* Settings Sidebar */}
      <div className="w-64 flex-shrink-0 bg-surface p-4">
        <h2 className="text-lg font-semibold text-white mb-6 px-3">Settings</h2>
        <nav className="space-y-1">
          {settingsNav.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <motion.button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-vault text-sm font-medium transition-all relative ${
                  isActive
                    ? 'text-white bg-archie-purple/20'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface'
                }`}
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.98 }}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'text-archie-purple' : ''}`} />
                <span>{item.label}</span>
              </motion.button>
            );
          })}
        </nav>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto">
        <motion.div
          key={activeSection}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="p-6 max-w-4xl"
        >
          {renderSection()}
        </motion.div>
      </div>
    </div>
  );
}
