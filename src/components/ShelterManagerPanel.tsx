import { Building2, HeartPulse, Package, Save, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFloodGuard } from '../context/FloodGuardContext';
import type { ShelterStatus, SupplyLevel } from '../types';

export function ShelterManagerPanel() {
  const {
    state,
    setActiveShelterManagerId,
    updateShelter,
    routeResult,
  } = useFloodGuard();

  const shelter =
    state.shelters.find((s) => s.id === state.activeShelterManagerId) ??
    state.shelters[0];

  const [notesDraft, setNotesDraft] = useState(shelter?.managerNotes ?? '');

  useEffect(() => {
    setNotesDraft(shelter?.managerNotes ?? '');
  }, [shelter?.id, shelter?.managerNotes]);

  if (!shelter) return null;

  const availableBeds = Math.max(0, shelter.totalBeds - shelter.occupiedBeds);
  const occupancyPct = Math.round((shelter.occupiedBeds / shelter.totalBeds) * 100);
  const isEligibleForCitizens = shelter.status === 'open' && availableBeds > 0;

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-bold text-white">Manage Relief Centre</h2>
          </div>
          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
            SIMULATED
          </span>
        </div>

        <label
          htmlFor="shelter-manager-select"
          className="mb-1 block text-xs sm:text-sm font-semibold text-slate-200"
        >
          Select Relief Centre
        </label>
        <select
          id="shelter-manager-select"
          value={shelter.id}
          onChange={(e) => setActiveShelterManagerId(e.target.value)}
          className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-medium text-white focus:border-cyan-500 focus:outline-none"
        >
          {state.shelters.map((s) => {
            const free = Math.max(0, s.totalBeds - s.occupiedBeds);
            return (
              <option key={s.id} value={s.id}>
                {s.name} — {s.status.toUpperCase()} ({free} beds free)
              </option>
            );
          })}
        </select>

        {/* Live Public Visibility Status */}
        <div
          className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm ${
            isEligibleForCitizens
              ? 'bg-emerald-950/50 text-emerald-100 ring-1 ring-emerald-500/40'
              : 'bg-amber-950/50 text-amber-100 ring-1 ring-amber-500/40'
          }`}
        >
          {isEligibleForCitizens ? (
            <span>
              <strong>Shown to Public:</strong> {availableBeds} free beds available.
              {routeResult.status === 'route_found' &&
              routeResult.selectedRoute.shelterId === shelter.id
                ? ' Currently the #1 recommended centre for the selected location.'
                : ''}
            </span>
          ) : (
            <span>
              <strong>Hidden from Public Recommendations:</strong> Marked as{' '}
              <strong className="uppercase">{shelter.status}</strong> with {availableBeds} free
              beds.
            </span>
          )}
        </div>

        {/* Centre Status Buttons */}
        <div className="mt-4">
          <div className="mb-1.5 text-xs sm:text-sm font-semibold text-slate-200">
            Centre Status
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['open', 'full', 'closed'] as ShelterStatus[]).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => updateShelter(shelter.id, { status })}
                className={`min-h-[42px] rounded-lg px-3 py-2 text-xs sm:text-sm font-bold uppercase ring-1 transition ${
                  shelter.status === status
                    ? status === 'open'
                      ? 'bg-emerald-600 text-white ring-emerald-400'
                      : status === 'full'
                        ? 'bg-amber-600 text-white ring-amber-400'
                        : 'bg-rose-700 text-white ring-rose-400'
                    : 'bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-800'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* People Staying Here */}
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
          <div className="mb-2 flex items-center justify-between text-xs sm:text-sm">
            <span className="inline-flex items-center gap-1.5 font-bold text-white">
              <Users className="h-4 w-4 text-cyan-400" />
              People Staying Here
            </span>
            <span className="font-bold text-cyan-300">
              {shelter.occupiedBeds} / {shelter.totalBeds} ({occupancyPct}%)
            </span>
          </div>

          <div className="mb-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${
                occupancyPct >= 100
                  ? 'bg-rose-500'
                  : occupancyPct >= 80
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, occupancyPct)}%` }}
            />
          </div>

          <div className="mb-3 grid grid-cols-4 gap-1.5">
            {[-5, -1, 1, 5].map((delta) => (
              <button
                key={delta}
                type="button"
                onClick={() =>
                  updateShelter(shelter.id, {
                    occupiedBeds: shelter.occupiedBeds + delta,
                  })
                }
                className="min-h-[40px] rounded-lg bg-slate-800 py-1.5 text-xs sm:text-sm font-bold text-slate-100 ring-1 ring-slate-700 hover:bg-slate-700"
              >
                {delta > 0 ? `+${delta}` : delta}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs sm:text-sm">
            <div>
              <label htmlFor="occupied-beds-input" className="mb-1 block text-xs text-slate-300">
                Current Occupancy
              </label>
              <input
                id="occupied-beds-input"
                type="number"
                min={0}
                max={shelter.totalBeds}
                value={shelter.occupiedBeds}
                onChange={(e) =>
                  updateShelter(shelter.id, {
                    occupiedBeds: Number(e.target.value) || 0,
                  })
                }
                className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label htmlFor="total-beds-input" className="mb-1 block text-xs text-slate-300">
                Maximum Capacity
              </label>
              <input
                id="total-beds-input"
                type="number"
                min={1}
                value={shelter.totalBeds}
                onChange={(e) =>
                  updateShelter(shelter.id, {
                    totalBeds: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
              />
            </div>
          </div>
        </div>

        {/* Food Available & Medical Supplies */}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs sm:text-sm">
            <div className="mb-2 flex items-center gap-1.5 font-bold text-white">
              <Package className="h-4 w-4 text-amber-400" />
              <span>Food Available</span>
            </div>
            <label htmlFor="food-units-input" className="mb-1 block text-xs text-slate-300">
              Meal Packets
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
              className="mb-2 min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
            />
            <label htmlFor="food-status-select" className="mb-1 block text-xs text-slate-300">
              Supply Condition
            </label>
            <select
              id="food-status-select"
              value={shelter.foodStatus}
              onChange={(e) =>
                updateShelter(shelter.id, {
                  foodStatus: e.target.value as SupplyLevel,
                })
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
            >
              <option value="adequate">Adequate</option>
              <option value="low">Low</option>
              <option value="critical">Running Low</option>
            </select>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs sm:text-sm">
            <div className="mb-2 flex items-center gap-1.5 font-bold text-white">
              <HeartPulse className="h-4 w-4 text-rose-400" />
              <span>Medical Supplies</span>
            </div>
            <label htmlFor="medical-kits-input" className="mb-1 block text-xs text-slate-300">
              First-Aid Kits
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
              className="mb-2 min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
            />
            <label htmlFor="medical-status-select" className="mb-1 block text-xs text-slate-300">
              Supply Condition
            </label>
            <select
              id="medical-status-select"
              value={shelter.medicalStatus}
              onChange={(e) =>
                updateShelter(shelter.id, {
                  medicalStatus: e.target.value as SupplyLevel,
                })
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
            >
              <option value="adequate">Adequate</option>
              <option value="low">Low</option>
              <option value="critical">Running Low</option>
            </select>
          </div>
        </div>

        {/* Staff Notes */}
        <div className="mt-3 text-xs sm:text-sm">
          <label htmlFor="manager-notes-input" className="mb-1 block text-xs text-slate-200">
            Important Centre Notes (Saved for Offline Access)
          </label>
          <textarea
            id="manager-notes-input"
            rows={2}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <button
            type="button"
            onClick={() => updateShelter(shelter.id, { managerNotes: notesDraft })}
            className="mt-2 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-cyan-500"
          >
            <Save className="h-4 w-4" />
            <span>Save Centre Notes</span>
          </button>
        </div>
      </section>
    </div>
  );
}
