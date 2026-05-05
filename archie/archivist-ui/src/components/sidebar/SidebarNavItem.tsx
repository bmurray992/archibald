import { useState, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';

interface SidebarNavItemProps {
  label: string;
  to: string;
  icon: LucideIcon;
  collapsed: boolean;
}

export function SidebarNavItem({ label, to, icon: Icon, collapsed }: SidebarNavItemProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [tooltipPos, setTooltipPos] = useState({ top: 0, left: 0 });
  const itemRef = useRef<HTMLAnchorElement>(null);

  const handleMouseEnter = () => {
    if (collapsed && itemRef.current) {
      const rect = itemRef.current.getBoundingClientRect();
      setTooltipPos({
        top: rect.top + rect.height / 2,
        left: rect.right + 8,
      });
      setShowTooltip(true);
    }
  };

  const handleMouseLeave = () => {
    setShowTooltip(false);
  };

  return (
    <>
      <NavLink
        ref={itemRef}
        to={to}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={({ isActive }: { isActive: boolean }) =>
          `flex items-center gap-2 px-2.5 py-2 rounded-lg transition-all duration-200 group relative ${
            isActive
              ? 'bg-purple-600/20 text-purple-300'
              : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
          }`
        }
      >
        {({ isActive }: { isActive: boolean }) => (
          <>
            {/* Icon */}
            <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-purple-400' : ''}`} />

            {/* Label - hidden when collapsed */}
            <motion.span
              initial={false}
              animate={{
                opacity: collapsed ? 0 : 1,
                width: collapsed ? 0 : 'auto',
              }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden whitespace-nowrap text-sm font-medium"
            >
              {label}
            </motion.span>
          </>
        )}
      </NavLink>

      {/* Tooltip rendered via portal to escape overflow clipping */}
      {collapsed && showTooltip && createPortal(
        <div
          className="fixed px-2 py-1 bg-slate-900 text-white text-xs rounded pointer-events-none whitespace-nowrap z-[9999] shadow-lg border border-slate-700"
          style={{
            top: tooltipPos.top,
            left: tooltipPos.left,
            transform: 'translateY(-50%)',
          }}
        >
          {label}
        </div>,
        document.body
      )}
    </>
  );
}
