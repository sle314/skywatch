/** Milliseconds from `now` to the next local midnight, when the viewer's day changes. */
export function msUntilTomorrow(now: Date): number {
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return midnight.getTime() - now.getTime();
}
