import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Database,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFloodGuard } from '../context/FloodGuardContext';

export function LandingPage() {
  const { auth, navigateTo, logout } = useAuth();
  const {
    openOfflineDirectory,
    isBrowserOnline,
    simulatedOffline,
    isOfflineEffective,
    setSimulatedOffline,
  } = useFloodGuard();

  const workspaces = [
    {
      id: 'citizen' as const,
      title: 'PUBLIC / CITIZEN',
      description:
        'Find assistance, report flood hazards and discover nearby relief centres.',
      buttonLabel: 'Enter Public Portal',
      icon: User,
      accentBorder: 'hover:border-cyan-400/70 focus-within:border-cyan-400',
      iconWrap: 'bg-cyan-500/15 text-cyan-400 ring-cyan-500/40',
      buttonClass:
        'bg-cyan-600 text-white hover:bg-cyan-500 focus-visible:ring-cyan-400',
    },
    {
      id: 'admin' as const,
      title: 'EMERGENCY CONTROL',
      description:
        'Monitor flood situations, verify citizen reports and manage affected roads.',
      buttonLabel: 'Open Emergency Control',
      icon: ShieldCheck,
      accentBorder: 'hover:border-amber-400/70 focus-within:border-amber-400',
      iconWrap: 'bg-amber-500/15 text-amber-300 ring-amber-500/40',
      buttonClass:
        'bg-amber-600 text-white hover:bg-amber-500 focus-visible:ring-amber-400',
    },
    {
      id: 'shelter_manager' as const,
      title: 'RELIEF CENTRE',
      description:
        'Manage relief-centre occupancy, availability and essential supplies.',
      buttonLabel: 'Open Relief Centre',
      icon: Building2,
      accentBorder: 'hover:border-emerald-400/70 focus-within:border-emerald-400',
      iconWrap: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/40',
      buttonClass:
        'bg-emerald-600 text-white hover:bg-emerald-500 focus-visible:ring-emerald-400',
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      {/* Minimal Top Utility Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/40">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-white">
                  FLOODGUARD
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-300 ring-1 ring-amber-500/35">
                  <AlertTriangle className="h-3 w-3" />
                  Simulated Data &bull; Hubballi
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Hubballi Disaster Relief &amp; Safe Navigation
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                isOfflineEffective
                  ? 'bg-rose-500/20 text-rose-200 ring-rose-500/50 hover:bg-rose-500/30'
                  : 'bg-emerald-500/15 text-emerald-200 ring-emerald-500/35 hover:bg-emerald-500/25'
              }`}
            >
              {isOfflineEffective ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              <span>
                {!isBrowserOnline
                  ? 'Offline'
                  : simulatedOffline
                    ? 'Offline Mode (Test)'
                    : 'Online'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openOfflineDirectory('contacts')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700 hover:text-white transition"
            >
              <Database className="h-3.5 w-3.5 text-cyan-400" />
              <span>Emergency Directory</span>
            </button>

            {auth.status === 'authenticated' && auth.profile && (
              <div className="flex items-center gap-1.5 rounded-lg bg-slate-800/90 px-2.5 py-1 text-xs ring-1 ring-slate-700">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span className="max-w-[140px] truncate text-slate-200">
                  {auth.email ?? auth.profile.role}
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="ml-1 inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30 transition"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Log Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Centered Hero & Three Distinct Workspace Cards */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 lg:py-16">
        <section className="mx-auto max-w-3xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-cyan-300 ring-1 ring-cyan-500/30">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Hubballi Flood Coordination Platform</span>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Navigate Floods Safely. Coordinate Relief Clearly.
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-300 sm:text-lg">
            FLOODGUARD connects citizens with verified flood-safe evacuation routes, enables rapid
            hazard confirmation by emergency teams, and tracks live relief-centre capacity.
          </p>
        </section>

        {/* Three Large, Visually Distinct Workspace Cards */}
        <section
          aria-label="Choose a workspace"
          className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3 lg:mt-12"
        >
          {workspaces.map((ws) => {
            const Icon = ws.icon;
            return (
              <article
                key={ws.id}
                className={`group flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/95 p-6 shadow-xl transition-all duration-200 hover:-translate-y-1 hover:shadow-2xl sm:p-7 ${ws.accentBorder}`}
              >
                <div>
                  <div
                    className={`mb-5 inline-flex h-14 w-14 items-center justify-center rounded-xl ring-1 transition-transform duration-200 group-hover:scale-105 ${ws.iconWrap}`}
                  >
                    <Icon className="h-7 w-7" aria-hidden="true" />
                  </div>

                  <h2 className="text-lg font-extrabold tracking-wide text-white">
                    {ws.title}
                  </h2>

                  <p className="mt-3 text-sm leading-relaxed text-slate-300">
                    {ws.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    navigateTo(
                      ws.id === 'citizen'
                        ? 'public'
                        : ws.id === 'admin'
                          ? 'emergency_control'
                          : 'relief_centre',
                    )
                  }
                  className={`mt-8 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-md transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 ${ws.buttonClass}`}
                >
                  <span>{ws.buttonLabel}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </article>
            );
          })}
        </section>
      </main>

      {/* Subtle Safety & Simulation Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-900/60 px-4 py-4 text-center text-xs text-slate-400">
        <span>
          FLOODGUARD uses clearly labelled simulated demonstration data for Hubballi, Karnataka. In
          a real emergency in India, dial <strong className="text-slate-200">112</strong>,{' '}
          <strong className="text-slate-200">108</strong>, or{' '}
          <strong className="text-slate-200">1077</strong>.
        </span>
      </footer>
    </div>
  );
}
