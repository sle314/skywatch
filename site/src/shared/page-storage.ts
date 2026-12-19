/** This site's `localStorage`, or null when the browser blocks site data: reaching it then
 * throws (Chrome, Safari) or gives null (Firefox). */
export function pageStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch (error) {
    console.warn("storage_unavailable", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
