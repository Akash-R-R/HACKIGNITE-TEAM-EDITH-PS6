export type * from './routing';
export type * from './auth';

export type UserRole = 'citizen' | 'admin' | 'shelter_manager';

export type CitizenTab = 'route' | 'report' | 'shelters';
export type AdminTab = 'overview' | 'reports' | 'map' | 'roads';
export type ManagerTab = 'overview' | 'occupancy' | 'food' | 'medical' | 'availability';

export interface Coordinates {
  lat: number;
  lng: number;
}

export type HazardSeverity = 'low' | 'medium' | 'high' | 'critical';

export type HazardStatus = 'pending' | 'verified' | 'rejected';

export type HazardType =
  | 'flash_flood'
  | 'road_washout'
  | 'bridge_submerged'
  | 'downed_powerline'
  | 'landslide';

export interface RoadNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  elevationMeters: number;
  kind: 'intersection' | 'shelter_access' | 'safe_zone_access';
  isSimulated: true;
}

export interface RoadEdge {
  id: string;
  name: string;
  from: string;
  to: string;
  distanceMeters: number;
  baseWeight: number;
  isLowLying: boolean;
  isSimulated: true;
}

export interface RoadGraph {
  nodes: RoadNode[];
  edges: RoadEdge[];
}

export interface EdgeSnapResult {
  matched: boolean;
  edgeId: string | null;
  edgeName: string | null;
  distanceMeters: number | null;
  affectedEdgeIds: string[];
  thresholdMeters: number;
}

export interface HazardReport {
  id: string;
  title: string;
  type: HazardType;
  severity: HazardSeverity;
  status: HazardStatus;
  lat: number;
  lng: number;
  affectedEdgeIds: string[];
  snapDistanceMeters: number;
  description: string;
  reportedBy: string;
  reportedAt: string;
  reviewedAt?: string;
  reviewNotes?: string;
  photoDataUrl?: string;
  photoName?: string;
  isSimulated: boolean;
}

export interface ComputedRoadEdge extends RoadEdge {
  effectiveWeight: number;
  isBlocked: boolean;
  blockReason: string | null;
  highestVerifiedSeverity: HazardSeverity | null;
  activeVerifiedHazardIds: string[];
  manualClosure: boolean;
}

export interface ComputedRoadGraph {
  nodes: RoadNode[];
  edges: ComputedRoadEdge[];
  nodeMap: Record<string, RoadNode>;
  edgeMap: Record<string, ComputedRoadEdge>;
}

export type ShelterStatus = 'open' | 'full' | 'closed';

export type SupplyLevel = 'adequate' | 'low' | 'critical';

export interface Shelter {
  id: string;
  name: string;
  nodeId: string;
  lat: number;
  lng: number;
  address: string;
  status: ShelterStatus;
  totalBeds: number;
  occupiedBeds: number;
  foodSupplyUnits: number;
  foodStatus: SupplyLevel;
  medicalKits: number;
  medicalStatus: SupplyLevel;
  contactPhone: string;
  managerNotes: string;
  updatedAt: string;
  isSimulated: true;
}

export interface SafeZone {
  id: string;
  name: string;
  nodeId: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  elevationMeters: number;
  capacityPeople: number;
  description: string;
  isSimulated: true;
}

export interface EmergencyContact {
  id: string;
  agency: string;
  role: string;
  phone: string;
  radioChannel: string;
  available24x7: boolean;
  isSimulated: true;
}

export interface RouteStep {
  nodeId: string;
  nodeName: string;
  edgeId?: string;
  edgeName?: string;
  segmentDistanceMeters?: number;
  segmentCost?: number;
  hazardWarning?: string;
}

export interface RouteOption {
  shelterId: string;
  shelterName: string;
  availableBeds: number;
  nodePath: string[];
  edgePath: string[];
  steps: RouteStep[];
  totalDistanceMeters: number;
  totalCost: number;
  usesElevatedPenaltyEdges: boolean;
}

export interface UnreachableShelterInfo {
  shelterId: string;
  shelterName: string;
  availableBeds: number;
  reason: string;
}

export type RouteResult =
  | {
    status: 'route_found';
    startNodeId: string;
    startNodeName: string;
    selectedRoute: RouteOption;
    alternativeRoutes: RouteOption[];
    unreachableOpenShelters: UnreachableShelterInfo[];
    excludedSheltersCount: number;
    computedAt: string;
  }
  | {
    status: 'no_safe_route';
    startNodeId: string;
    startNodeName: string;
    reason: string;
    unreachableOpenShelters: UnreachableShelterInfo[];
    excludedSheltersCount: number;
    computedAt: string;
  };

export type MapPickMode = 'none' | 'route_start' | 'hazard_location';

export interface MapLayerVisibility {
  shelters: boolean;
  safeZones: boolean;
  roadNetwork: boolean;
  verifiedHazards: boolean;
  pendingHazards: boolean;
  rejectedHazards: boolean;
}

export interface PersistedAppState {
  version: number;
  role: UserRole;
  activeShelterManagerId: string;
  startNodeId: string;
  preferredShelterId: string | null;
  hazards: HazardReport[];
  shelters: Shelter[];
  manualBlockedEdgeIds: string[];
  roadGraph: RoadGraph;
  safeZones: SafeZone[];
  emergencyContacts: EmergencyContact[];
  lastSyncedAt: string;
}

export interface OfflineDirectoryCache {
  version: number;
  cachedAt: string;
  isSimulated: true;
  shelters: Shelter[];
  emergencyContacts: EmergencyContact[];
  roadGraph: RoadGraph;
  hazards: HazardReport[];
  safeZones: SafeZone[];
  manualBlockedEdgeIds: string[];
}
