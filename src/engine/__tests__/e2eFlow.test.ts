import { describe, expect, it } from 'vitest';
import { recommendFloodSafeRoute } from '../dijkstra';
import {
  buildComputedRoadGraph,
  snapPointToRoadEdges,
} from '../graphEngine';
import {
  loadAppState,
  loadOfflineDirectoryCache,
  resetDemoData,
  saveAppState,
  type StorageLike,
} from '../../storage/localStore';
import type { HazardReport } from '../../types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('End-to-end Citizen -> Admin -> Shelter Manager -> Offline persistence workflow', () => {
  it('propagates hazard submission, verification rerouting, shelter capacity changes, and LocalStorage persistence', () => {
    const storage = createMemoryStorage();
    let state = loadAppState(storage);

    // 1. Initial Citizen route from Westgate Depot (n1)
    let graph = buildComputedRoadGraph(
      state.roadGraph,
      state.hazards,
      state.manualBlockedEdgeIds,
    );
    let route = recommendFloodSafeRoute(graph, state.shelters, state.startNodeId);
    expect(route.status).toBe('route_found');
    if (route.status !== 'route_found') return;

    const initialShelterId = route.selectedRoute.shelterId;
    const initialEdges = [...route.selectedRoute.edgePath];
    expect(initialEdges.length).toBeGreaterThan(0);

    // 2. Citizen picks coordinates on the first road edge of their active route
    const targetEdge = state.roadGraph.edges.find((e) => e.id === initialEdges[0])!;
    const fromNode = state.roadGraph.nodes.find((n) => n.id === targetEdge.from)!;
    const toNode = state.roadGraph.nodes.find((n) => n.id === targetEdge.to)!;
    const midpoint = {
      lat: (fromNode.lat + toNode.lat) / 2,
      lng: (fromNode.lng + toNode.lng) / 2,
    };

    const snap = snapPointToRoadEdges(midpoint, state.roadGraph);
    expect(snap.matched).toBe(true);
    expect(snap.affectedEdgeIds).toContain(targetEdge.id);

    const pendingReport: HazardReport = {
      id: 'haz-e2e-1',
      title: 'E2E Road Washout',
      type: 'road_washout',
      severity: 'high',
      status: 'pending',
      lat: midpoint.lat,
      lng: midpoint.lng,
      affectedEdgeIds: snap.affectedEdgeIds,
      snapDistanceMeters: snap.distanceMeters ?? 0,
      description: 'Reported during E2E test',
      reportedBy: 'Citizen E2E',
      reportedAt: '2026-12-12T12:00:00Z',
      isSimulated: true,
    };

    state = { ...state, hazards: [pendingReport, ...state.hazards] };
    saveAppState(state, storage);

    // Pending hazard MUST NOT change route yet
    graph = buildComputedRoadGraph(
      state.roadGraph,
      state.hazards,
      state.manualBlockedEdgeIds,
    );
    const pendingRoute = recommendFloodSafeRoute(graph, state.shelters, state.startNodeId);
    expect(pendingRoute.status).toBe('route_found');
    if (pendingRoute.status === 'route_found') {
      expect(pendingRoute.selectedRoute.edgePath).toEqual(initialEdges);
    }

    // 3. Administrator verifies the hazard -> edge is blocked -> Dijkstra picks an alternative path
    state = {
      ...state,
      hazards: state.hazards.map((h) =>
        h.id === 'haz-e2e-1' ? { ...h, status: 'verified' } : h,
      ),
    };
    saveAppState(state, storage);

    graph = buildComputedRoadGraph(
      state.roadGraph,
      state.hazards,
      state.manualBlockedEdgeIds,
    );
    expect(graph.edgeMap[targetEdge.id].isBlocked).toBe(true);

    const rerouted = recommendFloodSafeRoute(graph, state.shelters, state.startNodeId);
    expect(rerouted.status).toBe('route_found');
    if (rerouted.status === 'route_found') {
      expect(rerouted.selectedRoute.edgePath).not.toContain(targetEdge.id);
    }

    // 4. Shelter Manager marks the initially recommended shelter FULL -> Citizen gets next open shelter
    state = {
      ...state,
      shelters: state.shelters.map((s) =>
        s.id === initialShelterId
          ? {
              ...s,
              status: 'full',
              occupiedBeds: s.totalBeds,
              foodSupplyUnits: 50,
              foodStatus: 'low',
            }
          : s,
      ),
    };
    saveAppState(state, storage);

    const afterShelterFull = recommendFloodSafeRoute(
      graph,
      state.shelters,
      state.startNodeId,
    );
    expect(afterShelterFull.status).toBe('route_found');
    if (afterShelterFull.status === 'route_found') {
      expect(afterShelterFull.selectedRoute.shelterId).not.toBe(initialShelterId);
      expect(afterShelterFull.selectedRoute.availableBeds).toBeGreaterThan(0);
    }

    // 5. Simulate page reload & offline cache read
    const reloaded = loadAppState(storage);
    const offlineCache = loadOfflineDirectoryCache(storage);

    expect(
      reloaded.hazards.find((h) => h.id === 'haz-e2e-1')?.status,
    ).toBe('verified');
    expect(
      offlineCache.shelters.find((s) => s.id === initialShelterId)?.status,
    ).toBe('full');
    expect(offlineCache.emergencyContacts.length).toBeGreaterThan(0);

    // 6. Reset demo restores initial state cleanly
    const { state: resetState } = resetDemoData(storage);
    expect(resetState.hazards.some((h) => h.id === 'haz-e2e-1')).toBe(false);
    expect(
      resetState.shelters.find((s) => s.id === initialShelterId)?.status,
    ).toBe('open');
  });
});
