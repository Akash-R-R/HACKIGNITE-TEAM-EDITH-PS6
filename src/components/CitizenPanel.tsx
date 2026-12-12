import { useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  LocateFixed,
  Navigation,
  Phone,
  RefreshCw,
  Route,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { MAP_DEFAULT_CENTER } from '../data/syntheticData';
import { haversineDistanceMeters } from '../engine/graphEngine';
import { useFloodGuard } from '../context/FloodGuardContext';
import type { HazardSeverity, HazardType } from '../types';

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

const HUBBALLI_GPS_RADIUS_METERS = 25000;

export function CitizenPanel() {
  const {
    state,
    routeResult,
    realRouteState,
    realOriginCoords,
    selectRealRouteAlternative,
    retryRealRoute,
    dismissRerouteNotice,
    mapPickMode,
    pickedHazardCoords,
    pickedHazardSnap,
    setMapPickMode,
    setStartNodeId,
    setStartFromCoordinates,
    setPreferredShelterId,
    submitHazardReport,
    openOfflineDirectory,
    focusMapAt,
  } = useFloodGuard();

  const routeSectionRef = useRef<HTMLElement | null>(null);
  const reportSectionRef = useRef<HTMLElement | null>(null);

  const [title, setTitle] = useState('');
  const [hazardType, setHazardType] = useState<HazardType>('flash_flood');
  const [severity, setSeverity] = useState<HazardSeverity>('high');
  const [reportedBy, setReportedBy] = useState('');
  const [description, setDescription] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<{
    isError: boolean;
    text: string;
  } | null>(null);
  const [submitFeedback, setSubmitFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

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

  const startLocationLabel = realOriginCoords
    ? `Map / GPS (${realOriginCoords.lat.toFixed(4)}, ${realOriginCoords.lng.toFixed(4)})`
    : state.roadGraph.nodes.find((n) => n.id === state.startNodeId)?.name ??
      state.startNodeId;

  const handleFindMyLocation = () => {
    setLocationNotice(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMapPickMode('route_start');
      setLocationNotice({
        isError: true,
        text: 'Browser GPS is not available here. Tap the map or choose your area from the dropdown.',
      });
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        const distFromHubballi = haversineDistanceMeters(coords, {
          lat: MAP_DEFAULT_CENTER[0],
          lng: MAP_DEFAULT_CENTER[1],
        });

        if (distFromHubballi > HUBBALLI_GPS_RADIUS_METERS) {
          setMapPickMode('route_start');
          setLocationNotice({
            isError: true,
            text: `Your device GPS is ${(distFromHubballi / 1000).toFixed(0)} km outside Hubballi. Tap any spot on the Hubballi map or pick a junction below to test routing.`,
          });
          return;
        }

        const matched = setStartFromCoordinates(coords);
        focusMapAt(coords.lat, coords.lng, 14);
        if (matched) {
          setLocationNotice({
            isError: false,
            text: `GPS location matched to nearest Hubballi junction: ${matched.nodeName} (${matched.distanceMeters}m away).`,
          });
        }
      },
      (error) => {
        setIsLocating(false);
        setMapPickMode('route_start');
        let reason = 'Could not read your GPS location.';
        if (error.code === error.PERMISSION_DENIED) {
          reason = 'Location permission was denied.';
        } else if (error.code === error.TIMEOUT) {
          reason = 'GPS lookup timed out.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          reason = 'GPS signal unavailable.';
        }
        setLocationNotice({
          isError: true,
          text: `${reason} Tap the map or choose your Hubballi area from the dropdown instead.`,
        });
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 },
    );
  };

  const handleFindSafeShelter = () => {
    setPreferredShelterId(null);
    routeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleStartReportDanger = () => {
    setMapPickMode('hazard_location');
    reportSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleHazardSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!pickedHazardCoords) {
      setSubmitFeedback({
        ok: false,
        message: 'First tap the map near the flooded or blocked road.',
      });
      return;
    }
    if (!title.trim()) {
      setSubmitFeedback({
        ok: false,
        message: 'Please enter a short description of the danger.',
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
    });

    if (!res.ok) {
      setSubmitFeedback({ ok: false, message: res.error });
      return;
    }

    setTitle('');
    setDescription('');
    setSubmitFeedback({
      ok: true,
      message: `Report "${res.hazard.title}" sent and marked Awaiting Confirmation for ${res.snap.edgeName}. Routes will update once the Emergency Control Room confirms it.`,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Quick Emergency Action Bar (5 Core Public Actions) */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md">
        <h2 className="mb-2.5 text-sm font-bold uppercase tracking-wide text-slate-300">
          Quick Emergency Actions
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={isLocating}
            onClick={handleFindMyLocation}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-cyan-600 px-3 py-2.5 text-sm font-bold text-white shadow hover:bg-cyan-500 disabled:opacity-60"
          >
            {isLocating ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <LocateFixed className="h-4 w-4 shrink-0" />
            )}
            <span>{isLocating ? 'Locating...' : '1. Find My Location'}</span>
          </button>

          <button
            type="button"
            onClick={handleFindSafeShelter}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white shadow hover:bg-emerald-500"
          >
            <Navigation className="h-4 w-4 shrink-0" />
            <span>2. Find a Safe Shelter</span>
          </button>

          <button
            type="button"
            onClick={handleStartReportDanger}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-amber-600 px-3 py-2.5 text-sm font-bold text-white shadow hover:bg-amber-500 sm:col-span-2"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>3. Report Flooding / Road Blockage</span>
          </button>

          <button
            type="button"
            onClick={() => openOfflineDirectory('shelters')}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-100 ring-1 ring-slate-700 hover:bg-slate-700"
          >
            <Building2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>4. View Available Relief Centres</span>
          </button>

          <button
            type="button"
            onClick={() => openOfflineDirectory('contacts')}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-rose-700/90 px-3 py-2 text-xs sm:text-sm font-semibold text-white ring-1 ring-rose-500/50 hover:bg-rose-600"
          >
            <Phone className="h-4 w-4 shrink-0" />
            <span>5. Emergency Contacts</span>
          </button>
        </div>

        {locationNotice && (
          <div
            className={`mt-2.5 rounded-lg px-3 py-2 text-xs sm:text-sm ${
              locationNotice.isError
                ? 'bg-amber-950/60 text-amber-100 ring-1 ring-amber-500/40'
                : 'bg-emerald-950/60 text-emerald-100 ring-1 ring-emerald-500/40'
            }`}
          >
            {locationNotice.text}
          </div>
        )}
      </section>

      {/* 1. Find a Safe Place (Safest Available Route) */}
      <section
        ref={routeSectionRef}
        className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Navigation className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-bold text-white">Find a Safe Place</h2>
          </div>
          <span className="rounded-md bg-cyan-500/15 px-2.5 py-0.5 text-xs font-semibold text-cyan-300">
            Safest Available Route
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <label
              htmlFor="start-node-select"
              className="mb-1 block text-xs sm:text-sm font-semibold text-slate-200"
            >
              Your Current Location
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                id="start-node-select"
                value={state.startNodeId}
                onChange={(e) => setStartNodeId(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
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
                className={`inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold ring-1 transition ${
                  mapPickMode === 'route_start'
                    ? 'bg-cyan-600 text-white ring-cyan-400'
                    : 'bg-slate-800 text-slate-100 ring-slate-700 hover:bg-slate-700'
                }`}
              >
                <LocateFixed className="h-4 w-4" />
                <span>Tap on Map</span>
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="target-shelter-select"
              className="mb-1 block text-xs sm:text-sm font-semibold text-slate-200"
            >
              Choose a Relief Centre
            </label>
            <select
              id="target-shelter-select"
              value={state.preferredShelterId ?? ''}
              onChange={(e) => setPreferredShelterId(e.target.value || null)}
              className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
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

        {/* Recommended Relief Centre & Route */}
        {routeResult.status === 'route_found' ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-emerald-300">
                      Recommended Relief Centre
                    </span>
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      SIMULATED
                    </span>
                  </div>
                  <div className="mt-0.5 text-base font-bold text-white">
                    {routeResult.selectedRoute.shelterName}
                  </div>
                  {recommendedShelter && (
                    <div className="text-xs text-slate-300">{recommendedShelter.address}</div>
                  )}
                </div>
                <span className="rounded-lg bg-emerald-500/25 px-2.5 py-1 text-sm font-extrabold text-emerald-200">
                  {routeResult.selectedRoute.availableBeds} beds free
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:text-sm">
                <div className="rounded-lg bg-slate-950/75 px-3 py-2">
                  <div className="text-xs text-slate-400">Travel Distance</div>
                  <strong className="text-sm sm:text-base text-white">
                    {(routeResult.selectedRoute.totalDistanceMeters / 1000).toFixed(2)} km
                  </strong>
                  <span className="text-xs text-slate-400">
                    {' '}
                    ({routeResult.selectedRoute.totalDistanceMeters}m)
                  </span>
                </div>
                <div className="rounded-lg bg-slate-950/75 px-3 py-2">
                  <div className="text-xs text-slate-400">Route Risk Score</div>
                  <strong className="text-sm sm:text-base text-cyan-300">
                    {routeResult.selectedRoute.totalCost}
                  </strong>
                  <span className="text-xs text-slate-400"> (lower is safer)</span>
                </div>
              </div>

              {recommendedShelter && (
                <div className="mt-2.5 rounded-lg bg-slate-950/65 px-3 py-2 text-xs text-slate-200">
                  <strong>Centre Info:</strong> {recommendedShelter.managerNotes}{' '}
                  <span className="text-amber-300">({recommendedShelter.contactPhone})</span>
                </div>
              )}

              {routeResult.selectedRoute.usesElevatedPenaltyEdges && (
                <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Part of this route passes a Confirmed Danger area with waterlogging — move
                    carefully or avoid deep water.
                  </span>
                </div>
              )}

              {/* Safety Honesty Notice */}
              <div className="mt-2.5 rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-[11px] sm:text-xs text-slate-300">
                <strong>Safety Notice:</strong> Routes are calculated from simulated and
                user-reported data and do not guarantee real-world road safety. Never walk or drive
                through deep or fast-moving floodwater.
              </div>

              {/* Hazard-Aware OpenStreetMap Road Navigation (OpenRouteService) */}
              <div className="mt-3 rounded-lg border border-cyan-500/35 bg-slate-950/90 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-cyan-300">
                    <Route className="h-4 w-4" />
                    <span>
                      {realRouteState.isHazardAware
                        ? 'Hazard-Aware Route (OpenStreetMap)'
                        : 'Live Road Route (OpenStreetMap)'}
                    </span>
                    {realRouteState.status === 'success' && realRouteState.isHazardAware && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        Avoids {realRouteState.avoidanceZones.length} Confirmed Flood Zone(s)
                      </span>
                    )}
                  </div>
                  {(realRouteState.status === 'error' ||
                    realRouteState.status === 'unavailable' ||
                    realRouteState.status === 'no_verified_route') && (
                    <button
                      type="button"
                      onClick={retryRealRoute}
                      className="inline-flex items-center gap-1 rounded bg-cyan-700 px-2 py-1 text-[11px] font-bold text-white hover:bg-cyan-600"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>

                <div className="mt-1.5 text-[11px] text-slate-400">
                  From <strong className="text-slate-200">{startLocationLabel}</strong> &rarr;{' '}
                  <strong className="text-slate-200">{routeResult.selectedRoute.shelterName}</strong>
                </div>

                {realRouteState.rerouteNotice && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-cyan-500/40 bg-cyan-950/60 px-2.5 py-1.5 text-[11px] text-cyan-100">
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
                  <div className="mt-2 flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-950/45 px-2.5 py-2 text-[11px] text-rose-100">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <span>
                      <strong>Route Blocked by Confirmed Hazard:</strong>{' '}
                      {realRouteState.rejectedRoutes.length} direct road option(s) excluded
                      because they pass through Confirmed Flood Zone(s) (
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

                {realRouteState.status === 'loading' && (
                  <div className="mt-2.5 flex items-center gap-2 text-xs text-cyan-200">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Calculating hazard-aware OpenStreetMap road route...</span>
                  </div>
                )}

                {realRouteState.status === 'no_verified_route' && (
                  <div className="mt-2 rounded-md border border-rose-500/50 bg-rose-950/55 px-3 py-2.5 text-xs text-rose-100">
                    <div className="font-bold uppercase tracking-wide text-rose-300">
                      No Verified Route Available
                    </div>
                    <p className="mt-1 text-[11px] text-rose-200">
                      {realRouteState.errorMessage}
                    </p>
                  </div>
                )}

                {(realRouteState.status === 'error' ||
                  realRouteState.status === 'unavailable') && (
                  <div className="mt-2 rounded-md border border-amber-500/35 bg-amber-950/40 px-2.5 py-2 text-xs text-amber-100">
                    <div className="font-semibold">
                      {realRouteState.status === 'unavailable'
                        ? 'Real Road Route Unavailable — Using Offline Graph Fallback'
                        : 'Road Routing Service Error — Using Offline Graph Fallback'}
                    </div>
                    <p className="mt-0.5 text-[11px] text-amber-200">
                      {realRouteState.errorMessage}
                    </p>
                  </div>
                )}

                {realRouteState.status === 'success' &&
                  realRouteState.response &&
                  activeRealRoute && (
                    <div className="mt-2.5 space-y-2.5">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded bg-slate-900 px-2.5 py-1.5">
                          <div className="text-[11px] text-slate-400">Road Distance</div>
                          <strong className="text-sm text-white">
                            {(activeRealRoute.distanceMeters / 1000).toFixed(2)} km
                          </strong>
                          <span className="text-[11px] text-slate-400">
                            {' '}
                            ({activeRealRoute.distanceMeters}m)
                          </span>
                        </div>
                        <div className="rounded bg-slate-900 px-2.5 py-1.5">
                          <div className="flex items-center gap-1 text-[11px] text-slate-400">
                            <Clock className="h-3 w-3 text-cyan-400" />
                            <span>Estimated Time</span>
                          </div>
                          <strong className="text-sm text-cyan-300">
                            {Math.max(1, Math.round(activeRealRoute.durationSeconds / 60))} min
                          </strong>
                        </div>
                      </div>

                      {activeRealRoute.roadNames.length > 0 && (
                        <div className="text-[11px] text-slate-300">
                          <span className="font-semibold text-slate-400">Roads: </span>
                          {activeRealRoute.roadNames.join(' → ')}
                        </div>
                      )}

                      {realRouteState.response.routes.length > 1 && (
                        <div>
                          <div className="mb-1 text-[11px] font-semibold text-slate-300">
                            Alternative Route Choices
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {realRouteState.response.routes.map((alt, idx) => {
                              const isSelected = idx === realRouteState.selectedRouteIndex;
                              return (
                                <button
                                  key={alt.id}
                                  type="button"
                                  onClick={() => selectRealRouteAlternative(idx)}
                                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ring-1 transition ${
                                    isSelected
                                      ? 'bg-cyan-600 text-white ring-cyan-400'
                                      : 'bg-slate-900 text-slate-300 ring-slate-700 hover:bg-slate-800'
                                  }`}
                                >
                                  {idx === 0 && realRouteState.isHazardAware
                                    ? 'Hazard-Aware Route'
                                    : idx === 0
                                      ? 'Primary Route'
                                      : `Alternative Route ${idx}`}{' '}
                                  ({(alt.distanceMeters / 1000).toFixed(1)} km,{' '}
                                  {Math.max(1, Math.round(alt.durationSeconds / 60))}m)
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="mb-1 text-[11px] font-bold text-slate-200">
                          Turn-by-Turn Instructions ({activeRealRoute.instructions.length} steps)
                        </div>
                        <ol className="max-h-48 space-y-1 overflow-y-auto pr-1 text-xs">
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
                      </div>
                    </div>
                  )}
              </div>

              {/* Local Risk Graph Analysis (Offline Dijkstra Backup) */}
              {realRouteState.status !== 'no_verified_route' && (
                <div className="mt-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <Route className="h-3.5 w-3.5 text-emerald-400" />
                    <span>
                      Offline / Fallback Simulated Graph Route (
                      {routeResult.selectedRoute.edgePath.length} segments)
                    </span>
                  </div>
                  <ol className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {routeResult.selectedRoute.steps.map((step, idx) => (
                      <li
                        key={`${step.nodeId}-${idx}`}
                        className="rounded-lg bg-slate-950/80 px-3 py-1.5 text-slate-200"
                      >
                        {idx === 0 ? (
                          <span>
                            <strong className="text-cyan-300">Start at:</strong> {step.nodeName}
                          </span>
                        ) : (
                          <div>
                            <span>
                              Follow <strong className="text-white">{step.edgeName}</strong> (
                              {step.segmentDistanceMeters}m) &rarr;{' '}
                              <span className="text-cyan-200">{step.nodeName}</span>
                            </span>
                            {step.hazardWarning && (
                              <div className="text-xs text-amber-300">
                                Caution: water/danger reported on this road
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>

            {/* Other Available Relief Centres */}
            {routeResult.alternativeRoutes.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs sm:text-sm font-bold text-slate-200">
                  Other Available Relief Centres
                </div>
                <div className="space-y-2">
                  {routeResult.alternativeRoutes.map((alt) => (
                    <button
                      key={alt.shelterId}
                      type="button"
                      onClick={() => setPreferredShelterId(alt.shelterId)}
                      className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-left hover:border-cyan-500/60 hover:bg-slate-800/70"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-100">
                          {alt.shelterName}
                        </div>
                        <div className="text-xs text-slate-400">
                          {(alt.totalDistanceMeters / 1000).toFixed(2)} km &bull; Route Risk Score{' '}
                          {alt.totalCost}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-slate-800 px-2.5 py-1 text-xs font-bold text-emerald-300">
                        {alt.availableBeds} beds
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-rose-500/45 bg-rose-950/45 p-4 text-sm text-rose-100">
            <div className="flex items-center gap-2 font-bold text-rose-300">
              <AlertCircle className="h-5 w-5" />
              <span>No Verified Route Available</span>
            </div>
            <div className="mt-1 text-xs font-semibold text-rose-200">
              No available offline graph route.
            </div>
            <p className="mt-1 text-xs sm:text-sm text-rose-200">{routeResult.reason}</p>
            <button
              type="button"
              onClick={() => openOfflineDirectory('contacts')}
              className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-rose-500"
            >
              <Phone className="h-4 w-4" />
              <span>View Emergency Contacts</span>
            </button>
          </div>
        )}

        {/* Excluded or Unreachable Relief Centres */}
        {(routeResult.unreachableOpenShelters.length > 0 || excludedShelters.length > 0) && (
          <div className="mt-3 space-y-1 rounded-lg border border-slate-800 bg-slate-950/75 p-3 text-xs text-slate-300">
            <div className="font-semibold text-slate-200">Not Recommended Right Now:</div>
            {routeResult.unreachableOpenShelters.map((u) => (
              <div key={u.shelterId} className="text-rose-300">
                <strong>{u.shelterName}</strong> ({u.availableBeds} beds): Roads to this centre
                are blocked.
              </div>
            ))}
            {excludedShelters.map((s) => (
              <div key={s.id} className="text-slate-400">
                <strong>{s.name}</strong>:{' '}
                {s.status === 'closed' ? 'Closed' : 'Full — no beds available'}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Report a Danger */}
      <section
        ref={reportSectionRef}
        className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-bold text-white">Report a Danger</h2>
          </div>
          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
            Awaiting Confirmation
          </span>
        </div>

        <form onSubmit={handleHazardSubmit} className="space-y-3">
          <div>
            <button
              type="button"
              onClick={() =>
                setMapPickMode(mapPickMode === 'hazard_location' ? 'none' : 'hazard_location')
              }
              className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold ring-1 transition ${
                mapPickMode === 'hazard_location'
                  ? 'bg-amber-500 text-slate-950 ring-amber-300'
                  : 'bg-slate-800 text-amber-200 ring-slate-700 hover:bg-slate-700'
              }`}
            >
              <LocateFixed className="h-4 w-4" />
              <span>
                {mapPickMode === 'hazard_location'
                  ? 'Tap Near the Affected Road on Map...'
                  : pickedHazardCoords
                    ? 'Change Road Location on Map'
                    : 'Tap Map to Mark Blocked / Flooded Road'}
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
                    Selected Road: <strong>{pickedHazardSnap.edgeName}</strong> (
                    {pickedHazardSnap.distanceMeters}m from your tap).
                  </span>
                ) : (
                  <span>
                    Too far from a mapped road ({pickedHazardSnap.distanceMeters}m away; must be
                    within {pickedHazardSnap.thresholdMeters}m). Tap closer to a road line.
                  </span>
                )}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="hazard-title" className="mb-1 block text-xs sm:text-sm text-slate-200">
              What happened?
            </label>
            <input
              id="hazard-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Knee-deep water near Gokul Road"
              className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor="hazard-type" className="mb-1 block text-xs sm:text-sm text-slate-200">
                Type of Danger
              </label>
              <select
                id="hazard-type"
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
              <label
                htmlFor="hazard-severity"
                className="mb-1 block text-xs sm:text-sm text-slate-200"
              >
                Danger Level
              </label>
              <select
                id="hazard-severity"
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

          <div>
            <label
              htmlFor="hazard-reporter"
              className="mb-1 block text-xs sm:text-sm text-slate-200"
            >
              Your Name (Optional)
            </label>
            <input
              id="hazard-reporter"
              type="text"
              value={reportedBy}
              onChange={(e) => setReportedBy(e.target.value)}
              placeholder="e.g., Resident — Vidyanagar"
              className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="hazard-desc" className="mb-1 block text-xs sm:text-sm text-slate-200">
              Helpful Details (Optional)
            </label>
            <textarea
              id="hazard-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Water depth, fallen tree, vehicles stuck..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-3 py-2.5 text-sm font-bold text-white hover:bg-amber-500"
          >
            <Send className="h-4 w-4" />
            <span>Send Report for Review</span>
          </button>

          {submitFeedback && (
            <div
              className={`flex items-start gap-2 rounded-lg p-3 text-xs sm:text-sm ${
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
    </div>
  );
}
