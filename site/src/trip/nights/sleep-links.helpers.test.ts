import { describe, expect, it } from "vitest";
import { nightStay, sleepLinks } from "@/trip/nights/sleep-links.helpers";

describe("sleepLinks", () => {
  it("searches each site for the place, with the nights when known", () => {
    const stay = { checkIn: "2026-12-20", checkOut: "2026-12-21" };
    expect(sleepLinks("Ljubljana, Slovenia", stay, "hotels near Ljubljana, Slovenia")).toEqual([
      {
        site: "booking",
        href: "https://www.booking.com/searchresults.html?ss=Ljubljana%2C+Slovenia&checkin=2026-12-20&checkout=2026-12-21",
      },
      {
        site: "maps",
        href: "https://www.google.com/maps/search/?api=1&query=hotels+near+Ljubljana%2C+Slovenia",
      },
      {
        site: "airbnb",
        href: "https://www.airbnb.com/s/Ljubljana%2C%20Slovenia/homes?checkin=2026-12-20&checkout=2026-12-21",
      },
    ]);
  });

  it("encodes letters beyond ASCII, and leaves the dates out without a stay", () => {
    const [booking, , airbnb] = sleepLinks("Saint-Étienne, France", null, "hotels");
    expect(booking?.href).toBe(
      "https://www.booking.com/searchresults.html?ss=Saint-%C3%89tienne%2C+France",
    );
    expect(airbnb?.href).toBe("https://www.airbnb.com/s/Saint-%C3%89tienne%2C%20France/homes");
  });

  it("gives Google Maps alone without a place's name", () => {
    expect(sleepLinks(null, null, "hotels near 46.05,14.5")).toEqual([
      {
        site: "maps",
        href: "https://www.google.com/maps/search/?api=1&query=hotels+near+46.05%2C14.5",
      },
    ]);
  });

  it("leaves Airbnb out for a place named as a step in the address", () => {
    for (const place of [".", ".."]) {
      const links = sleepLinks(place, null, "hotels");
      expect(links.map((link) => link.site)).toEqual(["booking", "maps"]);
    }
    expect(sleepLinks("St. Louis", null, "hotels").map((link) => link.site)).toContain("airbnb");
  });
});

describe("nightStay", () => {
  const at = (iso: string) => Date.parse(iso);

  it("checks in on an evening arrival's day and out the next morning", () => {
    expect(nightStay(at("2026-12-20T18:30Z"), at("2026-12-21T10:00Z"), "UTC")).toEqual({
      checkIn: "2026-12-20",
      checkOut: "2026-12-21",
    });
  });

  it("books the night before for an arrival in the small hours", () => {
    expect(nightStay(at("2026-12-21T01:30Z"), at("2026-12-21T10:00Z"), "UTC")).toEqual({
      checkIn: "2026-12-20",
      checkOut: "2026-12-21",
    });
  });

  it("checks out on the leaving day after a longer stay, at least the day after", () => {
    // A ferry in late, the car leaving two mornings on.
    expect(nightStay(at("2026-12-20T22:00Z"), at("2026-12-22T08:00Z"), "UTC")).toEqual({
      checkIn: "2026-12-20",
      checkOut: "2026-12-22",
    });
    // In and out the same evening still books one night.
    expect(nightStay(at("2026-12-20T18:00Z"), at("2026-12-20T23:00Z"), "UTC")).toEqual({
      checkIn: "2026-12-20",
      checkOut: "2026-12-21",
    });
  });

  it("counts the days in the viewer's time zone, not UTC", () => {
    // 16:00 UTC on the 20th is 01:00 on the 21st in Tokyo: in the small hours, the 20th's night.
    expect(nightStay(at("2026-12-20T16:00Z"), at("2026-12-21T01:00Z"), "Asia/Tokyo")).toEqual({
      checkIn: "2026-12-20",
      checkOut: "2026-12-21",
    });
    // 22:00 UTC on the 20th is 07:00 on the 21st in Tokyo: in on the 21st, where UTC says the 20th.
    expect(nightStay(at("2026-12-20T22:00Z"), at("2026-12-21T23:00Z"), "Asia/Tokyo")).toEqual({
      checkIn: "2026-12-21",
      checkOut: "2026-12-22",
    });
    expect(nightStay(at("2026-12-20T22:00Z"), at("2026-12-21T23:00Z"), "UTC")).toEqual({
      checkIn: "2026-12-20",
      checkOut: "2026-12-21",
    });
  });

  it("counts the hours on the day's clock when the clocks go back that night", () => {
    // Paris goes back on 2026-10-25: 00:30 UTC is 02:30 local, still the small hours.
    expect(nightStay(at("2026-10-25T00:30Z"), at("2026-10-25T09:00Z"), "Europe/Paris")).toEqual({
      checkIn: "2026-10-24",
      checkOut: "2026-10-25",
    });
    // 05:30 UTC is 06:30 local after the change: not early.
    expect(nightStay(at("2026-10-25T05:30Z"), at("2026-10-26T09:00Z"), "Europe/Paris")).toEqual({
      checkIn: "2026-10-25",
      checkOut: "2026-10-26",
    });
  });
});
