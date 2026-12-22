import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/features/auth/AuthContext';
import { resolveAutoPlace } from '@/features/muse/services/autoLocation';
import {
  resolveLiveForecast,
  resolveLiveWeather,
  type LiveDayForecast,
} from '@/features/muse/services/liveWeather';
import type { MuseWeather } from '@/features/muse/services/museApi';
import {
  ensureDetectedPlace,
  getActivePlace,
  placeChipLabel,
  upsertUserPlace,
  type UserPlace,
} from '@/features/muse/services/userPlaces';

export type TodayWeatherSnapshot = {
  placeName: string | null;
  activePlace: UserPlace | null;
  weather: MuseWeather;
  temperature: number | null;
  condition: string | null;
  rainChance: number | null;
  forecastDays: LiveDayForecast[];
  hasLocation: boolean;
  /** Turned off in Settings, under Weather location. */
  weatherOff: boolean;
  error: string | null;
};

export type UseTodayWeatherResult = TodayWeatherSnapshot & {
  loading: boolean;
  refresh: (options?: { includeForecast?: boolean }) => Promise<TodayWeatherSnapshot>;
};

const EMPTY_SNAPSHOT: TodayWeatherSnapshot = {
  placeName: null,
  activePlace: null,
  weather: {},
  temperature: null,
  condition: null,
  rainChance: null,
  forecastDays: [],
  hasLocation: false,
  weatherOff: false,
  error: null,
};

/**
 * Resolve the signed-in user's active saved place (or auto-detected city) and
 * fetch live weather from Open-Meteo. Shared across Home, Today's look, and Muse.
 */
export async function fetchTodayWeather(input: {
  userId: string;
  profileLocation?: string | null;
  /** profile.weather_aware. False means: don't look up a city or its weather. */
  weatherAware?: boolean | null;
  includeForecast?: boolean;
  /** How many days to look ahead, today included (at most 16). */
  forecastDays?: number;
}): Promise<TodayWeatherSnapshot> {
  if (input.weatherAware === false) {
    return { ...EMPTY_SNAPSHOT, weatherOff: true };
  }

  let placeRow: UserPlace | null =
    (await getActivePlace(input.userId).catch(() => null)) ?? null;

  if (!placeRow) {
    const auto = await resolveAutoPlace(input.profileLocation).catch(() => null);
    if (auto && auto.latitude && auto.longitude) {
      placeRow = await ensureDetectedPlace({
        userId: input.userId,
        label: auto.label,
        latitude: auto.latitude,
        longitude: auto.longitude,
      }).catch(() => null);
    } else if (auto?.label) {
      placeRow = await upsertUserPlace({
        userId: input.userId,
        name: auto.label,
        makeActive: true,
      }).catch(() => null);
    }
  }

  const queryName =
    placeRow?.query_name ||
    placeRow?.label ||
    input.profileLocation?.trim() ||
    '';
  const coords =
    placeRow?.latitude != null && placeRow?.longitude != null
      ? {
          latitude: placeRow.latitude,
          longitude: placeRow.longitude,
          label: placeRow.label,
        }
      : null;

  if (!queryName && !coords) {
    return {
      ...EMPTY_SNAPSHOT,
      activePlace: placeRow,
      hasLocation: false,
    };
  }

  const [live, forecast] = await Promise.all([
    resolveLiveWeather(queryName, coords),
    input.includeForecast
      ? resolveLiveForecast(queryName, input.forecastDays ?? 7, coords)
      : Promise.resolve({ days: [] as LiveDayForecast[] }),
  ]);

  if (live.source === 'live' && live.weather) {
    return {
      placeName: placeRow ? placeChipLabel(placeRow) : live.label,
      activePlace: placeRow,
      weather: live.weather,
      temperature:
        typeof live.weather.temperature_c === 'number'
          ? live.weather.temperature_c
          : null,
      condition: live.weather.condition ?? null,
      rainChance: live.rainChance ?? null,
      forecastDays: forecast.days,
      hasLocation: true,
      weatherOff: false,
      error: null,
    };
  }

  return {
    placeName: placeRow ? placeChipLabel(placeRow) : queryName || null,
    activePlace: placeRow,
    weather: {},
    temperature: null,
    condition: null,
    rainChance: null,
    forecastDays: forecast.days,
    hasLocation: Boolean(queryName || coords),
    weatherOff: false,
    error: live.source === 'unavailable' ? live.reason : null,
  };
}

export function formatWeatherCondition(
  condition?: string | null,
  rainChance?: number | null,
): string | null {
  if (!condition) {
    if (typeof rainChance === 'number' && rainChance >= 40) {
      return `${rainChance}% rain`;
    }
    return null;
  }
  const normalized = condition.trim().toLowerCase();
  if (normalized === 'rain') return 'light rain';
  if (normalized === 'clear') return 'clear';
  if (normalized === 'cloudy') return 'cloudy';
  if (normalized === 'snow') return 'snow';
  if (normalized === 'cold') return 'chilly';
  return normalized;
}

export function useTodayWeather(options?: {
  includeForecast?: boolean;
  autoFetch?: boolean;
}): UseTodayWeatherResult {
  const { user, profile } = useAuth();
  const includeForecast = Boolean(options?.includeForecast);
  const autoFetch = options?.autoFetch ?? true;

  const [snapshot, setSnapshot] = useState<TodayWeatherSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(autoFetch);

  const userId = user?.id ?? null;
  const profileLocation = profile?.location ?? null;
  const weatherAware = profile?.weather_aware ?? true;

  const refresh = useCallback(
    async (override?: { includeForecast?: boolean }) => {
      if (!userId) {
        setSnapshot(EMPTY_SNAPSHOT);
        setLoading(false);
        return EMPTY_SNAPSHOT;
      }
      setLoading(true);
      try {
        const next = await fetchTodayWeather({
          userId,
          profileLocation,
          weatherAware,
          includeForecast: override?.includeForecast ?? includeForecast,
        });
        setSnapshot(next);
        return next;
      } finally {
        setLoading(false);
      }
    },
    [userId, profileLocation, weatherAware, includeForecast],
  );

  useEffect(() => {
    if (!autoFetch || !userId) {
      return;
    }
    let cancelled = false;
    fetchTodayWeather({
      userId,
      profileLocation,
      weatherAware,
      includeForecast,
    })
      .then((next) => {
        if (!cancelled) {
          setSnapshot(next);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [autoFetch, userId, profileLocation, weatherAware, includeForecast]);

  return {
    ...snapshot,
    loading,
    refresh,
  };
}
