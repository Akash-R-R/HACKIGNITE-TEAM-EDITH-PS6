import { describe, expect, it } from 'vitest';
import {
  SYNTHETIC_EMERGENCY_CONTACTS,
  SYNTHETIC_INITIAL_HAZARDS,
  SYNTHETIC_ROAD_GRAPH,
  SYNTHETIC_SAFE_ZONES,
  SYNTHETIC_SHELTERS,
} from '../../data/syntheticData';
import type { HazardReport, RoadGraph, Shelter } from '../../types';
import {
  buildComputedRoadGraph,
  snapPointToRoadEdges,
} from '../graphEngine';
import { recommendFloodSafeRoute, runDijkstra } from '../dijkstra';

function makeSmallGraph(): RoadGraph {
  return {
    nodes: [
      { id: 'A', name: 'Start A', lat: 13.06, lng: 80.23, elevationMeters: 4, kind: 'intersection', isSimulated: true },
      { id: 'B', name: 'Junction B', lat: 13.06, lng: 80.24, elevationMeters: 5, kind: 'intersection', isSimulated: true },
      { id: 'C', name: 'Highland C', lat: 13.07, lng: 80.235, elevationMeters: 18, kind: 'intersection', isSimulated: true },
      { id: 'S1', name: 'Shelter S1', lat: 13.06, lng: 80.25, elevationMeters: 12, kind: 'shelter_access', isSimulated: true },
      { id: 'S2', name: 'Shelter S2', lat: 13.07, lng: 80.25, elevationMeters: 20, kind: 'shelter_access', isSimulated: true },
    ],
    edges: [
      { id: 'eAB', name: 'Low Road AB', from: 'A', to: 'B', distanceMeters: 1000, baseWeight: 1000, isLowLying: true, isSimulated: true },
      { id: 'eBS1', name: 'Bridge BS1', from: 'B', to: 'S1', distanceMeters: 1000, baseWeight: 1000, isLowLying: true, isSimulated: true },
      { id: 'eAC', name: 'Climb AC', from: 'A', to: 'C', distanceMeters: 1400, baseWeight: 1400, isLowLying: false, isSimulated: true },
      { id: 'eCS1', name: 'Bypass CS1', from: 'C', to: 'S1', distanceMeters: 1400, baseWeight: 1400, isLowLying: false, isSimulated: true },
      { id: 'eCS2', name: 'Ridge CS2', from: 'C', to: 'S2', distanceMeters: 1200, baseWeight: 1200, isLowLying: false, isSimulated: true },
    ],
  };
}

function makeShelters(): Shelter[] {
  return [
    {
      id: 'sh1',
      name: 'Shelter One',
      nodeId: 'S1',
      lat: 13.06,
      lng: 80.25,
      address: '1 Main St',
      status: 'open',
      totalBeds: 50,
      occupiedBeds: 20,
      foodSupplyUnits: 100,
      foodStatus: 'adequate',
      medicalKits: 20,
      medicalStatus: 'adequate',
      contactPhone: '555-0001',
      managerNotes: '',
      updatedAt: '2026-12-12T10:00:00Z',
      isSimulated: true,
    },
    {
      id: 'sh2',
      name: 'Shelter Two',
      nodeId: 'S2',
      lat: 13.07,
      lng: 80.25,
      address: '2 Ridge Rd',
      status: 'open',
      totalBeds: 60,
      occupiedBeds: 30,
      foodSupplyUnits: 120,
      foodStatus: 'adequate',
      medicalKits: 25,
      medicalStatus: 'adequate',
      contactPhone: '555-0002',
      managerNotes: '',
      updatedAt: '2026-12-12T10:00:00Z',
      isSimulated: true,
    },
  ];
}

function makeHazard(overrides: Partial<HazardReport>): HazardReport {
  return {
    id: 'h-test',
    title: 'Test Hazard',
    type: 'flash_flood',
    severity: 'high',
    status: 'pending',
    lat: 13.06,
    lng: 80.245,
    affectedEdgeIds: ['eBS1'],
    snapDistanceMeters: 10,
    description: 'Test',
    reportedBy: 'Tester',
    reportedAt: '2026-12-12T10:00:00Z',
    isSimulated: true,
    ...overrides,
  };
}

describe('Hazard-to-road snapping', () => {
  it('snaps coordinates near a road segment to its specific edge ID within threshold', () => {
    const graph = makeSmallGraph();
    // Midpoint of eAB (13.06, 80.235)
    const snap = snapPointToRoadEdges({ lat: 13.0601, lng: 80.235 }, graph, 250);
    expect(snap.matched).toBe(true);
    expect(snap.edgeId).toBe('eAB');
    expect(snap.affectedEdgeIds).toEqual(['eAB']);
    expect(snap.distanceMeters).toBeLessThanOrEqual(25);
  });

  it('rejects snapping when coordinates are outside the distance threshold', () => {
    const graph = makeSmallGraph();
    // ~2.2km away from any segment
    const snap = snapPointToRoadEdges({ lat: 13.09, lng: 80.24 }, graph, 250);
    expect(snap.matched).toBe(false);
    expect(snap.edgeId).toBeNull();
    expect(snap.affectedEdgeIds).toEqual([]);
    expect(snap.distanceMeters).toBeGreaterThan(250);
  });
});

describe('Dijkstra routing and hazard state isolation', () => {
  it('pending hazard does not affect routing or edge weights', () => {
    const graph = makeSmallGraph();
    const hazards = [makeHazard({ status: 'pending', severity: 'critical', affectedEdgeIds: ['eBS1'] })];
    const computed = buildComputedRoadGraph(graph, hazards);

    expect(computed.edgeMap['eBS1'].isBlocked).toBe(false);
    expect(computed.edgeMap['eBS1'].effectiveWeight).toBe(1000);

    const path = runDijkstra(computed, 'A', 'S1');
    expect(path.reachable).toBe(true);
    expect(path.edgePath).toEqual(['eAB', 'eBS1']);
    expect(path.totalCost).toBe(2000);
  });

  it('rejected hazard does not affect routing or edge weights', () => {
    const graph = makeSmallGraph();
    const hazards = [makeHazard({ status: 'rejected', severity: 'high', affectedEdgeIds: ['eAB'] })];
    const computed = buildComputedRoadGraph(graph, hazards);

    expect(computed.edgeMap['eAB'].isBlocked).toBe(false);
    expect(computed.edgeMap['eAB'].effectiveWeight).toBe(1000);

    const path = runDijkstra(computed, 'A', 'S1');
    expect(path.reachable).toBe(true);
    expect(path.edgePath).toEqual(['eAB', 'eBS1']);
  });

  it('verified high-severity hazard blocks the affected edge and selects an alternative route', () => {
    const graph = makeSmallGraph();
    const hazards = [makeHazard({ status: 'verified', severity: 'high', affectedEdgeIds: ['eBS1'] })];
    const computed = buildComputedRoadGraph(graph, hazards);

    expect(computed.edgeMap['eBS1'].isBlocked).toBe(true);
    expect(computed.edgeMap['eBS1'].effectiveWeight).toBe(Infinity);

    const result = recommendFloodSafeRoute(computed, makeShelters(), 'A');
    expect(result.status).toBe('route_found');
    if (result.status === 'route_found') {
      // Shortest safe path from A: A->C->S2 (1400+1200=2600) beats A->C->S1 (1400+1400=2800)
      expect(result.selectedRoute.shelterId).toBe('sh2');
      expect(result.selectedRoute.edgePath).toEqual(['eAC', 'eCS2']);
      expect(result.selectedRoute.edgePath).not.toContain('eBS1');
    }
  });

  it('verified low/medium hazard increases route cost and prefers safer route when cheaper', () => {
    const graph = makeSmallGraph();
    const lowHazard = [makeHazard({ id: 'h-low', status: 'verified', severity: 'low', affectedEdgeIds: ['eAB'] })];
    const computedLow = buildComputedRoadGraph(graph, lowHazard);
    expect(computedLow.edgeMap['eAB'].isBlocked).toBe(false);
    expect(computedLow.edgeMap['eAB'].effectiveWeight).toBe(1350);

    // Medium hazard on eAB makes A->B->S1 cost 2100 + 1000 = 3100 > A->C->S2 (2600)
    const mediumHazard = [makeHazard({ id: 'h-med', status: 'verified', severity: 'medium', affectedEdgeIds: ['eAB'] })];
    const computedMed = buildComputedRoadGraph(graph, mediumHazard);
    expect(computedMed.edgeMap['eAB'].isBlocked).toBe(false);
    expect(computedMed.edgeMap['eAB'].effectiveWeight).toBe(2100);

    const pathToS1 = runDijkstra(computedMed, 'A', 'S1');
    expect(pathToS1.reachable).toBe(true);
    // A->C->S1 (2800) is now cheaper than A->B->S1 (3100)!
    expect(pathToS1.edgePath).toEqual(['eAC', 'eCS1']);
    expect(pathToS1.totalCost).toBe(2800);
  });
});

describe('Shelter eligibility and dynamic recommendations', () => {
  it('excludes full and closed shelters from recommendations', () => {
    const computed = buildComputedRoadGraph(makeSmallGraph(), []);
    const shelters = makeShelters();
    shelters[0].status = 'full';
    shelters[0].occupiedBeds = shelters[0].totalBeds;
    shelters[1].status = 'closed';

    const result = recommendFloodSafeRoute(computed, shelters, 'A');
    expect(result.status).toBe('no_safe_route');
    if (result.status === 'no_safe_route') {
      expect(result.excludedSheltersCount).toBe(2);
    }
  });

  it('triggers a new recommendation when shelter capacity becomes full or reopens', () => {
    const computed = buildComputedRoadGraph(makeSmallGraph(), []);
    const shelters = makeShelters();

    // Initially Shelter One (cost 2000) is closer than Shelter Two (cost 2600)
    const initial = recommendFloodSafeRoute(computed, shelters, 'A');
    expect(initial.status).toBe('route_found');
    if (initial.status === 'route_found') {
      expect(initial.selectedRoute.shelterId).toBe('sh1');
    }

    // Shelter manager updates Shelter One to 50/50 occupied (0 available beds) -> excluded!
    const updatedShelters = shelters.map((s) =>
      s.id === 'sh1' ? { ...s, occupiedBeds: s.totalBeds, status: 'full' as const } : s,
    );
    const updated = recommendFloodSafeRoute(computed, updatedShelters, 'A');
    expect(updated.status).toBe('route_found');
    if (updated.status === 'route_found') {
      expect(updated.selectedRoute.shelterId).toBe('sh2');
      expect(updated.excludedSheltersCount).toBe(1);
    }
  });

  it('handles no reachable shelter gracefully when all access roads are blocked', () => {
    const graph = makeSmallGraph();
    const hazards = [
      makeHazard({ id: 'h1', status: 'verified', severity: 'critical', affectedEdgeIds: ['eBS1'] }),
      makeHazard({ id: 'h2', status: 'verified', severity: 'high', affectedEdgeIds: ['eAC'] }),
    ];
    const computed = buildComputedRoadGraph(graph, hazards);

    const result = recommendFloodSafeRoute(computed, makeShelters(), 'A');
    expect(result.status).toBe('no_safe_route');
    if (result.status === 'no_safe_route') {
      expect(result.unreachableOpenShelters).toHaveLength(2);
      expect(result.reason).toContain('No safe route');
    }
  });

  it('computes a valid route on the full Hubballi synthetic dataset and passes geographic integrity checks', () => {
    expect(SYNTHETIC_ROAD_GRAPH.nodes).toHaveLength(18);
    expect(SYNTHETIC_ROAD_GRAPH.edges).toHaveLength(30);

    const nodeIds = new Set(SYNTHETIC_ROAD_GRAPH.nodes.map((n) => n.id));
    const edgeIds = new Set(SYNTHETIC_ROAD_GRAPH.edges.map((e) => e.id));

    for (const node of SYNTHETIC_ROAD_GRAPH.nodes) {
      expect(node.lat).toBeGreaterThan(15.3);
      expect(node.lat).toBeLessThan(15.42);
      expect(node.lng).toBeGreaterThan(75.05);
      expect(node.lng).toBeLessThan(75.2);
    }

    for (const edge of SYNTHETIC_ROAD_GRAPH.edges) {
      expect(nodeIds.has(edge.from)).toBe(true);
      expect(nodeIds.has(edge.to)).toBe(true);
      expect(edge.distanceMeters).toBeGreaterThan(100);
    }

    for (const shelter of SYNTHETIC_SHELTERS) {
      expect(shelter.name).toContain('SIMULATED');
      expect(nodeIds.has(shelter.nodeId)).toBe(true);
    }

    for (const sz of SYNTHETIC_SAFE_ZONES) {
      expect(sz.name).toContain('SIMULATED');
      expect(nodeIds.has(sz.nodeId)).toBe(true);
    }

    for (const haz of SYNTHETIC_INITIAL_HAZARDS) {
      expect(haz.affectedEdgeIds.length).toBeGreaterThan(0);
      for (const eid of haz.affectedEdgeIds) {
        expect(edgeIds.has(eid)).toBe(true);
      }
    }

    for (const contact of SYNTHETIC_EMERGENCY_CONTACTS) {
      expect(contact.isSimulated).toBe(true);
      expect(contact.phone).toContain('DEMO');
    }

    const computed = buildComputedRoadGraph(SYNTHETIC_ROAD_GRAPH, []);
    // Verify entire Hubballi graph is one connected component when unblocked
    for (const node of SYNTHETIC_ROAD_GRAPH.nodes) {
      const reach = runDijkstra(computed, 'n1', node.id);
      expect(reach.reachable).toBe(true);
    }

    const result = recommendFloodSafeRoute(computed, SYNTHETIC_SHELTERS, 'n1');
    expect(result.status).toBe('route_found');
    if (result.status === 'route_found') {
      expect(result.excludedSheltersCount).toBe(2); // sh-4 (full) and sh-5 (closed)
      expect(result.selectedRoute.availableBeds).toBeGreaterThan(0);
    }
  });

  it('manual road closures block edges, update blocked count, and reopening restores routes', () => {
    const graph = makeSmallGraph();
    const shelters = makeShelters();

    const blockedGraph = buildComputedRoadGraph(graph, [], ['eAB']);
    expect(blockedGraph.edges.filter((e) => e.isBlocked)).toHaveLength(1);
    const blockedRoute = recommendFloodSafeRoute(blockedGraph, shelters, 'A');
    expect(blockedRoute.status).toBe('route_found');
    if (blockedRoute.status === 'route_found') {
      expect(blockedRoute.selectedRoute.edgePath).not.toContain('eAB');
    }

    const reopenedGraph = buildComputedRoadGraph(graph, [], []);
    expect(reopenedGraph.edges.filter((e) => e.isBlocked)).toHaveLength(0);
    const restoredRoute = recommendFloodSafeRoute(reopenedGraph, shelters, 'A');
    expect(restoredRoute.status).toBe('route_found');
    if (restoredRoute.status === 'route_found') {
      expect(restoredRoute.selectedRoute.edgePath).toEqual(['eAB', 'eBS1']);
    }
  });
});
