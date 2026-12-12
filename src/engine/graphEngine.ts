import type {
  ComputedRoadEdge,
  ComputedRoadGraph,
  Coordinates,
  EdgeSnapResult,
  HazardReport,
  HazardSeverity,
  RoadEdge,
  RoadGraph,
  RoadNode,
} from '../types';

export const DEFAULT_SNAP_THRESHOLD_METERS = 250;

const SEVERITY_RANK: Record<HazardSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

const SEVERITY_MULTIPLIER: Record<'low' | 'medium', number> = {
  low: 1.35,
  medium: 2.1,
};

export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Computes perpendicular distance in meters from `point` to line segment `[a, b]`
 * using an equirectangular local projection centered at `point.lat`.
 */
export function pointToSegmentDistanceMeters(
  point: Coordinates,
  a: Coordinates,
  b: Coordinates,
): number {
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((point.lat * Math.PI) / 180);

  const ax = (a.lng - point.lng) * metersPerDegLng;
  const ay = (a.lat - point.lat) * metersPerDegLat;
  const bx = (b.lng - point.lng) * metersPerDegLng;
  const by = (b.lat - point.lat) * metersPerDegLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return Math.hypot(ax, ay);
  }

  // Projection of origin (0, 0) onto segment AB
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  const closestX = ax + t * dx;
  const closestY = ay + t * dy;
  return Math.hypot(closestX, closestY);
}

/**
 * Maps a citizen's selected coordinates to the nearest eligible road segment
 * strictly within `thresholdMeters`. Never attaches to distant unrelated roads.
 */
export function snapPointToRoadEdges(
  point: Coordinates,
  graph: RoadGraph,
  thresholdMeters = DEFAULT_SNAP_THRESHOLD_METERS,
): EdgeSnapResult {
  const nodeMap = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));

  let bestEdge: RoadEdge | null = null;
  let bestDistance = Infinity;

  for (const edge of graph.edges) {
    const fromNode = nodeMap[edge.from];
    const toNode = nodeMap[edge.to];
    if (!fromNode || !toNode) continue;

    const dist = pointToSegmentDistanceMeters(point, fromNode, toNode);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestEdge = edge;
    }
  }

  if (!bestEdge || !Number.isFinite(bestDistance)) {
    return {
      matched: false,
      edgeId: null,
      edgeName: null,
      distanceMeters: null,
      affectedEdgeIds: [],
      thresholdMeters,
    };
  }

  const roundedDist = Math.round(bestDistance);
  if (bestDistance > thresholdMeters) {
    return {
      matched: false,
      edgeId: null,
      edgeName: null,
      distanceMeters: roundedDist,
      affectedEdgeIds: [],
      thresholdMeters,
    };
  }

  return {
    matched: true,
    edgeId: bestEdge.id,
    edgeName: bestEdge.name,
    distanceMeters: roundedDist,
    affectedEdgeIds: [bestEdge.id],
    thresholdMeters,
  };
}

export function findNearestNode(
  point: Coordinates,
  nodes: RoadNode[],
): { node: RoadNode; distanceMeters: number } | null {
  if (nodes.length === 0) return null;

  let closest = nodes[0];
  let minDistance = haversineDistanceMeters(point, closest);

  for (let i = 1; i < nodes.length; i++) {
    const d = haversineDistanceMeters(point, nodes[i]);
    if (d < minDistance) {
      minDistance = d;
      closest = nodes[i];
    }
  }

  return { node: closest, distanceMeters: Math.round(minDistance) };
}

/**
 * Builds the dynamic weighted road graph strictly from `verified` hazards and
 * explicit road closures. `pending` and `rejected` hazards never modify edge
 * weights or blockages.
 */
export function buildComputedRoadGraph(
  graph: RoadGraph,
  hazards: HazardReport[],
  manualBlockedEdgeIds: string[] = [],
): ComputedRoadGraph {
  const nodeMap: Record<string, RoadNode> = {};
  for (const node of graph.nodes) {
    nodeMap[node.id] = node;
  }

  const manualBlockSet = new Set(manualBlockedEdgeIds);
  const verifiedByEdge = new Map<string, HazardReport[]>();

  for (const hazard of hazards) {
    if (hazard.status !== 'verified') continue;
    for (const edgeId of hazard.affectedEdgeIds) {
      const list = verifiedByEdge.get(edgeId);
      if (list) {
        list.push(hazard);
      } else {
        verifiedByEdge.set(edgeId, [hazard]);
      }
    }
  }

  const edges: ComputedRoadEdge[] = [];
  const edgeMap: Record<string, ComputedRoadEdge> = {};

  for (const edge of graph.edges) {
    const manualClosure = manualBlockSet.has(edge.id);
    const activeHazards = verifiedByEdge.get(edge.id) ?? [];

    let highestSeverity: HazardSeverity | null = null;
    for (const h of activeHazards) {
      if (
        !highestSeverity ||
        SEVERITY_RANK[h.severity] > SEVERITY_RANK[highestSeverity]
      ) {
        highestSeverity = h.severity;
      }
    }

    const hazardBlocked =
      highestSeverity === 'high' || highestSeverity === 'critical';
    const isBlocked = manualClosure || hazardBlocked;

    let effectiveWeight = edge.baseWeight;
    if (isBlocked) {
      effectiveWeight = Number.POSITIVE_INFINITY;
    } else if (highestSeverity === 'low' || highestSeverity === 'medium') {
      const baseMult = SEVERITY_MULTIPLIER[highestSeverity];
      const stackingPenalty = Math.max(0, activeHazards.length - 1) * 0.15;
      effectiveWeight = Math.round(edge.baseWeight * (baseMult + stackingPenalty));
    }

    let blockReason: string | null = null;
    if (manualClosure && hazardBlocked) {
      blockReason = `Manual closure & verified ${highestSeverity} hazard`;
    } else if (manualClosure) {
      blockReason = 'Manual road closure by Administrator';
    } else if (hazardBlocked && highestSeverity) {
      blockReason = `Verified ${highestSeverity}-severity hazard`;
    }

    const computed: ComputedRoadEdge = {
      ...edge,
      effectiveWeight,
      isBlocked,
      blockReason,
      highestVerifiedSeverity: highestSeverity,
      activeVerifiedHazardIds: activeHazards.map((h) => h.id),
      manualClosure,
    };

    edges.push(computed);
    edgeMap[edge.id] = computed;
  }

  return {
    nodes: graph.nodes,
    edges,
    nodeMap,
    edgeMap,
  };
}
