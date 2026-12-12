import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { applyPageSeo } from '../lib/seo';

function resolveSafeRedirect(fallback = '/my-account'): string {
  try {
    const raw = new URLSearchParams(window.location.search).get('redirect') || '';
    if (raw.startsWith('/') && !raw.startsWith('//')) {
      return raw;
    }
  } catch {
    // ignore
  }
  return fallback;
}

export function LoginPage() {
  const { customer, loginCustomer, navigate } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: 'Customer Sign In – Kira Secret Skincare',
      description: 'Sign in to your Kira Secret Skincare account to manage addresses and view order history.',
      canonicalPath: '/login',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    if (customer) {
      navigate(resolveSafeRedirect('/my-account'));
    }
  }, [customer, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      await loginCustomer(email.trim(), password);
      navigate(resolveSafeRedirect('/my-account'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-8 space-y-6">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">Customer Account</p>
          <h1 className="mt-1 font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">Sign In</h1>
          <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8]">
            Access your saved delivery addresses, wishlist, and order history.
          </p>
        </div>

        {error && (
          <div
            id="login-error-alert"
            role="alert"
            className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3 rounded-md"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-identifier" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Email Address or Username
            </label>
            <input
              id="login-identifier"
              type="text"
              inputMode="email"
              autoComplete="username"
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'login-error-alert' : undefined}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'login-error-alert' : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md pl-3.5 pr-10 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 bg-[#2370F4] text-[#FFFFFF] text-sm font-medium rounded-md hover:bg-[#1B5CD1] transition-colors disabled:opacity-60"
          >
            {busy ? 'Please wait...' : 'Sign In'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between text-xs text-[#526075] dark:text-[#94A3B8]">
          <a
            href="/my-account/lost-password"
            onClick={(e) => {
              e.preventDefault();
              navigate('/my-account/lost-password');
            }}
            className="underline hover:text-[#172337] dark:hover:text-[#F8FAFC]"
          >
            Forgot password?
          </a>
          <a
            href="/register"
            onClick={(e) => {
              e.preventDefault();
              navigate('/register');
            }}
            className="underline hover:text-[#172337] dark:hover:text-[#F8FAFC]"
          >
            Create an account
          </a>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { customer, registerCustomerAccount, navigate } = useStore();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo({
      title: 'Create Account – Kira Secret Skincare',
      description: 'Create your Kira Secret Skincare customer account.',
      canonicalPath: '/register',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    if (customer) {
      navigate(resolveSafeRedirect('/my-account'));
    }
  }, [customer, navigate]);

  const hasLength = password.length >= 8;
  const hasMixed = /[A-Z]/.test(password) && /[0-9]/.test(password);
  const passwordMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please verify both password fields.');
      return;
    }

    setBusy(true);
    try {
      await registerCustomerAccount({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
      });
      navigate(resolveSafeRedirect('/my-account'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-8 space-y-6">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">Customer Registration</p>
          <h1 className="mt-1 font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">Create Account</h1>
          <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8]">
            Save shipping details for faster checkout and track orders across devices.
          </p>
        </div>

        {error && (
          <div
            id="register-error-alert"
            role="alert"
            className="bg-[#FEF2F2] dark:bg-[#3A1E1E] border border-[#FECACA] dark:border-[#7F2929] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3 rounded-md"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-first-name" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                First Name
              </label>
              <input
                id="reg-first-name"
                type="text"
                autoComplete="given-name"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
              />
            </div>
            <div>
              <label htmlFor="reg-last-name" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
                Last Name
              </label>
              <input
                id="reg-last-name"
                type="text"
                autoComplete="family-name"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Password (minimum 8 characters)
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                aria-invalid={Boolean(error)}
                aria-describedby="reg-password-hint"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md pl-3 py-2.5 pr-10 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p id="reg-password-hint" className="mt-1 text-[11px] text-[#526075] dark:text-[#94A3B8]">
              {!password
                ? 'Use at least 8 characters with uppercase letters and numbers.'
                : hasLength && hasMixed
                  ? 'Strong password strength.'
                  : hasLength
                    ? 'Good length — add an uppercase letter and number for stronger security.'
                    : `${8 - password.length} more characters required.`}
            </p>
          </div>

          <div>
            <label htmlFor="reg-confirm-password" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Confirm Password
            </label>
            <input
              id="reg-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={8}
              aria-invalid={passwordMismatch}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
            />
            {passwordMismatch && (
              <p className="mt-1 text-[11px] text-[#991B1B] dark:text-[#FCA5A5]">Passwords do not match.</p>
            )}
          </div>

          <button
            type="submit"
            disabled={busy || passwordMismatch}
            className="w-full py-3 bg-[#2370F4] text-[#FFFFFF] text-sm font-medium rounded-md hover:bg-[#1B5CD1] transition-colors disabled:opacity-60"
          >
            {busy ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D] text-xs text-[#526075] dark:text-[#94A3B8] text-center">
          Already have an account?{' '}
          <a
            href="/login"
            onClick={(e) => {
              e.preventDefault();
              navigate('/login');
            }}
            className="underline text-[#172337] dark:text-[#F8FAFC]"
          >
            Sign in
          </a>
        </div>
      </div>
    </div>
  );
}
