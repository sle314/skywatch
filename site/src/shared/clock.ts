/** How often a clock moves on: at each local full hour, or at each local midnight. */
export type Tick = "hour" | "day";

/** When the local hour or day that `moment` falls in began. */
export function tickStart(moment: Date, tick: Tick): number {
  const start = new Date(moment);
  if (tick === "day") start.setHours(0, 0, 0, 0);
  else start.setMinutes(0, 0, 0);
  return start.getTime();
}

/** Milliseconds from `now` to the next local full hour or midnight. */
export function msUntilNextTick(now: Date, tick: Tick): number {
  const next = new Date(now);
  if (tick === "day") next.setHours(24, 0, 0, 0);
  else next.setMinutes(60, 0, 0);
  return next.getTime() - now.getTime();
}
