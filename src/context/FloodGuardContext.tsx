import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { recommendFloodSafeRoute } from '../engine/dijkstra';
import {
  buildComputedRoadGraph,
  DEFAULT_SNAP_THRESHOLD_METERS,
  findNearestNode,
  snapPointToRoadEdges,
} from '../engine/graphEngine';
import {
  buildOfflineCacheSnapshot,
  loadAppState,
  resetDemoData,
  saveAppState,
} from '../storage/localStore';
import type {
  ComputedRoadGraph,
  Coordinates,
  EdgeSnapResult,
  HazardReport,
  HazardSeverity,
  HazardType,
  MapLayerVisibility,
  MapPickMode,
  OfflineDirectoryCache,
  PersistedAppState,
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
  isBrowserOnline: boolean;
  simulatedOffline: boolean;
  isOfflineEffective: boolean;
  mapPickMode: MapPickMode;
  pickedHazardCoords: Coordinates | null;
  pickedHazardSnap: EdgeSnapResult | null;
  layerVisibility: MapLayerVisibility;
  isOfflineModalOpen: boolean;
  offlineModalSection: 'shelters' | 'contacts';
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
  const [state, setState] = useState<PersistedAppState>(() => loadAppState());
  const [offlineCache, setOfflineCache] = useState<OfflineDirectoryCache>(() =>
    buildOfflineCacheSnapshot(loadAppState()),
  );
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);
  const [mapPickMode, setMapPickMode] = useState<MapPickMode>('none');
  const [pickedHazardCoords, setPickedHazardCoords] = useState<Coordinates | null>(null);
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState<boolean>(false);
  const [offlineModalSection, setOfflineModalSection] = useState<'shelters' | 'contacts'>('shelters');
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

  const setStartNodeId = useCallback(
    (startNodeId: string) => {
      commitState((prev) => ({ ...prev, startNodeId }));
    },
    [commitState],
  );

  const setStartFromCoordinates = useCallback(
    (coords: Coordinates) => {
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
        isSimulated: true,
      };

      commitState((prev) => ({
        ...prev,
        hazards: [newHazard, ...prev.hazards],
      }));
      setPickedHazardCoords(null);
      setMapPickMode('none');

      return { ok: true, hazard: newHazard, snap };
    },
    [commitState, state.roadGraph],
  );

  const reviewHazardReport = useCallback(
    (
      hazardId: string,
      decision: 'verified' | 'rejected',
      reviewNotes?: string,
      confirmedSeverity?: HazardSeverity,
    ) => {
      commitState((prev) => ({
        ...prev,
        hazards: prev.hazards.map((h) =>
          h.id === hazardId
            ? {
                ...h,
                status: decision,
                severity: confirmedSeverity ?? h.severity,
                reviewedAt: new Date().toISOString(),
                reviewNotes:
                  reviewNotes?.trim() ||
                  (decision === 'verified'
                    ? 'Confirmed by Emergency Control Room; evacuation routes updated.'
                    : 'Marked as Not Confirmed; excluded from evacuation routes.'),
              }
            : h,
        ),
      }));
    },
    [commitState],
  );

  const toggleManualEdgeBlock = useCallback(
    (edgeId: string) => {
      commitState((prev) => {
        const exists = prev.manualBlockedEdgeIds.includes(edgeId);
        return {
          ...prev,
          manualBlockedEdgeIds: exists
            ? prev.manualBlockedEdgeIds.filter((id) => id !== edgeId)
            : [...prev.manualBlockedEdgeIds, edgeId],
        };
      });
    },
    [commitState],
  );

  const updateShelter = useCallback(
    (shelterId: string, patch: ShelterUpdatePatch) => {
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

          return {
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
        }),
      }));
    },
    [commitState],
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

  const resetDemo = useCallback(() => {
    const { state: freshState, offlineCache: freshCache } = resetDemoData();
    setState(freshState);
    setOfflineCache(freshCache);
    setPickedHazardCoords(null);
    setMapPickMode('none');
  }, []);

  const value: FloodGuardContextValue = {
    state,
    offlineCache,
    computedGraph,
    routeResult,
    isBrowserOnline,
    simulatedOffline,
    isOfflineEffective: !isBrowserOnline || simulatedOffline,
    mapPickMode,
    pickedHazardCoords,
    pickedHazardSnap,
    layerVisibility,
    isOfflineModalOpen,
    offlineModalSection,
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
