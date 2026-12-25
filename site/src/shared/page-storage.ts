import { errorMessage } from "@/shared/error-message";

/** This site's `localStorage`, or null when the browser blocks site data: reaching it then
 * throws (Chrome, Safari) or gives null (Firefox). */
export function pageStorage(): Storage | null {
  return reachStorage("localStorage");
}

/** This tab's `sessionStorage`, or null when the browser blocks site data, as `pageStorage`. */
export function tabStorage(): Storage | null {
  return reachStorage("sessionStorage");
}

function reachStorage(name: "localStorage" | "sessionStorage"): Storage | null {
  try {
    return globalThis[name] ?? null;
  } catch (error) {
    console.warn("storage_unavailable", {
      storage: name,
      error: errorMessage(error),
    });
    return null;
  }
}
