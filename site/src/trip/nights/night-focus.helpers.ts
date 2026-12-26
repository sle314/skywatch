/** What becomes of a night chosen from a dialog that focus follows: `wait` while the trip doesn't
 * show it yet, `away` likewise once the route it was chosen on is gone (a new search on its way),
 * else where focus goes: the stop holding the night, the routes for a new search that failed, or
 * the night search once the address is back on the old route (Back), the night never shown. */
export type ChosenStep = "wait" | "away" | "night" | "routes" | "search";

/** The step for a night chosen with the `nights` shown then, on `route` when it needs a new search
 * (null: none), `away` once that route went, given what the trip shows `now`. */
export function chosenStep<N, R>(
  chosen: { nights: N; route: R | null; away: boolean },
  now: { nights: N; route: R | null; placed: boolean; routesFailed: boolean },
): ChosenStep {
  const shown = now.placed && now.nights !== chosen.nights;
  if (chosen.route === null) return shown ? "night" : "wait";
  if (now.routesFailed) return "routes";
  if (now.route === chosen.route) return chosen.away ? "search" : "wait";
  return shown ? "night" : "away";
}
