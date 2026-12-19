import { describe, expect, it } from "vitest";
import { searchResultsView } from "@/cities/city-search.helpers";

const zagreb = {
  id: "45.81444-15.97798",
  name: "Zagreb",
  country: "Croatia",
  latitude: 45.81444,
  longitude: 15.97798,
};
const t = (key: string, values?: Record<string, string | number>) =>
  `${key}:${values?.name},${values?.country}`;

describe("searchResultsView", () => {
  it("labels each result for adding it, with rounded coordinates", () => {
    expect(searchResultsView([zagreb], t)).toEqual([
      { city: zagreb, label: "cities.addCity:Zagreb,Croatia", coordinates: "45.81, 15.98" },
    ]);
  });

  it("labels results for choosing one place", () => {
    expect(searchResultsView([zagreb], t, true)[0]?.label).toBe("cities.chooseCity:Zagreb,Croatia");
  });
});
