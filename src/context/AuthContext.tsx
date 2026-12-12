import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseClient';
import {
  authorizeRouteAccess,
  parseHashRoute,
  routeViewToHash,
  type RouteAccessDecision,
} from '../lib/routeGuard';
import { fetchStaffProfile, signInStaff, type LoginResult } from '../services/authService';
import type { AppRouteView, AuthSessionState } from '../types';

interface AuthContextValue {
  auth: AuthSessionState;
  supabaseConfigured: boolean;
  routeView: AppRouteView;
  routeDecision: RouteAccessDecision;
  navigateTo: (view: AppRouteView) => void;
  login: (email: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = getSupabaseClient();
  const supabaseConfigured = isSupabaseConfigured() && supabase !== null;

  const [routeView, setRouteView] = useState<AppRouteView>(() =>
    typeof window !== 'undefined' ? parseHashRoute(window.location.hash) : 'landing',
  );

  const [auth, setAuth] = useState<AuthSessionState>(() => ({
    status: supabaseConfigured ? 'loading' : 'unauthenticated',
    userId: null,
    email: null,
    profile: null,
    errorMessage: supabaseConfigured
      ? null
      : 'Supabase environment variables (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) are not configured.',
  }));

  const navigateTo = useCallback((view: AppRouteView) => {
    setRouteView(view);
    if (typeof window !== 'undefined') {
      const nextHash = routeViewToHash(view);
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // Sync browser back/forward or manual URL hash edits
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      setRouteView(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Restore session on page refresh and subscribe to auth state changes
  useEffect(() => {
    if (!supabase) return;
    let active = true;

    const resolveSessionUser = async (userId: string, email: string | null) => {
      const { profile, error } = await fetchStaffProfile(supabase, userId, email);
      if (!active) return;
      if (!profile) {
        await supabase.auth.signOut();
        if (!active) return;
        setAuth({
          status: 'unauthorized',
          userId: null,
          email: null,
          profile: null,
          errorMessage:
            error ??
            'Access denied: Account has no valid role in public.profiles.',
        });
        return;
      }
      setAuth({
        status: 'authenticated',
        userId: profile.id,
        email: profile.email ?? email,
        profile,
        errorMessage: null,
      });
    };

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.session?.user) {
        setAuth({
          status: 'unauthenticated',
          userId: null,
          email: null,
          profile: null,
          errorMessage: null,
        });
        return;
      }
      void resolveSessionUser(
        data.session.user.id,
        data.session.user.email ?? null,
      );
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!active) return;
        if (!session?.user) {
          setAuth({
            status: 'unauthenticated',
            userId: null,
            email: null,
            profile: null,
            errorMessage: null,
          });
          return;
        }
        void resolveSessionUser(session.user.id, session.user.email ?? null);
      },
    );

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [supabase]);

  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      if (!supabase) {
        return {
          ok: false,
          error: 'Supabase authentication is not configured in .env.',
        };
      }

      const result = await signInStaff(supabase, email, password);
      if (!result.ok) {
        setAuth({
          status: result.unauthorized ? 'unauthorized' : 'unauthenticated',
          userId: null,
          email: null,
          profile: null,
          errorMessage: result.error,
        });
        return result;
      }

      setAuth({
        status: 'authenticated',
        userId: result.profile.id,
        email: result.profile.email,
        profile: result.profile,
        errorMessage: null,
      });

      // Role-based redirect exclusively from verified public.profiles.role
      if (result.profile.role === 'emergency_control') {
        navigateTo('emergency_control');
      } else {
        navigateTo('relief_centre');
      }

      return result;
    },
    [navigateTo, supabase],
  );

  const logout = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setAuth({
      status: 'unauthenticated',
      userId: null,
      email: null,
      profile: null,
      errorMessage: null,
    });
    navigateTo('landing');
  }, [navigateTo, supabase]);

  const clearAuthError = useCallback(() => {
    setAuth((prev) => ({ ...prev, errorMessage: null }));
  }, []);

  const routeDecision = authorizeRouteAccess(routeView, auth);

  return (
    <AuthContext.Provider
      value={{
        auth,
        supabaseConfigured,
        routeView,
        routeDecision,
        navigateTo,
        login,
        logout,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
