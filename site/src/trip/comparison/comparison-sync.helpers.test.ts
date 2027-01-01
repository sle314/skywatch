import { describe, expect, it } from "vitest";
import { comparisonOpening } from "@/trip/comparison/comparison-sync.helpers";

const trip = (day: string) =>
  `from=Zagreb%2CCroatia%2C45.81%2C15.98&to=Lisbon%2CPortugal%2C38.72%2C-9.13&depart=2026-12-${day}T10%3A00`;
const value = (day: string) =>
  new URLSearchParams([
    ["with", trip(day)],
    ["at", "0"],
  ]).toString();
const held = (day: string) => ({ value: value(day), revision: `r${day}` });
const account = "a1";

describe("comparisonOpening", () => {
  it("takes the account's when this tab is in step and unchanged, or holds none", () => {
    const record = { account, revision: "r20", value: value("20") };
    expect(comparisonOpening({ value: value("20"), record, account, held: held("21") })).toBe(
      "take",
    );
    expect(comparisonOpening({ value: null, record: null, account, held: held("21") })).toBe(
      "take",
    );
  });

  it("sends a change made here, keeps a tab's own never in step, and confirms what agrees", () => {
    const record = { account, revision: "r20", value: value("20") };
    expect(comparisonOpening({ value: value("22"), record, account, held: held("20") })).toBe(
      "send",
    );
    const other = { ...record, account: "a2" };
    expect(
      comparisonOpening({ value: value("22"), record: other, account, held: held("21") }),
    ).toBe("keep");
    expect(comparisonOpening({ value: value("21"), record: null, account, held: held("21") })).toBe(
      "confirm",
    );
    expect(comparisonOpening({ value: null, record: null, account, held: null })).toBe("none");
  });
});
