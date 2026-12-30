export type RunLocked = <T>(name: string, work: () => Promise<T>) => Promise<T>;

/** One at a time within this page. */
export function createPageLocks(): RunLocked {
  const last = new Map<string, Promise<unknown>>();
  return (name, work) => {
    const next = (last.get(name) ?? Promise.resolve()).then(work, work);
    last.set(name, next.catch(() => undefined));
    return next;
  };
}

/** One at a time over every tab of this browser. */
export function createBrowserLocks(): RunLocked {
  if (!("locks" in navigator)) return createPageLocks();
  return <T>(name: string, work: () => Promise<T>) => navigator.locks.request(name, work) as Promise<T>;
}
