import {
  SYNTHETIC_EMERGENCY_CONTACTS,
  SYNTHETIC_INITIAL_HAZARDS,
  SYNTHETIC_ROAD_GRAPH,
  SYNTHETIC_SAFE_ZONES,
  SYNTHETIC_SHELTERS,
} from '../data/syntheticData';
import type { OfflineDirectoryCache, PersistedAppState } from '../types';

export const APP_STATE_STORAGE_KEY = 'floodguard_app_state_v3';
export const OFFLINE_CACHE_STORAGE_KEY = 'floodguard_offline_cache_v3';
export const STORAGE_SCHEMA_VERSION = 3;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStorage(customStorage?: StorageLike | null): StorageLike | null {
  if (customStorage !== undefined) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createDefaultAppState(
  nowIso = new Date().toISOString(),
): PersistedAppState {
  return {
    version: STORAGE_SCHEMA_VERSION,
    role: 'citizen',
    activeShelterManagerId: 'sh-1',
    startNodeId: 'n1',
    preferredShelterId: null,
    hazards: deepClone(SYNTHETIC_INITIAL_HAZARDS),
    shelters: deepClone(SYNTHETIC_SHELTERS),
    manualBlockedEdgeIds: [],
    roadGraph: deepClone(SYNTHETIC_ROAD_GRAPH),
    safeZones: deepClone(SYNTHETIC_SAFE_ZONES),
    emergencyContacts: deepClone(SYNTHETIC_EMERGENCY_CONTACTS),
    lastSyncedAt: nowIso,
  };
}

export function buildOfflineCacheSnapshot(
  state: PersistedAppState,
  cachedAt = state.lastSyncedAt,
): OfflineDirectoryCache {
  return {
    version: STORAGE_SCHEMA_VERSION,
    cachedAt,
    isSimulated: true,
    shelters: deepClone(state.shelters),
    emergencyContacts: deepClone(state.emergencyContacts),
    roadGraph: deepClone(state.roadGraph),
    hazards: deepClone(state.hazards),
    safeZones: deepClone(state.safeZones),
    manualBlockedEdgeIds: deepClone(state.manualBlockedEdgeIds),
  };
}

export function saveAppState(
  state: PersistedAppState,
  customStorage?: StorageLike | null,
): OfflineDirectoryCache {
  const storage = resolveStorage(customStorage);
  const cacheSnapshot = buildOfflineCacheSnapshot(state);

  if (storage) {
    storage.setItem(APP_STATE_STORAGE_KEY, JSON.stringify(state));
    storage.setItem(OFFLINE_CACHE_STORAGE_KEY, JSON.stringify(cacheSnapshot));
  }

  return cacheSnapshot;
}

function isValidAppState(parsed: unknown): parsed is PersistedAppState {
  if (!parsed || typeof parsed !== 'object') return false;
  const candidate = parsed as Partial<PersistedAppState>;
  return (
    candidate.version === STORAGE_SCHEMA_VERSION &&
    Array.isArray(candidate.hazards) &&
    Array.isArray(candidate.shelters) &&
    Array.isArray(candidate.emergencyContacts) &&
    Array.isArray(candidate.safeZones) &&
    Array.isArray(candidate.manualBlockedEdgeIds) &&
    Boolean(candidate.roadGraph?.nodes) &&
    Boolean(candidate.roadGraph?.edges)
  );
}

export function loadAppState(
  customStorage?: StorageLike | null,
): PersistedAppState {
  const storage = resolveStorage(customStorage);
  if (storage) {
    try {
      const raw = storage.getItem(APP_STATE_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isValidAppState(parsed)) {
          // Ensure offline cache stays synchronized on load
          if (!storage.getItem(OFFLINE_CACHE_STORAGE_KEY)) {
            storage.setItem(
              OFFLINE_CACHE_STORAGE_KEY,
              JSON.stringify(buildOfflineCacheSnapshot(parsed)),
            );
          }
          return parsed;
        }
      }
    } catch {
      // Corrupt JSON falls back cleanly to simulated defaults
    }
  }

  const defaults = createDefaultAppState();
  saveAppState(defaults, storage);
  return defaults;
}

export function loadOfflineDirectoryCache(
  customStorage?: StorageLike | null,
): OfflineDirectoryCache {
  const storage = resolveStorage(customStorage);
  if (storage) {
    try {
      const raw = storage.getItem(OFFLINE_CACHE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<OfflineDirectoryCache>;
        if (
          parsed.version === STORAGE_SCHEMA_VERSION &&
          Array.isArray(parsed.shelters) &&
          Array.isArray(parsed.emergencyContacts) &&
          Array.isArray(parsed.hazards) &&
          Boolean(parsed.roadGraph?.nodes) &&
          Boolean(parsed.roadGraph?.edges)
        ) {
          return parsed as OfflineDirectoryCache;
        }
      }
    } catch {
      // Fall back to app state reconstruction
    }
  }

  const state = loadAppState(storage);
  return buildOfflineCacheSnapshot(state);
}

export function resetDemoData(customStorage?: StorageLike | null): {
  state: PersistedAppState;
  offlineCache: OfflineDirectoryCache;
} {
  const storage = resolveStorage(customStorage);
  const state = createDefaultAppState();
  const offlineCache = saveAppState(state, storage);
  return { state, offlineCache };
}
