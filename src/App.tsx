import { Loader2, ShieldAlert } from 'lucide-react';
import { AccessDeniedPage } from './components/AccessDeniedPage';
import { CitizenWorkspace } from './components/CitizenWorkspace';
import { ControlRoomWorkspace } from './components/ControlRoomWorkspace';
import { Header } from './components/Header';
import { LandingPage } from './components/LandingPage';
import { OfflineDirectoryModal } from './components/OfflineDirectoryModal';
import { ReliefCentreWorkspace } from './components/ReliefCentreWorkspace';
import { StaffLoginPage } from './components/StaffLoginPage';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FloodGuardProvider } from './context/FloodGuardContext';

function FloodGuardShell() {
  const { routeView, routeDecision } = useAuth();

  if (routeDecision.outcome === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 text-slate-100">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900 px-8 py-7 text-center shadow-xl">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/40">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
            <span>Verifying staff session...</span>
          </div>
        </div>
      </div>
    );
  }

  if (routeDecision.outcome === 'render_landing') {
    return (
      <>
        <LandingPage />
        <OfflineDirectoryModal />
      </>
    );
  }

  if (routeDecision.outcome === 'require_login') {
    return <StaffLoginPage requestedView={routeView} />;
  }

  if (routeDecision.outcome === 'forbidden') {
    return (
      <AccessDeniedPage
        reason={
          routeDecision.reason ??
          'You do not have permission to access this FLOODGUARD workspace.'
        }
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <Header />

      {routeDecision.outcome === 'render_public' ? (
        <CitizenWorkspace />
      ) : routeDecision.outcome === 'render_emergency_control' ? (
        <ControlRoomWorkspace />
      ) : (
        <ReliefCentreWorkspace />
      )}

      <OfflineDirectoryModal />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <FloodGuardProvider>
        <FloodGuardShell />
      </FloodGuardProvider>
    </AuthProvider>
  );
}
