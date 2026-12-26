import { describe, expect, it } from "vitest";
import { MAX_ROUTE_ADDRESS } from "@/trip/save-list/list-route";
import { checkedDraft } from "@/trip/sync/trip-draft";

const ZAGREB = "Zagreb,Croatia,45.81444,15.97798";
const LISBON = "Lisbon,Portugal,38.71667,-9.13333";

describe("checkedDraft", () => {
  it("keeps the address as the route view writes it, unknown keys and defaults left out", () => {
    expect(checkedDraft(`to=${LISBON}&from=${ZAGREB}&spacing=50&zoom=3`)).toEqual({
      ok: true,
      address: new URLSearchParams({ from: ZAGREB, to: LISBON }).toString(),
    });
  });

  it("keeps a trip naming only one place, as a kept trip may", () => {
    expect(checkedDraft(`from=${ZAGREB}&drive=4`)).toEqual({
      ok: true,
      address: new URLSearchParams({ from: ZAGREB, drive: "4" }).toString(),
    });
  });

  it("refuses an address naming no place", () => {
    for (const value of ["", "spacing=75", "from=nowhere", "zoom=3"]) {
      expect(checkedDraft(value)).toEqual({ ok: false, problem: "invalid" });
    }
  });

  it("refuses what isn't a string", () => {
    for (const value of [null, undefined, 3, { address: `from=${ZAGREB}` }, [`from=${ZAGREB}`]]) {
      expect(checkedDraft(value)).toEqual({ ok: false, problem: "invalid" });
    }
  });

  it(`says an address past ${MAX_ROUTE_ADDRESS} characters, as given or once written, is too long`, () => {
    const padded = `from=${ZAGREB}&x=${"a".repeat(MAX_ROUTE_ADDRESS)}`;
    expect(checkedDraft(padded)).toEqual({ ok: false, problem: "tooLong" });
    const wide = `from=${ZAGREB}&via=${"語".repeat(Math.floor(MAX_ROUTE_ADDRESS / 2))},Japan,35,139`;
    expect(wide.length).toBeLessThan(MAX_ROUTE_ADDRESS);
    expect(checkedDraft(wide)).toEqual({ ok: false, problem: "tooLong" });
  });
});
