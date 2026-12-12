import type {
  AvoidanceGeometry,
  Coordinates,
  GeoJsonPolygon,
  GeoJsonPosition,
  HazardAvoidanceBuildResult,
  HazardAvoidanceZone,
  HazardReport,
  HazardSeverity,
  RoadGraph,
} from '../types';
import { haversineDistanceMeters } from './graphEngine';

export interface AvoidanceConfig {
  severityRadiiMeters?: Partial<Record<HazardSeverity, number>>;
  manualClosureRadiusMeters?: number;
  maxZones?: number;
  circleVertices?: number;
}

const DEFAULT_SEVERITY_RADII: Record<HazardSeverity, number> = {
  low: 45,
  medium: 65,
  high: 90,
  critical: 115,
};

const DEFAULT_MANUAL_CLOSURE_RADIUS = 70;
const DEFAULT_MAX_ZONES = 20;
const DEFAULT_CIRCLE_VERTICES = 10;

/**
 * Signed area in (lng, lat) coordinates.
 * Negative signed area indicates clockwise winding (required by ORS avoid_polygons).
 */
export function ringSignedArea(ring: GeoJsonPosition[]): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    area += (x2 - x1) * (y2 + y1);
  }
  return area / 2;
}

/**
 * Ensures a GeoJSON exterior ring is closed and winds clockwise in [lng, lat] order.
 */
export function ensureClockwiseClosedRing(
  positions: GeoJsonPosition[],
): GeoJsonPosition[] {
  if (positions.length < 3) {
    throw new Error('Polygon exterior ring requires at least 3 distinct positions.');
  }

  const ring = positions.map(([lng, lat]): GeoJsonPosition => [
    Number(lng.toFixed(6)),
    Number(lat.toFixed(6)),
  ]);

  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }

  // Shoelace term sum((x2-x1)*(y2+y1)) > 0 means clockwise winding
  if (ringSignedArea(ring) < 0) {
    ring.reverse();
  }

  return ring;
}

/**
 * Projects a local meter offset (eastMeters, northMeters) from `center` to [lng, lat].
 */
function offsetMetersToGeoJson(
  center: Coordinates,
  eastMeters: number,
  northMeters: number,
): GeoJsonPosition {
  const metersPerDegLat = 111320;
  const metersPerDegLng =
    111320 * Math.max(0.1, Math.cos((center.lat * Math.PI) / 180));
  const lng = center.lng + eastMeters / metersPerDegLng;
  const lat = center.lat + northMeters / metersPerDegLat;
  return [Number(lng.toFixed(6)), Number(lat.toFixed(6))];
}

/**
 * Builds a valid clockwise GeoJSON Polygon approximating a circle of `radiusMeters`.
 */
export function createCircularPolygon(
  center: Coordinates,
  radiusMeters: number,
  vertices = DEFAULT_CIRCLE_VERTICES,
): GeoJsonPolygon {
  const safeRadius = Math.max(15, Math.min(1000, radiusMeters));
  const ring: GeoJsonPosition[] = [];

  for (let i = 0; i < vertices; i++) {
    // Angle sweeps clockwise starting from North (0 rad -> +North, pi/2 -> +East)
    const angle = (2 * Math.PI * i) / vertices;
    const east = Math.sin(angle) * safeRadius;
    const north = Math.cos(angle) * safeRadius;
    ring.push(offsetMetersToGeoJson(center, east, north));
  }

  return {
    type: 'Polygon',
    coordinates: [ensureClockwiseClosedRing(ring)],
  };
}

/**
 * Builds a valid clockwise GeoJSON capsule/corridor Polygon along segment [a, b]
 * buffered by `radiusMeters`, trimmed slightly from endpoints so adjacent unblocked
 * cross-streets at intersections remain traversable.
 */
export function createSegmentCorridorPolygon(
  a: Coordinates,
  b: Coordinates,
  radiusMeters: number,
): GeoJsonPolygon {
  const segLen = haversineDistanceMeters(a, b);
  if (segLen < 30) {
    return createCircularPolygon(
      { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 },
      radiusMeters,
    );
  }

  // Trim up to 12% (max 45m) from each intersection node so adjoining open roads are not blocked
  const trimRatio = Math.min(0.12, 45 / segLen);
  const start: Coordinates = {
    lat: a.lat + (b.lat - a.lat) * trimRatio,
    lng: a.lng + (b.lng - a.lng) * trimRatio,
  };
  const end: Coordinates = {
    lat: b.lat - (b.lat - a.lat) * trimRatio,
    lng: b.lng - (b.lng - a.lng) * trimRatio,
  };

  const mid: Coordinates = {
    lat: (start.lat + end.lat) / 2,
    lng: (start.lng + end.lng) / 2,
  };

  const metersPerDegLat = 111320;
  const metersPerDegLng =
    111320 * Math.max(0.1, Math.cos((mid.lat * Math.PI) / 180));

  const dx = (end.lng - start.lng) * metersPerDegLng;
  const dy = (end.lat - start.lat) * metersPerDegLat;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Normal perpendicular to segment
  const nx = -uy;
  const ny = ux;

  const r = Math.max(20, radiusMeters);
  const startLocal = {
    east: (start.lng - mid.lng) * metersPerDegLng,
    north: (start.lat - mid.lat) * metersPerDegLat,
  };
  const endLocal = {
    east: (end.lng - mid.lng) * metersPerDegLng,
    north: (end.lat - mid.lat) * metersPerDegLat,
  };

  // 6-point buffered corridor around [start, end]
  const pts: GeoJsonPosition[] = [
    offsetMetersToGeoJson(mid, startLocal.east - ux * r * 0.4, startLocal.north - uy * r * 0.4),
    offsetMetersToGeoJson(mid, startLocal.east + nx * r, startLocal.north + ny * r),
    offsetMetersToGeoJson(mid, endLocal.east + nx * r, endLocal.north + ny * r),
    offsetMetersToGeoJson(mid, endLocal.east + ux * r * 0.4, endLocal.north + uy * r * 0.4),
    offsetMetersToGeoJson(mid, endLocal.east - nx * r, endLocal.north - ny * r),
    offsetMetersToGeoJson(mid, startLocal.east - nx * r, startLocal.north - ny * r),
  ];

  return {
    type: 'Polygon',
    coordinates: [ensureClockwiseClosedRing(pts)],
  };
}

/**
 * Projects `point` onto segment `[a, b]` and returns a road-aligned capsule center
 * or buffered polygon around the hazard location along the affected road segment.
 */
function buildHazardPolygon(
  hazard: HazardReport,
  graph: RoadGraph,
  radiusMeters: number,
  vertices: number,
): GeoJsonPolygon {
  const nodeMap = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));
  const primaryEdgeId = hazard.affectedEdgeIds[0];
  const primaryEdge = primaryEdgeId
    ? graph.edges.find((e) => e.id === primaryEdgeId)
    : undefined;

  if (primaryEdge) {
    const from = nodeMap[primaryEdge.from];
    const to = nodeMap[primaryEdge.to];
    if (from && to) {
      // Create a short road-aligned segment (+/- 45m along the affected edge direction)
      // centered at the hazard's projection onto the edge so both the reported point
      // and the road width are cleanly covered without swallowing far intersections.
      const metersPerDegLat = 111320;
      const metersPerDegLng =
        111320 * Math.max(0.1, Math.cos((hazard.lat * Math.PI) / 180));
      const ax = (from.lng - hazard.lng) * metersPerDegLng;
      const ay = (from.lat - hazard.lat) * metersPerDegLat;
      const bx = (to.lng - hazard.lng) * metersPerDegLng;
      const by = (to.lat - hazard.lat) * metersPerDegLat;
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;

      if (lenSq > 0) {
        const t = Math.max(0.05, Math.min(0.95, -(ax * dx + ay * dy) / lenSq));
        const snappedCenter: Coordinates = {
          lat: from.lat + (to.lat - from.lat) * t,
          lng: from.lng + (to.lng - from.lng) * t,
        };
        const segLen = Math.sqrt(lenSq);
        const halfSpan = Math.min(55, segLen * 0.25);
        const spanRatio = halfSpan / segLen;
        const p1: Coordinates = {
          lat: snappedCenter.lat - (to.lat - from.lat) * spanRatio,
          lng: snappedCenter.lng - (to.lng - from.lng) * spanRatio,
        };
        const p2: Coordinates = {
          lat: snappedCenter.lat + (to.lat - from.lat) * spanRatio,
          lng: snappedCenter.lng + (to.lng - from.lng) * spanRatio,
        };
        return createSegmentCorridorPolygon(p1, p2, radiusMeters);
      }
    }
  }

  return createCircularPolygon(
    { lat: hazard.lat, lng: hazard.lng },
    radiusMeters,
    vertices,
  );
}

/**
 * Generates GeoJSON avoidance zones and combined ORS `avoid_polygons` geometry
 * strictly from `verified` hazards and `manualBlockedEdgeIds` (road closures).
 * Pending and rejected reports are excluded completely.
 */
export function buildHazardAvoidanceZones(
  hazards: HazardReport[],
  manualBlockedEdgeIds: string[],
  roadGraph: RoadGraph,
  config: AvoidanceConfig = {},
): HazardAvoidanceBuildResult {
  const radii: Record<HazardSeverity, number> = {
    ...DEFAULT_SEVERITY_RADII,
    ...(config.severityRadiiMeters ?? {}),
  };
  const manualRadius =
    config.manualClosureRadiusMeters ?? DEFAULT_MANUAL_CLOSURE_RADIUS;
  const maxZones = config.maxZones ?? DEFAULT_MAX_ZONES;
  const vertices = config.circleVertices ?? DEFAULT_CIRCLE_VERTICES;

  const nodeMap = Object.fromEntries(roadGraph.nodes.map((n) => [n.id, n]));
  const zones: HazardAvoidanceZone[] = [];

  for (const hazard of hazards) {
    if (hazard.status !== 'verified') continue;
    if (
      !Number.isFinite(hazard.lat) ||
      !Number.isFinite(hazard.lng) ||
      hazard.lat < -90 ||
      hazard.lat > 90 ||
      hazard.lng < -180 ||
      hazard.lng > 180
    ) {
      continue;
    }

    const baseRadius = radii[hazard.severity];
    const uncertaintyBuffer = Math.min(
      35,
      Math.round((hazard.snapDistanceMeters || 0) * 0.25),
    );
    const radiusMeters = baseRadius + uncertaintyBuffer;
    const polygon = buildHazardPolygon(hazard, roadGraph, radiusMeters, vertices);

    zones.push({
      id: `avoid-haz-${hazard.id}`,
      sourceType: 'hazard',
      sourceId: hazard.id,
      label: hazard.title,
      severity: hazard.severity,
      center: { lat: hazard.lat, lng: hazard.lng },
      radiusMeters,
      polygon,
      affectedEdgeIds: [...hazard.affectedEdgeIds],
    });
  }

  for (const edgeId of manualBlockedEdgeIds) {
    const edge = roadGraph.edges.find((e) => e.id === edgeId);
    if (!edge) continue;
    const from = nodeMap[edge.from];
    const to = nodeMap[edge.to];
    if (!from || !to) continue;

    const polygon = createSegmentCorridorPolygon(from, to, manualRadius);
    zones.push({
      id: `avoid-closure-${edge.id}`,
      sourceType: 'manual_closure',
      sourceId: edge.id,
      label: `Closed Road: ${edge.name}`,
      severity: 'high',
      center: {
        lat: (from.lat + to.lat) / 2,
        lng: (from.lng + to.lng) / 2,
      },
      radiusMeters: manualRadius,
      polygon,
      affectedEdgeIds: [edge.id],
    });
  }

  const cappedZones = zones.slice(0, maxZones);

  let avoidPolygons: AvoidanceGeometry | null = null;
  if (cappedZones.length === 1) {
    avoidPolygons = cappedZones[0].polygon;
  } else if (cappedZones.length > 1) {
    avoidPolygons = {
      type: 'MultiPolygon',
      coordinates: cappedZones.map((z) => z.polygon.coordinates),
    };
  }

  const avoidanceKey = cappedZones
    .map((z) => `${z.id}:${z.severity}:${z.radiusMeters}`)
    .sort()
    .join('|');

  return {
    zones: cappedZones,
    avoidPolygons,
    avoidanceKey,
  };
}
