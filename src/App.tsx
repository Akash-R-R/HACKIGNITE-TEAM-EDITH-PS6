import { CitizenWorkspace } from './components/CitizenWorkspace';
import { ControlRoomWorkspace } from './components/ControlRoomWorkspace';
import { Header } from './components/Header';
import { LandingPage } from './components/LandingPage';
import { OfflineDirectoryModal } from './components/OfflineDirectoryModal';
import { ReliefCentreWorkspace } from './components/ReliefCentreWorkspace';
import { FloodGuardProvider, useFloodGuard } from './context/FloodGuardContext';

function FloodGuardShell() {
  const { state, isLandingPage } = useFloodGuard();

  if (isLandingPage) {
    return (
      <>
        <LandingPage />
        <OfflineDirectoryModal />
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <Header />

      {state.role === 'citizen' ? (
        <CitizenWorkspace />
      ) : state.role === 'admin' ? (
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
    <FloodGuardProvider>
      <FloodGuardShell />
    </FloodGuardProvider>
  );
}
