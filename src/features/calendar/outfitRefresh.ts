type Refresher = () => Promise<void>;
type Entry = { userId: string; refresh: Refresher };

const closetRefreshers = new Set<Entry>();
const savedRefreshers = new Set<Entry>();
const calendarRefreshers = new Set<Entry>();

function register(set: Set<Entry>, userId: string, refresh: Refresher): () => void {
  const entry = { userId, refresh };
  set.add(entry);
  return () => {
    set.delete(entry);
  };
}

async function run(set: Set<Entry>, userId: string): Promise<void> {
  const results = await Promise.allSettled(
    [...set].filter((entry) => entry.userId === userId).map(async (entry) => entry.refresh()),
  );
  const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (failed) throw failed.reason;
}

export function registerClosetRefresh(userId: string, refresh: Refresher) {
  return register(closetRefreshers, userId, refresh);
}

export function reloadCloset(userId: string) {
  return run(closetRefreshers, userId);
}

export function registerSavedOutfitsRefresh(userId: string, refresh: Refresher) {
  return register(savedRefreshers, userId, refresh);
}

export function registerCalendarRefresh(userId: string, refresh: Refresher) {
  return register(calendarRefreshers, userId, refresh);
}

export function reloadSavedOutfits(userId: string) {
  return run(savedRefreshers, userId);
}

/** Refreshes only calendars that are mounted; each one skips itself if nothing is loaded. */
export function refreshLoadedCalendars(userId: string) {
  return run(calendarRefreshers, userId);
}
