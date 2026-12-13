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
                  ? 'border-fg-chocolate bg-fg-espresso text-fg-ivory shadow-md ring-1 ring-fg-caramel'
                  : 'border-fg-border bg-fg-ivory text-fg-espresso hover:border-fg-sand hover:bg-fg-beige hover:text-fg-chocolate'
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                  active ? 'bg-fg-caramel text-fg-ivory' : 'bg-fg-beige text-fg-coffee'
                }`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">{label}</div>
                <div
                  className={`truncate text-xs ${
                    active ? 'text-fg-sand' : 'text-fg-warm-grey'
                  }`}
                >
                  {subtitle}
                </div>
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
            <section className="rounded-xl border border-fg-border bg-fg-ivory p-4 shadow-md">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-fg-chocolate">Find a Safe Route</h2>
                <span className="rounded bg-fg-beige px-2 py-0.5 text-[11px] font-semibold text-fg-coffee ring-1 ring-fg-sand">
                  Safest Available Route
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="citizen-origin-select"
                      className="text-xs font-semibold text-fg-espresso"
                    >
                      Your Current Location
                    </label>
                    <button
                      type="button"
                      disabled={isLocatingUser}
                      onClick={locateUserGps}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-fg-coffee hover:text-fg-chocolate disabled:opacity-60"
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
                      className="min-h-[40px] w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm text-fg-chocolate focus:border-fg-coffee focus:outline-none"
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
                          ? 'bg-fg-coffee text-fg-ivory ring-fg-chocolate'
                          : 'bg-fg-beige text-fg-chocolate ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory'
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
                        ? 'bg-orange-50 text-orange-900 ring-1 ring-orange-300'
                        : 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-300'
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
                    className="mb-1 block text-xs font-semibold text-fg-espresso"
                  >
                    Destination Relief Centre
                  </label>
                  <select
                    id="citizen-dest-select"
                    value={state.preferredShelterId ?? ''}
                    onChange={(e) => setPreferredShelterId(e.target.value || null)}
                    className="min-h-[40px] w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm text-fg-chocolate focus:border-fg-coffee focus:outline-none"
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
              <section className="flex flex-col gap-3 rounded-xl border border-fg-border bg-fg-ivory p-4 shadow-md">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-fg-border pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                        Recommended Centre
                      </span>
                      <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800 ring-1 ring-orange-300">
                        SIMULATED
                      </span>
                    </div>
                    <h3 className="mt-0.5 text-base font-bold text-fg-chocolate">
                      {routeResult.selectedRoute.shelterName}
                    </h3>
                    {recommendedShelter && (
                      <p className="text-xs text-fg-warm-grey">{recommendedShelter.address}</p>
                    )}
                  </div>
                  <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 ring-1 ring-emerald-300">
                    {routeResult.selectedRoute.availableBeds} beds free
                  </span>
                </div>

                {realRouteState.rerouteNotice && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-fg-caramel bg-fg-beige px-3 py-2 text-xs text-fg-chocolate">
                    <span>{realRouteState.rerouteNotice}</span>
                    <button
                      type="button"
                      onClick={dismissRerouteNotice}
                      className="shrink-0 font-bold text-fg-coffee hover:text-fg-chocolate"
                    >
                      OK
                    </button>
                  </div>
                )}

                {realRouteState.rejectedRoutes.length > 0 && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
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
                <div className="rounded-lg border border-fg-border bg-fg-beige p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-fg-chocolate">
                      <Route className="h-4 w-4 text-fg-coffee" />
                      <span>
                        {realRouteState.isHazardAware
                          ? 'Hazard-Aware Route'
                          : 'Live Road Route'}
                      </span>
                      {realRouteState.status === 'success' && realRouteState.isHazardAware && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800 ring-1 ring-emerald-300">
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
                        className="inline-flex items-center gap-1 rounded bg-fg-coffee px-2.5 py-1 text-[11px] font-bold text-fg-ivory hover:bg-fg-chocolate"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>

                  <div className="mt-1 text-[11px] text-fg-warm-grey">
                    From <strong className="text-fg-espresso">{startLocationLabel}</strong>
                  </div>

                  {realRouteState.status === 'loading' && (
                    <div className="mt-2.5 flex items-center gap-2 text-xs text-fg-coffee">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Calculating hazard-aware OpenStreetMap route...</span>
                    </div>
                  )}

                  {realRouteState.status === 'no_verified_route' && (
                    <div className="mt-2.5 rounded-md border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-900">
                      <div className="font-bold uppercase text-red-700">
                        No Verified Route Available
                      </div>
                      <p className="mt-1 text-[11px] text-red-800">
                        {realRouteState.errorMessage}
                      </p>
                    </div>
                  )}

                  {(realRouteState.status === 'error' ||
                    realRouteState.status === 'unavailable') && (
                    <div className="mt-2.5 rounded-md border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-900">
                      <div className="font-semibold">
                        {realRouteState.status === 'unavailable'
                          ? 'Real Road Route Unavailable — Offline Graph Fallback Active'
                          : 'Road Routing Service Error — Offline Graph Fallback Active'}
                      </div>
                      <p className="mt-0.5 text-[11px] text-orange-800">
                        {realRouteState.errorMessage}
                      </p>
                    </div>
                  )}

                  {realRouteState.status === 'success' &&
                    realRouteState.response &&
                    activeRealRoute && (
                      <div className="mt-3 space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-lg border border-fg-border bg-fg-ivory px-3 py-2">
                            <div className="text-[11px] text-fg-warm-grey">Road Distance</div>
                            <div className="text-base font-bold text-fg-chocolate">
                              {(activeRealRoute.distanceMeters / 1000).toFixed(2)} km
                            </div>
                          </div>
                          <div className="rounded-lg border border-fg-border bg-fg-ivory px-3 py-2">
                            <div className="flex items-center gap-1 text-[11px] text-fg-warm-grey">
                              <Clock className="h-3 w-3 text-fg-coffee" />
                              <span>Estimated Time</span>
                            </div>
                            <div className="text-base font-bold text-fg-coffee">
                              {Math.max(1, Math.round(activeRealRoute.durationSeconds / 60))} min
                            </div>
                          </div>
                        </div>

                        {realRouteState.response.routes.length > 1 && (
                          <div>
                            <div className="mb-1.5 text-[11px] font-semibold text-fg-espresso">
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
                                        ? 'bg-fg-coffee text-fg-ivory ring-fg-chocolate'
                                        : 'bg-fg-ivory text-fg-chocolate ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory'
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
                            className="flex w-full items-center justify-between text-xs font-bold text-fg-espresso hover:text-fg-chocolate"
                          >
                            <span>
                              Turn-by-Turn Directions ({activeRealRoute.instructions.length} steps)
                            </span>
                            {showInstructions ? (
                              <ChevronUp className="h-4 w-4 text-fg-warm-grey" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-fg-warm-grey" />
                            )}
                          </button>

                          {showInstructions && (
                            <ol className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1 text-xs">
                              {activeRealRoute.instructions.map((step, idx) => (
                                <li
                                  key={`${idx}-${step.way_points[0]}`}
                                  className="rounded border border-fg-border bg-fg-ivory px-2.5 py-1.5 text-fg-espresso"
                                >
                                  <span className="font-bold text-fg-coffee">{idx + 1}.</span>{' '}
                                  <span>{step.instruction}</span>
                                  <span className="ml-1.5 text-[11px] text-fg-warm-grey">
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
                  <div className="rounded-lg border border-fg-border bg-fg-cream p-3">
                    <button
                      type="button"
                      onClick={() => setShowOfflineFallback(!showOfflineFallback)}
                      className="flex w-full items-center justify-between text-xs font-semibold text-fg-espresso hover:text-fg-chocolate"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Route className="h-3.5 w-3.5 text-emerald-600" />
                        <span>
                          Offline / Fallback Graph Route (
                          {(routeResult.selectedRoute.totalDistanceMeters / 1000).toFixed(2)} km)
                        </span>
                      </span>
                      {showOfflineFallback ? (
                        <ChevronUp className="h-4 w-4 text-fg-warm-grey" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-fg-warm-grey" />
                      )}
                    </button>

                    {showOfflineFallback && (
                      <ol className="mt-2 max-h-36 space-y-1 overflow-y-auto pr-1 text-xs text-fg-espresso">
                        {routeResult.selectedRoute.steps.map((step, idx) => (
                          <li key={`${step.nodeId}-${idx}`}>
                            {idx === 0 ? (
                              <span>
                                <strong className="text-fg-coffee">Start:</strong> {step.nodeName}
                              </span>
                            ) : (
                              <span>
                                Via <strong className="text-fg-chocolate">{step.edgeName}</strong> (
                                {step.segmentDistanceMeters}m) &rarr; {step.nodeName}
                              </span>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}

                <div className="rounded-lg border border-fg-border bg-fg-beige px-3 py-2 text-[11px] text-fg-espresso">
                  <strong className="text-fg-chocolate">Safety Notice:</strong> Routes are calculated
                  from simulated and reported data and do not guarantee real-world safety. Never
                  cross deep or fast-moving floodwater.
                </div>
              </section>
            ) : (
              <section className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
                <div className="flex items-center gap-2 font-bold text-red-700">
                  <AlertCircle className="h-5 w-5" />
                  <span>No Verified Route Available</span>
                </div>
                <div className="mt-1 text-xs font-semibold text-red-800">
                  No available offline graph route.
                </div>
                <p className="mt-1 text-xs text-red-800">{routeResult.reason}</p>
                <button
                  type="button"
                  onClick={() => openOfflineDirectory('contacts')}
                  className="mt-3 inline-flex items-center gap-2 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
                >
                  <Phone className="h-4 w-4" />
                  <span>Call Emergency Contacts</span>
                </button>
              </section>
            )}

            {(routeResult.unreachableOpenShelters.length > 0 || excludedShelters.length > 0) && (
              <div className="rounded-xl border border-fg-border bg-fg-ivory p-3 text-xs text-fg-warm-grey">
                <div className="mb-1 font-semibold text-fg-chocolate">Excluded Relief Centres</div>
                {routeResult.unreachableOpenShelters.map((u) => (
                  <div key={u.shelterId} className="text-red-700">
                    <strong>{u.shelterName}</strong>: Roads blocked.
                  </div>
                ))}
                {excludedShelters.map((s) => (
                  <div key={s.id}>
                    <strong className="text-fg-espresso">{s.name}</strong>:{' '}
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
            <section className="rounded-xl border border-fg-border bg-fg-ivory p-5 shadow-md">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5 text-orange-600" />
                  <h2 className="text-base font-bold text-fg-chocolate">Report a Problem</h2>
                </div>
                <span className="rounded bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800 ring-1 ring-orange-300">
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
                        ? 'bg-orange-600 text-white ring-orange-700'
                        : 'bg-fg-beige text-fg-chocolate ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory'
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
                          ? 'bg-fg-beige text-fg-chocolate ring-1 ring-fg-caramel'
                          : 'bg-red-50 text-red-900 ring-1 ring-red-300'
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
                  <label htmlFor="report-title" className="mb-1 block text-xs font-semibold text-fg-espresso">
                    What happened? *
                  </label>
                  <input
                    id="report-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Knee-deep water near Gokul Road"
                    className="min-h-[40px] w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm text-fg-chocolate placeholder:text-fg-warm-grey focus:border-fg-coffee focus:outline-none"
                  />
                </div>

                {/* 3. Category & Severity */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="report-type" className="mb-1 block text-xs font-semibold text-fg-espresso">
                      Category
                    </label>
                    <select
                      id="report-type"
                      value={hazardType}
                      onChange={(e) => setHazardType(e.target.value as HazardType)}
                      className="min-h-[40px] w-full rounded-lg border border-fg-border bg-fg-ivory px-2.5 py-2 text-sm text-fg-chocolate focus:border-fg-coffee focus:outline-none"
                    >
                      {HAZARD_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="report-severity" className="mb-1 block text-xs font-semibold text-fg-espresso">
                      Severity
                    </label>
                    <select
                      id="report-severity"
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as HazardSeverity)}
                      className="min-h-[40px] w-full rounded-lg border border-fg-border bg-fg-ivory px-2.5 py-2 text-sm text-fg-chocolate focus:border-fg-coffee focus:outline-none"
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
                  <label htmlFor="report-photo" className="mb-1 block text-xs font-semibold text-fg-espresso">
                    Upload Photograph (Optional)
                  </label>
                  {!photoDataUrl ? (
                    <label
                      htmlFor="report-photo"
                      className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-fg-sand bg-fg-cream px-3 py-2 text-xs font-semibold text-fg-espresso hover:border-fg-coffee hover:text-fg-chocolate transition"
                    >
                      <Camera className="h-4 w-4 text-fg-coffee" />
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
                    <div className="rounded-lg border border-fg-border bg-fg-beige p-2.5">
                      <img
                        src={photoDataUrl}
                        alt={photoName ?? 'Uploaded hazard preview'}
                        className="max-h-36 w-full rounded object-cover"
                      />
                      <div className="mt-2 flex items-center justify-between text-xs text-fg-espresso">
                        <span className="truncate">{photoName ?? 'Attached photo'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoDataUrl(undefined);
                            setPhotoName(undefined);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-red-700 hover:text-red-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  )}
                  {photoError && (
                    <p className="mt-1 text-xs text-red-700">{photoError}</p>
                  )}
                </div>

                {/* 5. Reporter & Description */}
                <div>
                  <label htmlFor="report-name" className="mb-1 block text-xs font-semibold text-fg-espresso">
                    Your Name (Optional)
                  </label>
                  <input
                    id="report-name"
                    type="text"
                    value={reportedBy}
                    onChange={(e) => setReportedBy(e.target.value)}
                    placeholder="e.g., Resident — Vidyanagar"
                    className="min-h-[40px] w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm text-fg-chocolate placeholder:text-fg-warm-grey focus:border-fg-coffee focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="report-desc" className="mb-1 block text-xs font-semibold text-fg-espresso">
                    Description
                  </label>
                  <textarea
                    id="report-desc"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Water depth, fallen wires, vehicles stranded..."
                    className="w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm text-fg-chocolate placeholder:text-fg-warm-grey focus:border-fg-coffee focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-fg-coffee px-4 py-2.5 text-sm font-bold text-fg-ivory hover:bg-fg-chocolate transition"
                >
                  <Send className="h-4 w-4" />
                  <span>Submit Report for Review</span>
                </button>

                {submitFeedback && (
                  <div
                    role="status"
                    className={`flex items-start gap-2 rounded-lg p-3 text-xs ${
                      submitFeedback.ok
                        ? 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-300'
                        : 'bg-red-50 text-red-900 ring-1 ring-red-300'
                    }`}
                  >
                    {submitFeedback.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    )}
                    <span>{submitFeedback.message}</span>
                  </div>
                )}
              </form>
            </section>

            {/* Recent Reports Status */}
            <section className="rounded-xl border border-fg-border bg-fg-ivory p-4 shadow-md">
              <h3 className="mb-2.5 text-sm font-bold text-fg-chocolate">
                Recent Citizen Reports ({state.hazards.length})
              </h3>
              <div className="max-h-48 space-y-2 overflow-y-auto pr-1 text-xs">
                {state.hazards.slice(0, 6).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => focusMapAt(h.lat, h.lng, 15)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-fg-border bg-fg-cream px-3 py-2 text-left hover:border-fg-coffee"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-fg-chocolate">{h.title}</div>
                      <div className="text-[11px] text-fg-warm-grey">
                        Severity: <span className="uppercase">{h.severity}</span>
                        {h.photoDataUrl ? ' • Photo attached' : ''}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        h.status === 'verified'
                          ? 'bg-red-100 text-red-800 ring-1 ring-red-300'
                          : h.status === 'pending'
                            ? 'bg-orange-100 text-orange-800 ring-1 ring-orange-300'
                            : 'bg-stone-200 text-stone-700 ring-1 ring-stone-300'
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
          <section className="rounded-xl border border-fg-border bg-fg-ivory p-4 shadow-md">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <div className="md:col-span-4">
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="shelters-loc-select" className="text-xs font-semibold text-fg-espresso">
                    Your Location (for Distance)
                  </label>
                  <button
                    type="button"
                    disabled={isLocatingUser}
                    onClick={locateUserGps}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-fg-coffee hover:text-fg-chocolate disabled:opacity-60"
                  >
                    <LocateFixed className="h-3.5 w-3.5" />
                    <span>{isLocatingUser ? 'Locating...' : 'Use My GPS'}</span>
                  </button>
                </div>
                <select
                  id="shelters-loc-select"
                  value={state.startNodeId}
                  onChange={(e) => setStartNodeId(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-fg-border bg-fg-ivory px-3 py-2 text-sm text-fg-chocolate focus:border-fg-coffee focus:outline-none"
                >
                  {state.roadGraph.nodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <label htmlFor="shelter-search" className="mb-1 block text-xs font-semibold text-fg-espresso">
                  Search Relief Centres
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-warm-grey" />
                  <input
                    id="shelter-search"
                    type="text"
                    value={shelterQuery}
                    onChange={(e) => setShelterQuery(e.target.value)}
                    placeholder="Area or centre name..."
                    className="min-h-[40px] w-full rounded-lg border border-fg-border bg-fg-ivory py-2 pl-9 pr-3 text-sm text-fg-chocolate placeholder:text-fg-warm-grey focus:border-fg-coffee focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-4">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-fg-espresso">
                  <input
                    type="checkbox"
                    checked={onlyOpenWithBeds}
                    onChange={(e) => setOnlyOpenWithBeds(e.target.checked)}
                    className="h-4 w-4 rounded border-fg-border bg-fg-ivory accent-fg-coffee"
                  />
                  <span>Open with free beds only</span>
                </label>

                <button
                  type="button"
                  onClick={() => openOfflineDirectory('contacts')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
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
                    ? 'bg-orange-50 text-orange-900 ring-1 ring-orange-300'
                    : 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-300'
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
            <div className="rounded-xl border border-fg-border bg-fg-ivory p-8 text-center text-sm text-fg-warm-grey">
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
                    className="flex flex-col justify-between gap-4 rounded-xl border border-fg-border bg-fg-ivory p-5 shadow-md"
                  >
                    <div className="space-y-3">
                      <header className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-fg-chocolate">{s.name}</h3>
                          <p className="text-xs text-fg-warm-grey">{s.address}</p>
                          {distanceMeters !== null && (
                            <p className="mt-1 text-xs font-semibold text-fg-coffee">
                              ~{(distanceMeters / 1000).toFixed(2)} km away (straight-line)
                            </p>
                          )}
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-bold uppercase ${
                            isOpenWithBeds && !isFillingFast
                              ? 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300'
                              : isFillingFast || s.status === 'full'
                                ? 'bg-orange-100 text-orange-800 ring-1 ring-orange-300'
                                : 'bg-stone-200 text-stone-700 ring-1 ring-stone-300'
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

                      <div className="rounded-lg border border-fg-border bg-fg-beige p-3">
                        <div className="mb-1.5 flex items-center justify-between text-xs">
                          <span className="text-fg-espresso">Occupancy</span>
                          <span className="font-bold text-fg-chocolate">
                            {s.occupiedBeds} / {s.totalBeds} ({free} beds free)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-fg-sand/60">
                          <div
                            className={`h-full ${
                              pct >= 100
                                ? 'bg-red-600'
                                : pct >= 75
                                  ? 'bg-orange-500'
                                  : 'bg-emerald-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg border border-fg-border bg-fg-beige px-2.5 py-2">
                          <div className="flex items-center gap-1 text-fg-warm-grey">
                            <Package className="h-3.5 w-3.5 text-orange-600" />
                            <span>Food</span>
                          </div>
                          <div className="mt-0.5 font-semibold text-fg-chocolate">
                            {s.foodSupplyUnits} ({formatSupply(s.foodStatus)})
                          </div>
                        </div>
                        <div className="rounded-lg border border-fg-border bg-fg-beige px-2.5 py-2">
                          <div className="flex items-center gap-1 text-fg-warm-grey">
                            <HeartPulse className="h-3.5 w-3.5 text-red-600" />
                            <span>Medical</span>
                          </div>
                          <div className="mt-0.5 font-semibold text-fg-chocolate">
                            {s.medicalKits} ({formatSupply(s.medicalStatus)})
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-fg-espresso">{s.managerNotes}</p>
                      <p className="text-xs text-fg-warm-grey">{s.contactPhone}</p>
                    </div>

                    <footer className="flex flex-wrap gap-2 border-t border-fg-border pt-3">
                      {isOpenWithBeds && (
                        <button
                          type="button"
                          onClick={() => {
                            setPreferredShelterId(s.id);
                            setCitizenTab('route');
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-fg-coffee px-3 py-2 text-xs font-bold text-fg-ivory hover:bg-fg-chocolate transition"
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
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-fg-beige px-3 py-2 text-xs font-semibold text-fg-chocolate ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory"
                      >
                        <MapIcon className="h-3.5 w-3.5" />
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
