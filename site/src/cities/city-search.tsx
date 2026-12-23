"use client";

import { useTranslations } from "next-intl";
import type { KeyboardEvent, Ref } from "react";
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

/** Finds places by name and hands on the one picked, to add to a list or, with `choose`, as the
 * one place for a field named `label`. */
export function CitySearch({
  onPick,
  label,
  choose,
  onKeyDown,
  inputRef,
  describedBy,
}: {
  onPick: (city: City) => void;
  label?: string;
  choose?: boolean;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  inputRef?: Ref<HTMLInputElement>;
  /** The id of a note about the field, read with it. */
  describedBy?: string;
}) {
  const t = useTranslations();
  const search = useCitySearch(onPick, t, { label, choose });
  const { rootRef, query, change, focus, searching, failed, results, empty, pick } = search;
  return (
    <SearchRoot ref={rootRef}>
      <SearchField
        ref={inputRef}
        value={query}
        label={search.label}
        onChange={change}
        onFocus={focus}
        onKeyDown={onKeyDown}
        describedBy={describedBy}
      />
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
