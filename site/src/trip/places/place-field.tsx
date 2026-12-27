import type { Ref } from "react";
import { CitySearch } from "@/cities/city-search";
import {
  ClearPlace,
  PlaceCaption,
  PlaceChip,
  PlaceFieldRoot,
  PlaceName,
} from "@/trip/places/place-field.style";
import { usePlaceField } from "@/trip/places/use-place-field";
import type { City } from "@/weather/types";

/** One of the trip's places: the one chosen, which a click on it or Clear swaps for a search,
 * or a search to choose it. */
export function PlaceField({
  label,
  searchLabel,
  place,
  changeLabel,
  clearLabel,
  pick,
  clear,
  inputRef,
  clearRef,
}: {
  label: string;
  searchLabel: string;
  place: string | null;
  changeLabel: string;
  clearLabel: string;
  pick: (city: City) => void;
  clear: () => void;
  /** The search's input, while it shows. */
  inputRef?: Ref<HTMLInputElement>;
  /** Its Clear button, while the place chosen shows. */
  clearRef?: Ref<HTMLButtonElement>;
}) {
  const { change, searchRef } = usePlaceField(clear, inputRef);
  return (
    <PlaceFieldRoot>
      <PlaceCaption>{label}</PlaceCaption>
      {place ? (
        <PlaceChip>
          <PlaceName label={changeLabel} onClick={change}>
            {place}
          </PlaceName>
          <ClearPlace ref={clearRef} label={clearLabel} onClick={clear} />
        </PlaceChip>
      ) : (
        <CitySearch onPick={pick} label={searchLabel} inputRef={searchRef} choose />
      )}
    </PlaceFieldRoot>
  );
}
