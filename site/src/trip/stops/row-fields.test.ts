import { describe, expect, it } from "vitest";
import {
  DEFAULT_ROW_CHOICE,
  parseRowChoice,
  rowChoiceOf,
  rowFieldOptions,
  strictRowChoice,
  toggleField,
} from "@/trip/stops/row-fields";

describe("row choice", () => {
  it("reads what a browser or account kept, a field added since going where it does by default", () => {
    expect(parseRowChoice(null)).toBe(DEFAULT_ROW_CHOICE);
    expect(parseRowChoice("not json")).toBe(DEFAULT_ROW_CHOICE);
    // Unknown fields dropped; "condition" and the rest kept nowhere take their defaults.
    expect(rowChoiceOf({ row: ["wind", "nope"], details: ["country"] })).toEqual({
      row: ["dayKm", "condition", "rain", "zoneTime", "watched", "wind"],
      details: ["country", "tripKm", "altitude", "chance"],
    });
    expect(parseRowChoice(JSON.stringify(toggleField(DEFAULT_ROW_CHOICE, "country")))).toEqual(
      toggleField(DEFAULT_ROW_CHOICE, "country"),
    );
  });

  it("keeps only a choice as this version writes one", () => {
    expect(strictRowChoice(DEFAULT_ROW_CHOICE)).toEqual(DEFAULT_ROW_CHOICE);
    expect(strictRowChoice({ row: ["wind"], details: ["wind"] })).toBeNull();
    expect(strictRowChoice({ row: ["nope"], details: [] })).toBeNull();
    expect(strictRowChoice({ ...DEFAULT_ROW_CHOICE, extra: 1 })).toBeNull();
  });

  it("dims the weather and time parts on a trip without a departure", () => {
    const disabled = (timed: boolean) =>
      rowFieldOptions(DEFAULT_ROW_CHOICE, timed, (key) => key)
        .filter((option) => option.disabled)
        .map((option) => option.field);
    expect(disabled(true)).toEqual([]);
    expect(disabled(false)).toContain("wind");
    expect(disabled(false)).not.toContain("country");
  });
});
