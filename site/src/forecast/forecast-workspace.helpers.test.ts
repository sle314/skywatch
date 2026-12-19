import { describe, expect, it } from "vitest";
import { selectedCity, workspaceHeading } from "@/forecast/forecast-workspace.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? ` ${Object.values(values).join("|")}` : ""}`;
const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const oslo = { id: "b", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };

describe("selectedCity", () => {
  it("prefers the chosen city, else the first, else none", () => {
    expect(selectedCity([lisbon, oslo], "b")).toBe(oslo);
    expect(selectedCity([lisbon, oslo], "gone")).toBe(lisbon);
    expect(selectedCity([], null)).toBeNull();
  });
});

describe("workspaceHeading", () => {
  it("counts cities when comparing", () => {
    expect(workspaceHeading("compare", [lisbon, oslo], lisbon, t)).toEqual({
      title: "forecast.compareTitle",
      subtitle: "forecast.compareSubtitle 2",
    });
  });

  it("names the city shown alone, or asks for one", () => {
    expect(workspaceHeading("city", [lisbon], lisbon, t).subtitle).toBe(
      "forecast.citySubtitle 38.7000, -9.1000|Portugal",
    );
    expect(workspaceHeading("city", [], null, t).title).toBe("forecast.noCityTitle");
  });
});
