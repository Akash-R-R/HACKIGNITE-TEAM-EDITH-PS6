import {
  AlertTriangle,
  Building2,
  Database,
  Home,
  LogOut,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFloodGuard } from '../context/FloodGuardContext';
import type { UserRole } from '../types';

const WORKSPACE_META: Record<
  UserRole,
  { title: string; badgeClass: string; icon: typeof User }
> = {
  citizen: {
    title: 'Public Portal',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 ring-cyan-500/35',
    icon: User,
  },
  admin: {
    title: 'Emergency Control',
    badgeClass: 'bg-amber-500/15 text-amber-300 ring-amber-500/35',
    icon: ShieldCheck,
  },
  shelter_manager: {
    title: 'Relief Centre',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/35',
    icon: Building2,
  },
};

export function Header() {
  const { auth, logout } = useAuth();
  const {
    state,
    offlineCache,
    isBrowserOnline,
    simulatedOffline,
    isOfflineEffective,
    syncStatus,
    clearSyncNote,
    goHome,
    setSimulatedOffline,
    openOfflineDirectory,
    resetDemo,
  } = useFloodGuard();

  const meta = WORKSPACE_META[state.role];
  const WorkspaceIcon = meta.icon;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-5">
        {/* Brand + Workspace Title */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={goHome}
            title="Return to FLOODGUARD Central Home"
            className="flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/40">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight text-white">
                  FLOODGUARD
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300 ring-1 ring-amber-500/35">
                  <AlertTriangle className="h-2.5 w-2.5" />
                  Simulated &bull; Hubballi
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Disaster Relief &amp; Safe Routing</p>
            </div>
          </button>

          <span className="hidden sm:inline-block h-6 w-px bg-slate-800" aria-hidden="true" />

          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ring-1 ${meta.badgeClass}`}
          >
            <WorkspaceIcon className="h-3.5 w-3.5" />
            <span>{meta.title}</span>
          </span>
        </div>

        {/* Consistent Navigation & Utility Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={goHome}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-slate-700 hover:bg-slate-700 transition"
          >
            <Home className="h-3.5 w-3.5 text-cyan-400" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => openOfflineDirectory('shelters')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 ring-1 ring-slate-700 hover:bg-slate-700 transition"
          >
            <Database className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Saved Directory</span>
            <span className="sm:hidden">Directory</span>
          </button>

          <button
            type="button"
            onClick={() => setSimulatedOffline(!simulatedOffline)}
            title={
              isBrowserOnline
                ? 'Test how the app works without internet using saved offline data'
                : 'Your device is currently offline'
            }
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition ${isOfflineEffective
              ? 'bg-rose-500/20 text-rose-200 ring-rose-500/50 hover:bg-rose-500/30'
              : 'bg-emerald-500/15 text-emerald-200 ring-emerald-500/35 hover:bg-emerald-500/25'
              }`}
          >
            {isOfflineEffective ? (
              <WifiOff className="h-3.5 w-3.5" />
            ) : (
              <Wifi className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {!isBrowserOnline
                ? 'Offline'
                : simulatedOffline
                  ? 'Offline Mode (Test)'
                  : 'Online (Test Offline)'}
            </span>
          </button>

          <button
            type="button"
            onClick={resetDemo}
            title="Reset Hubballi demonstration data"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 ring-1 ring-slate-700 hover:bg-slate-700 hover:text-white transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset Demo</span>
          </button>

          {auth.status === 'authenticated' && auth.profile && (
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 text-xs ring-1 ring-slate-700">
              <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden max-w-[140px] truncate text-slate-200 sm:inline">
                {auth.email ?? auth.profile.role}
              </span>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex min-h-[28px] items-center gap-1 rounded bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30 transition"
              >
                <LogOut className="h-3 w-3" />
                <span>Log Out</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {syncStatus.note && (
        <div className="border-t border-amber-500/30 bg-amber-950/70 px-4 py-2 text-xs text-amber-100">
          <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2">
            <span>{syncStatus.note}</span>
            <button
              type="button"
              onClick={clearSyncNote}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-amber-200 hover:bg-amber-900/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {isOfflineEffective && (
        <div className="border-t border-rose-500/30 bg-rose-950/60 px-4 py-2 text-xs text-rose-100">
          <div className="mx-auto max-w-[1600px]">
            <strong>Offline Mode Active:</strong> Using saved browser data (synced{' '}
            {new Date(offlineCache.cachedAt).toLocaleTimeString()}). Relief centres, emergency
            contacts, road network, dangers, and local Dijkstra routing work offline.{' '}
            <span className="text-rose-200">
              Street map background tiles require internet unless already cached by your browser.
            </span>
          </div>
        </div>
      )}
    </header>
  );
}
