import * as Notifications from 'expo-notifications';
import {
  type Href,
  useRootNavigationState,
  useRouter,
} from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/features/auth/AuthContext';

import { MORNING_OUTFIT_IDENTIFIER } from './reminders';

function extractRoute(
  response: Notifications.NotificationResponse | null,
): string | null {
  if (!response) return null;
  const rawData = response.notification.request.content.data as unknown;

  let parsed: Record<string, unknown> | null = null;
  if (typeof rawData === 'string') {
    try {
      const obj = JSON.parse(rawData) as unknown;
      if (obj && typeof obj === 'object') {
        parsed = obj as Record<string, unknown>;
      }
    } catch {
      parsed = null;
    }
  } else if (rawData && typeof rawData === 'object') {
    parsed = rawData as Record<string, unknown>;
  }

  const route = parsed?.route;
  if (typeof route === 'string' && route.startsWith('/')) {
    return route;
  }

  // Fallback for the fixed morning outfit reminder if Android strips custom data.
  if (response.notification.request.identifier === MORNING_OUTFIT_IDENTIFIER) {
    return '/home';
  }

  return null;
}

function responseKey(response: Notifications.NotificationResponse): string {
  return `${response.notification.request.identifier}:${response.notification.date}:${response.actionIdentifier}`;
}

/**
 * Listens for notification taps (both warm/background and cold start)
 * and navigates to `data.route` once the root navigator and auth are ready.
 */
export function NotificationRouter() {
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const navReady = Boolean(rootNavigationState?.key);
  const { session, loading } = useAuth();

  const pendingRouteRef = useRef<string | null>(null);
  const handledKeyRef = useRef<string | null>(null);
  const stateRef = useRef({
    navReady,
    loading,
    hasSession: Boolean(session),
  });

  useEffect(() => {
    stateRef.current = {
      navReady,
      loading,
      hasSession: Boolean(session),
    };

    if (!navReady || loading || !pendingRouteRef.current) {
      return;
    }

    const target = pendingRouteRef.current;
    pendingRouteRef.current = null;
    if (!session) {
      return;
    }

    const timer = setTimeout(() => {
      router.replace(target as Href);
    }, 50);
    return () => clearTimeout(timer);
  }, [navReady, loading, session, router]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    const handleResponse = (
      response: Notifications.NotificationResponse | null,
      isColdStart = false,
    ) => {
      if (!response) return;
      const key = responseKey(response);
      if (handledKeyRef.current === key) return;
      const route = extractRoute(response);
      if (!route) return;
      handledKeyRef.current = key;

      if (isColdStart && Notifications.clearLastNotificationResponseAsync) {
        void Notifications.clearLastNotificationResponseAsync().catch(
          () => undefined,
        );
      }

      const {
        navReady: isNavReady,
        loading: isLoading,
        hasSession,
      } = stateRef.current;

      if (!isNavReady || isLoading) {
        pendingRouteRef.current = route;
        return;
      }
      if (!hasSession) {
        return;
      }

      // Small delay lets Android finish resuming the Activity before switching routes.
      setTimeout(() => {
        router.replace(route as Href);
      }, 50);
    };

    // Cold-start tap
    Notifications.getLastNotificationResponseAsync()
      .then((res) => handleResponse(res, true))
      .catch(() => undefined);

    // Foreground / background tap
    const subscription = Notifications.addNotificationResponseReceivedListener(
      (res) => handleResponse(res, false),
    );

    return () => {
      subscription.remove();
    };
  }, [router]);

  return null;
}
