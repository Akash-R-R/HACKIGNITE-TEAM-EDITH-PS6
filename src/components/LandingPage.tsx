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
      accentBorder: 'hover:border-fg-caramel focus-within:border-fg-coffee',
      iconWrap: 'bg-fg-beige text-fg-coffee ring-fg-sand',
      buttonClass:
        'bg-fg-coffee text-fg-ivory hover:bg-fg-chocolate focus-visible:ring-fg-coffee',
    },
    {
      id: 'admin' as const,
      title: 'EMERGENCY CONTROL',
      description:
        'Monitor flood situations, verify citizen reports and manage affected roads.',
      buttonLabel: 'Open Emergency Control',
      icon: ShieldCheck,
      accentBorder: 'hover:border-fg-caramel focus-within:border-fg-coffee',
      iconWrap: 'bg-orange-50 text-orange-700 ring-orange-300',
      buttonClass:
        'bg-fg-coffee text-fg-ivory hover:bg-fg-chocolate focus-visible:ring-fg-coffee',
    },
    {
      id: 'shelter_manager' as const,
      title: 'RELIEF CENTRE',
      description:
        'Manage relief-centre occupancy, availability and essential supplies.',
      buttonLabel: 'Open Relief Centre',
      icon: Building2,
      accentBorder: 'hover:border-fg-caramel focus-within:border-fg-coffee',
      iconWrap: 'bg-emerald-50 text-emerald-700 ring-emerald-300',
      buttonClass:
        'bg-fg-coffee text-fg-ivory hover:bg-fg-chocolate focus-visible:ring-fg-coffee',
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-fg-cream text-fg-espresso">
      {/* Minimal Top Utility Bar */}
      <header className="border-b border-fg-chocolate bg-fg-espresso/95 text-fg-ivory backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-fg-caramel/25 text-fg-ivory ring-1 ring-fg-caramel/50">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-fg-ivory">
                  FLOODGUARD
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-200 ring-1 ring-amber-400/40">
                  <AlertTriangle className="h-3 w-3" />
                  Simulated Data &bull; Hubballi
                </span>
              </div>
              <p className="text-xs text-fg-sand">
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
                  ? 'bg-red-500/25 text-red-100 ring-red-400/50 hover:bg-red-500/35'
                  : 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/40 hover:bg-emerald-500/30'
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-fg-beige px-3 py-1.5 text-xs font-semibold text-fg-chocolate ring-1 ring-fg-sand hover:bg-fg-chocolate hover:text-fg-ivory transition"
            >
              <Database className="h-3.5 w-3.5" />
              <span>Emergency Directory</span>
            </button>

            {auth.status === 'authenticated' && auth.profile && (
              <div className="flex items-center gap-1.5 rounded-lg bg-fg-chocolate/80 px-2.5 py-1 text-xs ring-1 ring-fg-caramel/40">
                <UserCheck className="h-3.5 w-3.5 text-emerald-300" />
                <span className="max-w-[140px] truncate text-fg-ivory">
                  {auth.email ?? auth.profile.role}
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="ml-1 inline-flex items-center gap-1 rounded bg-red-500/25 px-2 py-0.5 text-[11px] font-semibold text-red-100 hover:bg-red-500/35 transition"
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
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-fg-beige px-3.5 py-1 text-xs font-semibold text-fg-coffee ring-1 ring-fg-sand">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Hubballi Flood Coordination Platform</span>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-fg-chocolate sm:text-5xl">
            Navigate Floods Safely. Coordinate Relief Clearly.
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-base text-fg-espresso sm:text-lg">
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
                className={`group flex flex-col justify-between rounded-2xl border border-fg-border bg-fg-ivory p-6 shadow-xl transition-all duration-200 hover:-translate-y-1 hover:shadow-2xl sm:p-7 ${ws.accentBorder}`}
              >
                <div>
                  <div
                    className={`mb-5 inline-flex h-14 w-14 items-center justify-center rounded-xl ring-1 transition-transform duration-200 group-hover:scale-105 ${ws.iconWrap}`}
                  >
                    <Icon className="h-7 w-7" aria-hidden="true" />
                  </div>

                  <h2 className="text-lg font-extrabold tracking-wide text-fg-chocolate">
                    {ws.title}
                  </h2>

                  <p className="mt-3 text-sm leading-relaxed text-fg-espresso">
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
                  className={`mt-8 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-md transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-fg-ivory ${ws.buttonClass}`}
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
      <footer className="border-t border-fg-border bg-fg-beige/70 px-4 py-4 text-center text-xs text-fg-warm-grey">
        <span>
          FLOODGUARD uses clearly labelled simulated demonstration data for Hubballi, Karnataka. In
          a real emergency in India, dial <strong className="text-fg-chocolate">112</strong>,{' '}
          <strong className="text-fg-chocolate">108</strong>, or{' '}
          <strong className="text-fg-chocolate">1077</strong>.
        </span>
      </footer>
    </div>
  );
}
