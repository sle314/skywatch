import { coordinates } from "@/cities/coordinates";
import type { Translate } from "@/i18n";
import type { City } from "@/weather/types";

export type CityPanelText = Translate<"cities.reorder" | "cities.remove" | "cities.count">;

export function cityPanelView(cities: City[], selectedId: string | null, t: CityPanelText) {
  return {
    ids: cities.map((city) => city.id),
    rows: cities.map((city) => ({
      city,
      selected: city.id === selectedId,
      coordinates: coordinates(city),
      reorderLabel: t("cities.reorder", { name: city.name }),
      removeLabel: t("cities.remove", { name: city.name }),
    })),
    count: t("cities.count", { count: cities.length }),
    empty: cities.length === 0,
    canReverse: cities.length > 1,
  };
}

/** The CSS transform for a row being dragged, moved but never scaled. */
export function dragTransform(offset: { x: number; y: number } | null): string | undefined {
  return offset
    ? `translate3d(${Math.round(offset.x)}px, ${Math.round(offset.y)}px, 0)`
    : undefined;
}
