import type { DragEndEvent } from "@dnd-kit/core";
import { moveCity, reverseCities } from "@/cities/city-lists";
import { type CityPanelText, cityPanelView } from "@/cities/city-panel.helpers";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { useSortableRow, useSortableSensors } from "@/cities/use-sortable-row";
import type { City } from "@/weather/types";

export interface CityPanelProps {
  cities: ListCity[];
  /** The trip's first day, kept with a list saved from it. */
  start: string | undefined;
  selectedId: string | null;
  onSelect: (city: City) => void;
  onAdd: (city: City) => void;
  onRemove: (id: string) => void;
  onReorder: (cities: ListCity[]) => void;
  onLoad: (list: SavedCityList) => void;
  /** Called once a city is picked or added, e.g. to close the panel on a phone. */
  onPicked?: () => void;
}

export function useCityPanel(
  { cities, selectedId, onSelect, onAdd, onReorder, onPicked }: CityPanelProps,
  t: CityPanelText,
) {
  const sensors = useSortableSensors();
  return {
    sensors,
    ...cityPanelView(cities, selectedId, t),
    reverse: () => onReorder(reverseCities(cities)),
    dragEnd: ({ active, over }: DragEndEvent) => {
      if (over) onReorder(moveCity(cities, String(active.id), String(over.id)));
    },
    add: (city: City) => {
      onAdd(city);
      onPicked?.();
    },
    select: (city: City) => {
      onSelect(city);
      onPicked?.();
    },
  };
}

export function useCityRow(id: string) {
  return useSortableRow(id);
}
