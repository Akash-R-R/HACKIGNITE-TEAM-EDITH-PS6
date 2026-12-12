import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { recommendFloodSafeRoute } from '../engine/dijkstra';
import {
  buildComputedRoadGraph,
  DEFAULT_SNAP_THRESHOLD_METERS,
  findNearestNode,
  haversineDistanceMeters,
  snapPointToRoadEdges,
} from '../engine/graphEngine';
import { MAP_DEFAULT_CENTER } from '../data/syntheticData';
import { buildHazardAvoidanceZones } from '../engine/hazardAvoidance';
import {
  buildOfflineCacheSnapshot,
  loadAppState,
  resetDemoData,
  saveAppState,
} from '../storage/localStore';
import {
  RoutingServiceError,
  fetchRealRoadRoute,
} from '../services/orsRoutingService';
import { getSupabaseClient } from '../lib/supabaseClient';
import {
  fetchPrivateCentreNotes,
  fetchSharedOperationalData,
  insertPublicHazardReport,
  updateHazardReviewInDb,
  updateReliefCentreInDb,
  upsertPrivateCentreNotes,
  upsertRoadClosureInDb,
} from '../services/supabaseDataService';
import { useAuth } from './AuthContext';
import type {
  AdminTab,
  CitizenTab,
  ComputedRoadGraph,
  Coordinates,
  EdgeSnapResult,
  HazardAvoidanceZone,
  HazardReport,
  HazardSeverity,
  HazardType,
  ManagerTab,
  MapLayerVisibility,
  MapPickMode,
  OfflineDirectoryCache,
  PersistedAppState,
  RealRouteState,
  ReliefCentrePrivateNote,
  RouteResult,
  Shelter,
  UserRole,
} from '../types';

export interface SubmitHazardInput {
  title: string;
  type: HazardType;
  severity: HazardSeverity;
  lat: number;
  lng: number;
  description: string;
  reportedBy: string;
  photoDataUrl?: string;
  photoName?: string;
}

export type SubmitHazardResult =
  | { ok: true; hazard: HazardReport; snap: EdgeSnapResult }
  | { ok: false; error: string; snap: EdgeSnapResult };

export type ShelterUpdatePatch = Partial<
  Pick<
    Shelter,
    | 'status'
    | 'occupiedBeds'
    | 'totalBeds'
    | 'foodSupplyUnits'
    | 'foodStatus'
    | 'medicalKits'
    | 'medicalStatus'
    | 'managerNotes'
  >
>;

interface FloodGuardContextValue {
  state: PersistedAppState;
  offlineCache: OfflineDirectoryCache;
  computedGraph: ComputedRoadGraph;
  routeResult: RouteResult;
  realRouteState: RealRouteState;
  avoidanceZones: HazardAvoidanceZone[];
  realOriginCoords: Coordinates | null;
  selectRealRouteAlternative: (index: number) => void;
  retryRealRoute: () => void;
  dismissRerouteNotice: () => void;
  isBrowserOnline: boolean;
  simulatedOffline: boolean;
  isOfflineEffective: boolean;
  mapPickMode: MapPickMode;
  pickedHazardCoords: Coordinates | null;
  pickedHazardSnap: EdgeSnapResult | null;
  layerVisibility: MapLayerVisibility;
  isOfflineModalOpen: boolean;
  offlineModalSection: 'shelters' | 'contacts';
  isLandingPage: boolean;
  citizenTab: CitizenTab;
  adminTab: AdminTab;
  managerTab: ManagerTab;
  isLocatingUser: boolean;
  locationNotice: { isError: boolean; text: string } | null;
  syncStatus: { mode: 'supabase' | 'local_fallback'; note: string | null };
  privateCentreNote: ReliefCentrePrivateNote | null;
  savePrivateCentreNote: (notes: string, headcount: number) => Promise<{ ok: boolean; error?: string }>;
  clearSyncNote: () => void;
  enterWorkspace: (role: UserRole) => void;
  goHome: () => void;
  setCitizenTab: (tab: CitizenTab) => void;
  setAdminTab: (tab: AdminTab) => void;
  setManagerTab: (tab: ManagerTab) => void;
  locateUserGps: () => void;
  clearLocationNotice: () => void;
  mapFocusTarget: { lat: number; lng: number; zoom?: number; nonce: number } | null;
  setIsOfflineModalOpen: (open: boolean) => void;
  openOfflineDirectory: (section?: 'shelters' | 'contacts') => void;
  focusMapAt: (lat: number, lng: number, zoom?: number) => void;
  setSimulatedOffline: (offline: boolean) => void;
  setMapPickMode: (mode: MapPickMode) => void;
  setPickedHazardCoords: (coords: Coordinates | null) => void;
  toggleLayer: (layer: keyof MapLayerVisibility) => void;
  setRole: (role: UserRole) => void;
  setStartNodeId: (nodeId: string) => void;
  setStartFromCoordinates: (coords: Coordinates) => { nodeName: string; distanceMeters: number } | null;
  setPreferredShelterId: (shelterId: string | null) => void;
  setActiveShelterManagerId: (shelterId: string) => void;
  submitHazardReport: (input: SubmitHazardInput) => SubmitHazardResult;
  reviewHazardReport: (
    hazardId: string,
    decision: 'verified' | 'rejected',
    reviewNotes?: string,
    confirmedSeverity?: HazardSeverity,
  ) => void;
  toggleManualEdgeBlock: (edgeId: string) => void;
  updateShelter: (shelterId: string, patch: ShelterUpdatePatch) => void;
  resetDemo: () => void;
}

const FloodGuardContext = createContext<FloodGuardContextValue | null>(null);

export function FloodGuardProvider({ children }: { children: ReactNode }) {
  const { auth, routeView, navigateTo } = useAuth();
  const supabase = getSupabaseClient();

  const [state, setState] = useState<PersistedAppState>(() => loadAppState());
  const [syncStatus, setSyncStatus] = useState<{
    mode: 'supabase' | 'local_fallback';
    note: string | null;
  }>({ mode: 'local_fallback', note: null });
  const [privateCentreNote, setPrivateCentreNote] =
    useState<ReliefCentrePrivateNote | null>(null);
  const [offlineCache, setOfflineCache] = useState<OfflineDirectoryCache>(() =>
    buildOfflineCacheSnapshot(loadAppState()),
  );
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);
  const isOfflineEffective = !isBrowserOnline || simulatedOffline;
  const [mapPickMode, setMapPickMode] = useState<MapPickMode>('none');
  const [realOriginCoords, setRealOriginCoords] = useState<Coordinates | null>(null);
  const [realRouteRetryNonce, setRealRouteRetryNonce] = useState<number>(0);
  const [realRouteState, setRealRouteState] = useState<RealRouteState>({
    status: 'idle',
    requestKey: null,
    response: null,
    rejectedRoutes: [],
    selectedRouteIndex: 0,
    avoidanceZones: [],
    isHazardAware: false,
    errorMessage: null,
    rerouteNotice: null,
    retryCount: 0,
  });
  const lastAvoidanceKeyRef = useRef<string | null>(null);
  const [pickedHazardCoords, setPickedHazardCoords] = useState<Coordinates | null>(null);
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState<boolean>(false);
  const [offlineModalSection, setOfflineModalSection] = useState<'shelters' | 'contacts'>('shelters');
  const [citizenTab, setCitizenTabState] = useState<CitizenTab>('route');
  const [adminTab, setAdminTabState] = useState<AdminTab>('overview');
  const [managerTab, setManagerTabState] = useState<ManagerTab>('overview');
  const [isLocatingUser, setIsLocatingUser] = useState<boolean>(false);
  const [locationNotice, setLocationNotice] = useState<{
    isError: boolean;
    text: string;
  } | null>(null);
  const [mapFocusTarget, setMapFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    nonce: number;
  } | null>(null);
  const [layerVisibility, setLayerVisibility] = useState<MapLayerVisibility>({
    shelters: true,
    safeZones: true,
    roadNetwork: true,
    verifiedHazards: true,
    pendingHazards: true,
    rejectedHazards: false,
  });

  useEffect(() => {
    const handleOnline = () => setIsBrowserOnline(true);
    const handleOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const commitState = useCallback(
    (updater: (prev: PersistedAppState) => PersistedAppState) => {
      setState((prev) => {
        const nextBase = updater(prev);
        const next: PersistedAppState = {
          ...nextBase,
          lastSyncedAt: new Date().toISOString(),
        };
        const cache = saveAppState(next);
        setOfflineCache(cache);
        return next;
      });
    },
    [],
  );

  // Dynamically recompute road weights/blockages whenever hazards or closures change
  const computedGraph = useMemo(
    () =>
      buildComputedRoadGraph(
        state.roadGraph,
        state.hazards,
        state.manualBlockedEdgeIds,
      ),
    [state.roadGraph, state.hazards, state.manualBlockedEdgeIds],
  );

  // Dynamically recompute Dijkstra shortest-path route whenever graph or shelter availability changes
  const routeResult = useMemo(
    () =>
      recommendFloodSafeRoute(
        computedGraph,
        state.shelters,
        state.startNodeId,
        state.preferredShelterId,
      ),
    [computedGraph, state.shelters, state.startNodeId, state.preferredShelterId],
  );

  const pickedHazardSnap = useMemo(() => {
    if (!pickedHazardCoords) return null;
    return snapPointToRoadEdges(
      pickedHazardCoords,
      state.roadGraph,
      DEFAULT_SNAP_THRESHOLD_METERS,
    );
  }, [pickedHazardCoords, state.roadGraph]);

  const setRole = useCallback(
    (role: UserRole) => {
      setMapPickMode('none');
      commitState((prev) => ({ ...prev, role }));
    },
    [commitState],
  );

  const enterWorkspace = useCallback(
    (role: UserRole) => {
      setMapPickMode('none');
      commitState((prev) => ({ ...prev, role }));
      if (role === 'admin') navigateTo('emergency_control');
      else if (role === 'shelter_manager') navigateTo('relief_centre');
      else navigateTo('public');
    },
    [commitState, navigateTo],
  );

  const goHome = useCallback(() => {
    setMapPickMode('none');
    navigateTo('landing');
  }, [navigateTo]);

  const clearSyncNote = useCallback(() => {
    setSyncStatus((prev) => ({ ...prev, note: null }));
  }, []);

  const setCitizenTab = useCallback((tab: CitizenTab) => {
    setCitizenTabState(tab);
    setMapPickMode(tab === 'report' ? 'hazard_location' : 'none');
  }, []);

  const setAdminTab = useCallback((tab: AdminTab) => {
    setAdminTabState(tab);
    setMapPickMode('none');
  }, []);

  const setManagerTab = useCallback((tab: ManagerTab) => {
    setManagerTabState(tab);
    setMapPickMode('none');
  }, []);

  const clearLocationNotice = useCallback(() => {
    setLocationNotice(null);
  }, []);

  const locateUserGps = useCallback(() => {
    setLocationNotice(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMapPickMode('route_start');
      setLocationNotice({
        isError: true,
        text: 'Browser GPS is not available here. Tap the map or select your Hubballi area from the list.',
      });
      return;
    }

    setIsLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocatingUser(false);
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        const distFromHubballi = haversineDistanceMeters(coords, {
          lat: MAP_DEFAULT_CENTER[0],
          lng: MAP_DEFAULT_CENTER[1],
        });

        if (distFromHubballi > 25000) {
          setMapPickMode('route_start');
          setLocationNotice({
            isError: true,
            text: `Your device GPS is ${(distFromHubballi / 1000).toFixed(0)} km outside Hubballi. Tap any spot on the Hubballi map or pick an area below.`,
          });
          return;
        }

        setRealOriginCoords(coords);
        const match = findNearestNode(coords, state.roadGraph.nodes);
        if (match) {
          commitState((prev) => ({ ...prev, startNodeId: match.node.id }));
          setLocationNotice({
            isError: false,
            text: `GPS location matched near ${match.node.name} (${match.distanceMeters}m away).`,
          });
        }
        setMapFocusTarget({ lat: coords.lat, lng: coords.lng, zoom: 14, nonce: Date.now() });
      },
      (error) => {
        setIsLocatingUser(false);
        setMapPickMode('route_start');
        let reason = 'Could not read GPS location.';
        if (error.code === error.PERMISSION_DENIED) {
          reason = 'Location permission was denied.';
        } else if (error.code === error.TIMEOUT) {
          reason = 'GPS lookup timed out.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          reason = 'GPS signal is unavailable.';
        }
        setLocationNotice({
          isError: true,
          text: `${reason} Tap the map or select your Hubballi area from the dropdown.`,
        });
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 },
    );
  }, [commitState, state.roadGraph.nodes]);

  const setStartNodeId = useCallback(
    (startNodeId: string) => {
      setRealOriginCoords(null);
      commitState((prev) => ({ ...prev, startNodeId }));
    },
    [commitState],
  );

  const setStartFromCoordinates = useCallback(
    (coords: Coordinates) => {
      setRealOriginCoords(coords);
      const match = findNearestNode(coords, state.roadGraph.nodes);
      if (!match) return null;
      commitState((prev) => ({ ...prev, startNodeId: match.node.id }));
      return { nodeName: match.node.name, distanceMeters: match.distanceMeters };
    },
    [commitState, state.roadGraph.nodes],
  );

  const setPreferredShelterId = useCallback(
    (preferredShelterId: string | null) => {
      commitState((prev) => ({ ...prev, preferredShelterId }));
    },
    [commitState],
  );

  const setActiveShelterManagerId = useCallback(
    (activeShelterManagerId: string) => {
      commitState((prev) => ({ ...prev, activeShelterManagerId }));
    },
    [commitState],
  );

  const submitHazardReport = useCallback(
    (input: SubmitHazardInput): SubmitHazardResult => {
      const snap = snapPointToRoadEdges(
        { lat: input.lat, lng: input.lng },
        state.roadGraph,
        DEFAULT_SNAP_THRESHOLD_METERS,
      );

      if (!snap.matched || snap.affectedEdgeIds.length === 0) {
        return {
          ok: false,
          error: `That point is ${snap.distanceMeters ?? '?'}m away from the nearest mapped road (limit: ${snap.thresholdMeters}m). Tap closer to a road line on the map.`,
          snap,
        };
      }

      const newHazard: HazardReport = {
        id: `haz-${Date.now().toString(36)}`,
        title: input.title.trim(),
        type: input.type,
        severity: input.severity,
        status: 'pending',
        lat: input.lat,
        lng: input.lng,
        affectedEdgeIds: snap.affectedEdgeIds,
        snapDistanceMeters: snap.distanceMeters ?? 0,
        description: input.description.trim(),
        reportedBy: input.reportedBy.trim() || 'Citizen Reporter',
        reportedAt: new Date().toISOString(),
        ...(input.photoDataUrl ? { photoDataUrl: input.photoDataUrl } : {}),
        ...(input.photoName ? { photoName: input.photoName } : {}),
        isSimulated: true,
      };

      commitState((prev) => ({
        ...prev,
        hazards: [newHazard, ...prev.hazards],
      }));
      setPickedHazardCoords(null);
      setMapPickMode('none');

      if (supabase && !isOfflineEffective) {
        void insertPublicHazardReport(supabase, newHazard).then((res) => {
          if (!res.ok && res.error) {
            setSyncStatus((prev) => ({
              ...prev,
              note: `Saved locally; Supabase sync notice: ${res.error}`,
            }));
          }
        });
      }

      return { ok: true, hazard: newHazard, snap };
    },
    [commitState, isOfflineEffective, state.roadGraph, supabase],
  );

  const reviewHazardReport = useCallback(
    (
      hazardId: string,
      decision: 'verified' | 'rejected',
      reviewNotes?: string,
      confirmedSeverity?: HazardSeverity,
    ) => {
      if (
        auth.status !== 'authenticated' ||
        auth.profile?.role !== 'emergency_control'
      ) {
        setSyncStatus((prev) => ({
          ...prev,
          note: 'Unauthorised: Only Emergency Control staff can confirm or reject hazard reports.',
        }));
        return;
      }

      const finalNotes =
        reviewNotes?.trim() ||
        (decision === 'verified'
          ? 'Confirmed by Emergency Control Room; evacuation routes updated.'
          : 'Marked as Not Confirmed; excluded from evacuation routes.');

      commitState((prev) => ({
        ...prev,
        hazards: prev.hazards.map((h) =>
          h.id === hazardId
            ? {
                ...h,
                status: decision,
                severity: confirmedSeverity ?? h.severity,
                reviewedAt: new Date().toISOString(),
                reviewNotes: finalNotes,
              }
            : h,
        ),
      }));

      if (supabase && !isOfflineEffective) {
        void updateHazardReviewInDb(
          supabase,
          hazardId,
          decision,
          finalNotes,
          confirmedSeverity,
        ).then((res) => {
          if (!res.ok && res.error) {
            setSyncStatus((prev) => ({
              ...prev,
              note: `Supabase update failed: ${res.error}`,
            }));
          }
        });
      }
    },
    [auth.profile?.role, auth.status, commitState, isOfflineEffective, supabase],
  );

  const toggleManualEdgeBlock = useCallback(
    (edgeId: string) => {
      if (
        auth.status !== 'authenticated' ||
        auth.profile?.role !== 'emergency_control'
      ) {
        setSyncStatus((prev) => ({
          ...prev,
          note: 'Unauthorised: Only Emergency Control staff can manage road closures.',
        }));
        return;
      }

      let nextClosed = false;
      commitState((prev) => {
        const exists = prev.manualBlockedEdgeIds.includes(edgeId);
        nextClosed = !exists;
        return {
          ...prev,
          manualBlockedEdgeIds: exists
            ? prev.manualBlockedEdgeIds.filter((id) => id !== edgeId)
            : [...prev.manualBlockedEdgeIds, edgeId],
        };
      });

      if (supabase && !isOfflineEffective) {
        void upsertRoadClosureInDb(
          supabase,
          edgeId,
          nextClosed,
          nextClosed
            ? 'Manual road closure by Emergency Control'
            : 'Road reopened by Emergency Control',
          auth.userId,
        ).then((res) => {
          if (!res.ok && res.error) {
            setSyncStatus((prev) => ({
              ...prev,
              note: `Supabase road closure update failed: ${res.error}`,
            }));
          }
        });
      }
    },
    [
      auth.profile?.role,
      auth.status,
      auth.userId,
      commitState,
      isOfflineEffective,
      supabase,
    ],
  );

  const updateShelter = useCallback(
    (shelterId: string, patch: ShelterUpdatePatch) => {
      if (
        auth.status !== 'authenticated' ||
        auth.profile?.role !== 'relief_staff'
      ) {
        setSyncStatus((prev) => ({
          ...prev,
          note: 'Unauthorised: Only Relief Centre Staff can update relief centre records.',
        }));
        return;
      }

      const assignedCentreId = auth.profile.assignedCentreId;
      if (assignedCentreId && shelterId !== assignedCentreId) {
        setSyncStatus((prev) => ({
          ...prev,
          note: `Unauthorised: You may only update your assigned relief centre (${assignedCentreId}).`,
        }));
        return;
      }

      let updatedShelterSnapshot: Shelter | null = null;

      commitState((prev) => ({
        ...prev,
        shelters: prev.shelters.map((shelter) => {
          if (shelter.id !== shelterId) return shelter;
          const nextTotal = Math.max(
            1,
            patch.totalBeds !== undefined ? patch.totalBeds : shelter.totalBeds,
          );
          const rawOccupied =
            patch.occupiedBeds !== undefined
              ? patch.occupiedBeds
              : shelter.occupiedBeds;
          const nextOccupied = Math.max(0, Math.min(nextTotal, rawOccupied));

          let nextStatus = patch.status ?? shelter.status;
          if (patch.status === undefined) {
            if (nextOccupied >= nextTotal && nextStatus === 'open') {
              nextStatus = 'full';
            } else if (nextOccupied < nextTotal && nextStatus === 'full') {
              nextStatus = 'open';
            }
          }

          const updated: Shelter = {
            ...shelter,
            ...patch,
            totalBeds: nextTotal,
            occupiedBeds: nextOccupied,
            status: nextStatus,
            foodSupplyUnits: Math.max(
              0,
              patch.foodSupplyUnits ?? shelter.foodSupplyUnits,
            ),
            medicalKits: Math.max(0, patch.medicalKits ?? shelter.medicalKits),
            updatedAt: new Date().toISOString(),
          };
          updatedShelterSnapshot = updated;
          return updated;
        }),
      }));

      if (supabase && !isOfflineEffective && updatedShelterSnapshot) {
        void updateReliefCentreInDb(supabase, updatedShelterSnapshot).then((res) => {
          if (!res.ok && res.error) {
            setSyncStatus((prev) => ({
              ...prev,
              note: `Supabase relief centre update failed: ${res.error}`,
            }));
          }
        });
      }
    },
    [
      auth.profile?.assignedCentreId,
      auth.profile?.role,
      auth.status,
      commitState,
      isOfflineEffective,
      supabase,
    ],
  );

  const toggleLayer = useCallback((layer: keyof MapLayerVisibility) => {
    setLayerVisibility((prev) => ({ ...prev, [layer]: !prev[layer] }));
  }, []);

  const openOfflineDirectory = useCallback((section: 'shelters' | 'contacts' = 'shelters') => {
    setOfflineModalSection(section);
    setIsOfflineModalOpen(true);
  }, []);

  const focusMapAt = useCallback((lat: number, lng: number, zoom = 15) => {
    setMapFocusTarget({ lat, lng, zoom, nonce: Date.now() });
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const selectRealRouteAlternative = useCallback((index: number) => {
    setRealRouteState((prev) => {
      if (!prev.response || index < 0 || index >= prev.response.routes.length) {
        return prev;
      }
      return { ...prev, selectedRouteIndex: index };
    });
  }, []);

  const retryRealRoute = useCallback(() => {
    setRealRouteRetryNonce((n) => n + 1);
  }, []);

  const dismissRerouteNotice = useCallback(() => {
    setRealRouteState((prev) => ({ ...prev, rerouteNotice: null }));
  }, []);

  // Stage 2: Build GeoJSON avoidance zones from confirmed hazards & manual closures ONLY
  const avoidanceBuild = useMemo(
    () =>
      buildHazardAvoidanceZones(
        state.hazards,
        state.manualBlockedEdgeIds,
        state.roadGraph,
      ),
    [state.hazards, state.manualBlockedEdgeIds, state.roadGraph],
  );

  // Sync shared operational tables from Supabase when online (preserves LocalStorage offline fallback)
  useEffect(() => {
    if (!supabase || isOfflineEffective) return;
    let active = true;

    void fetchSharedOperationalData(supabase).then((res) => {
      if (!active) return;
      if (!res.available) {
        setSyncStatus({ mode: 'local_fallback', note: null });
        return;
      }
      setSyncStatus({ mode: 'supabase', note: null });
      commitState((prev) => ({
        ...prev,
        ...(res.hazards && res.hazards.length > 0 ? { hazards: res.hazards } : {}),
        ...(res.shelters && res.shelters.length > 0 ? { shelters: res.shelters } : {}),
        ...(res.manualBlockedEdgeIds ? { manualBlockedEdgeIds: res.manualBlockedEdgeIds } : {}),
      }));
    });

    return () => {
      active = false;
    };
  }, [auth.status, commitState, isOfflineEffective, supabase]);

  // Lock Relief Staff to their assigned centre & load private shift notes (RLS-protected)
  useEffect(() => {
    if (
      auth.status !== 'authenticated' ||
      auth.profile?.role !== 'relief_staff' ||
      !auth.profile.assignedCentreId
    ) {
      setPrivateCentreNote(null);
      return;
    }

    const assignedId = auth.profile.assignedCentreId;
    commitState((prev) =>
      prev.activeShelterManagerId === assignedId
        ? prev
        : { ...prev, activeShelterManagerId: assignedId },
    );

    if (!supabase || isOfflineEffective) return;
    let active = true;
    void fetchPrivateCentreNotes(supabase, assignedId).then(({ note }) => {
      if (active) setPrivateCentreNote(note);
    });
    return () => {
      active = false;
    };
  }, [
    auth.profile?.assignedCentreId,
    auth.profile?.role,
    auth.status,
    commitState,
    isOfflineEffective,
    supabase,
  ]);

  const savePrivateCentreNote = useCallback(
    async (notes: string, headcount: number): Promise<{ ok: boolean; error?: string }> => {
      if (
        auth.status !== 'authenticated' ||
        auth.profile?.role !== 'relief_staff' ||
        !auth.profile.assignedCentreId
      ) {
        return {
          ok: false,
          error: 'Unauthorised: Only assigned Relief Centre Staff can update private shift notes.',
        };
      }

      const centreId = auth.profile.assignedCentreId;
      const nextNote: ReliefCentrePrivateNote = {
        centreId,
        internalShiftNotes: notes,
        staffHeadcount: Math.max(0, headcount),
        updatedAt: new Date().toISOString(),
      };
      setPrivateCentreNote(nextNote);

      if (!supabase || isOfflineEffective) {
        return { ok: true };
      }

      return upsertPrivateCentreNotes(
        supabase,
        centreId,
        notes,
        headcount,
        auth.userId,
      );
    },
    [
      auth.profile?.assignedCentreId,
      auth.profile?.role,
      auth.status,
      auth.userId,
      isOfflineEffective,
      supabase,
    ],
  );

  useEffect(() => {
    const startNode = computedGraph.nodeMap[state.startNodeId];
    const origin: Coordinates | null =
      realOriginCoords ??
      (startNode ? { lat: startNode.lat, lng: startNode.lng } : null);

    const eligibleShelters = state.shelters.filter(
      (s) => s.status === 'open' && s.totalBeds - s.occupiedBeds > 0,
    );

    let targetShelter: Shelter | undefined;
    if (routeResult.status === 'route_found') {
      targetShelter = eligibleShelters.find(
        (s) => s.id === routeResult.selectedRoute.shelterId,
      );
    }
    if (!targetShelter && state.preferredShelterId) {
      targetShelter = eligibleShelters.find(
        (s) => s.id === state.preferredShelterId,
      );
    }
    if (!targetShelter) {
      targetShelter = eligibleShelters[0];
    }

    const hazardUpdateTriggered =
      lastAvoidanceKeyRef.current !== null &&
      lastAvoidanceKeyRef.current !== avoidanceBuild.avoidanceKey;
    lastAvoidanceKeyRef.current = avoidanceBuild.avoidanceKey;

    if (!origin || !targetShelter) {
      setRealRouteState({
        status: 'unavailable',
        requestKey: null,
        response: null,
        rejectedRoutes: [],
        selectedRouteIndex: 0,
        avoidanceZones: avoidanceBuild.zones,
        isHazardAware: false,
        errorMessage: !targetShelter
          ? 'No open relief centres currently have available beds.'
          : 'Select a valid starting location on the map.',
        rerouteNotice: hazardUpdateTriggered
          ? 'Road hazard status changed and routes were refreshed.'
          : null,
        retryCount: realRouteRetryNonce,
      });
      return;
    }

    if (isOfflineEffective) {
      setRealRouteState((prev) => ({
        ...prev,
        status: 'unavailable',
        response: null,
        rejectedRoutes: [],
        selectedRouteIndex: 0,
        avoidanceZones: avoidanceBuild.zones,
        isHazardAware: false,
        errorMessage:
          'Offline mode active — OpenRouteService road routing requires internet. Using local risk graph.',
        rerouteNotice: hazardUpdateTriggered
          ? 'Confirmed hazard status updated in offline local risk graph.'
          : prev.rerouteNotice,
      }));
      return;
    }

    const destination: Coordinates = {
      lat: targetShelter.lat,
      lng: targetShelter.lng,
    };

    const requestKey = [
      origin.lat.toFixed(5),
      origin.lng.toFixed(5),
      targetShelter.id,
      destination.lat.toFixed(5),
      destination.lng.toFixed(5),
      avoidanceBuild.avoidanceKey,
      realRouteRetryNonce,
    ].join(':');

    const controller = new AbortController();

    setRealRouteState((prev) => ({
      ...prev,
      status: 'loading',
      requestKey,
      avoidanceZones: avoidanceBuild.zones,
      errorMessage: null,
      rerouteNotice: hazardUpdateTriggered
        ? 'Route recalculated automatically after a confirmed danger or road closure update.'
        : prev.rerouteNotice,
      retryCount: realRouteRetryNonce,
    }));

    // Debounce 250ms to coalesce rapid Control Room hazard/closure toggles
    const timer = window.setTimeout(() => {
      fetchRealRoadRoute(
        {
          origin,
          destination,
          profile: 'driving-car',
          requestAlternatives: true,
          avoidPolygons: avoidanceBuild.avoidPolygons,
          avoidanceZones: avoidanceBuild.zones,
        },
        { signal: controller.signal },
      )
        .then((response) => {
          if (controller.signal.aborted) return;

          const rejected = response.rejectedRoutes ?? [];
          if (response.routes.length === 0) {
            setRealRouteState((prev) => ({
              status: 'no_verified_route',
              requestKey,
              response,
              rejectedRoutes: rejected,
              selectedRouteIndex: 0,
              avoidanceZones: avoidanceBuild.zones,
              isHazardAware: false,
              errorMessage:
                'All returned road routes intersect Confirmed Flood Zones. No Verified Route Available.',
              rerouteNotice: prev.rerouteNotice,
              retryCount: realRouteRetryNonce,
            }));
            return;
          }

          setRealRouteState((prev) => ({
            status: 'success',
            requestKey,
            response,
            rejectedRoutes: rejected,
            selectedRouteIndex: 0,
            avoidanceZones: avoidanceBuild.zones,
            isHazardAware: avoidanceBuild.zones.length > 0,
            errorMessage: null,
            rerouteNotice: prev.rerouteNotice,
            retryCount: realRouteRetryNonce,
          }));
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (err instanceof Error && err.name === 'AbortError') return;

          const isNoRoute =
            err instanceof RoutingServiceError && err.code === 'NO_ROUTE';
          const hasActiveAvoidance = avoidanceBuild.zones.length > 0;
          const message =
            err instanceof Error
              ? err.message
              : 'Unable to calculate real road route.';

          setRealRouteState((prev) => ({
            status:
              isNoRoute && hasActiveAvoidance
                ? 'no_verified_route'
                : isNoRoute
                  ? 'unavailable'
                  : 'error',
            requestKey,
            response: null,
            rejectedRoutes: [],
            selectedRouteIndex: 0,
            avoidanceZones: avoidanceBuild.zones,
            isHazardAware: false,
            errorMessage:
              isNoRoute && hasActiveAvoidance
                ? 'No Verified Route Available — OpenRouteService could not find a route avoiding confirmed dangerous roads.'
                : message,
            rerouteNotice: prev.rerouteNotice,
            retryCount: realRouteRetryNonce,
          }));
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    avoidanceBuild.avoidPolygons,
    avoidanceBuild.avoidanceKey,
    avoidanceBuild.zones,
    computedGraph.nodeMap,
    isOfflineEffective,
    realOriginCoords,
    realRouteRetryNonce,
    routeResult,
    state.preferredShelterId,
    state.shelters,
    state.startNodeId,
  ]);

  const resetDemo = useCallback(() => {
    const { state: freshState, offlineCache: freshCache } = resetDemoData();
    setState(freshState);
    setOfflineCache(freshCache);
    setPickedHazardCoords(null);
    setRealOriginCoords(null);
    setMapPickMode('none');
  }, []);

  // Effective UI role is always derived from verified route + auth profile (never LocalStorage role)
  const effectiveRole: UserRole =
    routeView === 'emergency_control' && auth.profile?.role === 'emergency_control'
      ? 'admin'
      : routeView === 'relief_centre' && auth.profile?.role === 'relief_staff'
        ? 'shelter_manager'
        : 'citizen';

  const effectiveState: PersistedAppState = useMemo(
    () => ({ ...state, role: effectiveRole }),
    [effectiveRole, state],
  );

  const value: FloodGuardContextValue = {
    state: effectiveState,
    offlineCache,
    computedGraph,
    routeResult,
    realRouteState,
    avoidanceZones: avoidanceBuild.zones,
    realOriginCoords,
    selectRealRouteAlternative,
    retryRealRoute,
    dismissRerouteNotice,
    isBrowserOnline,
    simulatedOffline,
    isOfflineEffective,
    mapPickMode,
    pickedHazardCoords,
    pickedHazardSnap,
    layerVisibility,
    isOfflineModalOpen,
    offlineModalSection,
    isLandingPage: routeView === 'landing',
    citizenTab,
    adminTab,
    managerTab,
    isLocatingUser,
    locationNotice,
    syncStatus,
    privateCentreNote,
    savePrivateCentreNote,
    clearSyncNote,
    enterWorkspace,
    goHome,
    setCitizenTab,
    setAdminTab,
    setManagerTab,
    locateUserGps,
    clearLocationNotice,
    mapFocusTarget,
    setIsOfflineModalOpen,
    openOfflineDirectory,
    focusMapAt,
    setSimulatedOffline,
    setMapPickMode,
    setPickedHazardCoords,
    toggleLayer,
    setRole,
    setStartNodeId,
    setStartFromCoordinates,
    setPreferredShelterId,
    setActiveShelterManagerId,
    submitHazardReport,
    reviewHazardReport,
    toggleManualEdgeBlock,
    updateShelter,
    resetDemo,
  };

  return (
    <FloodGuardContext.Provider value={value}>
      {children}
    </FloodGuardContext.Provider>
  );
}

export function useFloodGuard(): FloodGuardContextValue {
  const ctx = useContext(FloodGuardContext);
  if (!ctx) {
    throw new Error('useFloodGuard must be used within FloodGuardProvider');
  }
  return ctx;
}
