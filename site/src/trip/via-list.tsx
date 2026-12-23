import { useTranslations } from "next-intl";
import { CitySearch } from "@/cities/city-search";
import type { DraftVia } from "@/trip/trip-places.helpers";
import { MAX_VIAS } from "@/trip/trip-url";
import { useViaList } from "@/trip/use-via-list";
import {
  MoveVia,
  RemoveVia,
  ViaCaption,
  ViaChip,
  ViaChips,
  ViaFull,
  ViaListRoot,
  ViaName,
  ViaNumber,
  ViaStatus,
} from "@/trip/via-list.style";
import type { City } from "@/weather/types";

/** The places the trip passes, in order, each movable and removable from the keyboard, and a
 * search to add one at the end. */
export function ViaList(props: {
  vias: DraftVia[];
  add: (city: City) => void;
  remove: (key: string) => void;
  move: (key: string, step: -1 | 1) => void;
}) {
  const t = useTranslations();
  const { rows, hasRows, searchRef, add, captionId, full, status } = useViaList(props, t);
  return (
    <ViaListRoot>
      <ViaCaption id={captionId}>{t("trip.via")}</ViaCaption>
      {hasRows && (
        <ViaChips labelledBy={captionId}>
          {rows.map((row) => (
            <ViaChip key={row.key}>
              <ViaNumber>{row.number}</ViaNumber>
              <ViaName>{row.text}</ViaName>
              {row.moveUp && (
                <MoveVia
                  ref={row.moveUp.ref}
                  label={row.moveUp.label}
                  direction="up"
                  onClick={row.moveUp.move}
                />
              )}
              {row.moveDown && (
                <MoveVia
                  ref={row.moveDown.ref}
                  label={row.moveDown.label}
                  direction="down"
                  onClick={row.moveDown.move}
                />
              )}
              <RemoveVia ref={row.removeRef} label={row.removeLabel} onClick={row.remove} />
            </ViaChip>
          ))}
        </ViaChips>
      )}
      <ViaFull>{full ? t("trip.viasFull", { max: MAX_VIAS }) : null}</ViaFull>
      <CitySearch onPick={add} label={t("trip.viaSearch")} inputRef={searchRef} choose />
      <ViaStatus>{status}</ViaStatus>
    </ViaListRoot>
  );
}
