/**
 * Calendar days as "YYYY-MM-DD" in the phone's own time zone. Never use
 * toISOString() for these: it is UTC, so just after midnight in Beirut it still
 * says yesterday.
 */
export type DayKey = string;

export type Month = { year: number; month: number };

const pad = (value: number) => String(value).padStart(2, '0');

export function localDateKey(date = new Date()): DayKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Noon, so clock changes (at midnight in Lebanon) can't move it to another day. */
export function dayToDate(day: DayKey): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year!, month! - 1, date!, 12);
}

export function isDayKey(value: unknown): value is DayKey {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    localDateKey(dayToDate(value)) === value
  );
}

export function daysBetween(from: DayKey, to: DayKey): number {
  return Math.round((dayToDate(to).getTime() - dayToDate(from).getTime()) / 86_400_000);
}

export function addDays(day: DayKey, by: number): DayKey {
  const date = dayToDate(day);
  date.setDate(date.getDate() + by);
  return localDateKey(date);
}

export function monthOf(day: DayKey): Month {
  const [year, month] = day.split('-').map(Number);
  return { year: year!, month: month! };
}

export function monthKey({ year, month }: Month): string {
  return `${year}-${pad(month)}`;
}

export function shiftMonth({ year, month }: Month, by: number): Month {
  const date = new Date(year, month - 1 + by, 1, 12);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

export function monthRange(month: Month): { first: DayKey; last: DayKey } {
  const lastDate = new Date(month.year, month.month, 0, 12).getDate();
  return { first: `${monthKey(month)}-01`, last: `${monthKey(month)}-${pad(lastDate)}` };
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** Weeks of seven, Monday first. Days outside the month are null. */
export function monthWeeks(month: Month): (DayKey | null)[][] {
  const { first, last } = monthRange(month);
  const leading = (dayToDate(first).getDay() + 6) % 7;
  const count = dayToDate(last).getDate();
  const cells: (DayKey | null)[] = Array.from({ length: leading }, () => null);
  for (let date = 1; date <= count; date += 1) {
    cells.push(`${monthKey(month)}-${pad(date)}`);
  }
  while (cells.length % 7) cells.push(null);
  const weeks: (DayKey | null)[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

export function monthTitle({ year, month }: Month): string {
  return new Date(year, month - 1, 1, 12).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

/** "Friday, December 25" */
export function dayTitle(day: DayKey): string {
  return dayToDate(day).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

/** "18 Dec", with the year when it isn't this year. */
export function shortDay(day: DayKey, today = localDateKey()): string {
  const date = dayToDate(day);
  const label = `${date.getDate()} ${date.toLocaleDateString('en-US', { month: 'short' })}`;
  return day.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${date.getFullYear()}`;
}
