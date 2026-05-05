import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { SidebarBrand } from './SidebarBrand';
import { SidebarNavSection } from './SidebarNavSection';
import { SidebarUserSection } from './SidebarUserSection';
import { archieNavSections } from './navConfig';
import { useAccountSettings } from '../../hooks/useSettings';

interface ArchieSidebarProps {
  className?: string;
}

export function ArchieSidebar({ className = '' }: ArchieSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [authProfile, setAuthProfile] = useState({ username: '', role: '' });
  const [profileLoading, setProfileLoading] = useState(true);
  const navigate = useNavigate();

  // Get account settings (includes display_name)
  const { data: accountSettings } = useAccountSettings();

  // Fetch auth profile for role information
  useEffect(() => {
    async function fetchProfile() {
      try {
        const response = await fetch('/auth/profile', {
          credentials: 'same-origin',
        });
        if (response.ok) {
          const data = await response.json();
          setAuthProfile({
            username: data.full_name || data.username,
            role: data.permissions?.includes('delete') ? 'Administrator' : 'User',
          });
        }
      } catch (error) {
        console.error('Failed to fetch profile:', error);
      } finally {
        setProfileLoading(false);
      }
    }
    fetchProfile();
  }, []);

  // Combine account settings and auth profile
  // Prefer display_name from settings over username from auth
  const user = {
    name: accountSettings?.display_name || authProfile.username,
    role: authProfile.role,
  };

  const handleOpenAccountSettings = () => {
    navigate('/settings');
  };

  const handleLogout = async () => {
    try {
      await fetch('/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
      });
      localStorage.removeItem('archie_token');
      window.location.href = '/auth/login';
    } catch (error) {
      console.error('Logout failed:', error);
      window.location.href = '/auth/login';
    }
  };

  return (
    <motion.aside
      initial={{ x: -20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.3 }}
      className={`flex flex-col h-screen sticky top-0 bg-slate-950/95 backdrop-blur-xl border-r border-slate-800/60 relative z-50 ${className}`}
      style={{
        width: collapsed ? '72px' : '260px',
        transition: 'width 0.2s ease-in-out',
      }}
    >
      {/* Brand section */}
      <SidebarBrand
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
      />

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto overflow-x-visible px-3 py-4 scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
        {archieNavSections.map((section) => (
          <SidebarNavSection
            key={section.label}
            section={section}
            collapsed={collapsed}
          />
        ))}
      </div>

      {/* User section */}
      <SidebarUserSection
        user={user}
        collapsed={collapsed}
        loading={profileLoading}
        onOpenAccountSettings={handleOpenAccountSettings}
        onLogout={handleLogout}
      />
    </motion.aside>
  );
}
