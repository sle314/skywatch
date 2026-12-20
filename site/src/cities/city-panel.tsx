"use client";

import { closestCenter, DndContext } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useTranslations } from "next-intl";
import {
  CityCoordinates,
  CityCountry,
  CityName,
  CityRowItem,
  DragHandle,
  PanelEmpty,
  PanelFooter,
  PanelList,
  PanelRoot,
  PanelTitle,
  PanelTop,
  RemoveButton,
  ReverseButton,
  SelectCityButton,
} from "@/cities/city-panel.style";
import { CitySearch } from "@/cities/city-search";
import { SaveCities } from "@/cities/save-cities";
import { type CityPanelProps, useCityPanel, useCityRow } from "@/cities/use-city-panel";
import type { City } from "@/weather/types";

/** The cities being compared: search to add, drag to reorder, and save them as a list. */
export function CityPanel(props: CityPanelProps) {
  const t = useTranslations();
  const panel = useCityPanel(props, t);
  return (
    <PanelRoot>
      <PanelTop>
        <PanelTitle>{t("cities.title")}</PanelTitle>
        <CitySearch onPick={panel.add} />
        <ReverseButton disabled={!panel.canReverse} onClick={panel.reverse}>
          {t("cities.reverse")}
        </ReverseButton>
        <SaveCities trip={props.trip} start={props.start} onSaved={props.onSaved} />
      </PanelTop>
      {panel.empty && <PanelEmpty>{t("cities.empty")}</PanelEmpty>}
      <DndContext
        sensors={panel.sensors}
        collisionDetection={closestCenter}
        onDragEnd={panel.dragEnd}
      >
        <SortableContext items={panel.ids} strategy={verticalListSortingStrategy}>
          <PanelList>
            {panel.rows.map((row) => (
              <CityRow
                key={row.city.id}
                city={row.city}
                selected={row.selected}
                coordinates={row.coordinates}
                reorderLabel={row.reorderLabel}
                removeLabel={row.removeLabel}
                onSelect={panel.select}
                onRemove={props.onRemove}
              />
            ))}
          </PanelList>
        </SortableContext>
      </DndContext>
      <PanelFooter>{panel.count}</PanelFooter>
    </PanelRoot>
  );
}

function CityRow({
  city,
  selected,
  coordinates,
  reorderLabel,
  removeLabel,
  onSelect,
  onRemove,
}: {
  city: City;
  selected: boolean;
  coordinates: string;
  reorderLabel: string;
  removeLabel: string;
  onSelect: (city: City) => void;
  onRemove: (id: string) => void;
}) {
  const row = useCityRow(city.id);
  return (
    <CityRowItem
      ref={row.rowRef}
      transform={row.transform}
      transition={row.transition}
      selected={selected}
      dragging={row.dragging}
    >
      <DragHandle
        ref={row.handleRef}
        label={reorderLabel}
        attributes={row.attributes}
        listeners={row.listeners}
      />
      <SelectCityButton selected={selected} onClick={() => onSelect(city)}>
        <CityName>{city.name}</CityName>
        <CityCoordinates>{coordinates}</CityCoordinates>
        <CityCountry>{city.country}</CityCountry>
      </SelectCityButton>
      <RemoveButton label={removeLabel} onClick={() => onRemove(city.id)} />
    </CityRowItem>
  );
}
