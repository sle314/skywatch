import { useId, useRef } from "react";
import type { Translate } from "@/i18n";
import { type DraftVia, viasFull } from "@/trip/trip-places.helpers";
import { placeText } from "@/trip/trip-workspace.helpers";
import type { City } from "@/weather/types";

/** The places to pass as the form lists them, and adding one from the search below them, which
 * keeps focus there so the next can be typed; `full` once the trip can pass no more. */
export function useViaList(
  {
    vias,
    add,
    remove,
  }: { vias: DraftVia[]; add: (city: City) => void; remove: (key: string) => void },
  t: Translate<"trip.viaRemove">,
) {
  const searchRef = useRef<HTMLInputElement>(null);
  const captionId = useId();
  return {
    captionId,
    full: viasFull(vias.length),
    hasRows: vias.length > 0,
    rows: vias.map(({ key, city }, index) => ({
      key,
      number: String(index + 1),
      text: placeText(city),
      removeLabel: t("trip.viaRemove", { name: city.name }),
      remove: () => remove(key),
    })),
    searchRef,
    add: (city: City) => {
      add(city);
      searchRef.current?.focus();
    },
  };
}
