import type { ClosetIcon } from '@/components/closet';

export function weatherIcon(condition?: string | null): ClosetIcon {
  const name = (condition ?? '').toLowerCase();
  if (name === 'rain') return { ios: 'cloud.rain', android: 'rainy', web: 'rainy' };
  if (name === 'snow') return { ios: 'cloud.snow', android: 'weather_snowy', web: 'weather_snowy' };
  if (name === 'cloudy') return { ios: 'cloud', android: 'cloud', web: 'cloud' };
  if (name === 'clear' || name === 'sunny') return { ios: 'sun.max', android: 'sunny', web: 'sunny' };
  return { ios: 'cloud.sun', android: 'partly_cloudy_day', web: 'partly_cloudy_day' };
}
