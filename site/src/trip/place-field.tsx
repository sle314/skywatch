import { CitySearch } from "@/cities/city-search";
import {
  ClearPlace,
  PlaceCaption,
  PlaceChip,
  PlaceFieldRoot,
  PlaceName,
} from "@/trip/place-field.style";
import type { City } from "@/weather/types";

/** One of the trip's places: the one chosen, which can be cleared, or a search to choose it. */
export function PlaceField({
  label,
  searchLabel,
  place,
  clearLabel,
  pick,
  clear,
}: {
  label: string;
  searchLabel: string;
  place: string | null;
  clearLabel: string;
  pick: (city: City) => void;
  clear: () => void;
}) {
  return (
    <PlaceFieldRoot>
      <PlaceCaption>{label}</PlaceCaption>
      {place ? (
        <PlaceChip>
          <PlaceName>{place}</PlaceName>
          <ClearPlace label={clearLabel} onClick={clear} />
        </PlaceChip>
      ) : (
        <CitySearch onPick={pick} label={searchLabel} choose />
      )}
    </PlaceFieldRoot>
  );
}
