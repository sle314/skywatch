import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { type SearchText, searchResultsView } from "@/cities/city-search.helpers";
import type { Translate } from "@/i18n";
import { searchCities } from "@/weather/open-meteo";
import { MIN_SEARCH_LENGTH } from "@/weather/open-meteo.helpers";
import type { City } from "@/weather/types";

const DEBOUNCE_MS = 300;

type Search =
  | { status: "idle" }
  | { status: "searching" }
  | { status: "failed" }
  | { status: "done"; results: City[] };

export function useCitySearch(
  onPick: (city: City) => void,
  t: SearchText & Translate<"cities.search">,
  { label, choose = false }: { label?: string; choose?: boolean } = {},
) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<Search>({ status: "idle" });
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (query.trim().length < MIN_SEARCH_LENGTH) {
      setSearch({ status: "idle" });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearch({ status: "searching" });
      setOpen(true);
      const found = await searchCities(query, controller.signal);
      if (found.ok) setSearch({ status: "done", results: found.value });
      else if (!found.aborted) setSearch({ status: "failed" });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // A click anywhere else closes the results.
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const shown = open && search.status !== "idle";
  return {
    rootRef: root,
    label: label ?? t("cities.search"),
    query,
    change: (event: ChangeEvent<HTMLInputElement>) => setQuery(event.target.value),
    focus: () => setOpen(true),
    searching: shown && search.status === "searching",
    failed: shown && search.status === "failed",
    results:
      shown && search.status === "done" && search.results.length > 0
        ? searchResultsView(search.results, t, choose)
        : null,
    empty: shown && search.status === "done" && search.results.length === 0,
    pick: (city: City) => {
      onPick(city);
      setQuery("");
      setSearch({ status: "idle" });
      setOpen(false);
    },
  };
}
