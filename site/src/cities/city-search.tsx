"use client";

import { useTranslations } from "next-intl";
import {
  ResultButton,
  ResultCoordinates,
  ResultCountry,
  ResultName,
  SearchField,
  SearchNote,
  SearchPopup,
  SearchRoot,
} from "@/cities/city-search.style";
import { useCitySearch } from "@/cities/use-city-search";
import type { City } from "@/weather/types";

/** Finds places by name and adds the one picked; with `choose`, picks one place for a field
 * named `label`. */
export function CitySearch({
  onAdd,
  label,
  choose,
}: {
  onAdd: (city: City) => void;
  label?: string;
  choose?: boolean;
}) {
  const t = useTranslations();
  const search = useCitySearch(onAdd, t, { label, choose });
  const { rootRef, query, change, focus, searching, failed, results, empty, pick } = search;
  return (
    <SearchRoot ref={rootRef}>
      <SearchField value={query} label={search.label} onChange={change} onFocus={focus} />
      {searching && (
        <SearchPopup>
          <SearchNote>{t("cities.searching")}</SearchNote>
        </SearchPopup>
      )}
      {failed && (
        <SearchPopup>
          <SearchNote>{t("cities.searchFailed")}</SearchNote>
        </SearchPopup>
      )}
      {empty && (
        <SearchPopup>
          <SearchNote>{t("cities.noResults")}</SearchNote>
        </SearchPopup>
      )}
      {results && (
        <SearchPopup>
          {results.map((result) => (
            <ResultButton
              key={result.city.id}
              onClick={() => pick(result.city)}
              label={result.label}
            >
              <ResultName>{result.city.name}</ResultName>
              <ResultCountry>{result.city.country}</ResultCountry>
              <ResultCoordinates>{result.coordinates}</ResultCoordinates>
            </ResultButton>
          ))}
        </SearchPopup>
      )}
    </SearchRoot>
  );
}
