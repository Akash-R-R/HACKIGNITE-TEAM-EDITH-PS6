import { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  GitFork,
  MapPin,
  ShieldCheck,
  Unlock,
  XCircle,
} from 'lucide-react';
import { useFloodGuard } from '../context/FloodGuardContext';
import type { HazardSeverity, HazardStatus } from '../types';

type FilterTab = HazardStatus | 'all';

function getStatusBadge(status: HazardStatus): { label: string; classes: string } {
  if (status === 'verified') {
    return { label: 'Confirmed', classes: 'bg-rose-500/20 text-rose-300' };
  }
  if (status === 'pending') {
    return { label: 'Awaiting Review', classes: 'bg-amber-500/20 text-amber-300' };
  }
  return { label: 'Not Confirmed', classes: 'bg-slate-700 text-slate-300' };
}

export function AdminPanel() {
  const {
    state,
    computedGraph,
    routeResult,
    reviewHazardReport,
    toggleManualEdgeBlock,
    focusMapAt,
  } = useFloodGuard();

  const [filter, setFilter] = useState<FilterTab>('pending');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [severityOverrideById, setSeverityOverrideById] = useState<
    Record<string, HazardSeverity>
  >({});
  const [edgeSearch, setEdgeSearch] = useState('');

  const counts = {
    pending: state.hazards.filter((h) => h.status === 'pending').length,
    verified: state.hazards.filter((h) => h.status === 'verified').length,
    rejected: state.hazards.filter((h) => h.status === 'rejected').length,
    all: state.hazards.length,
  };

  const filteredHazards = state.hazards.filter((h) =>
    filter === 'all' ? true : h.status === filter,
  );

  const filteredEdges = computedGraph.edges.filter((e) => {
    const q = edgeSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      e.id.toLowerCase().includes(q) ||
      e.name.toLowerCase().includes(q) ||
      (e.blockReason?.toLowerCase().includes(q) ?? false)
    );
  });

  const startNodeName =
    computedGraph.nodeMap[state.startNodeId]?.name ?? state.startNodeId;

  return (
    <div className="flex flex-col gap-4">
      {/* Emergency Control Room Live Route Impact */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-bold text-white">Emergency Control Room</h2>
          </div>
          <span className="rounded-md bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-300">
            {computedGraph.edges.filter((e) => e.isBlocked).length} blocked /{' '}
            {computedGraph.edges.length} roads
          </span>
        </div>
        <p className="mt-2 text-xs sm:text-sm text-slate-300">
          Only <strong>Confirmed</strong> dangers block roads or raise route risk. Current public
          route from <strong>{startNodeName}</strong>:{' '}
          <strong className="text-cyan-300">
            {routeResult.status === 'route_found'
              ? `${routeResult.selectedRoute.shelterName} (${(routeResult.selectedRoute.totalDistanceMeters / 1000).toFixed(2)} km, Route Risk Score ${routeResult.selectedRoute.totalCost})`
              : 'NO SAFE ROUTE AVAILABLE'}
          </strong>
        </p>
      </section>

      {/* Reports Awaiting Review */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md">
        <h3 className="mb-3 text-base font-bold text-white">Reports Awaiting Review</h3>

        <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950 p-1.5 ring-1 ring-slate-800 sm:grid-cols-4">
          {(
            [
              { id: 'pending', label: 'Awaiting Review' },
              { id: 'verified', label: 'Confirmed' },
              { id: 'rejected', label: 'Not Confirmed' },
              { id: 'all', label: 'All' },
            ] as Array<{ id: FilterTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[36px] rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                filter === tab.id
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {tab.label} ({counts[tab.id]})
            </button>
          ))}
        </div>

        <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
          {filteredHazards.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-center text-sm text-slate-400">
              No reports in this category.
            </div>
          ) : (
            filteredHazards.map((hazard) => {
              const selectedSeverity = severityOverrideById[hazard.id] ?? hazard.severity;
              const edgeNames = hazard.affectedEdgeIds
                .map((id) => computedGraph.edgeMap[id]?.name ?? id)
                .join(', ');
              const badge = getStatusBadge(hazard.status);

              return (
                <div
                  key={hazard.id}
                  className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs sm:text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">{hazard.title}</div>
                      {hazard.isSimulated && (
                        <span className="mt-0.5 inline-block rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                          SIMULATED
                        </span>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs sm:text-sm text-slate-300">{hazard.description}</p>

                  <div className="mt-2 space-y-1 text-xs text-slate-400">
                    <div>
                      Affected Road:{' '}
                      <strong className="text-cyan-300">
                        {edgeNames} ({hazard.affectedEdgeIds.join(', ')})
                      </strong>
                    </div>
                    <div>
                      Danger Level:{' '}
                      <strong className="uppercase text-white">{hazard.severity}</strong> &bull;
                      From: {hazard.reportedBy}
                    </div>
                    {hazard.reviewNotes && (
                      <div className="text-slate-300">Control Note: {hazard.reviewNotes}</div>
                    )}
                  </div>

                  <div className="mt-3 space-y-2 border-t border-slate-800 pt-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-medium text-slate-300">
                          Danger Level:
                        </label>
                        <select
                          value={selectedSeverity}
                          onChange={(e) =>
                            setSeverityOverrideById((prev) => ({
                              ...prev,
                              [hazard.id]: e.target.value as HazardSeverity,
                            }))
                          }
                          className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                        >
                          <option value="low">Low (Caution — higher risk score)</option>
                          <option value="medium">Medium (Waterlogging — avoid if possible)</option>
                          <option value="high">High (Block Road)</option>
                          <option value="critical">Critical (Block Road)</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => focusMapAt(hazard.lat, hazard.lng, 15)}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-xs font-semibold text-cyan-300 ring-1 ring-slate-700 hover:bg-slate-700"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>View on Map</span>
                      </button>
                    </div>

                    <input
                      type="text"
                      value={notesById[hazard.id] ?? ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [hazard.id]: e.target.value }))
                      }
                      placeholder="Optional note for public & staff..."
                      className="min-h-[36px] w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
                    />

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() =>
                          reviewHazardReport(
                            hazard.id,
                            'verified',
                            notesById[hazard.id],
                            selectedSeverity,
                          )
                        }
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>Confirm Danger &amp; Update Routes</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          reviewHazardReport(hazard.id, 'rejected', notesById[hazard.id])
                        }
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700"
                      >
                        <XCircle className="h-4 w-4 shrink-0" />
                        <span>Mark as Not Confirmed</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Road Closures & Affected Roads */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitFork className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm sm:text-base font-bold text-white">
              Close or Reopen Hubballi Roads
            </h3>
          </div>
          <input
            type="text"
            value={edgeSearch}
            onChange={(e) => setEdgeSearch(e.target.value)}
            placeholder="Search road name..."
            className="min-h-[34px] w-full sm:w-44 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-white placeholder:text-slate-500"
          />
        </div>

        <div className="max-h-60 space-y-2 overflow-y-auto pr-1 text-xs">
          {filteredEdges.map((edge) => (
            <div
              key={edge.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-slate-100">{edge.name}</div>
                <div className="text-[11px] text-slate-400">
                  {edge.distanceMeters}m &bull;{' '}
                  {edge.isBlocked ? (
                    <span className="font-semibold text-rose-400">
                      Blocked ({edge.blockReason})
                    </span>
                  ) : edge.highestVerifiedSeverity ? (
                    <span className="font-semibold text-amber-300">
                      Caution ({edge.highestVerifiedSeverity} danger, Risk Score{' '}
                      {edge.effectiveWeight})
                    </span>
                  ) : (
                    <span className="text-emerald-400">Open (Clear)</span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => toggleManualEdgeBlock(edge.id)}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold ${
                  edge.manualClosure
                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                    : 'bg-rose-900/75 text-rose-100 ring-1 ring-rose-500/40 hover:bg-rose-800'
                }`}
              >
                {edge.manualClosure ? (
                  <>
                    <Unlock className="h-3.5 w-3.5" />
                    <span>Reopen</span>
                  </>
                ) : (
                  <>
                    <Ban className="h-3.5 w-3.5" />
                    <span>Close Road</span>
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
