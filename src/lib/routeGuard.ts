import type { AppRouteView, AuthSessionState } from '../types';

export function parseHashRoute(hash: string): AppRouteView {
  const normalized = hash.replace(/^#/, '').trim().toLowerCase();
  if (normalized === '/public' || normalized === 'public') return 'public';
  if (normalized === '/emergency-control' || normalized === 'emergency-control') {
    return 'emergency_control';
  }
  if (normalized === '/relief-centre' || normalized === 'relief-centre') {
    return 'relief_centre';
  }
  return 'landing';
}

export function routeViewToHash(view: AppRouteView): string {
  switch (view) {
    case 'public':
      return '#/public';
    case 'emergency_control':
      return '#/emergency-control';
    case 'relief_centre':
      return '#/relief-centre';
    default:
      return '#/';
  }
}

export type RouteAccessDecision =
  | { allowed: true; outcome: 'render_landing' | 'render_public' | 'render_emergency_control' | 'render_relief_centre' }
  | { allowed: false; outcome: 'loading' | 'require_login' | 'forbidden'; reason?: string };

/**
 * Enforces role-based page access exclusively from the verified `public.profiles`
 * role stored in `auth.profile`. Never trusts frontend-selected roles.
 */
export function authorizeRouteAccess(
  view: AppRouteView,
  auth: AuthSessionState,
): RouteAccessDecision {
  if (view === 'landing') {
    return { allowed: true, outcome: 'render_landing' };
  }
  if (view === 'public') {
    return { allowed: true, outcome: 'render_public' };
  }

  if (auth.status === 'loading') {
    return { allowed: false, outcome: 'loading' };
  }

  if (auth.status === 'unauthenticated' || auth.status === 'unauthorized' || !auth.profile) {
    return {
      allowed: false,
      outcome: 'require_login',
      reason: auth.errorMessage ?? 'Staff sign-in is required to open this workspace.',
    };
  }

  if (view === 'emergency_control') {
    if (auth.profile.role === 'emergency_control') {
      return { allowed: true, outcome: 'render_emergency_control' };
    }
    return {
      allowed: false,
      outcome: 'forbidden',
      reason:
        'Access denied. Your account role is Relief Centre Staff and cannot open Emergency Control.',
    };
  }

  // view === 'relief_centre'
  if (auth.profile.role === 'relief_staff') {
    return { allowed: true, outcome: 'render_relief_centre' };
  }
  return {
    allowed: false,
    outcome: 'forbidden',
    reason:
      'Access denied. Your account role is Emergency Control and cannot open Relief Centre management.',
  };
}
