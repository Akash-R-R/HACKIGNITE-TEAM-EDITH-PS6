import type { SupabaseClient } from '@supabase/supabase-js';
import type { StaffProfile, StaffRole } from '../types';

export function isValidStaffRole(role: unknown): role is StaffRole {
  return role === 'emergency_control' || role === 'relief_staff';
}

export function parseStaffProfile(raw: unknown): StaffProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.id !== 'string' || !row.id) return null;
  if (!isValidStaffRole(row.role)) return null;

  return {
    id: row.id,
    email: typeof row.email === 'string' ? row.email : null,
    role: row.role,
    assignedCentreId:
      typeof row.assigned_centre_id === 'string' && row.assigned_centre_id.trim()
        ? row.assigned_centre_id
        : row.role === 'relief_staff'
          ? 'sh-1'
          : null,
  };
}

export async function fetchStaffProfile(
  client: SupabaseClient,
  userId: string,
  fallbackEmail?: string | null,
): Promise<{ profile: StaffProfile | null; error: string | null }> {
  let { data, error } = await client
    .from('profiles')
    .select('id, email, role, assigned_centre_id')
    .eq('id', userId)
    .maybeSingle();

  // Backwards-compatible query if existing `profiles` table only has `(id, role)`
  if (error && (error.code === '42703' || /column .* does not exist/i.test(error.message))) {
    const fallback = await client
      .from('profiles')
      .select('id, role')
      .eq('id', userId)
      .maybeSingle();
    data = fallback.data
      ? {
          id: fallback.data.id,
          role: fallback.data.role,
          email: fallbackEmail ?? null,
          assigned_centre_id: null,
        }
      : null;
    error = fallback.error;
  }

  if (error) {
    return {
      profile: null,
      error: `Unable to verify staff profile: ${error.message}`,
    };
  }

  const parsed = parseStaffProfile(data);
  if (!parsed) {
    return {
      profile: null,
      error:
        'Access denied: This account does not have an authorised FLOODGUARD staff profile (emergency_control or relief_staff).',
    };
  }

  if (!parsed.email && fallbackEmail) {
    parsed.email = fallbackEmail;
  }

  return { profile: parsed, error: null };
}

export type LoginResult =
  | { ok: true; profile: StaffProfile }
  | { ok: false; unauthorized?: boolean; error: string };

export async function signInStaff(
  client: SupabaseClient,
  email: string,
  password: string,
): Promise<LoginResult> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    return { ok: false, error: 'Enter both email and password.' };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error || !data.user) {
    return {
      ok: false,
      error: error?.message || 'Invalid email or password.',
    };
  }

  const { profile, error: profileError } = await fetchStaffProfile(
    client,
    data.user.id,
    data.user.email ?? cleanEmail,
  );

  if (!profile) {
    // Immediately revoke session if account has no valid staff profile/role
    await client.auth.signOut();
    return {
      ok: false,
      unauthorized: true,
      error:
        profileError ??
        'Access denied: Your account is not authorised for FLOODGUARD staff access.',
    };
  }

  return { ok: true, profile };
}
