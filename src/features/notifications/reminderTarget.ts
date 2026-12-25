import type { Href } from 'expo-router';

import { dayFromIdentifier } from './eventReminderPlan';
import { MORNING_OUTFIT_IDENTIFIER } from './reminders';

function readData(data: unknown): Record<string, unknown> {
  let value = data;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      return {};
    }
  }
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

/** The screen a tapped reminder opens. Android sometimes drops the data, so the identifier is the backup. */
export function reminderTarget(identifier: string, rawData: unknown): Href | null {
  const data = readData(rawData);
  const day = dayFromIdentifier(identifier);
  const route =
    typeof data.route === 'string' && data.route.startsWith('/')
      ? data.route
      : day
        ? '/calendar'
        : identifier === MORNING_OUTFIT_IDENTIFIER
          ? '/home'
          : null;
  if (!route) return null;
  const date = typeof data.date === 'string' ? data.date : day;
  return (date ? { pathname: route, params: { date } } : route) as Href;
}
