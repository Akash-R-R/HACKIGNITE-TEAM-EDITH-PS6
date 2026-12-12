import type {
  Coordinates,
  GeoJsonPosition,
  HazardAvoidanceZone,
  RouteAlternative,
  RouteValidationResult,
} from '../types';
import { pointToSegmentDistanceMeters } from './graphEngine';

export const DEFAULT_ROUTE_TOLERANCE_METERS = 15;

interface LocalPoint {
  x: number;
  y: number;
}

function toLocalMeters(
  pos: GeoJsonPosition,
  refLat: number,
  refLng: number,
): LocalPoint {
  const metersPerDegLat = 111320;
  const metersPerDegLng =
    111320 * Math.max(0.1, Math.cos((refLat * Math.PI) / 180));
  return {
    x: (pos[0] - refLng) * metersPerDegLng,
    y: (pos[1] - refLat) * metersPerDegLat,
  };
}

/**
 * Standard 2D ray-casting point-in-polygon check in [lng, lat] space.
 */
export function isPointInRing(
  point: GeoJsonPosition,
  ring: GeoJsonPosition[],
): boolean {
  const [px, py] = point;
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }

  return inside;
}

function orientation(p: LocalPoint, q: LocalPoint, r: LocalPoint): number {
  const val = (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
  if (Math.abs(val) < 1e-9) return 0;
  return val > 0 ? 1 : 2;
}

function onSegment(p: LocalPoint, q: LocalPoint, r: LocalPoint): boolean {
  return (
    q.x <= Math.max(p.x, r.x) + 1e-9 &&
    q.x >= Math.min(p.x, r.x) - 1e-9 &&
    q.y <= Math.max(p.y, r.y) + 1e-9 &&
    q.y >= Math.min(p.y, r.y) - 1e-9
  );
}

function segmentsIntersectLocal(
  p1: LocalPoint,
  q1: LocalPoint,
  p2: LocalPoint,
  q2: LocalPoint,
): boolean {
  const o1 = orientation(p1, q1, p2);
  const o2 = orientation(p1, q1, q2);
  const o3 = orientation(p2, q2, p1);
  const o4 = orientation(p2, q2, q1);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(p1, p2, q1)) return true;
  if (o2 === 0 && onSegment(p1, q2, q1)) return true;
  if (o3 === 0 && onSegment(p2, p1, q2)) return true;
  if (o4 === 0 && onSegment(p2, q1, q2)) return true;
  return false;
}

function minDistanceSegmentToSegmentMeters(
  a1: GeoJsonPosition,
  a2: GeoJsonPosition,
  b1: GeoJsonPosition,
  b2: GeoJsonPosition,
): number {
  const refLat = (a1[1] + a2[1] + b1[1] + b2[1]) / 4;
  const refLng = (a1[0] + a2[0] + b1[0] + b2[0]) / 4;

  const p1 = toLocalMeters(a1, refLat, refLng);
  const q1 = toLocalMeters(a2, refLat, refLng);
  const p2 = toLocalMeters(b1, refLat, refLng);
  const q2 = toLocalMeters(b2, refLat, refLng);

  if (segmentsIntersectLocal(p1, q1, p2, q2)) {
    return 0;
  }

  const cA1: Coordinates = { lat: a1[1], lng: a1[0] };
  const cA2: Coordinates = { lat: a2[1], lng: a2[0] };
  const cB1: Coordinates = { lat: b1[1], lng: b1[0] };
  const cB2: Coordinates = { lat: b2[1], lng: b2[0] };

  return Math.min(
    pointToSegmentDistanceMeters(cA1, cB1, cB2),
    pointToSegmentDistanceMeters(cA2, cB1, cB2),
    pointToSegmentDistanceMeters(cB1, cA1, cA2),
    pointToSegmentDistanceMeters(cB2, cA1, cA2),
  );
}

/**
 * Computes minimum distance in meters from a LineString to a closed polygon ring.
 * Returns `0` if any route point is inside the polygon or any route segment crosses it.
 */
export function distanceLineStringToPolygonMeters(
  lineCoords: GeoJsonPosition[],
  ring: GeoJsonPosition[],
): number {
  if (lineCoords.length < 2 || ring.length < 4) return Infinity;

  // Check if any vertex of the route falls inside the hazard polygon
  for (const pt of lineCoords) {
    if (isPointInRing(pt, ring)) {
      return 0;
    }
  }

  // Compute bounding box of ring to quickly skip far segments
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of ring) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  const padDeg = 0.015; // ~1.6 km generous fast-skip envelope

  let minDistance = Infinity;

  for (let i = 0; i < lineCoords.length - 1; i++) {
    const a = lineCoords[i];
    const b = lineCoords[i + 1];

    const segMinLng = Math.min(a[0], b[0]);
    const segMaxLng = Math.max(a[0], b[0]);
    const segMinLat = Math.min(a[1], b[1]);
    const segMaxLat = Math.max(a[1], b[1]);

    if (
      segMaxLng < minLng - padDeg ||
      segMinLng > maxLng + padDeg ||
      segMaxLat < minLat - padDeg ||
      segMinLat > maxLat + padDeg
    ) {
      continue;
    }

    for (let j = 0; j < ring.length - 1; j++) {
      const d = minDistanceSegmentToSegmentMeters(a, b, ring[j], ring[j + 1]);
      if (d === 0) return 0;
      if (d < minDistance) {
        minDistance = d;
      }
    }
  }

  return minDistance;
}

/**
 * Validates a returned route's GeoJSON LineString geometry against all confirmed
 * hazard avoidance zones using a configurable spatial tolerance.
 */
export function validateRouteGeometry(
  route: RouteAlternative,
  zones: HazardAvoidanceZone[],
  toleranceMeters = DEFAULT_ROUTE_TOLERANCE_METERS,
): RouteValidationResult {
  if (zones.length === 0) {
    return {
      isValid: true,
      intersectedZoneIds: [],
      intersectedZoneLabels: [],
      minDistanceMeters: null,
    };
  }

  const coords = route.geometry.coordinates;
  const intersectedZoneIds: string[] = [];
  const intersectedZoneLabels: string[] = [];
  let overallMinDist = Infinity;

  for (const zone of zones) {
    const ring = zone.polygon.coordinates[0];
    if (!ring) continue;
    const dist = distanceLineStringToPolygonMeters(coords, ring);
    if (dist < overallMinDist) {
      overallMinDist = dist;
    }
    if (dist <= toleranceMeters) {
      intersectedZoneIds.push(zone.id);
      intersectedZoneLabels.push(zone.label);
    }
  }

  return {
    isValid: intersectedZoneIds.length === 0,
    intersectedZoneIds,
    intersectedZoneLabels,
    minDistanceMeters: Number.isFinite(overallMinDist)
      ? Math.round(overallMinDist)
      : null,
  };
}

export function partitionValidatedRoutes(
  routes: RouteAlternative[],
  zones: HazardAvoidanceZone[],
  toleranceMeters = DEFAULT_ROUTE_TOLERANCE_METERS,
): {
  validRoutes: RouteAlternative[];
  rejectedRoutes: RouteAlternative[];
} {
  const validRoutes: RouteAlternative[] = [];
  const rejectedRoutes: RouteAlternative[] = [];

  for (const route of routes) {
    const validation = validateRouteGeometry(route, zones, toleranceMeters);
    const annotated: RouteAlternative = {
      ...route,
      validation,
    };
    if (validation.isValid) {
      validRoutes.push(annotated);
    } else {
      rejectedRoutes.push(annotated);
    }
  }

  return { validRoutes, rejectedRoutes };
}
