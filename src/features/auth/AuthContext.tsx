import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';

import { AppState } from 'react-native';

import { notify } from '@/features/portal/dialog';
import { forgetSavedSession, readSavedSession, supabase } from '@/lib/supabase';
import { cancelAllReminders, syncReminders } from '@/features/notifications';

import { roleHome } from './roleHome';
import { forgetAccount, readSavedAccount, saveAccount } from './savedAccount';
import type { ClosetteUserProfile } from './types';
import { authErrorMessage, fetchOwnedBrand, fetchUserProfile, isOfflineError } from './userProfile';

export type ProfileStatus = 'idle' | 'loading' | 'ready' | 'missing' | 'error';

export type PostAuthRoute =
  | '/change-password'
  | '/onboarding'
  | '/home'
  | '/admin/dashboard'
  | '/admin/brands'
  | '/brand/dashboard'
  | '/brand/catalog'
  | '/portal-only'
  | '/get-the-app'
  | '/';

export type LoadedProfileResult = {
  profile: ClosetteUserProfile | null;
  status: ProfileStatus;
  isAdmin: boolean;
  brandId: string | null;
};

export function resolvePostAuthRoute(result: LoadedProfileResult): PostAuthRoute {
  if (result.status !== 'ready' || !result.profile) {
    return '/';
  }
  if (result.profile.must_change_password) {
    return '/change-password';
  }
  if (result.isAdmin || result.brandId) {
    return roleHome(result.isAdmin, result.brandId);
  }
  if (!result.profile.onboarding_completed_at) {
    return '/onboarding';
  }
  return '/home';
}

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  profile: ClosetteUserProfile | null;
  profileStatus: ProfileStatus;
  role: 'admin' | 'user';
  isAdmin: boolean;
  brandId: string | null;
  brandActive: boolean;
  loading: boolean;
  signUp: (input: {
    email: string;
    password: string;
    displayName: string;
  }) => Promise<{ needsEmailConfirmation: boolean; nextRoute: PostAuthRoute }>;
  signIn: (input: { email: string; password: string }) => Promise<PostAuthRoute>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<LoadedProfileResult>;
  setProfile: (profile: ClosetteUserProfile | null) => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfileState] = useState<ClosetteUserProfile | null>(null);
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>('idle');
  const [brandId, setBrandId] = useState<string | null>(null);
  const [brandActive, setBrandActive] = useState(false);
  const [loading, setLoading] = useState(true);

  const inFlightRef = useRef<{
    userId: string;
    promise: Promise<LoadedProfileResult>;
  } | null>(null);
  const lastAuthUserIdRef = useRef<string | null>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  /** Showing the account saved on this phone, because the server can't be reached. */
  const [offline, setOffline] = useState(false);

  const setProfile = useCallback((next: ClosetteUserProfile | null) => {
    setProfileState(next);
    setProfileStatus(next ? 'ready' : 'idle');
  }, []);

  const loadProfile = useCallback(
    async (
      userId: string,
      options?: { force?: boolean },
    ): Promise<LoadedProfileResult> => {
      if (!options?.force && inFlightRef.current?.userId === userId) {
        return inFlightRef.current.promise;
      }

      const showing = profileRef.current?.id === userId;
      if (!showing) setProfileStatus('loading');

      const promise = (async (): Promise<LoadedProfileResult> => {
        try {
          const next = await fetchUserProfile(userId);
          if (!next) {
            setProfileState(null);
            setBrandId(null);
            setBrandActive(false);
            setProfileStatus('missing');
            return {
              profile: null,
              status: 'missing',
              isAdmin: false,
              brandId: null,
            };
          }

          if (next.disabled_at) {
            await supabase.auth.signOut().catch(() => undefined);
            setSession(null);
            setUser(null);
            setProfileState(null);
            setBrandId(null);
            setBrandActive(false);
            setProfileStatus('idle');
            throw new Error(
              'This account has been deactivated. Contact Closette support.',
            );
          }

          const owned = await fetchOwnedBrand(userId);
          const nextBrandId = owned?.id ?? null;
          setProfileState(next);
          void syncReminders(next);
          setBrandId(nextBrandId);
          setBrandActive(owned?.isActive ?? false);
          setProfileStatus('ready');
          setOffline(false);
          void saveAccount({
            profile: next,
            brandId: nextBrandId,
            brandActive: owned?.isActive ?? false,
          });
          return {
            profile: next,
            status: 'ready',
            isAdmin: next.role === 'admin',
            brandId: nextBrandId,
          };
        } catch (error) {
          if (
            error instanceof Error &&
            error.message.toLowerCase().includes('deactivated')
          ) {
            throw error;
          }
          const saved = isOfflineError(error) ? await readSavedAccount(userId) : null;
          if (saved) {
            // Keep what is on screen: a new copy would make every page load again.
            if (!showing) {
              setProfileState(saved.profile);
              setBrandId(saved.brandId);
              setBrandActive(saved.brandActive);
            }
            setProfileStatus('ready');
            setOffline(true);
            return {
              profile: saved.profile,
              status: 'ready',
              isAdmin: saved.profile.role === 'admin',
              brandId: saved.brandId,
            };
          }
          console.warn('Failed to load Closette profile', authErrorMessage(error));
          setProfileState(null);
          setBrandId(null);
          setBrandActive(false);
          setProfileStatus('error');
          return {
            profile: null,
            status: 'error',
            isAdmin: false,
            brandId: null,
          };
        } finally {
          if (inFlightRef.current?.userId === userId) {
            inFlightRef.current = null;
          }
        }
      })();

      inFlightRef.current = { userId, promise };
      return promise;
    },
    [],
  );

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        const nextSession =
          data.session ?? (error && isOfflineError(error) ? await readSavedSession() : null);
        if (!mounted) return;
        const nextUser = nextSession?.user ?? null;
        setSession(nextSession);
        setUser(nextUser);
        lastAuthUserIdRef.current = nextUser?.id ?? null;
        if (nextUser) {
          void loadProfile(nextUser.id)
            // Only a switched-off account ends up here. They were just signed out.
            .catch((err: unknown) => notify('You’re signed out', authErrorMessage(err)))
            .finally(() => {
              if (mounted) setLoading(false);
            });
        } else {
          setProfileStatus('idle');
          setLoading(false);
        }
      })
      .catch((error) => {
        console.warn('Failed to restore session', authErrorMessage(error));
        if (mounted) setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        if (event === 'INITIAL_SESSION') {
          return;
        }
        const nextUser = nextSession?.user ?? null;
        setSession(nextSession);
        setUser(nextUser);

        if (nextUser) {
          const isNewUser = lastAuthUserIdRef.current !== nextUser.id;
          lastAuthUserIdRef.current = nextUser.id;
          if (isNewUser || event === 'USER_UPDATED') {
            // Signing in shows the reason itself.
            void loadProfile(nextUser.id).catch(() => undefined);
          }
        } else {
          lastAuthUserIdRef.current = null;
          setOffline(false);
          void forgetAccount();
          setProfileState(null);
          setBrandId(null);
          setBrandActive(false);
          setProfileStatus('idle');
          void cancelAllReminders();
        }
      },
    );

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadProfile]);

  // Back online: load the account again.
  const userId = user?.id;
  useEffect(() => {
    if (!offline || !userId) return;
    const retry = () => void loadProfile(userId).catch(() => undefined);
    const timer = setInterval(retry, 30_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') retry();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [offline, userId, loadProfile]);

  const signUp = useCallback(
    async (input: { email: string; password: string; displayName: string }) => {
      const { data, error } = await supabase.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          data: {
            display_name: input.displayName.trim(),
          },
        },
      });

      if (error) {
        throw error;
      }

      // With email confirmation on, existing emails often return a user with
      // empty identities and no session instead of a hard error.
      const identities = data.user?.identities ?? [];
      if (data.user && identities.length === 0) {
        throw new Error('User already registered');
      }

      if (data.session?.user) {
        lastAuthUserIdRef.current = data.session.user.id;
        setSession(data.session);
        setUser(data.session.user);
        const loaded = await loadProfile(data.session.user.id, { force: true });
        return {
          needsEmailConfirmation: false,
          nextRoute: resolvePostAuthRoute(loaded),
        };
      }

      return {
        needsEmailConfirmation: true,
        nextRoute: '/' as PostAuthRoute,
      };
    },
    [loadProfile],
  );

  const signIn = useCallback(
    async (input: { email: string; password: string }) => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: input.email.trim(),
        password: input.password,
      });

      if (error) {
        throw error;
      }

      if (data.user) {
        lastAuthUserIdRef.current = data.user.id;
        setSession(data.session);
        setUser(data.user);
        const loaded = await loadProfile(data.user.id, { force: true });
        return resolvePostAuthRoute(loaded);
      }

      return '/' as PostAuthRoute;
    },
    [loadProfile],
  );

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      if (!isOfflineError(error)) throw error;
      await forgetSavedSession();
    }
    await forgetAccount();
    setOffline(false);
    await cancelAllReminders();
    lastAuthUserIdRef.current = null;
    setSession(null);
    setUser(null);
    setProfileState(null);
    setBrandId(null);
    setBrandActive(false);
    setProfileStatus('idle');
  }, []);

  const refreshProfile = useCallback(async (): Promise<LoadedProfileResult> => {
    const currentUserId = user?.id;
    if (!currentUserId) {
      setProfileState(null);
      setProfileStatus('idle');
      return {
        profile: null,
        status: 'idle',
        isAdmin: false,
        brandId: null,
      };
    }
    return loadProfile(currentUserId, { force: true });
  }, [loadProfile, user]);

  const value = useMemo(
    () => ({
      session,
      user,
      profile,
      profileStatus,
      role: (profile?.role === 'admin' ? 'admin' : 'user') as 'admin' | 'user',
      isAdmin: profile?.role === 'admin',
      brandId,
      brandActive,
      loading,
      signUp,
      signIn,
      signOut,
      refreshProfile,
      setProfile,
    }),
    [
      session,
      user,
      profile,
      profileStatus,
      brandId,
      brandActive,
      loading,
      signUp,
      signIn,
      signOut,
      refreshProfile,
      setProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
