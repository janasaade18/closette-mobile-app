import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/features/auth/AuthContext';

import { syncEventReminders } from './eventReminders';

/**
 * Updates the event reminders on sign-in, when the app starts, when it comes
 * back to the front, and when the switch in Settings changes. Coming back also
 * picks up changes from another phone and a new time zone.
 */
export function EventReminderSync() {
  const { user, profile } = useAuth();
  const userId = profile && profile.id === user?.id ? profile.id : null;
  const enabled = profile?.event_reminders_enabled ?? true;

  useEffect(() => {
    if (!userId) return;
    const sync = () => void syncEventReminders(userId, { event_reminders_enabled: enabled });
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => subscription.remove();
  }, [userId, enabled]);

  return null;
}
