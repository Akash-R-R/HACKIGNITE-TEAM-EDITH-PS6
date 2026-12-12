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
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-slate-900 p-6 text-center shadow-2xl sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/40">
          <ShieldOff className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-extrabold text-white">Access Denied</h1>
        <p className="mt-2 text-sm text-slate-300">{reason}</p>

        {auth.profile && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-1.5 text-xs text-slate-300 ring-1 ring-slate-800">
            <ShieldAlert className="h-3.5 w-3.5 text-cyan-400" />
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
              className="min-h-[44px] w-full rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-cyan-500 transition"
            >
              {ownWorkspace.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigateTo('landing')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Central Home</span>
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-rose-950/60 px-4 py-2 text-sm font-semibold text-rose-200 ring-1 ring-rose-500/40 hover:bg-rose-900/60 transition"
          >
            <LogOut className="h-4 w-4" />
            <span>Log Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
