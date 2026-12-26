import type { Ref } from "react";
import { CitySearch } from "@/cities/city-search";
import {
  ClearPlace,
  PlaceCaption,
  PlaceChip,
  PlaceFieldRoot,
  PlaceName,
} from "@/trip/places/place-field.style";
import type { City } from "@/weather/types";

/** One of the trip's places: the one chosen, which can be cleared, or a search to choose it. */
export function PlaceField({
  label,
  searchLabel,
  place,
  clearLabel,
  pick,
  clear,
  inputRef,
  clearRef,
}: {
  label: string;
  searchLabel: string;
  place: string | null;
  clearLabel: string;
  pick: (city: City) => void;
  clear: () => void;
  /** The search's input, while it shows. */
  inputRef?: Ref<HTMLInputElement>;
  /** Its Clear button, while the place chosen shows. */
  clearRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <PlaceFieldRoot>
      <PlaceCaption>{label}</PlaceCaption>
      {place ? (
        <PlaceChip>
          <PlaceName>{place}</PlaceName>
          <ClearPlace ref={clearRef} label={clearLabel} onClick={clear} />
        </PlaceChip>
      ) : (
        <CitySearch onPick={pick} label={searchLabel} inputRef={inputRef} choose />
      )}
    </PlaceFieldRoot>
  );
}
