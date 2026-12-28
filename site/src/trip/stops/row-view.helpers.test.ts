import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import { DEFAULT_ROW_CHOICE } from "@/trip/stops/row-fields";
import { type RowFacts, rowView } from "@/trip/stops/row-view.helpers";

const t = createTranslator({ locale: "en", messages });

const facts: RowFacts = {
  index: 3,
  country: "Slovenia",
  dayKm: "60 km",
  tripKm: "200 km",
  altitude: "300 m",
  otherZone: null,
  weather: {
    condition: "Slight rain",
    rain: "0.4 mm",
    chance: { text: "80%", level: "high" },
    wind: "12 km/h",
  },
  highlight: null,
};

describe("rowView", () => {
  it("shows the chosen parts on the line and the rest, where the row has them, in its details", () => {
    const view = rowView(facts, DEFAULT_ROW_CHOICE, t);
    expect(view.line).toMatchObject({
      country: "Slovenia",
      dayKm: "60 km",
      condition: "Slight rain",
      rain: "0.4 mm",
      tripKm: null,
      wind: null,
    });
    expect(view.details.map((detail) => [detail.term, detail.text])).toEqual([
      ["From start", "200 km"],
      ["Altitude", "300 m"],
      ["Chance of rain", "80%"],
      ["Wind", "12 km/h"],
    ]);
    // Moved to the line, a part leaves the details.
    const moved = rowView(
      facts,
      {
        row: [
          "dayKm",
          "condition",
          "rain",
          "zoneTime",
          "watched",
          "tripKm",
          "altitude",
          "chance",
          "wind",
        ],
        details: ["country"],
      },
      t,
    );
    expect(moved.line.wind).toBe("12 km/h");
    const tripKmOnRow = (index: number) =>
      rowView({ ...facts, index }, { row: ["tripKm"], details: [] }, t).line.tripKm;
    expect(tripKmOnRow(3)).toBe("200 km from start");
    // The start's 0 km says nothing on its row.
    expect(tripKmOnRow(0)).toBeNull();
    expect(moved.details.map((detail) => detail.text)).toEqual(["Slovenia"]);
  });

  it("has no details to open where the row has none of the parts kept there, and tells the first day's km once where both show together", () => {
    // A trip without a departure has no weather, and the heights may not be in yet.
    const bare = { ...facts, weather: null, altitude: null };
    const view = rowView(bare, { row: DEFAULT_ROW_CHOICE.row, details: ["altitude", "wind"] }, t);
    expect(view.hasDetails).toBe(false);
    // The weather watched for shows once: on the line when it is there, else in the details.
    const highlight = { text: "Rain", types: ["rain" as const] };
    const onLine = rowView({ ...bare, highlight }, { row: ["watched"], details: [] }, t);
    expect([onLine.detailsHighlight, onLine.hasDetails]).toEqual([null, false]);
    const inDetails = rowView({ ...bare, highlight }, { row: [], details: ["watched"] }, t);
    expect([inDetails.detailsHighlight, inDetails.hasDetails]).toEqual([highlight, true]);
    // On the first day the km into the day is the km from the start: told once where both would
    // show together, in each place where they are apart.
    const firstDay = rowView({ ...facts, dayKm: "200 km" }, DEFAULT_ROW_CHOICE, t);
    expect(firstDay.details[0]).toMatchObject({ term: "From start", text: "200 km" });
    const both = rowView(
      { ...facts, dayKm: "200 km" },
      { row: ["dayKm", "tripKm"], details: [] },
      t,
    );
    expect([both.line.dayKm, both.line.tripKm]).toEqual(["200 km", null]);
  });
});
