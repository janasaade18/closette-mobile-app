import type { MuseWeather } from '@/features/muse/services/museApi';
import { fetchTodayWeather, formatWeatherCondition } from '@/features/weather/useTodayWeather';

import { daysBetween, localDateKey, type DayKey } from './dates';

/** Open-Meteo forecasts 16 days, today included. */
const LAST_FORECAST_DAY = 15;

export type DayWeather = { weather?: MuseWeather; note: string };

/** The forecast for one day, or no weather and the reason. Never throws. */
export async function fetchDayWeather(input: {
  userId: string;
  profileLocation?: string | null;
  weatherAware?: boolean | null;
  day: DayKey;
}): Promise<DayWeather> {
  const ahead = daysBetween(localDateKey(), input.day);
  if (ahead > LAST_FORECAST_DAY) {
    return { note: 'There’s no forecast that far ahead yet, so this look ignores the weather.' };
  }
  try {
    const snapshot = await fetchTodayWeather({
      userId: input.userId,
      profileLocation: input.profileLocation,
      weatherAware: input.weatherAware,
      includeForecast: ahead > 0,
      forecastDays: Math.min(LAST_FORECAST_DAY + 1, ahead + 2),
    });
    if (snapshot.weatherOff) {
      return { note: 'Weather is off in Settings, so this look ignores it.' };
    }
    if (!snapshot.hasLocation) {
      return { note: 'Set your city in Muse to match looks to the weather.' };
    }
    const weather =
      ahead === 0
        ? snapshot.weather
        : snapshot.forecastDays.find((entry) => entry.date === input.day)?.weather;
    if (typeof weather?.temperature_c !== 'number') {
      return { note: 'Couldn’t get the forecast, so this look ignores the weather.' };
    }
    const condition = formatWeatherCondition(weather.condition);
    return {
      weather,
      note: `Styled for ${weather.temperature_c}°${condition ? `, ${condition}` : ''}${
        snapshot.placeName ? ` in ${snapshot.placeName}` : ''
      }.`,
    };
  } catch {
    return { note: 'Couldn’t get the forecast, so this look ignores the weather.' };
  }
}
