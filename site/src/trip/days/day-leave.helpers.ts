/** The leaving time to write from what is typed (null: the field shows what it holds), or null
 * when nothing is to be written: nothing new, or a time half typed, which a time input also gives
 * as "" (`partial`), so it is never taken for a cleared field. A cleared field writes null, the
 * departure's time. */
export function dayLeavePending(
  typed: string | null,
  partial: boolean,
  held: string,
): { value: string | null } | null {
  if (typed === null || typed === held || partial) return null;
  return { value: typed || null };
}

/** What a pause in typing writes: as `dayLeavePending`, but never a cleared field, which only
 * leaving the field or Enter writes, so a slip back to blank mid-edit doesn't drop the day's
 * time. */
export function pausedDayLeave(
  typed: string | null,
  partial: boolean,
  held: string,
): { value: string } | null {
  const pending = dayLeavePending(typed, partial, held);
  return pending?.value ? { value: pending.value } : null;
}
