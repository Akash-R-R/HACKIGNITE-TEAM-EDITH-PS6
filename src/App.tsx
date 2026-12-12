import { AdminPanel } from './components/AdminPanel';
import { CitizenPanel } from './components/CitizenPanel';
import { CrisisMap } from './components/CrisisMap';
import { Header } from './components/Header';
import { OfflineDirectoryModal } from './components/OfflineDirectoryModal';
import { ShelterManagerPanel } from './components/ShelterManagerPanel';
import { FloodGuardProvider, useFloodGuard } from './context/FloodGuardContext';

function FloodGuardShell() {
  const { state } = useFloodGuard();

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <Header />

      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-12">
        <div className="flex flex-col lg:col-span-7 xl:col-span-8">
          <CrisisMap />
        </div>

        <aside className="lg:col-span-5 xl:col-span-4">
          {state.role === 'citizen' && <CitizenPanel />}
          {state.role === 'admin' && <AdminPanel />}
          {state.role === 'shelter_manager' && <ShelterManagerPanel />}
        </aside>
      </main>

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
