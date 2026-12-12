import type {
  AvoidanceGeometry,
  Coordinates,
  GeoJsonPosition,
  HazardAvoidanceZone,
  OrsFeature,
  OrsGeoJsonResponse,
  RouteAlternative,
  RouteInstruction,
  RoutingProfile,
  RoutingRequest,
  RoutingResponse,
} from '../types';
import {
  DEFAULT_ROUTE_TOLERANCE_METERS,
  partitionValidatedRoutes,
} from '../engine/routeValidator';

export type RoutingErrorCode =
  | 'VALIDATION_ERROR'
  | 'CONFIG_MISSING'
  | 'NO_ROUTE'
  | 'INVALID_RESPONSE'
  | 'API_ERROR'
  | 'NETWORK_ERROR';

export class RoutingServiceError extends Error {
  readonly code: RoutingErrorCode;
  readonly statusCode?: number;

  constructor(code: RoutingErrorCode, message: string, statusCode?: number) {
    super(message);
    this.name = 'RoutingServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface BuildRoutingRequestParams {
  origin: Coordinates;
  destination: Coordinates;
  profile?: RoutingProfile;
  requestAlternatives?: boolean;
  avoidPolygons?: AvoidanceGeometry | null;
  avoidanceZones?: HazardAvoidanceZone[];
  validationToleranceMeters?: number;
}

export interface FetchRealRoadRouteOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  endpoint?: string;
}

function isValidLatLng(coords: Coordinates): boolean {
  return (
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng) &&
    coords.lat >= -90 &&
    coords.lat <= 90 &&
    coords.lng >= -180 &&
    coords.lng <= 180
  );
}

function isValidGeoJsonPosition(pos: unknown): pos is GeoJsonPosition {
  return (
    Array.isArray(pos) &&
    pos.length >= 2 &&
    typeof pos[0] === 'number' &&
    typeof pos[1] === 'number' &&
    Number.isFinite(pos[0]) &&
    Number.isFinite(pos[1]) &&
    pos[0] >= -180 &&
    pos[0] <= 180 &&
    pos[1] >= -90 &&
    pos[1] <= 90
  );
}

function deriveAvoidPolygonsFromZones(
  zones?: HazardAvoidanceZone[],
): AvoidanceGeometry | null {
  if (!zones || zones.length === 0) return null;
  if (zones.length === 1) return zones[0].polygon;
  return {
    type: 'MultiPolygon',
    coordinates: zones.map((z) => z.polygon.coordinates),
  };
}

export function buildOrsRoutingRequest(
  params: BuildRoutingRequestParams,
): RoutingRequest {
  if (!isValidLatLng(params.origin) || !isValidLatLng(params.destination)) {
    throw new RoutingServiceError(
      'VALIDATION_ERROR',
      'Origin and destination must have valid latitude and longitude values.',
    );
  }

  const profile: RoutingProfile = params.profile ?? 'driving-car';
  const request: RoutingRequest = {
    profile,
    coordinates: [
      [params.origin.lng, params.origin.lat],
      [params.destination.lng, params.destination.lat],
    ],
    instructions: true,
    geometry: true,
  };

  if (params.requestAlternatives !== false) {
    request.alternative_routes = {
      target_count: 2,
      share_factor: 0.6,
      weight_factor: 1.4,
    };
  }

  const avoidPolygons =
    params.avoidPolygons ?? deriveAvoidPolygonsFromZones(params.avoidanceZones);

  if (avoidPolygons) {
    request.options = {
      avoid_polygons: avoidPolygons,
    };
  }

  return request;
}

function parseStep(rawStep: unknown): RouteInstruction {
  if (!rawStep || typeof rawStep !== 'object') {
    throw new RoutingServiceError(
      'INVALID_RESPONSE',
      'Route instruction step is malformed.',
    );
  }
  const s = rawStep as Record<string, unknown>;
  if (
    typeof s.distance !== 'number' ||
    typeof s.duration !== 'number' ||
    typeof s.instruction !== 'string'
  ) {
    throw new RoutingServiceError(
      'INVALID_RESPONSE',
      'Route instruction is missing distance, duration, or instruction text.',
    );
  }

  const wayPoints =
    Array.isArray(s.way_points) &&
    s.way_points.length === 2 &&
    typeof s.way_points[0] === 'number' &&
    typeof s.way_points[1] === 'number'
      ? ([s.way_points[0], s.way_points[1]] as [number, number])
      : ([0, 0] as [number, number]);

  return {
    distance: s.distance,
    duration: s.duration,
    type: typeof s.type === 'number' ? s.type : 0,
    instruction: s.instruction,
    name: typeof s.name === 'string' && s.name.trim() ? s.name : '-',
    way_points: wayPoints,
  };
}

function parseFeatureToAlternative(
  rawFeature: unknown,
  index: number,
  avoidanceApplied: boolean,
): RouteAlternative {
  if (!rawFeature || typeof rawFeature !== 'object') {
    throw new RoutingServiceError('INVALID_RESPONSE', 'Route feature is not an object.');
  }
  const feature = rawFeature as Partial<OrsFeature>;

  if (
    feature.type !== 'Feature' ||
    !feature.geometry ||
    feature.geometry.type !== 'LineString' ||
    !Array.isArray(feature.geometry.coordinates) ||
    feature.geometry.coordinates.length < 2
  ) {
    throw new RoutingServiceError(
      'INVALID_RESPONSE',
      'Route feature does not contain a valid LineString geometry.',
    );
  }

  const coordinates: GeoJsonPosition[] = [];
  const latLngs: Array<[number, number]> = [];
  for (const pt of feature.geometry.coordinates) {
    if (!isValidGeoJsonPosition(pt)) {
      throw new RoutingServiceError(
        'INVALID_RESPONSE',
        'Route geometry contains invalid coordinates.',
      );
    }
    coordinates.push([pt[0], pt[1]]);
    latLngs.push([pt[1], pt[0]]);
  }

  const summary = feature.properties?.summary;
  if (
    !summary ||
    typeof summary.distance !== 'number' ||
    !Number.isFinite(summary.distance) ||
    typeof summary.duration !== 'number' ||
    !Number.isFinite(summary.duration)
  ) {
    throw new RoutingServiceError(
      'INVALID_RESPONSE',
      'Route properties.summary is missing valid distance or duration.',
    );
  }

  const rawSegments = Array.isArray(feature.properties?.segments)
    ? feature.properties.segments
    : [];

  const instructions: RouteInstruction[] = [];
  const roadNameSet = new Set<string>();

  for (const seg of rawSegments) {
    if (!seg || !Array.isArray(seg.steps)) continue;
    for (const rawStep of seg.steps) {
      const step = parseStep(rawStep);
      instructions.push(step);
      if (step.name && step.name !== '-') {
        roadNameSet.add(step.name);
      }
    }
  }

  return {
    id: `ors-route-${index}`,
    index,
    label:
      index === 0
        ? avoidanceApplied
          ? 'Hazard-Aware Route'
          : 'Primary Road Route'
        : `Alternative Route ${index}`,
    geometry: {
      type: 'LineString',
      coordinates,
    },
    latLngs,
    distanceMeters: Math.round(summary.distance),
    durationSeconds: Math.round(summary.duration),
    instructions,
    roadNames: Array.from(roadNameSet),
    bbox: Array.isArray(feature.bbox) ? feature.bbox : undefined,
  };
}

export function parseOrsGeoJsonResponse(
  raw: unknown,
  meta: {
    origin: Coordinates;
    destination: Coordinates;
    profile: RoutingProfile;
    avoidanceZones?: HazardAvoidanceZone[];
    validationToleranceMeters?: number;
  },
): RoutingResponse {
  if (!raw || typeof raw !== 'object') {
    throw new RoutingServiceError(
      'INVALID_RESPONSE',
      'Routing response is empty or not a JSON object.',
    );
  }

  const obj = raw as Partial<OrsGeoJsonResponse> & {
    error?: { code?: number; message?: string } | string;
  };

  if (obj.error) {
    const errMsg =
      typeof obj.error === 'string'
        ? obj.error
        : obj.error.message || 'OpenRouteService returned an error.';
    const errCode = typeof obj.error === 'object' ? obj.error.code : undefined;
    if (errCode === 2009 || errCode === 2010 || /no route|could not find/i.test(errMsg)) {
      throw new RoutingServiceError('NO_ROUTE', errMsg);
    }
    throw new RoutingServiceError('API_ERROR', errMsg);
  }

  if (obj.type !== 'FeatureCollection' || !Array.isArray(obj.features)) {
    throw new RoutingServiceError(
      'INVALID_RESPONSE',
      'Routing response is not a valid GeoJSON FeatureCollection.',
    );
  }

  if (obj.features.length === 0) {
    throw new RoutingServiceError(
      'NO_ROUTE',
      'No road route could be found between the selected locations.',
    );
  }

  const zones = meta.avoidanceZones ?? [];
  const avoidanceApplied = zones.length > 0;

  const parsedRoutes = obj.features.map((f, idx) =>
    parseFeatureToAlternative(f, idx, avoidanceApplied),
  );

  const { validRoutes, rejectedRoutes } = partitionValidatedRoutes(
    parsedRoutes,
    zones,
    meta.validationToleranceMeters ?? DEFAULT_ROUTE_TOLERANCE_METERS,
  );

  // Re-label valid routes cleanly so primary valid route is #0 and alternatives are 1..N
  const labeledValidRoutes = validRoutes.map((r, idx) => ({
    ...r,
    index: idx,
    label:
      idx === 0
        ? avoidanceApplied
          ? 'Hazard-Aware Route'
          : 'Primary Road Route'
        : `Alternative Route ${idx}`,
  }));

  return {
    provider: 'openrouteservice',
    profile: meta.profile,
    origin: meta.origin,
    destination: meta.destination,
    routes: labeledValidRoutes,
    rejectedRoutes,
    avoidanceApplied,
    attribution:
      obj.metadata?.attribution ?? 'openrouteservice.org | OpenStreetMap contributors',
    fetchedAt: new Date().toISOString(),
  };
}

function extractErrorPayload(data: unknown, status: number): RoutingServiceError {
  if (data && typeof data === 'object') {
    const d = data as {
      code?: unknown;
      error?: unknown;
      message?: unknown;
    };
    if (d.code === 'CONFIG_MISSING' || status === 503) {
      return new RoutingServiceError(
        'CONFIG_MISSING',
        typeof d.error === 'string'
          ? d.error
          : 'Real road routing requires ORS_API_KEY configured on the backend proxy.',
        status,
      );
    }
    const orsNested =
      d.error && typeof d.error === 'object'
        ? (d.error as { code?: number; message?: string })
        : null;
    const msg =
      orsNested?.message ||
      (typeof d.error === 'string' ? d.error : null) ||
      (typeof d.message === 'string' ? d.message : null) ||
      `Routing API failed with HTTP ${status}.`;

    if (
      orsNested?.code === 2009 ||
      orsNested?.code === 2010 ||
      /no route|could not find|route could not be found/i.test(msg)
    ) {
      return new RoutingServiceError('NO_ROUTE', msg, status);
    }
    return new RoutingServiceError('API_ERROR', msg, status);
  }

  return new RoutingServiceError(
    'API_ERROR',
    `Routing API failed with HTTP ${status}.`,
    status,
  );
}

export async function fetchRealRoadRoute(
  params: BuildRoutingRequestParams,
  options: FetchRealRoadRouteOptions = {},
): Promise<RoutingResponse> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const endpoint = options.endpoint ?? '/api/directions';
  const profile: RoutingProfile = params.profile ?? 'driving-car';

  const requestBody = buildOrsRoutingRequest(params);

  const sendRequest = async (body: RoutingRequest): Promise<Response> => {
    try {
      return await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: options.signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw err;
      }
      throw new RoutingServiceError(
        'NETWORK_ERROR',
        'Could not reach the FloodGuard routing proxy. Ensure `npm run dev:proxy` is running.',
      );
    }
  };

  let response = await sendRequest(requestBody);
  let json: unknown = null;

  try {
    json = await response.json();
  } catch {
    if (!response.ok) {
      throw new RoutingServiceError(
        'API_ERROR',
        `Routing proxy returned HTTP ${response.status} without valid JSON.`,
        response.status,
      );
    }
    throw new RoutingServiceError(
      'INVALID_RESPONSE',
      'Routing proxy returned non-JSON response.',
      response.status,
    );
  }

  // ORS may reject alternative_routes when avoid_polygons or short distance prevents alternatives.
  // Retry once without alternative_routes while PRESERVING options.avoid_polygons!
  if (!response.ok && requestBody.alternative_routes) {
    const firstError = extractErrorPayload(json, response.status);
    if (
      response.status === 400 &&
      /alternative|2004|avoid_polygons/i.test(firstError.message)
    ) {
      const singleRouteRequest = buildOrsRoutingRequest({
        ...params,
        requestAlternatives: false,
      });
      response = await sendRequest(singleRouteRequest);
      try {
        json = await response.json();
      } catch {
        throw new RoutingServiceError(
          'INVALID_RESPONSE',
          'Routing proxy returned non-JSON response on retry.',
          response.status,
        );
      }
    }
  }

  if (!response.ok) {
    throw extractErrorPayload(json, response.status);
  }

  return parseOrsGeoJsonResponse(json, {
    origin: params.origin,
    destination: params.destination,
    profile,
    avoidanceZones: params.avoidanceZones,
    validationToleranceMeters: params.validationToleranceMeters,
  });
}
