import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface SidebarBrandProps {
  collapsed: boolean;
  onToggle: () => void;
}

// Archie brand mark — brazier holding Percy's flame.
// White bowl + gradient flame variant (suited for dark sidebar bg).
// Source of truth: archie-logo/archie-color-light.svg
function ArchieLogo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 1024 1024" className={className}>
      <defs>
        <linearGradient id="archieFlameSidebar" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E5512C" />
          <stop offset="55%" stopColor="#F5793B" />
          <stop offset="100%" stopColor="#F9A825" />
        </linearGradient>
        <clipPath id="archieClipRimSidebar">
          <path d="M 0 0 L 1024 0 L 1024 700 L 842 700 Q 512.0 750, 182 700 L 0 700 Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#archieClipRimSidebar)">
        <g transform="translate(255.46 210.67) scale(1.6712 1.1141) translate(-396 -359)">
          <path transform="translate(486 371)" fill="url(#archieFlameSidebar)" d="m0 0h1l1 29 3 17 7 25 10 25 14 29 16 27 16 23 11 15 9 12 16 21 14 18 14 19 13 18 13 20 10 18 8 16 9 19 9 25 6 24 4 24 1 11v26l-2 20-4 20-7 21-8 16-10 16-13 15-14 13-11 8-2-1 2-5 2-15v-15l-3-24-6-26-8-23-13-27-11-18-13-18-13-16-9-11-12-14-14-15-10-11-9-11-11-11-7-8-12-13-11-14-11-13-18-27-8-14-7-15-6-18-4-22v-36l3-21 7-25 8-22 10-20 10-16 10-13 12-14z" />
          <path transform="translate(466 707)" fill="url(#archieFlameSidebar)" d="m0 0 4 3 2 28 4 20 5 15 8 17 12 19 13 17 13 16 13 17 11 15 10 15 11 19 11 23 6 18 4 17 2 21-1 22-4 20-6 17-8 15-8 11-10 11h-2l2-14v-16l-4-20-8-21-9-17-8-12-11-15-9-11-10-11-7-8-12-13-7-8-15-16-9-11-11-15-9-16-6-14-4-18v-23l4-20 9-24 10-20 15-22 7-9z" />
        </g>
      </g>
      <path d="M 182 700 Q 512.0 750, 842 700 Q 862 830.0, 702 920 L 322 920 Q 162 830.0, 182 700 Z" fill="#FFFFFF" />
    </svg>
  );
}

export function SidebarBrand({ collapsed, onToggle }: SidebarBrandProps) {
  return (
    <div className="flex items-center justify-between p-4 border-b border-white/10">
      {/* Logo and brand - hidden when collapsed */}
      <motion.div
        initial={false}
        animate={{
          opacity: collapsed ? 0 : 1,
          width: collapsed ? 0 : 'auto',
        }}
        transition={{ duration: 0.2 }}
        className="flex items-center gap-3 overflow-hidden"
      >
        {/* Archie brand mark (white-bowl variant for purple sidebar) */}
        <div className="relative flex-shrink-0">
          <ArchieLogo className="w-10 h-10" />
          {/* Subtle orange spark glow */}
          <div className="absolute inset-0 bg-archie-orange/25 blur-xl rounded-full -z-10" />
        </div>

        {/* Brand wordmark — Space Grotesk semibold, uppercase, tracked */}
        <div className="whitespace-nowrap font-header">
          <h1 className="text-lg font-semibold text-white uppercase tracking-[0.05em]">
            Archie
          </h1>
          <p className="text-xs text-white/65">Memory Archivist</p>
        </div>
      </motion.div>

      {/* Collapse toggle button */}
      <motion.button
        onClick={onToggle}
        className="p-1.5 rounded-vault hover:bg-white/10 transition-colors text-white/65 hover:text-white"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? (
          <ChevronRight className="w-4 h-4" />
        ) : (
          <ChevronLeft className="w-4 h-4" />
        )}
      </motion.button>
    </div>
  );
}
