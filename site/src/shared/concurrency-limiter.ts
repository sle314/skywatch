/** How a task waits for a slot: `signal` calls it off while it waits (`run` then rejects with the
 * signal's reason, the task never started); `first` puts it ahead of every waiting task without
 * it, for what someone is waiting on (a search being typed) rather than a batch in the background. */
export type SlotOptions = { signal?: AbortSignal; first?: boolean };

/** Runs at most `limit` tasks at once across every caller, the rest waiting in turn. */
export function concurrencyLimiter(limit: number) {
  let running = 0;
  const waiting: { begin: () => void; first: boolean }[] = [];

  const release = () => {
    running--;
    waiting.shift()?.begin();
  };

  const slot = ({ signal, first = false }: SlotOptions) =>
    new Promise<void>((start, reject) => {
      signal?.throwIfAborted();
      if (running < limit) {
        running++;
        start();
        return;
      }
      const onAbort = () => {
        const at = waiting.indexOf(waiter);
        if (at >= 0) waiting.splice(at, 1);
        reject(signal?.reason);
      };
      const waiter = {
        first,
        begin: () => {
          signal?.removeEventListener("abort", onAbort);
          running++;
          start();
        },
      };
      const behind = first ? waiting.findIndex((other) => !other.first) : -1;
      if (behind >= 0) waiting.splice(behind, 0, waiter);
      else waiting.push(waiter);
      signal?.addEventListener("abort", onAbort, { once: true });
    });

  return {
    async run<T>(task: () => Promise<T>, options: SlotOptions = {}): Promise<T> {
      await slot(options);
      try {
        return await task();
      } finally {
        release();
      }
    },
  };
}
