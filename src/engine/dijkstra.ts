import type {
  ComputedRoadEdge,
  ComputedRoadGraph,
  RouteOption,
  RouteResult,
  RouteStep,
  Shelter,
  UnreachableShelterInfo,
} from '../types';

interface HeapItem {
  nodeId: string;
  cost: number;
}

class MinPriorityQueue {
  private heap: HeapItem[] = [];

  get size(): number {
    return this.heap.length;
  }

  push(item: HeapItem): void {
    this.heap.push(item);
    this.bubbleUp(this.heap.length - 1);
  }

  pop(): HeapItem | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(index: number): void {
    let idx = index;
    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      if (this.heap[parentIdx].cost <= this.heap[idx].cost) break;
      [this.heap[parentIdx], this.heap[idx]] = [
        this.heap[idx],
        this.heap[parentIdx],
      ];
      idx = parentIdx;
    }
  }

  private sinkDown(index: number): void {
    let idx = index;
    const len = this.heap.length;
    while (true) {
      const left = idx * 2 + 1;
      const right = idx * 2 + 2;
      let smallest = idx;

      if (left < len && this.heap[left].cost < this.heap[smallest].cost) {
        smallest = left;
      }
      if (right < len && this.heap[right].cost < this.heap[smallest].cost) {
        smallest = right;
      }
      if (smallest === idx) break;
      [this.heap[idx], this.heap[smallest]] = [
        this.heap[smallest],
        this.heap[idx],
      ];
      idx = smallest;
    }
  }
}

export interface SinglePathResult {
  reachable: boolean;
  nodePath: string[];
  edgePath: string[];
  steps: RouteStep[];
  totalDistanceMeters: number;
  totalCost: number;
  usesElevatedPenaltyEdges: boolean;
}

function isEdgeTraversable(edge: ComputedRoadEdge): boolean {
  if (edge.isBlocked) return false;
  if (
    edge.highestVerifiedSeverity === 'high' ||
    edge.highestVerifiedSeverity === 'critical'
  ) {
    return false;
  }
  return Number.isFinite(edge.effectiveWeight) && edge.effectiveWeight >= 0;
}

/**
 * Runs min-heap Dijkstra shortest-path routing between `startNodeId` and
 * `targetNodeId` while strictly excluding blocked edges and verified
 * high/critical hazard edges.
 */
export function runDijkstra(
  graph: ComputedRoadGraph,
  startNodeId: string,
  targetNodeId: string,
): SinglePathResult {
  if (!graph.nodeMap[startNodeId] || !graph.nodeMap[targetNodeId]) {
    return {
      reachable: false,
      nodePath: [],
      edgePath: [],
      steps: [],
      totalDistanceMeters: 0,
      totalCost: Infinity,
      usesElevatedPenaltyEdges: false,
    };
  }

  // Build undirected adjacency list with only safe traversable edges
  const adjacency = new Map<
    string,
    Array<{ neighborId: string; edge: ComputedRoadEdge }>
  >();
  for (const node of graph.nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of graph.edges) {
    if (!isEdgeTraversable(edge)) continue;
    adjacency.get(edge.from)?.push({ neighborId: edge.to, edge });
    adjacency.get(edge.to)?.push({ neighborId: edge.from, edge });
  }

  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, ComputedRoadEdge>();
  const visited = new Set<string>();

  for (const node of graph.nodes) {
    dist.set(node.id, Infinity);
  }
  dist.set(startNodeId, 0);

  const pq = new MinPriorityQueue();
  pq.push({ nodeId: startNodeId, cost: 0 });

  while (pq.size > 0) {
    const current = pq.pop()!;
    if (visited.has(current.nodeId)) continue;
    visited.add(current.nodeId);

    if (current.nodeId === targetNodeId) {
      break;
    }

    const currentCost = dist.get(current.nodeId) ?? Infinity;
    if (current.cost > currentCost) continue;

    const neighbors = adjacency.get(current.nodeId) ?? [];
    for (const { neighborId, edge } of neighbors) {
      if (visited.has(neighborId)) continue;
      const nextCost = currentCost + edge.effectiveWeight;
      if (nextCost < (dist.get(neighborId) ?? Infinity)) {
        dist.set(neighborId, nextCost);
        prevNode.set(neighborId, current.nodeId);
        prevEdge.set(neighborId, edge);
        pq.push({ nodeId: neighborId, cost: nextCost });
      }
    }
  }

  const finalCost = dist.get(targetNodeId) ?? Infinity;
  if (!Number.isFinite(finalCost)) {
    return {
      reachable: false,
      nodePath: [],
      edgePath: [],
      steps: [],
      totalDistanceMeters: 0,
      totalCost: Infinity,
      usesElevatedPenaltyEdges: false,
    };
  }

  const nodePath: string[] = [];
  const edgePath: string[] = [];
  let cursor: string | undefined = targetNodeId;

  while (cursor !== undefined) {
    nodePath.push(cursor);
    const edgeUsed = prevEdge.get(cursor);
    if (edgeUsed) {
      edgePath.push(edgeUsed.id);
    }
    cursor = prevNode.get(cursor);
  }

  nodePath.reverse();
  edgePath.reverse();

  let totalDistanceMeters = 0;
  let usesElevatedPenaltyEdges = false;

  const steps: RouteStep[] = [
    {
      nodeId: nodePath[0],
      nodeName: graph.nodeMap[nodePath[0]].name,
    },
  ];

  for (let i = 0; i < edgePath.length; i++) {
    const edge = graph.edgeMap[edgePath[i]];
    const nextNodeId = nodePath[i + 1];
    totalDistanceMeters += edge.distanceMeters;

    let hazardWarning: string | undefined;
    if (edge.highestVerifiedSeverity) {
      usesElevatedPenaltyEdges = true;
      hazardWarning = `Verified ${edge.highestVerifiedSeverity} hazard on road (+cost penalty)`;
    }

    steps.push({
      nodeId: nextNodeId,
      nodeName: graph.nodeMap[nextNodeId].name,
      edgeId: edge.id,
      edgeName: edge.name,
      segmentDistanceMeters: edge.distanceMeters,
      segmentCost: edge.effectiveWeight,
      hazardWarning,
    });
  }

  return {
    reachable: true,
    nodePath,
    edgePath,
    steps,
    totalDistanceMeters,
    totalCost: finalCost,
    usesElevatedPenaltyEdges,
  };
}

/**
 * Evaluates all open shelters with availableBeds > 0 using Dijkstra shortest-path
 * routing, compares reachable shelters by route cost, and returns either the
 * optimal/preferred safe route or a clear `no_safe_route` result.
 */
export function recommendFloodSafeRoute(
  graph: ComputedRoadGraph,
  shelters: Shelter[],
  startNodeId: string,
  preferredShelterId?: string | null,
  computedAt = new Date().toISOString(),
): RouteResult {
  const startNode = graph.nodeMap[startNodeId];
  const startNodeName = startNode ? startNode.name : startNodeId;

  const eligibleShelters = shelters.filter(
    (s) => s.status === 'open' && s.totalBeds - s.occupiedBeds > 0,
  );
  const excludedSheltersCount = shelters.length - eligibleShelters.length;

  if (!startNode) {
    return {
      status: 'no_safe_route',
      startNodeId,
      startNodeName,
      reason: 'Selected starting road node does not exist in the road graph.',
      unreachableOpenShelters: eligibleShelters.map((s) => ({
        shelterId: s.id,
        shelterName: s.name,
        availableBeds: s.totalBeds - s.occupiedBeds,
        reason: 'Invalid start node',
      })),
      excludedSheltersCount,
      computedAt,
    };
  }

  if (eligibleShelters.length === 0) {
    return {
      status: 'no_safe_route',
      startNodeId,
      startNodeName,
      reason:
        'No open shelters currently have available beds. Check Shelter Manager status or cached emergency contacts.',
      unreachableOpenShelters: [],
      excludedSheltersCount,
      computedAt,
    };
  }

  const reachableOptions: RouteOption[] = [];
  const unreachableOpenShelters: UnreachableShelterInfo[] = [];

  for (const shelter of eligibleShelters) {
    const availableBeds = shelter.totalBeds - shelter.occupiedBeds;
    const pathResult = runDijkstra(graph, startNodeId, shelter.nodeId);

    if (!pathResult.reachable) {
      unreachableOpenShelters.push({
        shelterId: shelter.id,
        shelterName: shelter.name,
        availableBeds,
        reason:
          'All connecting paths are blocked by verified high/critical hazards or road closures.',
      });
      continue;
    }

    reachableOptions.push({
      shelterId: shelter.id,
      shelterName: shelter.name,
      availableBeds,
      nodePath: pathResult.nodePath,
      edgePath: pathResult.edgePath,
      steps: pathResult.steps,
      totalDistanceMeters: pathResult.totalDistanceMeters,
      totalCost: pathResult.totalCost,
      usesElevatedPenaltyEdges: pathResult.usesElevatedPenaltyEdges,
    });
  }

  if (reachableOptions.length === 0) {
    return {
      status: 'no_safe_route',
      startNodeId,
      startNodeName,
      reason:
        'No safe route exists from your start location to any open shelter with available beds. All paths are blocked by confirmed high-severity hazards or closures.',
      unreachableOpenShelters,
      excludedSheltersCount,
      computedAt,
    };
  }

  reachableOptions.sort((a, b) => {
    if (a.totalCost !== b.totalCost) return a.totalCost - b.totalCost;
    if (a.totalDistanceMeters !== b.totalDistanceMeters) {
      return a.totalDistanceMeters - b.totalDistanceMeters;
    }
    if (a.availableBeds !== b.availableBeds) {
      return b.availableBeds - a.availableBeds;
    }
    return a.shelterId.localeCompare(b.shelterId);
  });

  const preferredIndex = preferredShelterId
    ? reachableOptions.findIndex((opt) => opt.shelterId === preferredShelterId)
    : -1;

  const selectedRoute =
    preferredIndex >= 0 ? reachableOptions[preferredIndex] : reachableOptions[0];
  const alternativeRoutes = reachableOptions.filter(
    (opt) => opt.shelterId !== selectedRoute.shelterId,
  );

  return {
    status: 'route_found',
    startNodeId,
    startNodeName,
    selectedRoute,
    alternativeRoutes,
    unreachableOpenShelters,
    excludedSheltersCount,
    computedAt,
  };
}
