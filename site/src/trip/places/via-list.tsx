import { useTranslations } from "next-intl";
import { CitySearch } from "@/cities/city-search";
import type { DraftVia } from "@/trip/places/trip-places.helpers";
import { useViaList } from "@/trip/places/use-via-list";
import {
  ChangingVia,
  ChangingViaSearch,
  MoveVia,
  RemoveVia,
  ViaCaption,
  ViaChip,
  ViaChips,
  ViaListRoot,
  ViaNameButton,
  ViaNumber,
  ViaStatus,
  ViaWarning,
} from "@/trip/places/via-list.style";
import type { City } from "@/weather/types";

/** The places the trip passes, in order, each movable and removable from the keyboard, a click on
 * one swapping it for a search in its place, and a search to add one at the end. */
export function ViaList(props: {
  vias: DraftVia[];
  add: (city: City) => void;
  replace: (key: string, city: City) => void;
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
          {rows.map((row) =>
            row.changing ? (
              <ChangingVia key={row.key} ref={row.changing.rowRef} onBlur={row.changing.leave}>
                <ViaNumber>{row.number}</ViaNumber>
                <ChangingViaSearch>
                  <CitySearch
                    onPick={row.changing.pick}
                    label={row.changing.label}
                    inputRef={row.changing.inputRef}
                    onKeyDown={row.changing.keyDown}
                    choose
                  />
                </ChangingViaSearch>
              </ChangingVia>
            ) : (
              <ViaChip key={row.key}>
                <ViaNumber>{row.number}</ViaNumber>
                <ViaNameButton ref={row.changeRef} label={row.changeLabel} onClick={row.change}>
                  {row.text}
                </ViaNameButton>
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
            ),
          )}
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
