/** Counts each client's requests against an allowance. Async, so a store shared between server
 * instances can stand in for the in-memory one. */
export interface RateLimiter {
  /** Counts a request from `client` weighing `weight`, answering whether it is within the limit.
   * A request that would pass the limit is refused and not counted, so a lighter one may still
   * fit; one weighing more than the whole limit is always refused. */
  allow(client: string, now: number, weight?: number): Promise<boolean>;
  /** Counts `weight` already spent by `client`, refusing nothing, so its next requests pay for it. */
  record(client: string, now: number, weight: number): Promise<void>;
}

/** Allows each client `limit` requests (or weight) per fixed window, kept in memory: each server
 * instance counts on its own. At most `maxClients` are remembered, the oldest forgotten first. */
export function rateLimiter({
  limit,
  windowMs,
  maxClients = 10_000,
}: {
  limit: number;
  windowMs: number;
  maxClients?: number;
}): RateLimiter & { readonly size: number } {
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

  function windowOf(client: string, now: number) {
    let window = windows.get(client);
    if (!window || expired(window.start, now)) {
      windows.delete(client);
      if (windows.size >= maxClients) makeRoom(now);
      window = { start: now, count: 0 };
      windows.set(client, window);
    }
    return window;
  }

  return {
    async allow(client, now, weight = 1) {
      const window = windowOf(client, now);
      if (window.count + weight > limit) return false;
      window.count += weight;
      return true;
    },
    async record(client, now, weight) {
      windowOf(client, now).count += weight;
    },
    /** How many clients are remembered. */
    get size() {
      return windows.size;
    },
  };
}
