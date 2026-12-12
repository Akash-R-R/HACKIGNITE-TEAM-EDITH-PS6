import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  authorizeRouteAccess,
  parseHashRoute,
  routeViewToHash,
} from '../routeGuard';
import { normalizeSupabaseUrl } from '../supabaseClient';
import { fetchStaffProfile, signInStaff } from '../../services/authService';
import {
  fetchSharedOperationalData,
  updateHazardReviewInDb,
  updateReliefCentreInDb,
  upsertPrivateCentreNotes,
  upsertRoadClosureInDb,
} from '../../services/supabaseDataService';
import {
  loadAppState,
  saveAppState,
  type StorageLike,
} from '../../storage/localStore';
import type { AuthSessionState, Shelter } from '../../types';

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

function createMockProfileClient(options: {
  signInError?: string;
  userId?: string;
  userEmail?: string;
  profileRow?: Record<string, unknown> | null;
  profileError?: { code?: string; message: string } | null;
}) {
  const signOut = vi.fn().mockResolvedValue({ error: null });
  const signInWithPassword = vi.fn().mockResolvedValue(
    options.signInError
      ? { data: { user: null, session: null }, error: { message: options.signInError } }
      : {
          data: {
            user: {
              id: options.userId ?? 'user-1',
              email: options.userEmail ?? 'staff@floodguard.local',
              // Deliberately attempt privilege escalation in user_metadata;
              // authService MUST ignore this and read only public.profiles.role.
              user_metadata: { role: 'emergency_control' },
            },
            session: { access_token: 'tok' },
          },
          error: null,
        },
  );

  const maybeSingle = vi.fn().mockResolvedValue({
    data: options.profileRow ?? null,
    error: options.profileError ?? null,
  });

  const from = vi.fn().mockReturnValue({
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle,
      }),
    }),
  });

  const client = {
    auth: { signInWithPassword, signOut },
    from,
  } as unknown as SupabaseClient;

  return { client, signOut, signInWithPassword };
}

describe('FLOODGUARD Authentication, Route Guards & RLS Enforcement', () => {
  let memoryStorage: StorageLike;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
  });

  it('normalizes Supabase URLs cleanly (including /rest/v1/ suffix)', () => {
    expect(normalizeSupabaseUrl('https://abcxyz.supabase.co/rest/v1/')).toBe(
      'https://abcxyz.supabase.co',
    );
    expect(normalizeSupabaseUrl('https://abcxyz.supabase.co')).toBe(
      'https://abcxyz.supabase.co',
    );
    expect(normalizeSupabaseUrl('')).toBeNull();
    expect(normalizeSupabaseUrl('not-a-url')).toBeNull();
  });

  it('1. Public users access Central Home and Public Citizen portal without logging in', () => {
    const loggedOut: AuthSessionState = {
      status: 'unauthenticated',
      userId: null,
      email: null,
      profile: null,
      errorMessage: null,
    };

    expect(parseHashRoute('#/')).toBe('landing');
    expect(parseHashRoute('#/public')).toBe('public');
    expect(authorizeRouteAccess('landing', loggedOut)).toEqual({
      allowed: true,
      outcome: 'render_landing',
    });
    expect(authorizeRouteAccess('public', loggedOut)).toEqual({
      allowed: true,
      outcome: 'render_public',
    });
  });

  it('2 & 3. Authorises emergency_control and relief_staff only from public.profiles', () => {
    const emergencyAuth: AuthSessionState = {
      status: 'authenticated',
      userId: 'u-ec',
      email: 'control@hubballi.gov',
      profile: {
        id: 'u-ec',
        email: 'control@hubballi.gov',
        role: 'emergency_control',
        assignedCentreId: null,
      },
      errorMessage: null,
    };

    const reliefAuth: AuthSessionState = {
      status: 'authenticated',
      userId: 'u-rc',
      email: 'shelter@hubballi.gov',
      profile: {
        id: 'u-rc',
        email: 'shelter@hubballi.gov',
        role: 'relief_staff',
        assignedCentreId: 'sh-1',
      },
      errorMessage: null,
    };

    expect(authorizeRouteAccess('emergency_control', emergencyAuth)).toEqual({
      allowed: true,
      outcome: 'render_emergency_control',
    });
    expect(authorizeRouteAccess('relief_centre', reliefAuth)).toEqual({
      allowed: true,
      outcome: 'render_relief_centre',
    });
  });

  it('4 & 5. Blocks direct URL cross-role access between Emergency Control and Relief Staff', () => {
    const emergencyAuth: AuthSessionState = {
      status: 'authenticated',
      userId: 'u-ec',
      email: 'control@hubballi.gov',
      profile: {
        id: 'u-ec',
        email: 'control@hubballi.gov',
        role: 'emergency_control',
        assignedCentreId: null,
      },
      errorMessage: null,
    };

    const reliefAuth: AuthSessionState = {
      status: 'authenticated',
      userId: 'u-rc',
      email: 'shelter@hubballi.gov',
      profile: {
        id: 'u-rc',
        email: 'shelter@hubballi.gov',
        role: 'relief_staff',
        assignedCentreId: 'sh-1',
      },
      errorMessage: null,
    };

    const ecToRelief = authorizeRouteAccess('relief_centre', emergencyAuth);
    expect(ecToRelief.allowed).toBe(false);
    expect(ecToRelief.outcome).toBe('forbidden');

    const rcToControl = authorizeRouteAccess('emergency_control', reliefAuth);
    expect(rcToControl.allowed).toBe(false);
    expect(rcToControl.outcome).toBe('forbidden');
  });

  it('6. Blocks logged-out direct access to protected routes and redirects logout cleanly to Home', () => {
    const loggedOut: AuthSessionState = {
      status: 'unauthenticated',
      userId: null,
      email: null,
      profile: null,
      errorMessage: null,
    };

    expect(parseHashRoute('#/emergency-control')).toBe('emergency_control');
    expect(parseHashRoute('#/relief-centre')).toBe('relief_centre');

    expect(authorizeRouteAccess('emergency_control', loggedOut).outcome).toBe(
      'require_login',
    );
    expect(authorizeRouteAccess('relief_centre', loggedOut).outcome).toBe(
      'require_login',
    );
    expect(routeViewToHash('landing')).toBe('#/');
  });

  it('7. Ignores tampered user_metadata roles and denies accounts without a valid public.profiles row', async () => {
    const { client: reliefClient } = createMockProfileClient({
      userId: 'u-rc',
      userEmail: 'relief@hubballi.gov',
      profileRow: {
        id: 'u-rc',
        email: 'relief@hubballi.gov',
        role: 'relief_staff',
        assigned_centre_id: 'sh-2',
      },
    });

    const loginRes = await signInStaff(
      reliefClient,
      'relief@hubballi.gov',
      'Secret123!',
    );
    expect(loginRes.ok).toBe(true);
    if (loginRes.ok) {
      // user_metadata claimed emergency_control, but verified profile says relief_staff
      expect(loginRes.profile.role).toBe('relief_staff');
      expect(loginRes.profile.assignedCentreId).toBe('sh-2');
    }

    // Missing profile or invalid role causes immediate signOut and access denial
    const { client: rogueClient, signOut } = createMockProfileClient({
      userId: 'u-rogue',
      profileRow: { id: 'u-rogue', role: 'citizen_admin' },
    });
    const deniedRes = await signInStaff(
      rogueClient,
      'rogue@hubballi.gov',
      'Secret123!',
    );
    expect(deniedRes.ok).toBe(false);
    expect(signOut).toHaveBeenCalledTimes(1);

    // Fallback query works if legacy profiles table only has (id, role)
    const legacyMaybeSingle = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: { code: '42703', message: 'column assigned_centre_id does not exist' },
      })
      .mockResolvedValueOnce({
        data: { id: 'u-legacy', role: 'emergency_control' },
        error: null,
      });

    const legacyClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: legacyMaybeSingle,
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const { profile, error } = await fetchStaffProfile(
      legacyClient,
      'u-legacy',
      'control@hubballi.gov',
    );
    expect(error).toBeNull();
    expect(profile?.role).toBe('emergency_control');
    expect(profile?.email).toBe('control@hubballi.gov');
  });

  it('8. Handles database RLS denials and missing-table fallback without breaking LocalStorage offline mode', async () => {
    const rlsRejectedClient = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'hazard_reports' || table === 'relief_centres') {
          return {
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                error: {
                  code: '42501',
                  message: 'new row violates row-level security policy',
                },
              }),
            }),
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: null,
                error: { code: 'PGRST205', message: 'table not found' },
              }),
            }),
          };
        }
        return {
          upsert: vi.fn().mockResolvedValue({
            error: {
              code: '42501',
              message: 'new row violates row-level security policy',
            },
          }),
          select: vi.fn().mockResolvedValue({
            data: null,
            error: { code: 'PGRST205', message: 'table not found' },
          }),
        };
      }),
    } as unknown as SupabaseClient;

    // Missing tables gracefully indicate fallback so LocalStorage continues working
    const sync = await fetchSharedOperationalData(rlsRejectedClient);
    expect(sync.available).toBe(false);
    expect(sync.reason).toContain('LocalStorage');

    // Unauthorised writes return clean RLS failure objects instead of throwing
    const hazWrite = await updateHazardReviewInDb(
      rlsRejectedClient,
      'haz-1',
      'verified',
      'Attempted by relief_staff',
    );
    expect(hazWrite.ok).toBe(false);
    expect(hazWrite.error).toContain('row-level security');

    const closureWrite = await upsertRoadClosureInDb(
      rlsRejectedClient,
      'e10',
      true,
      'Unauthorised test',
      'u-rc',
    );
    expect(closureWrite.ok).toBe(false);

    const shelterSample: Shelter = loadAppState(memoryStorage).shelters[0];
    const centreWrite = await updateReliefCentreInDb(
      rlsRejectedClient,
      shelterSample,
    );
    expect(centreWrite.ok).toBe(false);

    const privateNoteWrite = await upsertPrivateCentreNotes(
      rlsRejectedClient,
      'sh-1',
      'Unauthorised access by emergency_control',
      5,
      'u-ec',
    );
    expect(privateNoteWrite.ok).toBe(false);

    // LocalStorage offline persistence remains intact
    const initial = loadAppState(memoryStorage);
    saveAppState(
      {
        ...initial,
        startNodeId: 'n4',
      },
      memoryStorage,
    );
    expect(loadAppState(memoryStorage).startNodeId).toBe('n4');
  });
});
