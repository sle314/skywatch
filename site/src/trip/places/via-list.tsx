import { useTranslations } from "next-intl";
import { CitySearch } from "@/cities/city-search";
import type { DraftVia } from "@/trip/places/trip-places.helpers";
import { useViaList } from "@/trip/places/use-via-list";
import {
  MoveVia,
  RemoveVia,
  ViaCaption,
  ViaChip,
  ViaChips,
  ViaListRoot,
  ViaName,
  ViaNumber,
  ViaStatus,
  ViaWarning,
} from "@/trip/places/via-list.style";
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
  const { rows, hasRows, searchRef, add, captionId, warningId, status, note } = useViaList(
    props,
    t,
  );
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
      <ViaWarning id={warningId}>{note}</ViaWarning>
      <CitySearch
        onPick={add}
        label={t("trip.viaSearch")}
        inputRef={searchRef}
        describedBy={warningId}
        choose
      />
      <ViaStatus>{status}</ViaStatus>
    </ViaListRoot>
  );
}
