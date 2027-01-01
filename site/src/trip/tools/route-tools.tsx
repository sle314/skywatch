import { useTranslations } from "next-intl";
import type { ComponentProps, RefCallback, RefObject } from "react";
import type { CityListDraft } from "@/cities/city-lists";
import { RefusedNote } from "@/shared/notes";
import { AdvicePanel } from "@/trip/departure/departure-advice";
import type { DepartureAdviceTrip } from "@/trip/departure/use-departure-advice";
import { SaveRouteList } from "@/trip/save-list/save-route-list";
import { RoutePicker } from "@/trip/tools/route-picker";
import {
  AdviseButton,
  CompareButton,
  RefreshButton,
  ToolsActions,
  ToolsArea,
  ToolsRow,
} from "@/trip/tools/route-tools.style";
import { useRouteTools } from "@/trip/tools/use-route-tools";

const ADVICE_ID = "route-advice";
const COMPARE_REFUSED_ID = "route-compare-refused";

/** The routes to choose from, and once they are found, the tools beside them (When to leave?,
 * Refresh forecast and Save route), kept in place while the stops reload; the advice opens under
 * the row. */
export function RouteTools({
  routes,
  advice,
  list,
  refresh,
  routesRef,
  actionsRef,
  compare,
}: {
  routes: Omit<ComponentProps<typeof RoutePicker>, "ref">;
  advice: DepartureAdviceTrip | null;
  list: CityListDraft | null;
  /** Asks the forecast again; off while it is on its way. */
  refresh: { run: () => void; busy: boolean };
  routesRef: RefObject<HTMLElement | null>;
  /** The tools beside the routes, which go with them. */
  actionsRef: RefCallback<HTMLElement>;
  /** Adding a trip to compare: a copy of this one, or a new one; off with why at five. */
  compare: {
    refused: string | null;
    addCopy: { text: string; run: () => void };
    newTrip: { text: string; run: () => void };
  };
}) {
  const t = useTranslations();
  const tools = useRouteTools({ advice, routesRef }, t);
  return (
    <ToolsArea>
      <ToolsRow>
        <RoutePicker ref={routesRef} {...routes} />
        {routes.found && (
          <ToolsActions ref={actionsRef}>
            <AdviseButton
              ref={tools.advise.ref}
              expanded={tools.advise.expanded}
              controls={ADVICE_ID}
              disabled={tools.advise.disabled}
              onClick={tools.advise.press}
            >
              {t("trip.adviseButton")}
            </AdviseButton>
            <RefreshButton busy={refresh.busy} onClick={refresh.run}>
              {t("trip.refreshForecast")}
            </RefreshButton>
            <SaveRouteList draft={list} />
            <CompareButton
              refusedId={compare.refused && COMPARE_REFUSED_ID}
              onClick={compare.addCopy.run}
            >
              {compare.addCopy.text}
            </CompareButton>
            <CompareButton
              refusedId={compare.refused && COMPARE_REFUSED_ID}
              onClick={compare.newTrip.run}
            >
              {compare.newTrip.text}
            </CompareButton>
            {compare.refused && (
              <RefusedNote id={COMPARE_REFUSED_ID}>{compare.refused}</RefusedNote>
            )}
          </ToolsActions>
        )}
      </ToolsRow>
      {tools.advice && (
        <AdvicePanel ref={tools.advise.panelRef} id={ADVICE_ID} advice={tools.advice} />
      )}
    </ToolsArea>
  );
}
