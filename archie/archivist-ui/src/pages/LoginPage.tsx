import { useState, useEffect, FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Lock, User, AlertCircle } from 'lucide-react';

// Archie brand mark — brazier holding Percy's flame.
// White bowl + gradient flame variant (suited for dark login bg).
// Source of truth: archie-logo/archie-color-light.svg
function ArchieLogo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 1024 1024" className={className}>
      <defs>
        <linearGradient id="archieFlameLogin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E5512C" />
          <stop offset="55%" stopColor="#F5793B" />
          <stop offset="100%" stopColor="#F9A825" />
        </linearGradient>
        <clipPath id="archieClipRimLogin">
          <path d="M 0 0 L 1024 0 L 1024 700 L 842 700 Q 512.0 750, 182 700 L 0 700 Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#archieClipRimLogin)">
        <g transform="translate(255.46 210.67) scale(1.6712 1.1141) translate(-396 -359)">
          <path transform="translate(486 371)" fill="url(#archieFlameLogin)" d="m0 0h1l1 29 3 17 7 25 10 25 14 29 16 27 16 23 11 15 9 12 16 21 14 18 14 19 13 18 13 20 10 18 8 16 9 19 9 25 6 24 4 24 1 11v26l-2 20-4 20-7 21-8 16-10 16-13 15-14 13-11 8-2-1 2-5 2-15v-15l-3-24-6-26-8-23-13-27-11-18-13-18-13-16-9-11-12-14-14-15-10-11-9-11-11-11-7-8-12-13-11-14-11-13-18-27-8-14-7-15-6-18-4-22v-36l3-21 7-25 8-22 10-20 10-16 10-13 12-14z" />
          <path transform="translate(466 707)" fill="url(#archieFlameLogin)" d="m0 0 4 3 2 28 4 20 5 15 8 17 12 19 13 17 13 16 13 17 11 15 10 15 11 19 11 23 6 18 4 17 2 21-1 22-4 20-6 17-8 15-8 11-10 11h-2l2-14v-16l-4-20-8-21-9-17-8-12-11-15-9-11-10-11-7-8-12-13-7-8-15-16-9-11-11-15-9-16-6-14-4-18v-23l4-20 9-24 10-20 15-22 7-9z" />
        </g>
      </g>
      <path d="M 182 700 Q 512.0 750, 842 700 Q 862 830.0, 702 920 L 322 920 Q 162 830.0, 182 700 Z" fill="#FFFFFF" />
    </svg>
  );
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [csrfToken, setCsrfToken] = useState('');

  // Fetch CSRF token on mount
  useEffect(() => {
    const fetchCsrfToken = async () => {
      try {
        const response = await fetch('/auth/csrf-token', {
          credentials: 'include',
        });
        if (response.ok) {
          const data = await response.json();
          setCsrfToken(data.csrf_token);
        }
      } catch (err) {
        console.error('Failed to fetch CSRF token:', err);
      }
    };
    fetchCsrfToken();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await fetch('/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username,
          password,
          rememberMe: true,
          csrf_token: csrfToken,
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || 'Invalid username or password');
      }

      const data = await response.json();

      // Store token in localStorage as backup
      if (data.token) {
        localStorage.setItem('archie_token', data.token);
      }

      // Redirect to next page or dashboard
      const next = searchParams.get('next') || '/dashboard';
      navigate(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg text-ink flex items-center justify-center p-4 relative overflow-hidden">
      {/* Radial purple-spark glow at top */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at top, rgba(91, 62, 157, 0.18), transparent 60%)',
        }}
      />

      {/* Login card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
        className="relative w-full max-w-md"
      >
        <div className="bg-surface border border-border rounded-vault px-6 py-8 space-y-6">
          {/* Logo and branding */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.3 }}
            className="flex flex-col items-center space-y-3"
          >
            {/* Logo with subtle orange-spark glow */}
            <motion.div
              className="relative"
              whileHover={{ scale: 1.02, rotate: 1 }}
              transition={{ duration: 0.2 }}
            >
              <ArchieLogo className="w-14 h-14" />
              <div className="absolute inset-0 bg-archie-orange/20 blur-xl rounded-full -z-10" />
            </motion.div>

            {/* Title */}
            <div className="text-center">
              <h1 className="text-xl font-header font-semibold text-ink uppercase tracking-[0.05em]">
                Welcome to Archie
              </h1>
              <p className="text-sm text-ink-secondary mt-1">
                Secure access to your memory archive
              </p>
            </div>
          </motion.div>

          {/* Login form */}
          <motion.form
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.3 }}
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            {/* Error message */}
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="flex items-center gap-2 px-3 py-2.5 rounded-vault bg-archie-error-glow/10 border border-archie-error-glow/30"
              >
                <AlertCircle className="w-4 h-4 text-archie-error-glow flex-shrink-0" />
                <p className="text-sm text-archie-error-glow">{error}</p>
              </motion.div>
            )}

            {/* Username field */}
            <div className="space-y-1.5">
              <label htmlFor="username" className="text-sm text-ink-secondary">
                Username
              </label>
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted">
                  <User className="w-4 h-4" />
                </div>
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  autoComplete="username"
                  required
                  className={`
                    w-full pl-10 pr-3 py-2.5
                    bg-surface-elevated text-ink placeholder-ink-muted
                    border ${error ? 'border-archie-error-glow' : 'border-border'}
                    rounded-vault text-sm
                    focus:outline-none focus:border-archie-purple
                    transition-colors duration-300 ease-archie
                  `}
                />
              </div>
            </div>

            {/* Password field */}
            <div className="space-y-1.5">
              <label htmlFor="password" className="text-sm text-ink-secondary">
                Password
              </label>
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  className={`
                    w-full pl-10 pr-10 py-2.5
                    bg-surface-elevated text-ink placeholder-ink-muted
                    border ${error ? 'border-archie-error-glow' : 'border-border'}
                    rounded-vault text-sm
                    focus:outline-none focus:border-archie-purple
                    transition-colors duration-300 ease-archie
                  `}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Submit button — BRAND.md primary: dark gradient + 12px + orange glow on hover */}
            <motion.button
              type="submit"
              disabled={isLoading || !username || !password}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.99 }}
              className="
                w-full py-2.5
                bg-archie-button-primary text-white
                rounded-vault
                text-sm font-medium
                hover:shadow-glow-orange
                transition-all duration-300 ease-archie
                disabled:opacity-50 disabled:cursor-not-allowed
              "
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  Signing in...
                </span>
              ) : (
                'Sign in'
              )}
            </motion.button>
          </motion.form>

          {/* Footer */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.3 }}
            className="pt-4 border-t border-border-subtle"
          >
            <p className="text-xs text-center text-ink-muted">
              Archie Memory Archivist
            </p>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
