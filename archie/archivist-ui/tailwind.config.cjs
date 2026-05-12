/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        archie: {
          purple: '#5B3E9D',
          orange: '#F5793B',
          dark: '#1C1C1E',
          gray: '#D2D3D9',
          'success-glow': '#10B981',
          'error-glow': '#EF4444',
        },
        bg: 'var(--archie-bg)',
        surface: 'var(--archie-surface)',
        'surface-elevated': 'var(--archie-surface-elevated)',
        soft: 'var(--archie-soft)',
        border: 'var(--archie-border)',
        'border-subtle': 'var(--archie-border-subtle)',
        ink: 'var(--archie-text)',
        'ink-secondary': 'var(--archie-text-secondary)',
        'ink-muted': 'var(--archie-text-muted)',
      },
      fontFamily: {
        header: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        body: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        sm: '6px',
        md: '8px',
        vault: '12px',
        lg: '16px',
        modal: '28px',
      },
      transitionTimingFunction: {
        archie: 'cubic-bezier(.4, 0, .2, 1)',
      },
      boxShadow: {
        'glow-orange': '0 0 12px rgba(245, 121, 59, 0.20)',
        'glow-orange-dark': '0 0 10px rgba(245, 121, 59, 0.18)',
      },
      backgroundImage: {
        'archie-button-primary':
          'linear-gradient(135deg, #2A2A2D 0%, #1C1C1E 100%)',
        'archie-purple-gradient':
          'linear-gradient(135deg, #8B5CF6 0%, #5B3E9D 50%, #4C1D95 100%)',
        'archie-flame':
          'linear-gradient(180deg, #E5512C 0%, #F5793B 55%, #F9A825 100%)',
      },
    },
  },
  plugins: [],
};
