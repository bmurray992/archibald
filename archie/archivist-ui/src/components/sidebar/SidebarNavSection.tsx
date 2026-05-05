import { motion } from 'framer-motion';
import { SidebarNavItem } from './SidebarNavItem';
import type { NavSection } from './navConfig';

interface SidebarNavSectionProps {
  section: NavSection;
  collapsed: boolean;
}

export function SidebarNavSection({ section, collapsed }: SidebarNavSectionProps) {
  return (
    <div className="mb-4">
      {/* Section label - hidden when collapsed */}
      <motion.div
        initial={false}
        animate={{
          opacity: collapsed ? 0 : 1,
          height: collapsed ? 0 : 'auto',
        }}
        transition={{ duration: 0.2 }}
        className="overflow-hidden"
      >
        <span className="px-3 text-[10px] font-semibold text-slate-500 uppercase tracking-[0.08em]">
          {section.label}
        </span>
      </motion.div>

      {/* Nav items */}
      <nav className="mt-2 space-y-1">
        {section.items.map((item) => (
          <SidebarNavItem
            key={item.to}
            label={item.label}
            to={item.to}
            icon={item.icon}
            collapsed={collapsed}
          />
        ))}
      </nav>
    </div>
  );
}
