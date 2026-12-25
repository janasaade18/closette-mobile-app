import * as Notifications from 'expo-notifications';
import {
  type Href,
  useRootNavigationState,
  useRouter,
} from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/features/auth/AuthContext';

import { reminderTarget } from './reminderTarget';

function responseKey(response: Notifications.NotificationResponse): string {
  return `${response.notification.request.identifier}:${response.notification.date}:${response.actionIdentifier}`;
}

/**
 * Listens for notification taps (both warm/background and cold start)
 * and opens the reminder's screen, with its date if it has one, once the root
 * navigator and auth are ready.
 */
export function NotificationRouter() {
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const navReady = Boolean(rootNavigationState?.key);
  const { session, loading } = useAuth();

  const pendingRouteRef = useRef<Href | null>(null);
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
    if (!session) {
      pendingRouteRef.current = null;
      return;
    }

    // Cleared only once it opens: the session can change within these 50 ms.
    const timer = setTimeout(() => {
      pendingRouteRef.current = null;
      router.replace(target);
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
      const { identifier, content } = response.notification.request;
      const route = reminderTarget(identifier, content.data);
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
        router.replace(route);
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
