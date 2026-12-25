/** Changes to the phone's reminders run one at a time, so they can't mix. */
let queue: Promise<unknown> = Promise.resolve();

export function inTurn<T>(change: () => Promise<T>): Promise<T> {
  const next = queue.then(change, change);
  queue = next.catch(() => undefined);
  return next;
}

let signOuts = 0;

/** Work that started before a sign-out must not schedule anything after it. */
export function noteSignOut() {
  signOuts += 1;
}

export const signOutCount = () => signOuts;
