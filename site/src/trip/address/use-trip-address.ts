import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useState } from "react";
import { type TripSettings, tripQuery } from "@/trip/address/trip-url";
import { routeViewOf, withRouteView } from "@/trip/views/route-views.helpers";

/** The trip's settings as shown until the address has them, and the writer of the address. */
export function useTripAddress(settings: TripSettings) {
  const router = useRouter();
  const pathname = usePathname();

  // The slider shows the value being dragged; the address, and so the towns, change on release.
  const [spacing, setSpacing] = useState(settings.spacing);
  const [followedSpacing, setFollowedSpacing] = useState(settings.spacing);
  if (followedSpacing !== settings.spacing) {
    setFollowedSpacing(settings.spacing);
    setSpacing(settings.spacing);
  }

  // The checkbox shows the latest click until the address has it; the weather follows the address.
  const [shownTimed, showTimed] = useOptimistic(settings.timed);
  // The daily hours likewise show the latest edit until the address has it.
  const [shownDrive, showDrive] = useOptimistic(settings.drive);
  // The nights too, the stops ending their days at them at once, so a second click builds on the
  // first.
  const [nights, showNights] = useOptimistic(settings.nights);
  // And each day's leaving time.
  const [leaveAt, showLeave] = useOptimistic(settings.leaveAt);

  /** Writes `next` to the address, in place, or as a new page (`push`) where Back should bring
   * the trip before it back. */
  const go = (next: TripSettings, how: "replace" | "push" = "replace") => {
    // The open tab as the address has it now: a tab chosen a moment ago may not be rendered yet.
    const view = routeViewOf(new URLSearchParams(window.location.search));
    const query = withRouteView(tripQuery(next), view);
    router[how](query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return {
    shown: { spacing, timed: shownTimed, drive: shownDrive, nights, leaveAt },
    show: { timed: showTimed, drive: showDrive, nights: showNights, leaveAt: showLeave },
    setSpacing,
    go,
  };
}
