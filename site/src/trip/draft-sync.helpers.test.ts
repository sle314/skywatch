import { describe, expect, it } from "vitest";
import type { RouteDraft } from "@/accounts/route-draft-store";
import {
  adoptLanding,
  type InStep,
  isChange,
  keptForm,
  keptQueryOf,
  openingStep,
  opensNewTrip,
  readInStep,
  sameTrip,
} from "@/trip/draft-sync.helpers";
import { holdUnsearched } from "@/trip/trip-storage";

const ZAGREB = "Zagreb,Croatia,45.81444,15.97798";
const LISBON = "Lisbon,Portugal,38.71667,-9.13333";
const trip = new URLSearchParams({ from: ZAGREB, to: LISBON }).toString();
const other = new URLSearchParams({ from: LISBON, drive: "4" }).toString();
const NOW = Date.parse("2026-12-24T10:30:00Z");

describe("keptForm", () => {
  it("counts another key order, defaults and keys the trip doesn't own as the same trip", () => {
    expect(keptForm(`to=${LISBON}&error=x&from=${ZAGREB}&spacing=50`)).toBe(trip);
  });
});

describe("keptQueryOf", () => {
  it("puts places held out for Find routes back, as the view keeps them", () => {
    const restore = holdUnsearched(`${trip}&drive=4`, () => false);
    expect(restore.waiting).not.toBeNull();
    expect(keptQueryOf(restore)).toBe(keptForm(`${trip}&drive=4`));
    expect(keptQueryOf({ query: trip, waiting: null })).toBe(trip);
  });
});

describe("sameTrip", () => {
  it("compares kept queries as they come back, a dropped departure telling none apart", () => {
    const expired = `${trip}&depart=2026-12-01T08:00`;
    expect(sameTrip(expired, trip, NOW)).toBe(true);
    expect(sameTrip(trip, other, NOW)).toBe(false);
    expect(sameTrip(null, null, NOW)).toBe(true);
    expect(sameTrip(trip, null, NOW)).toBe(false);
  });
});

describe("opensNewTrip", () => {
  it("counts the tab's own trip as not new (a reload, the return from signing in)", () => {
    expect(opensNewTrip(`to=${LISBON}&from=${ZAGREB}&error=x`, trip, NOW)).toBe(false);
    expect(opensNewTrip(trip, `${trip}&depart=2026-12-01T08:00`, NOW)).toBe(false);
    expect(opensNewTrip(null, trip, NOW)).toBe(false);
  });

  it("counts another address (a link) as new", () => {
    expect(opensNewTrip(other, trip, NOW)).toBe(true);
    expect(opensNewTrip(trip, null, NOW)).toBe(true);
  });
});

describe("isChange", () => {
  it("sends A, then B, then A again", () => {
    let last: string | null = trip;
    const sent: string[] = [];
    for (const next of [other, other, trip]) {
      if (isChange(last, next, false)) {
        sent.push(next);
        last = next;
      }
    }
    expect(sent).toEqual([other, trip]);
  });

  it("counts a null as a change only from New trip, not the Route link or Back", () => {
    expect(isChange(trip, null, false)).toBe(false);
    expect(isChange(trip, null, true)).toBe(true);
    expect(isChange(null, null, true)).toBe(false);
  });
});

describe("openingStep", () => {
  const A = "account-a";
  const draft = { address: other, revision: "r2" };
  const step = (
    shown: string | null,
    inStep: InStep | null,
    held: RouteDraft | null = draft,
    { chosen = false, signingIn = null as string | null, picked = false } = {},
  ) => openingStep({ chosen, signingIn, picked, shown, draft: held, inStep, account: A, now: NOW });
  const atTrip: InStep = { account: A, revision: "r1", query: trip };

  it("sends a trip just chosen, never adopting over it, unless none of its places reads", () => {
    const chosen = { chosen: true };
    expect(step(trip, atTrip, draft, chosen)).toBe("send");
    expect(step(trip, { ...atTrip, revision: "r2" }, draft, chosen)).toBe("send");
    expect(step(null, atTrip, draft, chosen)).toBe("none");
  });

  it("adopts a newer draft over a trip untouched since it was in step, from any source", () => {
    expect(step(trip, atTrip)).toBe("adopt");
    // A departure the restore dropped since leaves it untouched.
    expect(step(`${trip}&depart=2026-12-01T08:00`, atTrip)).toBe("adopt");
  });

  it("leaves a trip still in step alone", () => {
    expect(step(trip, atTrip, { address: trip, revision: "r1" })).toBe("confirm");
    expect(step(null, { account: A, revision: null, query: null }, null)).toBe("none");
  });

  it("clears a trip untouched since in step when another device pressed New trip", () => {
    expect(step(trip, atTrip, null)).toBe("clear");
  });

  it("neither adopts nor clears over places picked but not searched", () => {
    const picked = { picked: true };
    expect(step(trip, atTrip, draft, picked)).toBe("none");
    expect(step(trip, atTrip, null, picked)).toBe("none");
    expect(step(null, null, draft, picked)).toBe("none");
    expect(step(`${trip}&drive=4`, atTrip, { ...draft, revision: "r1" }, picked)).toBe("send");
    expect(step(`${trip}&drive=4`, atTrip, draft, picked)).toBe("clash");
  });

  it("confirms a trip already equal to the account's draft, whatever this browser knew", () => {
    expect(step(other, atTrip)).toBe("confirm");
    expect(step(other, null)).toBe("confirm");
    expect(step(other, { ...atTrip, account: "account-b" })).toBe("confirm");
  });

  it("sends a trip changed here since it was in step, or a New trip pressed here", () => {
    const changed = new URLSearchParams({ from: ZAGREB }).toString();
    const unchanged = { address: other, revision: "r1" };
    expect(step(changed, atTrip, unchanged)).toBe("send");
    expect(step(null, atTrip, unchanged)).toBe("send");
    const atNone: InStep = { account: A, revision: null, query: null };
    expect(step(changed, atNone, null)).toBe("send");
  });

  it("is a clash when the account's draft changed too since the trip here was in step", () => {
    const changed = new URLSearchParams({ from: ZAGREB }).toString();
    expect(step(changed, atTrip)).toBe("clash");
    expect(step(changed, atTrip, null)).toBe("clash");
    expect(step(null, atTrip)).toBe("clash");
    expect(step(changed, { account: A, revision: null, query: null })).toBe("clash");
    // New trip here and on the other device alike.
    expect(step(null, atTrip, null)).toBe("confirm");
  });

  it("never sends a trip with no record or another account's, and adopts into an empty view", () => {
    const theirs = { ...atTrip, account: "account-b" };
    expect(step(trip, theirs)).toBe("none");
    expect(step(trip, null)).toBe("none");
    expect(step(trip, null, null)).toBe("none");
    expect(step(null, theirs)).toBe("adopt");
    expect(step(null, null)).toBe("adopt");
    expect(step(null, null, null)).toBe("none");
  });

  it("sends such a trip from the tab Sign in was pressed from while unchanged, never an empty view", () => {
    const signingIn = { signingIn: trip };
    expect(step(trip, null, draft, signingIn)).toBe("send");
    expect(step(trip, { ...atTrip, account: "account-b" }, null, signingIn)).toBe("send");
    expect(step(`${trip}&drive=4`, null, draft, signingIn)).toBe("none");
    expect(step(null, null, draft, signingIn)).toBe("adopt");
    // This account's own record still decides.
    expect(step(trip, atTrip, draft, signingIn)).toBe("adopt");
  });
});

describe("readInStep", () => {
  it("reads what was written, and none for nothing stored", () => {
    const value = { account: "a", revision: "r1", query: "from=x" };
    expect(readInStep(JSON.stringify(value))).toEqual(value);
    expect(readInStep(JSON.stringify({ account: "a", revision: null, query: null }))).toEqual({
      account: "a",
      revision: null,
      query: null,
    });
    expect(readInStep(null)).toBeNull();
  });

  it("answers null for a value it can't read", () => {
    for (const text of ["not json", "[]", '{"account":1,"revision":null,"query":null}', "{}"]) {
      expect(readInStep(text)).toBeNull();
    }
  });
});

describe("adoptLanding", () => {
  const restore = holdUnsearched(`${trip}&drive=4`, () => false);
  const adopting = { query: restore.query, from: [other, keptForm(`${trip}&spacing=75`)] };

  it("holds the guards off while the address still shows a trip from before", () => {
    expect(adoptLanding(adopting, new URLSearchParams(other))).toBe(adopting);
    // A kept trip's restore landing late.
    expect(adoptLanding(adopting, new URLSearchParams(`${trip}&spacing=75`))).toBe(adopting);
  });

  it("lets go once the address shows the adopted trip, or anything else", () => {
    expect(adoptLanding(adopting, new URLSearchParams(`${restore.query}&error=x`))).toBeNull();
    expect(adoptLanding(adopting, new URLSearchParams(trip))).toBeNull();
    expect(adoptLanding(null, new URLSearchParams(other))).toBeNull();
  });
});
