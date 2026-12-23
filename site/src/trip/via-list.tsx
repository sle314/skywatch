import { useTranslations } from "next-intl";
import { CitySearch } from "@/cities/city-search";
import type { DraftVia } from "@/trip/trip-places.helpers";
import { MAX_VIAS } from "@/trip/trip-url";
import { useViaList } from "@/trip/use-via-list";
import {
  RemoveVia,
  ViaCaption,
  ViaChip,
  ViaChips,
  ViaFull,
  ViaListRoot,
  ViaName,
  ViaNumber,
} from "@/trip/via-list.style";
import type { City } from "@/weather/types";

/** The places the trip passes, in order, each removable, and a search to add one at the end. */
export function ViaList(props: {
  vias: DraftVia[];
  add: (city: City) => void;
  remove: (key: string) => void;
}) {
  const t = useTranslations();
  const { rows, hasRows, searchRef, add, captionId, full } = useViaList(props, t);
  return (
    <ViaListRoot>
      <ViaCaption id={captionId}>{t("trip.via")}</ViaCaption>
      {hasRows && (
        <ViaChips labelledBy={captionId}>
          {rows.map((row) => (
            <ViaChip key={row.key}>
              <ViaNumber>{row.number}</ViaNumber>
              <ViaName>{row.text}</ViaName>
              <RemoveVia label={row.removeLabel} onClick={row.remove} />
            </ViaChip>
          ))}
        </ViaChips>
      )}
      <ViaFull>{full ? t("trip.viasFull", { max: MAX_VIAS }) : null}</ViaFull>
      <CitySearch onPick={add} label={t("trip.viaSearch")} inputRef={searchRef} choose />
    </ViaListRoot>
  );
}
