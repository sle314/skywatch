/** Allows each client `limit` requests per fixed window, kept in memory: each server instance
 * counts on its own. At most `maxClients` are remembered, the oldest forgotten first. */
export function rateLimiter({
  limit,
  windowMs,
  maxClients = 10_000,
}: {
  limit: number;
  windowMs: number;
  maxClients?: number;
}) {
  const windows = new Map<string, { start: number; count: number }>();
  const expired = (start: number, now: number) => now - start >= windowMs;

  function makeRoom(now: number) {
    for (const [client, window] of windows) {
      if (expired(window.start, now)) windows.delete(client);
    }
    // Map keeps insertion order, and a client's new window is inserted afresh.
    const oldest = windows.keys().next();
    if (windows.size >= maxClients && !oldest.done) windows.delete(oldest.value);
  }

  return {
    /** Counts a request from `client`, saying whether it is within the limit. */
    allow(client: string, now: number): boolean {
      let window = windows.get(client);
      if (!window || expired(window.start, now)) {
        windows.delete(client);
        if (windows.size >= maxClients) makeRoom(now);
        window = { start: now, count: 0 };
        windows.set(client, window);
      }
      window.count += 1;
      return window.count <= limit;
    },
    /** How many clients are remembered. */
    get size() {
      return windows.size;
    },
  };
}
