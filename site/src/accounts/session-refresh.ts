/** How long the renewal may take before it is given up, until the next visit. */
const REFRESH_TIMEOUT_MS = 10_000;

/**
 * Renews the session cookie once per page load while signed in, so a session lasts 30 days from
 * the last visit. Auth.js re-signs the cookie with a fresh expiry on every `/api/auth/session`
 * read, but the header reads the session in a Server Component, which can't set cookies; a proxy
 * could, at the cost of running on every request.
 */
export function createSessionRefresh(readSession: (signal: AbortSignal) => Promise<Response>) {
  let asked = false;
  return (account: string | null) => {
    if (account === null || asked) return;
    asked = true;
    readSession(AbortSignal.timeout(REFRESH_TIMEOUT_MS)).then(
      (response) => {
        if (!response.ok) console.warn("session_refresh_failed", { status: response.status });
      },
      (error: unknown) => {
        console.warn("session_refresh_failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      },
    );
  };
}

export const refreshSession = createSessionRefresh((signal) =>
  fetch("/api/auth/session", { cache: "no-store", signal }),
);
