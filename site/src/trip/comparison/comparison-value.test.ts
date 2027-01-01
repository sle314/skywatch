import { describe, expect, it } from "vitest";
import {
  checkedComparison,
  comparisonValue,
  parseComparison,
} from "@/trip/comparison/comparison-value";
import { MAX_ROUTE_ADDRESS } from "@/trip/save-list/list-route";

const now = new Date(2026, 11, 19, 9, 30);
const trip = (depart: string) =>
  `from=Zagreb%2CCroatia%2C45.81%2C15.98&to=Lisbon%2CPortugal%2C38.72%2C-9.13&depart=${encodeURIComponent(depart)}`;
const a = trip("2026-12-20T10:00");
const b = trip("2026-12-21T10:00");
const kept = (trips: string[], at: number) => {
  const params = new URLSearchParams();
  for (const each of trips) params.append("with", each);
  params.set("at", String(at));
  return params.toString();
};

describe("the comparison an account keeps", () => {
  it("writes the other columns and where the selected one sits, and reads them back with fresh ids", () => {
    const value = comparisonValue({
      others: [
        { id: "x", trip: a },
        { id: "y", trip: b },
      ],
      selectedAt: 1,
      selectedId: "s",
    });
    expect(value).toBe(kept([a, b], 1));
    let ids = 0;
    const read = parseComparison(value ?? "", { makeId: () => `n${++ids}`, now, selectedId: "s" });
    expect(read).toEqual({
      others: [
        { id: "n1", trip: a },
        { id: "n2", trip: b },
      ],
      selectedAt: 1,
      selectedId: "s",
    });
    expect(comparisonValue({ others: [], selectedAt: 0, selectedId: "s" })).toBeNull();
  });

  it("refuses what an account must not keep, and says when it is too long", () => {
    for (const value of [
      7,
      "",
      kept([], 0),
      kept([a, a, a, a, a], 0),
      kept([a], 2),
      kept([a], -1),
      `${kept([a], 0)}&at=1`,
      `${kept([a], 0)}&zoom=3`,
      kept(["spacing=75"], 0),
      kept([`${a}&with=x`], 0),
      kept([a], 0).replace("at=0", "at=0.5"),
    ]) {
      expect(checkedComparison(value)).toEqual({ ok: false, problem: "invalid" });
    }
    expect(checkedComparison(`${kept([a], 0)}${"&x".repeat(MAX_ROUTE_ADDRESS)}`)).toEqual({
      ok: false,
      problem: "tooLong",
    });
    expect(checkedComparison(kept([a, b], 2))).toEqual({ ok: true, value: kept([a, b], 2) });
  });
});
