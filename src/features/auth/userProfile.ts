import type { UserPreferences } from '@/onboarding/models/UserPreferences';

import { supabase } from '@/lib/supabase';

import type { ClosetteUserProfile, OnboardingProfileInput } from './types';

export async function fetchUserProfile(userId: string) {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data as ClosetteUserProfile | null;
}

export async function fetchOwnedBrand(userId: string) {
  const { data, error } = await supabase
    .from('brands')
    .select('id, is_active')
    .eq('owner_user_id', userId)
    .maybeSingle();

  if (error) {
    console.warn('Failed to load owned brand', error.message);
    return null;
  }

  if (!data?.id) return null;
  return { id: data.id, isActive: Boolean(data.is_active) };
}

export async function saveOnboardingProfile(
  userId: string,
  preferences: UserPreferences,
) {
  const payload: OnboardingProfileInput = {
    display_name: preferences.name?.trim() || null,
    age_range: preferences.ageRange ?? null,
    gender: preferences.gender ?? null,
    location: preferences.location ?? null,
    preferred_units: preferences.preferredUnits ?? null,
    height_cm: preferences.heightCm ?? null,
    top_size: preferences.topSize ?? null,
    bottom_size: preferences.bottomSize ?? null,
    accent_color: preferences.accentColor ?? null,
    photo_url: preferences.photoUri ?? null,
    weather_aware: Boolean(preferences.weatherAware),
    preferred_styles: preferences.preferredStyles ?? [],
    preferred_colors: preferences.preferredColors ?? [],
    common_occasions: preferences.commonOccasions ?? [],
    onboarding_completed_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('users')
    .update(payload)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return data as ClosetteUserProfile;
}

/** Persist home city from Muse chat (set_home_location) onto the user profile. */
export async function saveUserHomeLocation(userId: string, location: string) {
  const cleaned = location.trim();
  if (!cleaned) {
    throw new Error('Location is required');
  }
  const { data, error } = await supabase
    .from('users')
    .update({
      location: cleaned,
      weather_aware: true,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return data as ClosetteUserProfile;
}

/** Settings the user can change after onboarding. */
export async function saveProfileSettings(
  userId: string,
  patch: Partial<
    Pick<
      ClosetteUserProfile,
      | 'preferred_styles'
      | 'preferred_colors'
      | 'common_occasions'
      | 'top_size'
      | 'bottom_size'
      | 'height_cm'
      | 'weather_aware'
      | 'accent_color'
    >
  >,
) {
  const { data, error } = await supabase
    .from('users')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return data as ClosetteUserProfile;
}

/** Persist daily morning outfit reminder preferences on public.users. */
export async function saveMorningReminderPreferences(
  userId: string,
  input: {
    morning_reminder_enabled: boolean;
    morning_reminder_time: string;
  },
) {
  const { data, error } = await supabase
    .from('users')
    .update({
      morning_reminder_enabled: input.morning_reminder_enabled,
      morning_reminder_time: input.morning_reminder_time,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return data as ClosetteUserProfile;
}

export function authErrorMessage(error: unknown) {
  if (!error || typeof error !== 'object') {
    return 'Something went wrong. Try again.';
  }

  const message =
    'message' in error && typeof error.message === 'string'
      ? error.message
      : 'Something went wrong. Try again.';

  const lower = message.toLowerCase();
  if (
    lower.includes('banned') ||
    lower.includes('deactivated') ||
    lower.includes('account has been disabled') ||
    lower.includes('user is disabled')
  ) {
    return 'This account has been deactivated. Contact Closette support.';
  }
  if (
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('fetch failed') ||
    lower.includes('load failed') ||
    lower.includes('network error') ||
    lower.includes('econnrefused') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('offline')
  ) {
    return "Can't reach Closette. Check your connection.";
  }
  if (lower.includes('invalid login credentials')) {
    return 'Wrong email or password.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'That email already has an account. Sign in instead.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters.';
  }
  if (lower.includes('unable to validate email') || lower.includes('invalid email')) {
    return 'Enter a valid email address.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirm your email, then sign in again.';
  }
  if (
    lower.includes('token has expired') ||
    lower.includes('otp') ||
    lower.includes('invalid token')
  ) {
    return 'That code is invalid or has expired. Request a new one.';
  }
  if (lower.includes('email rate limit exceeded') || lower.includes('over_email_send_rate_limit')) {
    return 'Too many emails sent. Wait a moment and try again.';
  }
  return message;
}
