import { useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardList,
  GitFork,
  LayoutDashboard,
  Map as MapIcon,
  MapPin,
  Search,
  ShieldCheck,
  Unlock,
  XCircle,
} from 'lucide-react';
import { useFloodGuard } from '../context/FloodGuardContext';
import type { AdminTab, HazardSeverity, HazardStatus } from '../types';
import { CrisisMap } from './CrisisMap';

type FilterTab = HazardStatus | 'all';

function getStatusBadge(status: HazardStatus): { label: string; classes: string } {
  if (status === 'verified') {
    return { label: 'Confirmed', classes: 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/35' };
  }
  if (status === 'pending') {
    return { label: 'Pending', classes: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/35' };
  }
  return { label: 'Rejected', classes: 'bg-slate-800 text-slate-300 ring-1 ring-slate-700' };
}

export function ControlRoomWorkspace() {
  const {
    state,
    computedGraph,
    routeResult,
    realRouteState,
    avoidanceZones,
    adminTab,
    setAdminTab,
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

  const blockedRoadCount = computedGraph.edges.filter((e) => e.isBlocked).length;
  const openCentresCount = state.shelters.filter(
    (s) => s.status === 'open' && s.totalBeds - s.occupiedBeds > 0,
  ).length;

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

  const navItems: Array<{
    id: AdminTab;
    label: string;
    badge?: number;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'reports',
      label: 'Review Citizen Reports',
      badge: counts.pending,
      icon: ClipboardList,
    },
    { id: 'map', label: 'Confirmed Hazards Map', icon: MapIcon },
    { id: 'roads', label: 'Manage Road Closures', icon: GitFork },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-5 px-3 py-4 sm:px-5 sm:py-5 lg:flex-row">
      {/* Sidebar Navigation */}
      <aside className="lg:w-64 shrink-0">
        <nav
          aria-label="Emergency Control sections"
          className="flex flex-row gap-1.5 overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 p-2 lg:flex-col"
        >
          {navItems.map(({ id, label, badge, icon: Icon }) => {
            const active = adminTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setAdminTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-xs sm:text-sm font-semibold transition ${
                  active
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {badge !== undefined && badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-slate-950 text-amber-300' : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <section className="min-w-0 flex-1">
        {/* 1. OVERVIEW */}
        {adminTab === 'overview' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-5 w-5 text-amber-400" />
                  <div>
                    <h1 className="text-lg font-bold text-white">
                      Emergency Control Overview
                    </h1>
                    <p className="text-xs text-slate-400">
                      Only confirmed reports alter public routes and avoidance polygons.
                    </p>
                  </div>
                </div>
                <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                  SIMULATED HUBBALLI DATA
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <div className="text-xs text-slate-400">Pending Reports</div>
                  <div className="mt-1 text-2xl font-extrabold text-amber-300">
                    {counts.pending}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <div className="text-xs text-slate-400">Confirmed Zones</div>
                  <div className="mt-1 text-2xl font-extrabold text-rose-400">
                    {avoidanceZones.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <div className="text-xs text-slate-400">Blocked Roads</div>
                  <div className="mt-1 text-2xl font-extrabold text-white">
                    {blockedRoadCount} / {computedGraph.edges.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <div className="text-xs text-slate-400">Open Relief Centres</div>
                  <div className="mt-1 text-2xl font-extrabold text-emerald-400">
                    {openCentresCount}
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs sm:text-sm">
                <div className="font-semibold text-slate-300">
                  Current Public Evacuation Status (from {startNodeName}):
                </div>
                <div className="mt-1 text-base font-bold">
                  {realRouteState.status === 'no_verified_route' ? (
                    <span className="text-rose-400">NO VERIFIED ROUTE AVAILABLE</span>
                  ) : realRouteState.status === 'success' && realRouteState.response?.routes[0] ? (
                    <span className="text-cyan-300">
                      {realRouteState.isHazardAware ? 'Hazard-Aware ORS Route' : 'Live ORS Route'} →{' '}
                      {routeResult.status === 'route_found'
                        ? routeResult.selectedRoute.shelterName
                        : 'Relief Centre'}{' '}
                      ({(realRouteState.response.routes[0].distanceMeters / 1000).toFixed(2)} km)
                    </span>
                  ) : routeResult.status === 'route_found' ? (
                    <span className="text-emerald-300">
                      Offline Dijkstra Route → {routeResult.selectedRoute.shelterName} (
                      {(routeResult.selectedRoute.totalDistanceMeters / 1000).toFixed(2)} km)
                    </span>
                  ) : (
                    <span className="text-rose-400">No safe route available</span>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setAdminTab('reports')}
                  className="rounded-xl bg-amber-600 px-4 py-3 text-sm font-bold text-white hover:bg-amber-500 transition"
                >
                  Review Pending Reports ({counts.pending})
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('map')}
                  className="rounded-xl bg-slate-800 px-4 py-3 text-sm font-semibold text-white ring-1 ring-slate-700 hover:bg-slate-700 transition"
                >
                  Open Confirmed Hazards Map
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('roads')}
                  className="rounded-xl bg-slate-800 px-4 py-3 text-sm font-semibold text-white ring-1 ring-slate-700 hover:bg-slate-700 transition"
                >
                  Manage Road Closures
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. REVIEW CITIZEN REPORTS */}
        {adminTab === 'reports' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-md">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-white">Review Citizen Reports</h1>
                <p className="text-xs text-slate-400">
                  Confirming a danger updates Hubballi road avoidance polygons and triggers public
                  re-routing.
                </p>
              </div>

              <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-950 p-1 ring-1 ring-slate-800">
                {(
                  [
                    { id: 'pending', label: 'Pending' },
                    { id: 'verified', label: 'Confirmed' },
                    { id: 'rejected', label: 'Rejected' },
                    { id: 'all', label: 'All' },
                  ] as Array<{ id: FilterTab; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                      filter === tab.id
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label} ({counts[tab.id]})
                  </button>
                ))}
              </div>
            </div>

            {filteredHazards.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-8 text-center text-sm text-slate-400">
                No hazard reports in "{filter}" status.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {filteredHazards.map((hazard) => {
                  const selectedSeverity = severityOverrideById[hazard.id] ?? hazard.severity;
                  const edgeNames = hazard.affectedEdgeIds
                    .map((id) => computedGraph.edgeMap[id]?.name ?? id)
                    .join(', ');
                  const badge = getStatusBadge(hazard.status);

                  return (
                    <article
                      key={hazard.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h2 className="text-sm font-bold text-white">{hazard.title}</h2>
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              Reported by {hazard.reportedBy} &bull;{' '}
                              {new Date(hazard.reportedAt).toLocaleTimeString()}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        {hazard.photoDataUrl && (
                          <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
                            <img
                              src={hazard.photoDataUrl}
                              alt={hazard.photoName ?? `Photo for ${hazard.title}`}
                              className="max-h-44 w-full object-cover"
                            />
                          </div>
                        )}

                        <p className="text-sm text-slate-200">{hazard.description}</p>

                        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-1 text-[11px] text-slate-300">
                          <div>
                            <span className="text-slate-400">Affected Road: </span>
                            <strong className="text-cyan-300">
                              {edgeNames} ({hazard.affectedEdgeIds.join(', ')})
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-400">Coordinates: </span>
                            <span className="font-mono">
                              {hazard.lat.toFixed(4)}, {hazard.lng.toFixed(4)}
                            </span>{' '}
                            &bull; Severity:{' '}
                            <strong className="uppercase text-white">{hazard.severity}</strong>
                          </div>
                          {hazard.reviewNotes && (
                            <div className="text-slate-300">Note: {hazard.reviewNotes}</div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-slate-800 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor={`ctrl-sev-${hazard.id}`}
                              className="font-semibold text-slate-300"
                            >
                              Severity:
                            </label>
                            <select
                              id={`ctrl-sev-${hazard.id}`}
                              value={selectedSeverity}
                              onChange={(e) =>
                                setSeverityOverrideById((prev) => ({
                                  ...prev,
                                  [hazard.id]: e.target.value as HazardSeverity,
                                }))
                              }
                              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                            >
                              <option value="low">Low (Caution)</option>
                              <option value="medium">Medium (Waterlogging)</option>
                              <option value="high">High (Block Road)</option>
                              <option value="critical">Critical (Block Road)</option>
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              focusMapAt(hazard.lat, hazard.lng, 15);
                              setAdminTab('map');
                            }}
                            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 font-semibold text-cyan-300 ring-1 ring-slate-700 hover:bg-slate-700"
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
                          placeholder="Optional control room review note..."
                          className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
                        />

                        <div className="grid grid-cols-2 gap-2">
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
                            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500 transition"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Confirm</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              reviewHazardReport(hazard.id, 'rejected', notesById[hazard.id])
                            }
                            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 font-bold text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700 transition"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 3. CONFIRMED HAZARDS MAP */}
        {adminTab === 'map' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <CrisisMap heightClassName="h-[440px] sm:h-[540px] lg:h-[660px]" />
            </div>

            <aside className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md lg:col-span-4">
              <div className="mb-3 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                <h1 className="text-base font-bold text-white">
                  Confirmed Hazard Zones ({avoidanceZones.length})
                </h1>
              </div>
              <p className="mb-3 text-xs text-slate-400">
                Active red avoidance zones passed to OpenRouteService and checked against returned
                route geometry. Click an item to focus the map.
              </p>

              {avoidanceZones.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-center text-xs text-slate-400">
                  No confirmed flood zones or manual road closures active.
                </div>
              ) : (
                <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1 text-xs">
                  {avoidanceZones.map((zone) => (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => focusMapAt(zone.center.lat, zone.center.lng, 15)}
                      className="flex w-full items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 p-3 text-left hover:border-rose-500/50"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white">{zone.label}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          Buffer: {zone.radiusMeters}m &bull; Edges:{' '}
                          {zone.affectedEdgeIds.join(', ')}
                        </div>
                      </div>
                      <span className="shrink-0 rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                        {zone.severity}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </aside>
          </div>
        )}

        {/* 4. MANAGE ROAD CLOSURES */}
        {adminTab === 'roads' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-md">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-white">Manage Road Closures</h1>
                <p className="text-xs text-slate-400">
                  Manually close or reopen Hubballi road segments ({blockedRoadCount} currently
                  blocked).
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={edgeSearch}
                  onChange={(e) => setEdgeSearch(e.target.value)}
                  placeholder="Search road name..."
                  aria-label="Search Hubballi roads"
                  className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {filteredEdges.map((edge) => (
                <div
                  key={edge.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-bold text-white">{edge.name}</span>
                      {edge.isLowLying && (
                        <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          Low-lying
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {edge.distanceMeters}m &bull;{' '}
                      {edge.isBlocked ? (
                        <span className="font-semibold text-rose-400">{edge.blockReason}</span>
                      ) : edge.highestVerifiedSeverity ? (
                        <span className="font-semibold text-amber-300">
                          Caution ({edge.highestVerifiedSeverity} hazard)
                        </span>
                      ) : (
                        <span className="text-emerald-400">Open</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleManualEdgeBlock(edge.id)}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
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
          </div>
        )}
      </section>
    </div>
  );
}
