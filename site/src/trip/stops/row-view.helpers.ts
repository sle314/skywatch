import type { HighlightView } from "@/trip/stops/highlight-view.helpers";
import type { RowChoice, RowField } from "@/trip/stops/row-fields";
import type { TripText } from "@/trip/trip-text";
import type { chanceMark } from "@/weather/describe";

type Chance = ReturnType<typeof chanceMark>;

/** What `rowView` reads of a day's row. */
export interface RowFacts {
  /** The stop's place along the route; 0 is the start. */
  index: number;
  country: string;
  dayKm: string | null;
  tripKm: string;
  altitude: string | null;
  otherZone: { text: string; short: string } | null;
  weather: { condition: string; rain: string | null; chance: Chance | null; wind: string } | null;
  highlight: HighlightView | null;
}

/** One part of a row's details, ready to show: a chance keeps its level for its colour. */
export interface RowDetail {
  field: RowField;
  term: string;
  text: string;
  chance: Chance | null;
}

const TERMS = {
  country: "trip.detailsCountry",
  dayKm: "trip.detailsToday",
  tripKm: "trip.detailsFromStart",
  condition: "trip.detailsCondition",
  rain: "trip.detailsRain",
  zoneTime: "trip.detailsZone",
  altitude: "trip.detailsAltitude",
  chance: "trip.detailsChance",
  wind: "trip.detailsWind",
} as const satisfies Record<Exclude<RowField, "watched">, string>;

type TextField = Exclude<RowField, "watched" | "zoneTime">;

/** Each field's text for this row, null where the row has none (no weather, a day's first stop,
 * no height yet, the start's own zone). */
function fieldTexts(facts: RowFacts): Record<TextField, string | null> {
  return {
    country: facts.country || null,
    dayKm: facts.dayKm,
    tripKm: facts.tripKm,
    altitude: facts.altitude,
    condition: facts.weather?.condition ?? null,
    rain: facts.weather?.rain ?? null,
    chance: facts.weather?.chance?.text ?? null,
    wind: facts.weather?.wind ?? null,
  };
}

/** A row split by `choice`: what its line shows (null where it shows nothing of a field), its
 * details in `ROW_FIELDS` order, and the weather watched for wherever its line doesn't show it.
 * On a trip's first day a stop's km into the day is its km from the start, so the latter is left
 * out wherever both would show together. */
export function rowView(facts: RowFacts, choice: RowChoice, t: TripText) {
  const texts = fieldTexts(facts);
  const onRow = new Set<RowField>(choice.row);
  const together = onRow.has("dayKm") === onRow.has("tripKm");
  if (together && texts.dayKm === texts.tripKm) texts.tripKm = null;
  const shown = (field: RowField) => onRow.has(field);
  const details: RowDetail[] = choice.details.flatMap((field): RowDetail[] => {
    if (field === "watched") return [];
    if (field === "zoneTime") {
      return facts.otherZone
        ? [{ field, term: t(TERMS.zoneTime), text: facts.otherZone.text, chance: null }]
        : [];
    }
    const text = texts[field];
    if (text === null) return [];
    const chance = field === "chance" ? (facts.weather?.chance ?? null) : null;
    return [{ field, term: t(TERMS[field]), text, chance }];
  });
  const detailsHighlight = shown("watched") ? null : facts.highlight;
  return {
    line: {
      country: shown("country") ? texts.country : null,
      dayKm: shown("dayKm") ? texts.dayKm : null,
      // Beside the km into the day, the trip's km needs saying which it is; at the start it is 0.
      tripKm:
        shown("tripKm") && texts.tripKm && facts.index > 0
          ? t("trip.rowFromStart", { km: texts.tripKm })
          : null,
      altitude: shown("altitude") ? texts.altitude : null,
      condition: shown("condition") ? texts.condition : null,
      rain: shown("rain") ? texts.rain : null,
      chance: shown("chance") ? (facts.weather?.chance ?? null) : null,
      wind: shown("wind") ? texts.wind : null,
      zoneTime: shown("zoneTime") ? facts.otherZone : null,
      watched: shown("watched") ? facts.highlight : null,
    },
    details,
    detailsHighlight,
    hasDetails: details.length > 0 || detailsHighlight !== null,
  };
}
