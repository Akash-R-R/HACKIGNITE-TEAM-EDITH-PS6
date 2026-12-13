import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldAlert,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppRouteView } from '../types';

export function StaffLoginPage({
  requestedView,
}: {
  requestedView: AppRouteView;
}) {
  const { auth, supabaseConfigured, login, navigateTo, clearAuthError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const targetLabel =
    requestedView === 'emergency_control'
      ? 'Emergency Control'
      : requestedView === 'relief_centre'
        ? 'Relief Centre'
        : 'Staff Portal';

  const displayError = localError || auth.errorMessage;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!email.trim()) {
      setLocalError('Please enter your staff email address.');
      return;
    }
    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    const result = await login(email, password);
    setSubmitting(false);

    if (!result.ok) {
      setLocalError(result.error);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-fg-cream text-fg-espresso">
      <header className="border-b border-fg-chocolate bg-fg-espresso/95 text-fg-ivory">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => navigateTo('landing')}
            className="flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-caramel"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-fg-caramel/25 text-fg-ivory ring-1 ring-fg-caramel/50">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight text-fg-ivory">
                FLOODGUARD
              </span>
              <p className="text-[11px] text-fg-sand">Hubballi Authorised Staff Portal</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('landing')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-fg-beige px-3 py-1.5 text-xs font-semibold text-fg-chocolate ring-1 ring-fg-sand hover:bg-fg-chocolate hover:text-fg-ivory transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-2xl border border-fg-border bg-fg-ivory p-6 shadow-2xl sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-fg-beige text-fg-coffee ring-1 ring-fg-sand">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-extrabold text-fg-chocolate">
              Sign in to {targetLabel}
            </h1>
            <p className="mt-1.5 text-xs text-fg-warm-grey">
              Restricted to authorised Hubballi Emergency Control and Relief Centre staff accounts.
              You will be routed to the workspace matching your verified database role.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="staff-email" className="mb-1.5 block text-xs font-semibold text-fg-espresso">
                Staff Email
              </label>
              <input
                id="staff-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@floodguard.local"
                className="min-h-[44px] w-full rounded-lg border border-fg-border bg-fg-ivory px-3.5 py-2.5 text-sm text-fg-chocolate placeholder:text-fg-warm-grey focus:border-fg-coffee focus:outline-none focus:ring-1 focus:ring-fg-coffee"
              />
            </div>

            <div>
              <label htmlFor="staff-password" className="mb-1.5 block text-xs font-semibold text-fg-espresso">
                Password
              </label>
              <div className="relative">
                <input
                  id="staff-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="min-h-[44px] w-full rounded-lg border border-fg-border bg-fg-ivory py-2.5 pl-3.5 pr-11 text-sm text-fg-chocolate placeholder:text-fg-warm-grey focus:border-fg-coffee focus:outline-none focus:ring-1 focus:ring-fg-coffee"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-fg-warm-grey hover:bg-fg-beige hover:text-fg-chocolate"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {displayError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{displayError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !supabaseConfigured}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-fg-coffee px-4 py-3 text-sm font-bold text-fg-ivory shadow hover:bg-fg-chocolate disabled:cursor-not-allowed disabled:opacity-60 transition"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying credentials...</span>
                </>
              ) : (
                <span>Log In</span>
              )}
            </button>
          </form>

          <div className="mt-6 border-t border-fg-border pt-4 text-center">
            <p className="text-xs text-fg-warm-grey">
              Looking for evacuation routes or shelter availability?
            </p>
            <button
              type="button"
              onClick={() => navigateTo('public')}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-fg-coffee hover:text-fg-chocolate"
            >
              <User className="h-3.5 w-3.5" />
              <span>Enter Public Portal (No login required)</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
