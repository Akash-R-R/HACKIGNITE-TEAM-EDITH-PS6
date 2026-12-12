import {
  AlertTriangle,
  Building2,
  Database,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  User,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useFloodGuard } from '../context/FloodGuardContext';
import type { UserRole } from '../types';

const ROLES: Array<{ id: UserRole; label: string; icon: typeof User }> = [
  { id: 'citizen', label: 'Public', icon: User },
  { id: 'admin', label: 'Emergency Control Room', icon: ShieldCheck },
  { id: 'shelter_manager', label: 'Relief Centre Staff', icon: Building2 },
];

export function Header() {
  const {
    state,
    offlineCache,
    isBrowserOnline,
    simulatedOffline,
    isOfflineEffective,
    setRole,
    setSimulatedOffline,
    openOfflineDirectory,
    resetDemo,
  } = useFloodGuard();

  const awaitingCount = state.hazards.filter((h) => h.status === 'pending').length;

  return (
    <header className="border-b border-slate-800 bg-slate-900/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-3 px-3 py-3 sm:px-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Brand + Simulated Data Badge */}
        <div className="flex items-start justify-between gap-3 sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/40">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-white">
                  FLOODGUARD
                </h1>
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-300 ring-1 ring-amber-500/35">
                  <AlertTriangle className="h-3 w-3" />
                  Simulated Data &bull; Hubballi
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300">
                Hubballi Relief Centres &amp; Safest Available Routes
              </p>
            </div>
          </div>
        </div>

        {/* Role Switcher */}
        <nav
          aria-label="Role Switcher"
          className="grid grid-cols-3 gap-1 rounded-xl bg-slate-950 p-1 ring-1 ring-slate-800 sm:inline-flex"
        >
          {ROLES.map(({ id, label, icon: Icon }) => {
            const active = state.role === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setRole(id)}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs sm:text-sm font-semibold transition ${
                  active
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
                {id === 'admin' && awaitingCount > 0 && (
                  <span className="ml-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold leading-none text-slate-950">
                    {awaitingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Offline / Directory / Reset Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSimulatedOffline(!simulatedOffline)}
            title={
              isBrowserOnline
                ? 'Test how the app works without internet using saved offline data'
                : 'Your device is currently offline'
            }
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition ${
              isOfflineEffective
                ? 'bg-rose-500/20 text-rose-200 ring-rose-500/50 hover:bg-rose-500/30'
                : 'bg-emerald-500/15 text-emerald-200 ring-emerald-500/35 hover:bg-emerald-500/25'
            }`}
          >
            {isOfflineEffective ? (
              <WifiOff className="h-4 w-4" />
            ) : (
              <Wifi className="h-4 w-4" />
            )}
            <span>
              {!isBrowserOnline
                ? 'Offline'
                : simulatedOffline
                  ? 'Offline Mode (Test)'
                  : 'Online (Test Offline)'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openOfflineDirectory('shelters')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 ring-1 ring-slate-700 hover:bg-slate-700"
          >
            <Database className="h-4 w-4 text-cyan-400" />
            <span>Saved Directory</span>
          </button>

          <button
            type="button"
            onClick={resetDemo}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 ring-1 ring-slate-700 hover:bg-slate-700 hover:text-white"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset Demo</span>
          </button>
        </div>
      </div>

      {isOfflineEffective && (
        <div className="border-t border-rose-500/30 bg-rose-950/60 px-4 py-2 text-xs sm:text-sm text-rose-100">
          <div className="mx-auto max-w-[1600px]">
            <strong>Offline Mode Active:</strong> Using saved phone/browser data (last updated{' '}
            {new Date(offlineCache.cachedAt).toLocaleTimeString()}). Relief centres, emergency
            contacts, road network, dangers, and safe route finding work offline.{' '}
            <span className="text-rose-200">
              Street map background tiles need internet unless already saved by your browser.
            </span>
          </div>
        </div>
      )}
    </header>
  );
}
