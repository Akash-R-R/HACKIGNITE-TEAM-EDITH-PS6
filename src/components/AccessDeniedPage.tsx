import { ArrowLeft, LogOut, ShieldAlert, ShieldOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function AccessDeniedPage({ reason }: { reason: string }) {
  const { auth, navigateTo, logout } = useAuth();

  const ownWorkspace =
    auth.profile?.role === 'emergency_control'
      ? { view: 'emergency_control' as const, label: 'Go to Emergency Control' }
      : auth.profile?.role === 'relief_staff'
        ? { view: 'relief_centre' as const, label: 'Go to Relief Centre' }
        : null;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-fg-cream px-4 text-fg-espresso">
      <div className="w-full max-w-md rounded-2xl border border-red-300 bg-fg-ivory p-6 text-center shadow-2xl sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600 ring-1 ring-red-300">
          <ShieldOff className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-extrabold text-fg-chocolate">Access Denied</h1>
        <p className="mt-2 text-sm text-fg-espresso">{reason}</p>

        {auth.profile && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-fg-beige px-3 py-1.5 text-xs text-fg-chocolate ring-1 ring-fg-border">
            <ShieldAlert className="h-3.5 w-3.5 text-fg-coffee" />
            <span>
              Signed in as <strong>{auth.email}</strong> ({auth.profile.role})
            </span>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {ownWorkspace && (
            <button
              type="button"
              onClick={() => navigateTo(ownWorkspace.view)}
              className="min-h-[44px] w-full rounded-xl bg-fg-coffee px-4 py-2.5 text-sm font-bold text-fg-ivory hover:bg-fg-chocolate transition"
            >
              {ownWorkspace.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigateTo('landing')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-fg-beige px-4 py-2 text-sm font-semibold text-fg-chocolate ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory transition"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Central Home</span>
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 ring-1 ring-red-300 hover:bg-red-100 transition"
          >
            <LogOut className="h-4 w-4" />
            <span>Log Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
