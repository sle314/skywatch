import { useEffect, useState } from "react";
import { msUntilNextTick, type Tick, tickStart } from "@/shared/clock";

/** The time now, moving on at each local `tick` while a page is left open. A hidden or sleeping
 * tab's timer can run late, so the time is checked again when the tab is shown. */
export function useClock(tick: Tick): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      const current = new Date();
      setNow((shown) => (tickStart(shown, tick) === tickStart(current, tick) ? shown : current));
      timer = setTimeout(check, msUntilNextTick(current, tick));
    };
    timer = setTimeout(check, msUntilNextTick(new Date(), tick));
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [tick]);

  return now;
}
