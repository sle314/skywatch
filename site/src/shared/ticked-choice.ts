import type { StoredChoice } from "@/shared/stored-choice";

/** A stored choice the visitor ticks item by item, which can also take a value from elsewhere
 * without that counting as their tick. */
export interface TickedChoice<T, Item> extends StoredChoice<T> {
  /** The visitor ticking an item on or off. */
  toggle: (item: Item) => void;
  /** The visitor choosing a whole value at once, which counts as their tick. */
  choose: (value: T) => void;
  /** A value from elsewhere, such as the account, taken without counting as the visitor's tick. */
  adopt: (value: T) => void;
  /** Calls `onTick` after each of the visitor's ticks here, not an adopted or another tab's
   * change, and answers the call that stops it. */
  onTick: (onTick: () => void) => () => void;
}

export function tickedChoice<T, Item>(
  choice: StoredChoice<T>,
  toggled: (current: T, item: Item) => T,
): TickedChoice<T, Item> {
  const tickListeners = new Set<() => void>();
  const choose = (value: T) => {
    choice.set(value);
    for (const listener of tickListeners) listener();
  };
  return {
    ...choice,
    toggle: (item) => choose(toggled(choice.getSnapshot(), item)),
    choose,
    adopt: (value) => choice.set(value),
    onTick(onTick) {
      tickListeners.add(onTick);
      return () => tickListeners.delete(onTick);
    },
  };
}
