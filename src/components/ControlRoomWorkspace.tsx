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
    return { label: 'Confirmed', classes: 'bg-red-100 text-red-800 ring-1 ring-red-300' };
  }
  if (status === 'pending') {
    return { label: 'Pending', classes: 'bg-orange-100 text-orange-800 ring-1 ring-orange-300' };
  }
  return { label: 'Rejected', classes: 'bg-stone-200 text-stone-700 ring-1 ring-stone-300' };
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
          className="flex flex-row gap-1.5 overflow-x-auto rounded-xl border border-fg-chocolate bg-fg-espresso p-2 lg:flex-col"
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
                    ? 'bg-fg-caramel text-fg-ivory shadow-sm'
                    : 'text-fg-ivory/90 hover:bg-fg-coffee/70 hover:text-fg-ivory'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {badge !== undefined && badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-fg-chocolate text-fg-ivory' : 'bg-orange-500 text-white'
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
            <div className="rounded-xl border border-fg-border bg-fg-ivory p-5 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-5 w-5 text-orange-600" />
                  <div>
                    <h1 className="text-lg font-bold text-fg-chocolate">
                      Emergency Control Overview
                    </h1>
                    <p className="text-xs text-fg-warm-grey">
                      Only confirmed reports alter public routes and avoidance polygons.
                    </p>
                  </div>
                </div>
                <span className="rounded bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800 ring-1 ring-orange-300">
                  SIMULATED HUBBALLI DATA
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-fg-border bg-fg-beige p-4">
                  <div className="text-xs text-fg-warm-grey">Pending Reports</div>
                  <div className="mt-1 text-2xl font-extrabold text-orange-700">
                    {counts.pending}
                  </div>
                </div>
                <div className="rounded-xl border border-fg-border bg-fg-beige p-4">
                  <div className="text-xs text-fg-warm-grey">Confirmed Zones</div>
                  <div className="mt-1 text-2xl font-extrabold text-red-700">
                    {avoidanceZones.length}
                  </div>
                </div>
                <div className="rounded-xl border border-fg-border bg-fg-beige p-4">
                  <div className="text-xs text-fg-warm-grey">Blocked Roads</div>
                  <div className="mt-1 text-2xl font-extrabold text-fg-chocolate">
                    {blockedRoadCount} / {computedGraph.edges.length}
                  </div>
                </div>
                <div className="rounded-xl border border-fg-border bg-fg-beige p-4">
                  <div className="text-xs text-fg-warm-grey">Open Relief Centres</div>
                  <div className="mt-1 text-2xl font-extrabold text-emerald-700">
                    {openCentresCount}
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-fg-border bg-fg-cream p-4 text-xs sm:text-sm">
                <div className="font-semibold text-fg-espresso">
                  Current Public Evacuation Status (from {startNodeName}):
                </div>
                <div className="mt-1 text-base font-bold">
                  {realRouteState.status === 'no_verified_route' ? (
                    <span className="text-red-700">NO VERIFIED ROUTE AVAILABLE</span>
                  ) : realRouteState.status === 'success' && realRouteState.response?.routes[0] ? (
                    <span className="text-fg-coffee">
                      {realRouteState.isHazardAware ? 'Hazard-Aware ORS Route' : 'Live ORS Route'} →{' '}
                      {routeResult.status === 'route_found'
                        ? routeResult.selectedRoute.shelterName
                        : 'Relief Centre'}{' '}
                      ({(realRouteState.response.routes[0].distanceMeters / 1000).toFixed(2)} km)
                    </span>
                  ) : routeResult.status === 'route_found' ? (
                    <span className="text-emerald-700">
                      Offline Dijkstra Route → {routeResult.selectedRoute.shelterName} (
                      {(routeResult.selectedRoute.totalDistanceMeters / 1000).toFixed(2)} km)
                    </span>
                  ) : (
                    <span className="text-red-700">No safe route available</span>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setAdminTab('reports')}
                  className="rounded-xl bg-fg-coffee px-4 py-3 text-sm font-bold text-fg-ivory hover:bg-fg-chocolate transition"
                >
                  Review Pending Reports ({counts.pending})
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('map')}
                  className="rounded-xl bg-fg-beige px-4 py-3 text-sm font-semibold text-fg-chocolate ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory transition"
                >
                  Open Confirmed Hazards Map
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('roads')}
                  className="rounded-xl bg-fg-beige px-4 py-3 text-sm font-semibold text-fg-chocolate ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory transition"
                >
                  Manage Road Closures
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. REVIEW CITIZEN REPORTS */}
        {adminTab === 'reports' && (
          <div className="rounded-xl border border-fg-border bg-fg-ivory p-5 shadow-md">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-fg-chocolate">Review Citizen Reports</h1>
                <p className="text-xs text-fg-warm-grey">
                  Confirming a danger updates Hubballi road avoidance polygons and triggers public
                  re-routing.
                </p>
              </div>

              <div className="grid grid-cols-4 gap-1 rounded-lg bg-fg-beige p-1 ring-1 ring-fg-border">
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
                        ? 'bg-fg-coffee text-fg-ivory'
                        : 'text-fg-espresso hover:text-fg-chocolate'
                    }`}
                  >
                    {tab.label} ({counts[tab.id]})
                  </button>
                ))}
              </div>
            </div>

            {filteredHazards.length === 0 ? (
              <div className="rounded-xl border border-fg-border bg-fg-cream p-8 text-center text-sm text-fg-warm-grey">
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
                      className="flex flex-col justify-between gap-3 rounded-xl border border-fg-border bg-fg-cream p-4 text-xs"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h2 className="text-sm font-bold text-fg-chocolate">{hazard.title}</h2>
                            <div className="mt-0.5 text-[11px] text-fg-warm-grey">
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
                          <div className="overflow-hidden rounded-lg border border-fg-border bg-fg-ivory">
                            <img
                              src={hazard.photoDataUrl}
                              alt={hazard.photoName ?? `Photo for ${hazard.title}`}
                              className="max-h-44 w-full object-cover"
                            />
                          </div>
                        )}

                        <p className="text-sm text-fg-espresso">{hazard.description}</p>

                        <div className="rounded-lg border border-fg-border bg-fg-beige p-2.5 space-y-1 text-[11px] text-fg-espresso">
                          <div>
                            <span className="text-fg-warm-grey">Affected Road: </span>
                            <strong className="text-fg-coffee">
                              {edgeNames} ({hazard.affectedEdgeIds.join(', ')})
                            </strong>
                          </div>
                          <div>
                            <span className="text-fg-warm-grey">Coordinates: </span>
                            <span className="font-mono">
                              {hazard.lat.toFixed(4)}, {hazard.lng.toFixed(4)}
                            </span>{' '}
                            &bull; Severity:{' '}
                            <strong className="uppercase text-fg-chocolate">{hazard.severity}</strong>
                          </div>
                          {hazard.reviewNotes && (
                            <div className="text-fg-espresso">Note: {hazard.reviewNotes}</div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-fg-border pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor={`ctrl-sev-${hazard.id}`}
                              className="font-semibold text-fg-espresso"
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
                              className="rounded border border-fg-border bg-fg-ivory px-2 py-1 text-xs text-fg-chocolate focus:border-fg-coffee focus:outline-none"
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
                            className="inline-flex items-center gap-1 rounded bg-fg-beige px-2.5 py-1 font-semibold text-fg-chocolate ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory"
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
                          className="w-full rounded border border-fg-border bg-fg-ivory px-2.5 py-1.5 text-xs text-fg-chocolate placeholder:text-fg-warm-grey focus:border-fg-coffee focus:outline-none"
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
                            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 transition"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Confirm</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              reviewHazardReport(hazard.id, 'rejected', notesById[hazard.id])
                            }
                            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-fg-beige px-3 py-1.5 font-bold text-fg-chocolate ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory transition"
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

            <aside className="rounded-xl border border-fg-border bg-fg-ivory p-4 shadow-md lg:col-span-4">
              <div className="mb-3 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                <h1 className="text-base font-bold text-fg-chocolate">
                  Confirmed Hazard Zones ({avoidanceZones.length})
                </h1>
              </div>
              <p className="mb-3 text-xs text-fg-warm-grey">
                Active red avoidance zones passed to OpenRouteService and checked against returned
                route geometry. Click an item to focus the map.
              </p>

              {avoidanceZones.length === 0 ? (
                <div className="rounded-lg border border-fg-border bg-fg-cream p-4 text-center text-xs text-fg-warm-grey">
                  No confirmed flood zones or manual road closures active.
                </div>
              ) : (
                <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1 text-xs">
                  {avoidanceZones.map((zone) => (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => focusMapAt(zone.center.lat, zone.center.lng, 15)}
                      className="flex w-full items-start justify-between gap-2 rounded-lg border border-fg-border bg-fg-cream p-3 text-left hover:border-red-400"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-fg-chocolate">{zone.label}</div>
                        <div className="mt-0.5 text-[11px] text-fg-warm-grey">
                          Buffer: {zone.radiusMeters}m &bull; Edges:{' '}
                          {zone.affectedEdgeIds.join(', ')}
                        </div>
                      </div>
                      <span className="shrink-0 rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-800 ring-1 ring-red-300">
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
          <div className="rounded-xl border border-fg-border bg-fg-ivory p-5 shadow-md">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-fg-chocolate">Manage Road Closures</h1>
                <p className="text-xs text-fg-warm-grey">
                  Manually close or reopen Hubballi road segments ({blockedRoadCount} currently
                  blocked).
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-warm-grey" />
                <input
                  type="text"
                  value={edgeSearch}
                  onChange={(e) => setEdgeSearch(e.target.value)}
                  placeholder="Search road name..."
                  aria-label="Search Hubballi roads"
                  className="min-h-[38px] w-full rounded-lg border border-fg-border bg-fg-ivory py-1.5 pl-9 pr-3 text-xs text-fg-chocolate placeholder:text-fg-warm-grey focus:border-fg-coffee focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {filteredEdges.map((edge) => (
                <div
                  key={edge.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-fg-border bg-fg-cream px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-bold text-fg-chocolate">{edge.name}</span>
                      {edge.isLowLying && (
                        <span className="shrink-0 rounded bg-fg-beige px-1.5 py-0.5 text-[10px] text-fg-espresso ring-1 ring-fg-border">
                          Low-lying
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-fg-warm-grey">
                      {edge.distanceMeters}m &bull;{' '}
                      {edge.isBlocked ? (
                        <span className="font-semibold text-red-700">{edge.blockReason}</span>
                      ) : edge.highestVerifiedSeverity ? (
                        <span className="font-semibold text-orange-700">
                          Caution ({edge.highestVerifiedSeverity} hazard)
                        </span>
                      ) : (
                        <span className="font-semibold text-emerald-700">Open</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleManualEdgeBlock(edge.id)}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      edge.manualClosure
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-red-600 text-white hover:bg-red-700'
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
