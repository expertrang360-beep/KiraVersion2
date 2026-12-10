import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { applyPageSeo } from '../lib/seo';

export function LoginPage() {
  const { customer, loginCustomer, navigate, showToast } = useStore();
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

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
      navigate('/my-account');
    }
  }, [customer, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetMessage(null);
    setBusy(true);

    try {
      if (mode === 'login') {
        await loginCustomer(email.trim(), password);
        navigate('/my-account');
      } else {
        const res = await apiRequest<{ message: string }>('/api/auth/password-reset', {
          method: 'POST',
          body: { email: email.trim() },
        });
        setResetMessage(res.message);
        showToast('Password reset request processed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-8 space-y-6">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0]">Customer Account</p>
          <h1 className="mt-1 font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB]">
            {mode === 'login' ? 'Sign In' : 'Reset Password'}
          </h1>
          <p className="mt-1 text-xs text-[#57534E] dark:text-[#B5ABA0]">
            {mode === 'login'
              ? 'Access your saved delivery addresses, wishlist, and order history.'
              : 'Enter your account email and WordPress will dispatch reset guidance.'}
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
        {resetMessage && (
          <div
            role="status"
            className="bg-[#F3EFE9] dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] text-[#1C1917] dark:text-[#F5F1EB] text-xs p-3 rounded-md"
          >
            {resetMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-identifier" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              {mode === 'login' ? 'Email Address or Username' : 'Email Address'}
            </label>
            <input
              id="login-identifier"
              type={mode === 'login' ? 'text' : 'email'}
              inputMode="email"
              autoComplete="username"
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'login-error-alert' : undefined}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3.5 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
            />
          </div>

          {mode === 'login' && (
            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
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
                  className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md pl-3.5 pr-10 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors disabled:opacity-60"
          >
            {busy
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : 'Send Reset Instructions'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#E6DFD5] dark:border-[#322C26] flex items-center justify-between text-xs text-[#57534E] dark:text-[#B5ABA0]">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setResetMessage(null);
              setMode(mode === 'login' ? 'reset' : 'login');
            }}
            className="underline hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
          >
            {mode === 'login' ? 'Forgot password?' : 'Back to sign in'}
          </button>
          <a
            href="/register"
            onClick={(e) => {
              e.preventDefault();
              navigate('/register');
            }}
            className="underline hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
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
      navigate('/my-account');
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
      navigate('/my-account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-8 space-y-6">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0]">Customer Registration</p>
          <h1 className="mt-1 font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB]">Create Account</h1>
          <p className="mt-1 text-xs text-[#57534E] dark:text-[#B5ABA0]">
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
              <label htmlFor="reg-first-name" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                First Name
              </label>
              <input
                id="reg-first-name"
                type="text"
                autoComplete="given-name"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
              />
            </div>
            <div>
              <label htmlFor="reg-last-name" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
                Last Name
              </label>
              <input
                id="reg-last-name"
                type="text"
                autoComplete="family-name"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
            />
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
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
                className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md pl-3 py-2.5 pr-10 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p id="reg-password-hint" className="mt-1 text-[11px] text-[#57534E] dark:text-[#B5ABA0]">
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
            <label htmlFor="reg-confirm-password" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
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
              className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
            />
            {passwordMismatch && (
              <p className="mt-1 text-[11px] text-[#991B1B] dark:text-[#FCA5A5]">Passwords do not match.</p>
            )}
          </div>

          <button
            type="submit"
            disabled={busy || passwordMismatch}
            className="w-full py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors disabled:opacity-60"
          >
            {busy ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#E6DFD5] dark:border-[#322C26] text-xs text-[#57534E] dark:text-[#B5ABA0] text-center">
          Already have an account?{' '}
          <a
            href="/login"
            onClick={(e) => {
              e.preventDefault();
              navigate('/login');
            }}
            className="underline text-[#1C1917] dark:text-[#F5F1EB]"
          >
            Sign in
          </a>
        </div>
      </div>
    </div>
  );
}
