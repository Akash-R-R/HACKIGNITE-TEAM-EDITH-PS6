import type { Coordinates } from './index';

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
}

export interface RoutingResponse {
  provider: 'openrouteservice';
  profile: RoutingProfile;
  origin: Coordinates;
  destination: Coordinates;
  routes: RouteAlternative[];
  attribution: string;
  fetchedAt: string;
}

export interface RealRouteState {
  status: 'idle' | 'loading' | 'success' | 'unavailable' | 'error';
  requestKey: string | null;
  response: RoutingResponse | null;
  selectedRouteIndex: number;
  errorMessage: string | null;
  retryCount: number;
}
