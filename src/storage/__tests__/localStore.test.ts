import { describe, expect, it } from 'vitest';
import {
  APP_STATE_STORAGE_KEY,
  OFFLINE_CACHE_STORAGE_KEY,
  loadAppState,
  loadOfflineDirectoryCache,
  resetDemoData,
  saveAppState,
  type StorageLike,
} from '../localStore';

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

describe('LocalStorage persistence and offline caching', () => {
  it('hydrates default simulated data and populates offline cache on first load', () => {
    const storage = createMemoryStorage();
    const state = loadAppState(storage);

    expect(state.shelters.length).toBeGreaterThan(0);
    expect(state.roadGraph.edges.length).toBeGreaterThan(0);
    expect(storage.getItem(APP_STATE_STORAGE_KEY)).not.toBeNull();
    expect(storage.getItem(OFFLINE_CACHE_STORAGE_KEY)).not.toBeNull();
  });

  it('persists shelter updates, verified hazards, and role data across simulated refresh', () => {
    const storage = createMemoryStorage();
    const initial = loadAppState(storage);

    const updatedShelters = initial.shelters.map((s) =>
      s.id === 'sh-1'
        ? { ...s, occupiedBeds: s.totalBeds, status: 'full' as const, foodSupplyUnits: 99 }
        : s,
    );

    const nextState = {
      ...initial,
      role: 'admin' as const,
      shelters: updatedShelters,
      hazards: [
        ...initial.hazards,
        {
          id: 'haz-persisted',
          title: 'Persisted Bridge Flood',
          type: 'bridge_submerged' as const,
          severity: 'critical' as const,
          status: 'verified' as const,
          lat: 13.065,
          lng: 80.251,
          affectedEdgeIds: ['e18'],
          snapDistanceMeters: 12,
          description: 'Survived reload',
          reportedBy: 'Citizen',
          reportedAt: '2026-12-12T12:00:00Z',
          photoDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
          photoName: 'flood-bridge.jpg',
          isSimulated: true,
        },
      ],
      lastSyncedAt: '2026-12-12T12:01:00Z',
    };

    saveAppState(nextState, storage);

    // Simulate page refresh by reading back from the same storage instance
    const reloadedState = loadAppState(storage);
    const reloadedOfflineCache = loadOfflineDirectoryCache(storage);

    expect(reloadedState.role).toBe('admin');
    expect(reloadedState.shelters.find((s) => s.id === 'sh-1')?.status).toBe('full');
    expect(reloadedState.shelters.find((s) => s.id === 'sh-1')?.foodSupplyUnits).toBe(99);
    expect(reloadedState.hazards.some((h) => h.id === 'haz-persisted')).toBe(true);
    expect(
      reloadedState.hazards.find((h) => h.id === 'haz-persisted')?.photoDataUrl,
    ).toBe('data:image/jpeg;base64,/9j/4AAQSkZJRg==');

    // Offline cache must mirror the latest shelter directory, contacts, graph, and hazards
    expect(reloadedOfflineCache.cachedAt).toBe('2026-12-12T12:01:00Z');
    expect(reloadedOfflineCache.shelters.find((s) => s.id === 'sh-1')?.status).toBe('full');
    expect(reloadedOfflineCache.hazards.some((h) => h.id === 'haz-persisted')).toBe(true);
    expect(reloadedOfflineCache.emergencyContacts.length).toBeGreaterThan(0);
    expect(reloadedOfflineCache.roadGraph.edges.length).toBe(initial.roadGraph.edges.length);
  });

  it('recovers cleanly from corrupt LocalStorage payloads and supports demo reset', () => {
    const storage = createMemoryStorage();
    storage.setItem(APP_STATE_STORAGE_KEY, '{not-valid-json');

    const recovered = loadAppState(storage);
    expect(recovered.hazards.some((h) => h.id === 'haz-1')).toBe(true);

    const mutated = {
      ...recovered,
      manualBlockedEdgeIds: ['e1', 'e2'],
    };
    saveAppState(mutated, storage);
    expect(loadAppState(storage).manualBlockedEdgeIds).toEqual(['e1', 'e2']);

    const { state: resetState } = resetDemoData(storage);
    expect(resetState.manualBlockedEdgeIds).toEqual([]);
    expect(loadAppState(storage).manualBlockedEdgeIds).toEqual([]);
  });
});
