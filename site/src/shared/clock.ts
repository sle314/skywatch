/** How often a clock moves on: at each local full hour, or at each local midnight. */
export type Tick = "hour" | "day";

export const HOUR_SECONDS = 3_600;
export const HOUR_MS = HOUR_SECONDS * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** When the local hour that `moment` falls in began. Counted back in milliseconds rather than set
 * as a wall time, so the hour a clock goes back over is told apart from its first pass. */
export function hourStart(moment: Date): number {
  const intoHour =
    moment.getMinutes() * 60_000 + moment.getSeconds() * 1000 + moment.getMilliseconds();
  return moment.getTime() - intoHour;
}

/** When the next local full hour after `moment` begins. */
export function nextHourStart(moment: Date): number {
  return hourStart(moment) + HOUR_MS;
}

/** When the local hour or day that `moment` falls in began. */
export function tickStart(moment: Date, tick: Tick): number {
  if (tick === "hour") return hourStart(moment);
  const start = new Date(moment);
  start.setHours(0, 0, 0, 0);
  return start.getTime();
}

/** Milliseconds from `now` to the next local full hour or midnight. */
export function msUntilNextTick(now: Date, tick: Tick): number {
  if (tick === "hour") return nextHourStart(now) - now.getTime();
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}
