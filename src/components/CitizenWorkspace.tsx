import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  HeartPulse,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  Navigation,
  Package,
  Phone,
  RefreshCw,
  Route,
  Search,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { haversineDistanceMeters } from '../engine/graphEngine';
import { useFloodGuard } from '../context/FloodGuardContext';
import { processHazardPhotoFile } from '../utils/imageUpload';
import type { CitizenTab, HazardSeverity, HazardType, SupplyLevel } from '../types';
import { CrisisMap } from './CrisisMap';

const HAZARD_TYPES: Array<{ value: HazardType; label: string }> = [
  { value: 'flash_flood', label: 'Flooded Road' },
  { value: 'bridge_submerged', label: 'Bridge Under Water' },
  { value: 'road_washout', label: 'Road Damaged / Washed Out' },
  { value: 'downed_powerline', label: 'Fallen Power Line' },
  { value: 'landslide', label: 'Debris / Blocked Lane' },
];

const SEVERITIES: Array<{ value: HazardSeverity; label: string }> = [
  { value: 'low', label: 'Low — Pass with Care' },
  { value: 'medium', label: 'Medium — Deep Water / Slow' },
  { value: 'high', label: 'High — Road Blocked' },
  { value: 'critical', label: 'Critical — Severe Danger' },
];

function formatSupply(level: SupplyLevel): string {
  if (level === 'critical') return 'Running Low';
  if (level === 'low') return 'Low';
  return 'Adequate';
}

export function CitizenWorkspace() {
  const {
    state,
    offlineCache,
    isOfflineEffective,
    citizenTab,
    setCitizenTab,
    routeResult,
    realRouteState,
    realOriginCoords,
    mapPickMode,
    pickedHazardCoords,
    pickedHazardSnap,
    isLocatingUser,
    locationNotice,
    locateUserGps,
    clearLocationNotice,
    setMapPickMode,
    setStartNodeId,
    setPreferredShelterId,
    selectRealRouteAlternative,
    retryRealRoute,
    dismissRerouteNotice,
    submitHazardReport,
    focusMapAt,
    openOfflineDirectory,
  } = useFloodGuard();

  // Progressive disclosure state for turn-by-turn / offline fallback details
  const [showInstructions, setShowInstructions] = useState(true);
  const [showOfflineFallback, setShowOfflineFallback] = useState(false);

  // Report a Problem form state
  const [title, setTitle] = useState('');
  const [hazardType, setHazardType] = useState<HazardType>('flash_flood');
  const [severity, setSeverity] = useState<HazardSeverity>('high');
  const [reportedBy, setReportedBy] = useState('');
  const [description, setDescription] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [photoName, setPhotoName] = useState<string | undefined>(undefined);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [submitFeedback, setSubmitFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Find Nearby Shelters filter state
  const [shelterQuery, setShelterQuery] = useState('');
  const [onlyOpenWithBeds, setOnlyOpenWithBeds] = useState(false);

  const openSheltersWithBeds = state.shelters.filter(
    (s) => s.status === 'open' && s.totalBeds - s.occupiedBeds > 0,
  );
  const excludedShelters = state.shelters.filter(
    (s) => s.status !== 'open' || s.totalBeds - s.occupiedBeds <= 0,
  );

  const recommendedShelter =
    routeResult.status === 'route_found'
      ? state.shelters.find((s) => s.id === routeResult.selectedRoute.shelterId)
      : undefined;

  const activeRealRoute =
    realRouteState.status === 'success' && realRouteState.response
      ? realRouteState.response.routes[realRouteState.selectedRouteIndex] ??
        realRouteState.response.routes[0]
      : null;

  const currentNode = state.roadGraph.nodes.find((n) => n.id === state.startNodeId);
  const userReferencePoint = realOriginCoords ?? (currentNode ? { lat: currentNode.lat, lng: currentNode.lng } : null);
  const startLocationLabel = realOriginCoords
    ? `Map / GPS (${realOriginCoords.lat.toFixed(4)}, ${realOriginCoords.lng.toFixed(4)})`
    : currentNode?.name ?? state.startNodeId;

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const processed = await processHazardPhotoFile(file);
    if (!processed.ok) {
      setPhotoError(processed.error);
      return;
    }
    setPhotoDataUrl(processed.dataUrl);
    setPhotoName(processed.fileName);
  };

  const handleHazardSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!pickedHazardCoords) {
      setSubmitFeedback({
        ok: false,
        message: 'Step 1: Click near the flooded or blocked road on the map.',
      });
      setMapPickMode('hazard_location');
      return;
    }
    if (title.trim().length < 4) {
      setSubmitFeedback({
        ok: false,
        message: 'Please enter a short description of what happened (at least 4 characters).',
      });
      return;
    }

    const res = submitHazardReport({
      title,
      type: hazardType,
      severity,
      lat: pickedHazardCoords.lat,
      lng: pickedHazardCoords.lng,
      description:
        description.trim() || `${hazardType.replace('_', ' ')} reported in Hubballi.`,
      reportedBy: reportedBy.trim() || 'Public Report',
      photoDataUrl,
      photoName,
    });

    if (!res.ok) {
      setSubmitFeedback({ ok: false, message: res.error });
      return;
    }

    setTitle('');
    setDescription('');
    setPhotoDataUrl(undefined);
    setPhotoName(undefined);
    setPhotoError(null);
    setSubmitFeedback({
      ok: true,
      message: `Report "${res.hazard.title}" submitted for ${res.snap.edgeName}. Status: Awaiting Confirmation until reviewed by Emergency Control.`,
    });
  };

  const sourceShelters = isOfflineEffective ? offlineCache.shelters : state.shelters;
  const sheltersWithDistance = sourceShelters
    .map((s) => ({
      shelter: s,
      distanceMeters: userReferencePoint
        ? Math.round(haversineDistanceMeters(userReferencePoint, { lat: s.lat, lng: s.lng }))
        : null,
    }))
    .filter(({ shelter }) => {
      const free = shelter.totalBeds - shelter.occupiedBeds;
      if (onlyOpenWithBeds && (shelter.status !== 'open' || free <= 0)) return false;
      const q = shelterQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        shelter.name.toLowerCase().includes(q) ||
        shelter.address.toLowerCase().includes(q) ||
        shelter.managerNotes.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (a.distanceMeters !== null && b.distanceMeters !== null) {
        return a.distanceMeters - b.distanceMeters;
      }
      return 0;
    });

  const tabs: Array<{ id: CitizenTab; label: string; subtitle: string; icon: typeof Navigation }> = [
    {
      id: 'route',
      label: '1. Find a Safe Route',
      subtitle: 'Avoid confirmed flood zones',
      icon: Navigation,
    },
    {
      id: 'report',
      label: '2. Report a Problem',
      subtitle: 'Pin road & upload photo',
      icon: ShieldAlert,
    },
    {
      id: 'shelters',
      label: '3. Find Nearby Shelters',
      subtitle: 'Beds, food & medical status',
      icon: Building2,
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-5 px-3 py-4 sm:px-5 sm:py-5">
      {/* Structured 3-Section Citizen Sub-Navigation */}
      <nav
        aria-label="Public workspace sections"
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
      >
        {tabs.map(({ id, label, subtitle, icon: Icon }) => {
          const active = citizenTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setCitizenTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${
                active
                  ? 'border-cyan-500/60 bg-cyan-950/50 text-white shadow-md ring-1 ring-cyan-500/30'
                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                  active ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-cyan-400'
                }`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">{label}</div>
                <div className="truncate text-xs text-slate-400">{subtitle}</div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* SECTION 1: FIND A SAFE ROUTE */}
      {citizenTab === 'route' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 xl:col-span-8">
            <CrisisMap heightClassName="h-[400px] sm:h-[500px] lg:h-[680px]" />
          </div>

          <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
            <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-white">Find a Safe Route</h2>
                <span className="rounded bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                  Safest Available Route
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="citizen-origin-select"
                      className="text-xs font-semibold text-slate-200"
                    >
                      Your Current Location
                    </label>
                    <button
                      type="button"
                      disabled={isLocatingUser}
                      onClick={locateUserGps}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300 disabled:opacity-60"
                    >
                      {isLocatingUser ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LocateFixed className="h-3.5 w-3.5" />
                      )}
                      <span>{isLocatingUser ? 'Locating...' : 'Use GPS'}</span>
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <select
                      id="citizen-origin-select"
                      value={state.startNodeId}
                      onChange={(e) => setStartNodeId(e.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
                    >
                      {state.roadGraph.nodes.map((node) => (
                        <option key={node.id} value={node.id}>
                          {node.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setMapPickMode(mapPickMode === 'route_start' ? 'none' : 'route_start')
                      }
                      className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ring-1 transition ${
                        mapPickMode === 'route_start'
                          ? 'bg-cyan-600 text-white ring-cyan-400'
                          : 'bg-slate-800 text-slate-100 ring-slate-700 hover:bg-slate-700'
                      }`}
                    >
                      <LocateFixed className="h-3.5 w-3.5" />
                      <span>Tap Map</span>
                    </button>
                  </div>
                </div>

                {locationNotice && (
                  <div
                    className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs ${
                      locationNotice.isError
                        ? 'bg-amber-950/60 text-amber-100 ring-1 ring-amber-500/40'
                        : 'bg-emerald-950/60 text-emerald-100 ring-1 ring-emerald-500/40'
                    }`}
                  >
                    <span>{locationNotice.text}</span>
                    <button
                      type="button"
                      onClick={clearLocationNotice}
                      className="font-bold hover:underline"
                    >
                      OK
                    </button>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="citizen-dest-select"
                    className="mb-1 block text-xs font-semibold text-slate-200"
                  >
                    Destination Relief Centre
                  </label>
                  <select
                    id="citizen-dest-select"
                    value={state.preferredShelterId ?? ''}
                    onChange={(e) => setPreferredShelterId(e.target.value || null)}
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
                  >
                    <option value="">Nearest open relief centre (Automatic)</option>
                    {openSheltersWithBeds.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.totalBeds - s.occupiedBeds} beds free)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* Route Verification & Instructions Card */}
            {routeResult.status === 'route_found' ? (
              <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-300">
                        Recommended Centre
                      </span>
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        SIMULATED
                      </span>
                    </div>
                    <h3 className="mt-0.5 text-base font-bold text-white">
                      {routeResult.selectedRoute.shelterName}
                    </h3>
                    {recommendedShelter && (
                      <p className="text-xs text-slate-400">{recommendedShelter.address}</p>
                    )}
                  </div>
                  <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-200">
                    {routeResult.selectedRoute.availableBeds} beds free
                  </span>
                </div>

                {realRouteState.rerouteNotice && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-cyan-500/40 bg-cyan-950/60 px-3 py-2 text-xs text-cyan-100">
                    <span>{realRouteState.rerouteNotice}</span>
                    <button
                      type="button"
                      onClick={dismissRerouteNotice}
                      className="shrink-0 font-bold text-cyan-300 hover:text-white"
                    >
                      OK
                    </button>
                  </div>
                )}

                {realRouteState.rejectedRoutes.length > 0 && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-950/45 px-3 py-2 text-xs text-rose-100">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>
                      <strong>Route Blocked by Confirmed Hazard:</strong>{' '}
                      {realRouteState.rejectedRoutes.length} direct route(s) excluded (
                      {Array.from(
                        new Set(
                          realRouteState.rejectedRoutes.flatMap(
                            (r) => r.validation?.intersectedZoneLabels ?? [],
                          ),
                        ),
                      ).join(', ')}
                      ).
                    </span>
                  </div>
                )}

                {/* ORS Route Status */}
                <div className="rounded-lg border border-cyan-500/30 bg-slate-950/85 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-cyan-300">
                      <Route className="h-4 w-4" />
                      <span>
                        {realRouteState.isHazardAware
                          ? 'Hazard-Aware Route'
                          : 'Live Road Route'}
                      </span>
                      {realRouteState.status === 'success' && realRouteState.isHazardAware && (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                          Avoids {realRouteState.avoidanceZones.length} Flood Zone(s)
                        </span>
                      )}
                    </div>
                    {(realRouteState.status === 'error' ||
                      realRouteState.status === 'unavailable' ||
                      realRouteState.status === 'no_verified_route') && (
                      <button
                        type="button"
                        onClick={retryRealRoute}
                        className="inline-flex items-center gap-1 rounded bg-cyan-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-cyan-500"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>

                  <div className="mt-1 text-[11px] text-slate-400">
                    From <strong className="text-slate-200">{startLocationLabel}</strong>
                  </div>

                  {realRouteState.status === 'loading' && (
                    <div className="mt-2.5 flex items-center gap-2 text-xs text-cyan-200">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Calculating hazard-aware OpenStreetMap route...</span>
                    </div>
                  )}

                  {realRouteState.status === 'no_verified_route' && (
                    <div className="mt-2.5 rounded-md border border-rose-500/50 bg-rose-950/60 px-3 py-2.5 text-xs text-rose-100">
                      <div className="font-bold uppercase text-rose-300">
                        No Verified Route Available
                      </div>
                      <p className="mt-1 text-[11px] text-rose-200">
                        {realRouteState.errorMessage}
                      </p>
                    </div>
                  )}

                  {(realRouteState.status === 'error' ||
                    realRouteState.status === 'unavailable') && (
                    <div className="mt-2.5 rounded-md border border-amber-500/35 bg-amber-950/40 px-3 py-2 text-xs text-amber-100">
                      <div className="font-semibold">
                        {realRouteState.status === 'unavailable'
                          ? 'Real Road Route Unavailable — Offline Graph Fallback Active'
                          : 'Road Routing Service Error — Offline Graph Fallback Active'}
                      </div>
                      <p className="mt-0.5 text-[11px] text-amber-200">
                        {realRouteState.errorMessage}
                      </p>
                    </div>
                  )}

                  {realRouteState.status === 'success' &&
                    realRouteState.response &&
                    activeRealRoute && (
                      <div className="mt-3 space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-lg bg-slate-900 px-3 py-2">
                            <div className="text-[11px] text-slate-400">Road Distance</div>
                            <div className="text-base font-bold text-white">
                              {(activeRealRoute.distanceMeters / 1000).toFixed(2)} km
                            </div>
                          </div>
                          <div className="rounded-lg bg-slate-900 px-3 py-2">
                            <div className="flex items-center gap-1 text-[11px] text-slate-400">
                              <Clock className="h-3 w-3 text-cyan-400" />
                              <span>Estimated Time</span>
                            </div>
                            <div className="text-base font-bold text-cyan-300">
                              {Math.max(1, Math.round(activeRealRoute.durationSeconds / 60))} min
                            </div>
                          </div>
                        </div>

                        {realRouteState.response.routes.length > 1 && (
                          <div>
                            <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                              Alternative Route Choices
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {realRouteState.response.routes.map((alt, idx) => {
                                const selected = idx === realRouteState.selectedRouteIndex;
                                return (
                                  <button
                                    key={alt.id}
                                    type="button"
                                    onClick={() => selectRealRouteAlternative(idx)}
                                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ring-1 transition ${
                                      selected
                                        ? 'bg-cyan-600 text-white ring-cyan-400'
                                        : 'bg-slate-900 text-slate-300 ring-slate-700 hover:bg-slate-800'
                                    }`}
                                  >
                                    {idx === 0 && realRouteState.isHazardAware
                                      ? 'Hazard-Aware Route'
                                      : idx === 0
                                        ? 'Primary Route'
                                        : `Alternative Route ${idx}`}{' '}
                                    ({(alt.distanceMeters / 1000).toFixed(1)} km)
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div>
                          <button
                            type="button"
                            onClick={() => setShowInstructions(!showInstructions)}
                            className="flex w-full items-center justify-between text-xs font-bold text-slate-200 hover:text-white"
                          >
                            <span>
                              Turn-by-Turn Directions ({activeRealRoute.instructions.length} steps)
                            </span>
                            {showInstructions ? (
                              <ChevronUp className="h-4 w-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-slate-400" />
                            )}
                          </button>

                          {showInstructions && (
                            <ol className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1 text-xs">
                              {activeRealRoute.instructions.map((step, idx) => (
                                <li
                                  key={`${idx}-${step.way_points[0]}`}
                                  className="rounded bg-slate-900 px-2.5 py-1.5 text-slate-200"
                                >
                                  <span className="font-bold text-cyan-300">{idx + 1}.</span>{' '}
                                  <span>{step.instruction}</span>
                                  <span className="ml-1.5 text-[11px] text-slate-400">
                                    ({Math.round(step.distance)}m)
                                  </span>
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      </div>
                    )}
                </div>

                {/* Progressive Disclosure: Offline Dijkstra Fallback */}
                {realRouteState.status !== 'no_verified_route' && (
                  <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-3">
                    <button
                      type="button"
                      onClick={() => setShowOfflineFallback(!showOfflineFallback)}
                      className="flex w-full items-center justify-between text-xs font-semibold text-slate-300 hover:text-white"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Route className="h-3.5 w-3.5 text-emerald-400" />
                        <span>
                          Offline / Fallback Graph Route (
                          {(routeResult.selectedRoute.totalDistanceMeters / 1000).toFixed(2)} km)
                        </span>
                      </span>
                      {showOfflineFallback ? (
                        <ChevronUp className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                    </button>

                    {showOfflineFallback && (
                      <ol className="mt-2 max-h-36 space-y-1 overflow-y-auto pr-1 text-xs text-slate-300">
                        {routeResult.selectedRoute.steps.map((step, idx) => (
                          <li key={`${step.nodeId}-${idx}`}>
                            {idx === 0 ? (
                              <span>
                                <strong className="text-cyan-300">Start:</strong> {step.nodeName}
                              </span>
                            ) : (
                              <span>
                                Via <strong className="text-white">{step.edgeName}</strong> (
                                {step.segmentDistanceMeters}m) &rarr; {step.nodeName}
                              </span>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}

                <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-[11px] text-slate-400">
                  <strong className="text-slate-200">Safety Notice:</strong> Routes are calculated
                  from simulated and reported data and do not guarantee real-world safety. Never
                  cross deep or fast-moving floodwater.
                </div>
              </section>
            ) : (
              <section className="rounded-xl border border-rose-500/45 bg-rose-950/45 p-4 text-sm text-rose-100">
                <div className="flex items-center gap-2 font-bold text-rose-300">
                  <AlertCircle className="h-5 w-5" />
                  <span>No Verified Route Available</span>
                </div>
                <div className="mt-1 text-xs font-semibold text-rose-200">
                  No available offline graph route.
                </div>
                <p className="mt-1 text-xs text-rose-200">{routeResult.reason}</p>
                <button
                  type="button"
                  onClick={() => openOfflineDirectory('contacts')}
                  className="mt-3 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-500"
                >
                  <Phone className="h-4 w-4" />
                  <span>Call Emergency Contacts</span>
                </button>
              </section>
            )}

            {(routeResult.unreachableOpenShelters.length > 0 || excludedShelters.length > 0) && (
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs text-slate-400">
                <div className="mb-1 font-semibold text-slate-200">Excluded Relief Centres</div>
                {routeResult.unreachableOpenShelters.map((u) => (
                  <div key={u.shelterId} className="text-rose-300">
                    <strong>{u.shelterName}</strong>: Roads blocked.
                  </div>
                ))}
                {excludedShelters.map((s) => (
                  <div key={s.id}>
                    <strong>{s.name}</strong>:{' '}
                    {s.status === 'closed' ? 'Closed' : 'Full — 0 beds free'}
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* SECTION 2: REPORT A PROBLEM */}
      {citizenTab === 'report' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <CrisisMap heightClassName="h-[380px] sm:h-[480px] lg:h-[640px]" />
          </div>

          <aside className="flex flex-col gap-4 lg:col-span-5">
            <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-md">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5 text-amber-400" />
                  <h2 className="text-base font-bold text-white">Report a Problem</h2>
                </div>
                <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                  Awaiting Confirmation
                </span>
              </div>

              <form onSubmit={handleHazardSubmit} noValidate className="space-y-3.5">
                {/* 1. Map Location */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setMapPickMode(
                        mapPickMode === 'hazard_location' ? 'none' : 'hazard_location',
                      )
                    }
                    className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold ring-1 transition ${
                      mapPickMode === 'hazard_location'
                        ? 'bg-amber-500 text-slate-950 ring-amber-300'
                        : 'bg-slate-800 text-amber-200 ring-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    <LocateFixed className="h-4 w-4" />
                    <span>
                      {mapPickMode === 'hazard_location'
                        ? 'Tap Near Affected Road on Map...'
                        : pickedHazardCoords
                          ? 'Change Road Location on Map'
                          : '1. Tap Map to Mark Affected Road'}
                    </span>
                  </button>

                  {pickedHazardCoords && pickedHazardSnap && (
                    <div
                      className={`mt-2 rounded-lg px-3 py-2 text-xs ${
                        pickedHazardSnap.matched
                          ? 'bg-cyan-950/60 text-cyan-100 ring-1 ring-cyan-500/35'
                          : 'bg-rose-950/60 text-rose-200 ring-1 ring-rose-500/40'
                      }`}
                    >
                      {pickedHazardSnap.matched ? (
                        <span>
                          Snapped to <strong>{pickedHazardSnap.edgeName}</strong> (
                          {pickedHazardSnap.distanceMeters}m from your pin).
                        </span>
                      ) : (
                        <span>
                          Pin is {pickedHazardSnap.distanceMeters}m from nearest road (max{' '}
                          {pickedHazardSnap.thresholdMeters}m). Tap closer to a mapped road.
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Title */}
                <div>
                  <label htmlFor="report-title" className="mb-1 block text-xs font-semibold text-slate-200">
                    What happened? *
                  </label>
                  <input
                    id="report-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Knee-deep water near Gokul Road"
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                {/* 3. Category & Severity */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="report-type" className="mb-1 block text-xs font-semibold text-slate-200">
                      Category
                    </label>
                    <select
                      id="report-type"
                      value={hazardType}
                      onChange={(e) => setHazardType(e.target.value as HazardType)}
                      className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                    >
                      {HAZARD_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="report-severity" className="mb-1 block text-xs font-semibold text-slate-200">
                      Severity
                    </label>
                    <select
                      id="report-severity"
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as HazardSeverity)}
                      className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                    >
                      {SEVERITIES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 4. Photograph Upload */}
                <div>
                  <label htmlFor="report-photo" className="mb-1 block text-xs font-semibold text-slate-200">
                    Upload Photograph (Optional)
                  </label>
                  {!photoDataUrl ? (
                    <label
                      htmlFor="report-photo"
                      className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-cyan-500 hover:text-white transition"
                    >
                      <Camera className="h-4 w-4 text-cyan-400" />
                      <span>Choose photo from device (JPG, PNG, WebP)</span>
                      <input
                        id="report-photo"
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        className="sr-only"
                      />
                    </label>
                  ) : (
                    <div className="rounded-lg border border-slate-700 bg-slate-950 p-2.5">
                      <img
                        src={photoDataUrl}
                        alt={photoName ?? 'Uploaded hazard preview'}
                        className="max-h-36 w-full rounded object-cover"
                      />
                      <div className="mt-2 flex items-center justify-between text-xs text-slate-300">
                        <span className="truncate">{photoName ?? 'Attached photo'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoDataUrl(undefined);
                            setPhotoName(undefined);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-rose-300 hover:text-rose-200"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  )}
                  {photoError && (
                    <p className="mt-1 text-xs text-rose-300">{photoError}</p>
                  )}
                </div>

                {/* 5. Reporter & Description */}
                <div>
                  <label htmlFor="report-name" className="mb-1 block text-xs font-semibold text-slate-200">
                    Your Name (Optional)
                  </label>
                  <input
                    id="report-name"
                    type="text"
                    value={reportedBy}
                    onChange={(e) => setReportedBy(e.target.value)}
                    placeholder="e.g., Resident — Vidyanagar"
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="report-desc" className="mb-1 block text-xs font-semibold text-slate-200">
                    Description
                  </label>
                  <textarea
                    id="report-desc"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Water depth, fallen wires, vehicles stranded..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-500 transition"
                >
                  <Send className="h-4 w-4" />
                  <span>Submit Report for Review</span>
                </button>

                {submitFeedback && (
                  <div
                    role="status"
                    className={`flex items-start gap-2 rounded-lg p-3 text-xs ${
                      submitFeedback.ok
                        ? 'bg-emerald-950/60 text-emerald-100 ring-1 ring-emerald-500/40'
                        : 'bg-rose-950/60 text-rose-100 ring-1 ring-rose-500/40'
                    }`}
                  >
                    {submitFeedback.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    )}
                    <span>{submitFeedback.message}</span>
                  </div>
                )}
              </form>
            </section>

            {/* Recent Reports Status */}
            <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md">
              <h3 className="mb-2.5 text-sm font-bold text-white">
                Recent Citizen Reports ({state.hazards.length})
              </h3>
              <div className="max-h-48 space-y-2 overflow-y-auto pr-1 text-xs">
                {state.hazards.slice(0, 6).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => focusMapAt(h.lat, h.lng, 15)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-left hover:border-cyan-500/50"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">{h.title}</div>
                      <div className="text-[11px] text-slate-400">
                        Severity: <span className="uppercase">{h.severity}</span>
                        {h.photoDataUrl ? ' • Photo attached' : ''}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        h.status === 'verified'
                          ? 'bg-rose-500/20 text-rose-300'
                          : h.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {h.status === 'verified'
                        ? 'Confirmed'
                        : h.status === 'pending'
                          ? 'Pending'
                          : 'Rejected'}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}

      {/* SECTION 3: FIND NEARBY SHELTERS */}
      {citizenTab === 'shelters' && (
        <div className="flex flex-col gap-5">
          {/* Location & Filter Controls */}
          <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <div className="md:col-span-4">
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="shelters-loc-select" className="text-xs font-semibold text-slate-200">
                    Your Location (for Distance)
                  </label>
                  <button
                    type="button"
                    disabled={isLocatingUser}
                    onClick={locateUserGps}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300 disabled:opacity-60"
                  >
                    <LocateFixed className="h-3.5 w-3.5" />
                    <span>{isLocatingUser ? 'Locating...' : 'Use My GPS'}</span>
                  </button>
                </div>
                <select
                  id="shelters-loc-select"
                  value={state.startNodeId}
                  onChange={(e) => setStartNodeId(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                >
                  {state.roadGraph.nodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <label htmlFor="shelter-search" className="mb-1 block text-xs font-semibold text-slate-200">
                  Search Relief Centres
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="shelter-search"
                    type="text"
                    value={shelterQuery}
                    onChange={(e) => setShelterQuery(e.target.value)}
                    placeholder="Area or centre name..."
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-4">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
                  <input
                    type="checkbox"
                    checked={onlyOpenWithBeds}
                    onChange={(e) => setOnlyOpenWithBeds(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-cyan-500"
                  />
                  <span>Open with free beds only</span>
                </label>

                <button
                  type="button"
                  onClick={() => openOfflineDirectory('contacts')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600/90 px-3 py-2 text-xs font-bold text-white hover:bg-rose-500"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Emergency Contacts</span>
                </button>
              </div>
            </div>

            {locationNotice && (
              <div
                className={`mt-3 flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs ${
                  locationNotice.isError
                    ? 'bg-amber-950/60 text-amber-100 ring-1 ring-amber-500/40'
                    : 'bg-emerald-950/60 text-emerald-100 ring-1 ring-emerald-500/40'
                }`}
              >
                <span>{locationNotice.text}</span>
                <button
                  type="button"
                  onClick={clearLocationNotice}
                  className="font-bold hover:underline"
                >
                  OK
                </button>
              </div>
            )}
          </section>

          {/* Shelters Grid */}
          {sheltersWithDistance.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-400">
              No relief centres match your current filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {sheltersWithDistance.map(({ shelter: s, distanceMeters }) => {
                const free = Math.max(0, s.totalBeds - s.occupiedBeds);
                const pct = Math.min(100, Math.round((s.occupiedBeds / s.totalBeds) * 100));
                const isOpenWithBeds = s.status === 'open' && free > 0;
                const isFillingFast = isOpenWithBeds && pct >= 75;

                return (
                  <article
                    key={s.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-md"
                  >
                    <div className="space-y-3">
                      <header className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-white">{s.name}</h3>
                          <p className="text-xs text-slate-400">{s.address}</p>
                          {distanceMeters !== null && (
                            <p className="mt-1 text-xs font-semibold text-cyan-300">
                              ~{(distanceMeters / 1000).toFixed(2)} km away (straight-line)
                            </p>
                          )}
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-bold uppercase ${
                            isOpenWithBeds && !isFillingFast
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : isFillingFast || s.status === 'full'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {isFillingFast
                            ? 'Filling Fast'
                            : s.status === 'open'
                              ? 'Open'
                              : s.status === 'full'
                                ? 'Full'
                                : 'Closed'}
                        </span>
                      </header>

                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                        <div className="mb-1.5 flex items-center justify-between text-xs">
                          <span className="text-slate-300">Occupancy</span>
                          <span className="font-bold text-white">
                            {s.occupiedBeds} / {s.totalBeds} ({free} beds free)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full ${
                              pct >= 100
                                ? 'bg-rose-500'
                                : pct >= 75
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2">
                          <div className="flex items-center gap-1 text-slate-400">
                            <Package className="h-3.5 w-3.5 text-amber-400" />
                            <span>Food</span>
                          </div>
                          <div className="mt-0.5 font-semibold text-white">
                            {s.foodSupplyUnits} ({formatSupply(s.foodStatus)})
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2">
                          <div className="flex items-center gap-1 text-slate-400">
                            <HeartPulse className="h-3.5 w-3.5 text-rose-400" />
                            <span>Medical</span>
                          </div>
                          <div className="mt-0.5 font-semibold text-white">
                            {s.medicalKits} ({formatSupply(s.medicalStatus)})
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300">{s.managerNotes}</p>
                      <p className="text-xs text-slate-400">{s.contactPhone}</p>
                    </div>

                    <footer className="flex flex-wrap gap-2 border-t border-slate-800 pt-3">
                      {isOpenWithBeds && (
                        <button
                          type="button"
                          onClick={() => {
                            setPreferredShelterId(s.id);
                            setCitizenTab('route');
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-bold text-white hover:bg-cyan-500 transition"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          <span>Find Safe Route</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          focusMapAt(s.lat, s.lng, 15);
                          setCitizenTab('route');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700"
                      >
                        <MapIcon className="h-3.5 w-3.5 text-cyan-400" />
                        <span>View on Map</span>
                      </button>
                    </footer>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
