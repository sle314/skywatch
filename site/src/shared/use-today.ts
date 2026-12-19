import { useEffect, useState } from "react";
import { localDay } from "@/i18n/format";
import { msUntilTomorrow } from "@/shared/today";

/** A moment on the viewer's current day, moving on when a page left open passes midnight. A
 * hidden or sleeping tab's timer can run late, so the day is checked again when it is shown. */
export function useToday(): Date {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      const now = new Date();
      setToday((shown) => (localDay(shown) === localDay(now) ? shown : now));
      timer = setTimeout(check, msUntilTomorrow(now));
    };
    timer = setTimeout(check, msUntilTomorrow(new Date()));
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return today;
}
