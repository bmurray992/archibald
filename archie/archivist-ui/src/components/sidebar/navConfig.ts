import {
  LayoutDashboard,
  FolderOpen,
  Brain,
  Database,
  Activity,
  Shield,
  ShieldAlert,
  Lock,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const archieNavSections: NavSection[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Life',
    items: [
      { label: 'Files', to: '/files', icon: FolderOpen },
      { label: 'Memories', to: '/memories', icon: Brain },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Backups', to: '/backups', icon: Database },
      { label: 'System', to: '/system', icon: Activity },
      { label: 'Security', to: '/security', icon: ShieldAlert },
      { label: 'Vault', to: '/vault', icon: Lock },
    ],
  },
];
