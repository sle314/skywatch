/** How long after the last change a value is sent, so a burst of changes costs one write. */
export const SEND_DELAY_MS = 1000;

/** How long a failed write waits before it is tried again, the last wait repeating. */
export const RETRY_DELAYS_MS: readonly number[] = [5_000, 30_000, 120_000];

export interface SendQueueOptions {
  delayMs?: number;
  retryDelaysMs?: readonly number[];
  /** Registers `retry`, which sends a failed write at once rather than at its next retry. */
  onReturn?: (retry: () => void) => void;
}

/** Sends an account's value one call at a time: `later` after the pause, a call made meanwhile
 * going after the one in flight, while `pending` says more waits; a failed one tried again after a
 * growing pause and when the page comes back. Nothing is sent while `paused`. */
export function sendQueue(
  sendOnce: () => Promise<"done" | "failed">,
  { pending, paused = () => false }: { pending: () => boolean; paused?: () => boolean },
  { delayMs = SEND_DELAY_MS, retryDelaysMs = RETRY_DELAYS_MS, onReturn }: SendQueueOptions = {},
) {
  let sending: Promise<void> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function cancelRetry(): void {
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = null;
  }

  function scheduleRetry(): void {
    const wait = retryDelaysMs[Math.min(failures, retryDelaysMs.length - 1)];
    failures += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void send();
    }, wait);
  }

  function send(): Promise<void> {
    if (sending) return sending;
    if (paused()) return Promise.resolve();
    cancelRetry();
    sending = (async () => {
      let sent: "done" | "failed";
      do sent = await sendOnce();
      while (sent === "done" && pending() && !paused());
      if (sent === "failed") scheduleRetry();
      else failures = 0;
    })().finally(() => {
      sending = null;
    });
    return sending;
  }

  onReturn?.(() => {
    if (retryTimer !== null) void send();
  });

  return {
    send,
    cancelRetry,
    /** Sends after the pause, which each call starts again. */
    later(): void {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void send();
      }, delayMs);
    },
  };
}

/** Retries a failed write as soon as the browser is back online or the page back in view. */
export function retryOnReturn(retry: () => void): void {
  if (typeof window === "undefined") return;
  window.addEventListener("online", retry);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") retry();
  });
}
