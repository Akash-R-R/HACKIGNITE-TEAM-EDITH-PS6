import type { Coordinates, HazardSeverity } from './index';

export type RoutingProfile =
  | 'driving-car'
  | 'driving-hgv'
  | 'foot-walking'
  | 'cycling-regular';

/** GeoJSON coordinate order: [longitude, latitude] */
export type GeoJsonPosition = [number, number];

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: GeoJsonPosition[][];
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: GeoJsonPosition[][][];
}

export type AvoidanceGeometry = GeoJsonPolygon | GeoJsonMultiPolygon;

export interface HazardAvoidanceZone {
  id: string;
  sourceType: 'hazard' | 'manual_closure';
  sourceId: string;
  label: string;
  severity: HazardSeverity;
  center: Coordinates;
  radiusMeters: number;
  polygon: GeoJsonPolygon;
  affectedEdgeIds: string[];
}

export interface HazardAvoidanceBuildResult {
  zones: HazardAvoidanceZone[];
  avoidPolygons: AvoidanceGeometry | null;
  avoidanceKey: string;
}

export interface RoutingRequest {
  profile: RoutingProfile;
  coordinates: GeoJsonPosition[];
  instructions: boolean;
  geometry: boolean;
  alternative_routes?: {
    target_count: number;
    share_factor?: number;
    weight_factor?: number;
  };
  options?: {
    avoid_polygons?: AvoidanceGeometry;
    avoid_features?: string[];
  };
}

export interface RouteGeometry {
  type: 'LineString';
  coordinates: GeoJsonPosition[];
}

export interface RouteInstruction {
  distance: number;
  duration: number;
  type: number;
  instruction: string;
  name: string;
  way_points: [number, number];
}

export interface OrsSegment {
  distance: number;
  duration: number;
  steps: RouteInstruction[];
}

export interface OrsSummary {
  distance: number;
  duration: number;
  ascent?: number;
  descent?: number;
}

export interface OrsFeature {
  type: 'Feature';
  bbox?: number[];
  geometry: RouteGeometry;
  properties: {
    segments: OrsSegment[];
    summary: OrsSummary;
    way_points: number[];
  };
}

export interface OrsGeoJsonResponse {
  type: 'FeatureCollection';
  bbox?: number[];
  features: OrsFeature[];
  metadata?: {
    attribution?: string;
    service?: string;
    timestamp?: number;
    query?: unknown;
    engine?: {
      version?: string;
      build_date?: string;
    };
  };
}

export interface RouteValidationResult {
  isValid: boolean;
  intersectedZoneIds: string[];
  intersectedZoneLabels: string[];
  minDistanceMeters: number | null;
}

export interface RouteAlternative {
  id: string;
  index: number;
  label: string;
  geometry: RouteGeometry;
  /** Leaflet [lat, lng] coordinates converted from GeoJSON [lng, lat] */
  latLngs: Array<[number, number]>;
  distanceMeters: number;
  durationSeconds: number;
  instructions: RouteInstruction[];
  roadNames: string[];
  bbox?: number[];
  validation?: RouteValidationResult;
}

export interface RoutingResponse {
  provider: 'openrouteservice';
  profile: RoutingProfile;
  origin: Coordinates;
  destination: Coordinates;
  routes: RouteAlternative[];
  rejectedRoutes?: RouteAlternative[];
  avoidanceApplied: boolean;
  attribution: string;
  fetchedAt: string;
}

export interface RealRouteState {
  status:
    | 'idle'
    | 'loading'
    | 'success'
    | 'no_verified_route'
    | 'unavailable'
    | 'error';
  requestKey: string | null;
  response: RoutingResponse | null;
  rejectedRoutes: RouteAlternative[];
  selectedRouteIndex: number;
  avoidanceZones: HazardAvoidanceZone[];
  isHazardAware: boolean;
  errorMessage: string | null;
  rerouteNotice: string | null;
  retryCount: number;
}
