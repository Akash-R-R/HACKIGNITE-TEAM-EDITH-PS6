import { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  HeartPulse,
  LayoutDashboard,
  Lock,
  MapPin,
  Package,
  Power,
  Save,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFloodGuard } from '../context/FloodGuardContext';
import type { ManagerTab, ShelterStatus, SupplyLevel } from '../types';
import { CrisisMap } from './CrisisMap';

function formatSupplyLabel(level: SupplyLevel): string {
  if (level === 'critical') return 'Running Low';
  if (level === 'low') return 'Low';
  return 'Adequate';
}

function getSupplyBadgeClasses(level: SupplyLevel): string {
  if (level === 'critical') return 'bg-red-100 text-red-800 ring-1 ring-red-300';
  if (level === 'low') return 'bg-orange-100 text-orange-800 ring-1 ring-orange-300';
  return 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300';
}

export function ReliefCentreWorkspace() {
  const { auth } = useAuth();
  const {
    state,
    managerTab,
    setManagerTab,
    setActiveShelterManagerId,
    updateShelter,
    routeResult,
    focusMapAt,
    privateCentreNote,
    savePrivateCentreNote,
  } = useFloodGuard();

  const assignedCentreId =
    auth.profile?.role === 'relief_staff' ? auth.profile.assignedCentreId : null;
  const selectableShelters = assignedCentreId
    ? state.shelters.filter((s) => s.id === assignedCentreId)
    : state.shelters;
  const effectiveShelters =
    selectableShelters.length > 0 ? selectableShelters : state.shelters;

  const shelter =
    effectiveShelters.find((s) => s.id === state.activeShelterManagerId) ??
    effectiveShelters[0];

  const [notesDraft, setNotesDraft] = useState(shelter?.managerNotes ?? '');
  const [notesSaved, setNotesSaved] = useState(false);
  const [privateNotesDraft, setPrivateNotesDraft] = useState(
    privateCentreNote?.internalShiftNotes ?? '',
  );
  const [staffHeadcountDraft, setStaffHeadcountDraft] = useState(
    privateCentreNote?.staffHeadcount ?? 4,
  );
  const [privateSaveStatus, setPrivateSaveStatus] = useState<string | null>(null);

  useEffect(() => {
    setNotesDraft(shelter?.managerNotes ?? '');
    setNotesSaved(false);
  }, [shelter?.id, shelter?.managerNotes]);

  useEffect(() => {
    if (privateCentreNote) {
      setPrivateNotesDraft(privateCentreNote.internalShiftNotes);
      setStaffHeadcountDraft(privateCentreNote.staffHeadcount);
    }
  }, [privateCentreNote]);

  if (!shelter) return null;

  const availableBeds = Math.max(0, shelter.totalBeds - shelter.occupiedBeds);
  const occupancyPct = Math.round((shelter.occupiedBeds / shelter.totalBeds) * 100);
  const isEligibleForCitizens = shelter.status === 'open' && availableBeds > 0;

  const navItems: Array<{ id: ManagerTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Centre Overview', icon: LayoutDashboard },
    { id: 'occupancy', label: 'Occupancy & Capacity', icon: Users },
    { id: 'food', label: 'Food Supplies', icon: Package },
    { id: 'medical', label: 'Medical Supplies', icon: HeartPulse },
    { id: 'availability', label: 'Centre Availability', icon: Power },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-5 px-3 py-4 sm:px-5 sm:py-5">
      {/* Persistent Selected Centre Header Bar */}
      <section className="flex flex-col gap-3 rounded-xl border border-fg-border bg-fg-ivory p-4 shadow-md sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-fg-warm-grey">
                Managing Relief Centre
              </span>
              <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800 ring-1 ring-orange-300">
                SIMULATED
              </span>
            </div>
            <h1 className="text-base font-bold text-fg-chocolate sm:text-lg">{shelter.name}</h1>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="workspace-shelter-select" className="sr-only">
            Select Relief Centre
          </label>
          {assignedCentreId && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-300">
              <Lock className="h-3 w-3" />
              <span>Assigned Centre</span>
            </span>
          )}
          <select
            id="workspace-shelter-select"
            value={shelter.id}
            disabled={Boolean(assignedCentreId)}
            onChange={(e) => setActiveShelterManagerId(e.target.value)}
            className="min-h-[40px] rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm font-medium text-fg-chocolate focus:border-fg-coffee focus:outline-none disabled:opacity-90"
          >
            {effectiveShelters.map((s) => {
              const free = Math.max(0, s.totalBeds - s.occupiedBeds);
              return (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.status.toUpperCase()} ({free} beds free)
                </option>
              );
            })}
          </select>

          <span
            className={`inline-flex min-h-[40px] items-center justify-center rounded-lg px-3 py-1.5 text-xs font-bold uppercase ${
              isEligibleForCitizens
                ? 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300'
                : 'bg-orange-100 text-orange-800 ring-1 ring-orange-300'
            }`}
          >
            {isEligibleForCitizens ? `${availableBeds} beds open` : `Status: ${shelter.status}`}
          </span>
        </div>
      </section>

      <div className="flex flex-1 flex-col gap-5 lg:flex-row">
        {/* Sidebar Navigation */}
        <aside className="lg:w-64 shrink-0">
          <nav
            aria-label="Relief Centre sections"
            className="flex flex-row gap-1.5 overflow-x-auto rounded-xl border border-fg-chocolate bg-fg-espresso p-2 lg:flex-col"
          >
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = managerTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setManagerTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-xs sm:text-sm font-semibold transition ${
                    active
                      ? 'bg-fg-caramel text-fg-ivory shadow-sm'
                      : 'text-fg-ivory/90 hover:bg-fg-coffee/70 hover:text-fg-ivory'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <section className="min-w-0 flex-1">
          {/* 1. CENTRE OVERVIEW */}
          {managerTab === 'overview' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-xl border border-fg-border bg-fg-ivory p-5 shadow-md">
                  <h2 className="text-base font-bold text-fg-chocolate">Centre Overview</h2>
                  <p className="mt-1 text-xs text-fg-warm-grey">{shelter.address}</p>

                  <div
                    className={`mt-4 rounded-xl px-3.5 py-2.5 text-xs ${
                      isEligibleForCitizens
                        ? 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-300'
                        : 'bg-orange-50 text-orange-900 ring-1 ring-orange-300'
                    }`}
                  >
                    {isEligibleForCitizens ? (
                      <span>
                        <strong>Visible in Public Recommendations:</strong> {availableBeds} free
                        beds available.
                        {routeResult.status === 'route_found' &&
                        routeResult.selectedRoute.shelterId === shelter.id
                          ? ' Currently the #1 recommended centre.'
                          : ''}
                      </span>
                    ) : (
                      <span>
                        <strong>Excluded from Public Recommendations:</strong> Marked{' '}
                        <strong className="uppercase">{shelter.status}</strong> with{' '}
                        {availableBeds} free beds.
                      </span>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setManagerTab('occupancy')}
                      className="rounded-xl border border-fg-border bg-fg-cream p-3.5 text-left hover:border-fg-coffee transition"
                    >
                      <div className="text-fg-warm-grey">Occupancy</div>
                      <div className="mt-1 text-lg font-bold text-fg-chocolate">
                        {shelter.occupiedBeds} / {shelter.totalBeds}
                      </div>
                      <div className="text-[11px] font-semibold text-fg-coffee">{availableBeds} beds free</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setManagerTab('availability')}
                      className="rounded-xl border border-fg-border bg-fg-cream p-3.5 text-left hover:border-fg-coffee transition"
                    >
                      <div className="text-fg-warm-grey">Availability</div>
                      <div className="mt-1 text-lg font-bold uppercase text-fg-chocolate">
                        {shelter.status}
                      </div>
                      <div className="text-[11px] text-fg-warm-grey">Click to change status</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setManagerTab('food')}
                      className="rounded-xl border border-fg-border bg-fg-cream p-3.5 text-left hover:border-fg-coffee transition"
                    >
                      <div className="text-fg-warm-grey">Food Supplies</div>
                      <div className="mt-1 text-lg font-bold text-fg-chocolate">
                        {shelter.foodSupplyUnits} units
                      </div>
                      <span
                        className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${getSupplyBadgeClasses(
                          shelter.foodStatus,
                        )}`}
                      >
                        {formatSupplyLabel(shelter.foodStatus)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setManagerTab('medical')}
                      className="rounded-xl border border-fg-border bg-fg-cream p-3.5 text-left hover:border-fg-coffee transition"
                    >
                      <div className="text-fg-warm-grey">Medical Supplies</div>
                      <div className="mt-1 text-lg font-bold text-fg-chocolate">
                        {shelter.medicalKits} kits
                      </div>
                      <span
                        className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${getSupplyBadgeClasses(
                          shelter.medicalStatus,
                        )}`}
                      >
                        {formatSupplyLabel(shelter.medicalStatus)}
                      </span>
                    </button>
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs text-fg-warm-grey">
                    <span>Phone: {shelter.contactPhone}</span>
                    <button
                      type="button"
                      onClick={() => focusMapAt(shelter.lat, shelter.lng, 15)}
                      className="inline-flex items-center gap-1 font-semibold text-fg-coffee hover:text-fg-chocolate"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Center Map Here</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <CrisisMap heightClassName="h-[380px] sm:h-[460px] lg:h-[540px]" />
              </div>
            </div>
          )}

          {/* 2. OCCUPANCY AND CAPACITY */}
          {managerTab === 'occupancy' && (
            <div className="max-w-2xl rounded-xl border border-fg-border bg-fg-ivory p-5 shadow-md">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-fg-coffee" />
                  <h2 className="text-base font-bold text-fg-chocolate">Occupancy and Capacity</h2>
                </div>
                <span className="text-sm font-bold text-fg-coffee">
                  {shelter.occupiedBeds} / {shelter.totalBeds} ({occupancyPct}%)
                </span>
              </div>

              <div className="mb-4 h-3 w-full overflow-hidden rounded-full bg-fg-beige">
                <div
                  className={`h-full transition-all ${
                    occupancyPct >= 100
                      ? 'bg-red-600'
                      : occupancyPct >= 80
                        ? 'bg-orange-500'
                        : 'bg-emerald-600'
                  }`}
                  style={{ width: `${Math.min(100, occupancyPct)}%` }}
                />
              </div>

              <div className="mb-4 grid grid-cols-4 gap-2">
                {[-5, -1, 1, 5].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() =>
                      updateShelter(shelter.id, {
                        occupiedBeds: shelter.occupiedBeds + delta,
                      })
                    }
                    className="min-h-[44px] rounded-lg bg-fg-beige text-sm font-bold text-fg-chocolate ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory transition"
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="occ-current-input"
                    className="mb-1 block text-xs font-semibold text-fg-espresso"
                  >
                    Current Occupancy (People Staying Here)
                  </label>
                  <input
                    id="occ-current-input"
                    type="number"
                    min={0}
                    max={shelter.totalBeds}
                    value={shelter.occupiedBeds}
                    onChange={(e) =>
                      updateShelter(shelter.id, {
                        occupiedBeds: Number(e.target.value) || 0,
                      })
                    }
                    className="min-h-[42px] w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm font-semibold text-fg-chocolate focus:border-fg-coffee focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="occ-max-input"
                    className="mb-1 block text-xs font-semibold text-fg-espresso"
                  >
                    Maximum Bed Capacity
                  </label>
                  <input
                    id="occ-max-input"
                    type="number"
                    min={1}
                    value={shelter.totalBeds}
                    onChange={(e) =>
                      updateShelter(shelter.id, {
                        totalBeds: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="min-h-[42px] w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm font-semibold text-fg-chocolate focus:border-fg-coffee focus:outline-none"
                  />
                </div>
              </div>

              <p className="mt-4 text-xs text-fg-warm-grey">
                Reaching maximum capacity automatically marks an open centre as <strong>FULL</strong>{' '}
                so citizens are directed to centres with available beds.
              </p>
            </div>
          )}

          {/* 3. FOOD SUPPLIES */}
          {managerTab === 'food' && (
            <div className="max-w-xl rounded-xl border border-fg-border bg-fg-ivory p-5 shadow-md">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Package className="h-5 w-5 text-orange-600" />
                  <h2 className="text-base font-bold text-fg-chocolate">Food Supplies</h2>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${getSupplyBadgeClasses(
                    shelter.foodStatus,
                  )}`}
                >
                  {formatSupplyLabel(shelter.foodStatus)}
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="food-units-input"
                    className="mb-1 block text-xs font-semibold text-fg-espresso"
                  >
                    Meal / Ration Packets Available
                  </label>
                  <input
                    id="food-units-input"
                    type="number"
                    min={0}
                    value={shelter.foodSupplyUnits}
                    onChange={(e) =>
                      updateShelter(shelter.id, {
                        foodSupplyUnits: Number(e.target.value) || 0,
                      })
                    }
                    className="min-h-[42px] w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm font-semibold text-fg-chocolate focus:border-fg-coffee focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold text-fg-espresso">
                    Supply Condition
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['adequate', 'low', 'critical'] as SupplyLevel[]).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => updateShelter(shelter.id, { foodStatus: level })}
                        className={`min-h-[42px] rounded-lg px-3 py-2 text-xs font-bold ring-1 transition ${
                          shelter.foodStatus === level
                            ? level === 'adequate'
                              ? 'bg-emerald-600 text-white ring-emerald-700'
                              : level === 'low'
                                ? 'bg-orange-600 text-white ring-orange-700'
                                : 'bg-red-600 text-white ring-red-700'
                            : 'bg-fg-beige text-fg-chocolate ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory'
                        }`}
                      >
                        {formatSupplyLabel(level)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 4. MEDICAL SUPPLIES */}
          {managerTab === 'medical' && (
            <div className="max-w-xl rounded-xl border border-fg-border bg-fg-ivory p-5 shadow-md">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <HeartPulse className="h-5 w-5 text-red-600" />
                  <h2 className="text-base font-bold text-fg-chocolate">Medical Supplies</h2>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${getSupplyBadgeClasses(
                    shelter.medicalStatus,
                  )}`}
                >
                  {formatSupplyLabel(shelter.medicalStatus)}
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="medical-kits-input"
                    className="mb-1 block text-xs font-semibold text-fg-espresso"
                  >
                    First-Aid &amp; Trauma Kits Available
                  </label>
                  <input
                    id="medical-kits-input"
                    type="number"
                    min={0}
                    value={shelter.medicalKits}
                    onChange={(e) =>
                      updateShelter(shelter.id, {
                        medicalKits: Number(e.target.value) || 0,
                      })
                    }
                    className="min-h-[42px] w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm font-semibold text-fg-chocolate focus:border-fg-coffee focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold text-fg-espresso">
                    Supply Condition
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['adequate', 'low', 'critical'] as SupplyLevel[]).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => updateShelter(shelter.id, { medicalStatus: level })}
                        className={`min-h-[42px] rounded-lg px-3 py-2 text-xs font-bold ring-1 transition ${
                          shelter.medicalStatus === level
                            ? level === 'adequate'
                              ? 'bg-emerald-600 text-white ring-emerald-700'
                              : level === 'low'
                                ? 'bg-orange-600 text-white ring-orange-700'
                                : 'bg-red-600 text-white ring-red-700'
                            : 'bg-fg-beige text-fg-chocolate ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory'
                        }`}
                      >
                        {formatSupplyLabel(level)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 5. CENTRE AVAILABILITY */}
          {managerTab === 'availability' && (
            <div className="max-w-2xl rounded-xl border border-fg-border bg-fg-ivory p-5 shadow-md space-y-5">
              <div>
                <h2 className="text-base font-bold text-fg-chocolate">Centre Availability</h2>
                <p className="mt-1 text-xs text-fg-warm-grey">
                  Only <strong>Open</strong> centres with available beds appear in Public safe
                  route recommendations.
                </p>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      {
                        status: 'open' as ShelterStatus,
                        title: 'Open',
                        desc: 'Accepting evacuees when beds are free.',
                      },
                      {
                        status: 'full' as ShelterStatus,
                        title: 'Full',
                        desc: 'At bed capacity; hidden from routing.',
                      },
                      {
                        status: 'closed' as ShelterStatus,
                        title: 'Closed',
                        desc: 'Temporarily closed or unsafe.',
                      },
                    ]
                  ).map((item) => {
                    const active = shelter.status === item.status;
                    return (
                      <button
                        key={item.status}
                        type="button"
                        onClick={() => updateShelter(shelter.id, { status: item.status })}
                        className={`rounded-xl border p-3.5 text-left transition ${
                          active
                            ? item.status === 'open'
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                              : item.status === 'full'
                                ? 'border-orange-500 bg-orange-50 text-orange-950'
                                : 'border-red-500 bg-red-50 text-red-950'
                            : 'border-fg-border bg-fg-cream text-fg-espresso hover:border-fg-coffee'
                        }`}
                      >
                        <div className="text-sm font-bold uppercase">{item.title}</div>
                        <div className="mt-1 text-xs text-fg-warm-grey">{item.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-fg-border pt-4">
                <label
                  htmlFor="avail-notes-input"
                  className="mb-1.5 block text-xs font-semibold text-fg-espresso"
                >
                  Important Centre Notes (Saved to LocalStorage &amp; Offline Directory)
                </label>
                <textarea
                  id="avail-notes-input"
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => {
                    setNotesDraft(e.target.value);
                    setNotesSaved(false);
                  }}
                  className="w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm text-fg-chocolate focus:border-fg-coffee focus:outline-none"
                />
                <div className="mt-2.5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      updateShelter(shelter.id, { managerNotes: notesDraft });
                      setNotesSaved(true);
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-fg-coffee px-4 py-2 text-xs font-bold text-fg-ivory hover:bg-fg-chocolate transition"
                  >
                    <Save className="h-4 w-4" />
                    <span>Save Centre Notes</span>
                  </button>

                  {notesSaved && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      Saved locally
                    </span>
                  )}
                </div>
              </div>

              <div className="border-t border-fg-border pt-4">
                <div className="mb-2 flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-fg-coffee" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-fg-chocolate">
                    Private Staff Shift Notes (Assigned Staff Only)
                  </h3>
                </div>
                <p className="mb-3 text-xs text-fg-warm-grey">
                  Protected by PostgreSQL RLS: visible and editable only by the Relief Centre Staff
                  assigned to <strong>{shelter.name}</strong>.
                </p>

                <div className="mb-3 max-w-[200px]">
                  <label
                    htmlFor="staff-headcount-input"
                    className="mb-1 block text-xs font-semibold text-fg-espresso"
                  >
                    Staff On Duty
                  </label>
                  <input
                    id="staff-headcount-input"
                    type="number"
                    min={0}
                    max={200}
                    value={staffHeadcountDraft}
                    onChange={(e) => {
                      setStaffHeadcountDraft(Math.max(0, Number(e.target.value) || 0));
                      setPrivateSaveStatus(null);
                    }}
                    className="w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm text-fg-chocolate focus:border-fg-coffee focus:outline-none"
                  />
                </div>

                <label
                  htmlFor="private-shift-notes-input"
                  className="mb-1.5 block text-xs font-semibold text-fg-espresso"
                >
                  Internal Shift Handover Notes
                </label>
                <textarea
                  id="private-shift-notes-input"
                  rows={2}
                  value={privateNotesDraft}
                  onChange={(e) => {
                    setPrivateNotesDraft(e.target.value);
                    setPrivateSaveStatus(null);
                  }}
                  placeholder="Private medical triage or staff handover notes..."
                  className="w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm text-fg-chocolate placeholder:text-fg-warm-grey focus:border-fg-coffee focus:outline-none"
                />

                <div className="mt-2.5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await savePrivateCentreNote(
                        privateNotesDraft,
                        staffHeadcountDraft,
                      );
                      setPrivateSaveStatus(
                        res.ok
                          ? 'Private shift record saved.'
                          : (res.error ?? 'Failed to save private shift record.'),
                      );
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-fg-beige px-4 py-2 text-xs font-bold text-fg-chocolate ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory transition"
                  >
                    <Save className="h-4 w-4" />
                    <span>Save Private Shift Record</span>
                  </button>

                  {privateSaveStatus && (
                    <span className="text-xs font-semibold text-emerald-700">
                      {privateSaveStatus}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
