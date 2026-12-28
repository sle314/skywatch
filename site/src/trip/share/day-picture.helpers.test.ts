import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import {
  dayPicture,
  type PictureDay,
  pictureFileName,
  shareMethod,
} from "@/trip/share/day-picture.helpers";
import type { Stop } from "@/trip/stops/stops";

const t = createTranslator({ locale: "en", messages });

type Row = PictureDay["rows"][number];

const row = (index: number, name: string, extra: Partial<Row> = {}): Row => ({
  index,
  time: "10:00",
  name,
  heading: null,
  note: null,
  otherZone: null,
  weather: {
    kind: "rain",
    condition: "Rain",
    temperature: { text: "8 °C", band: 3 },
    rain: "1.2 mm",
    chance: { text: "80%", level: "high" },
  },
  highlight: null,
  ...extra,
});

const day = (rows: Row[]): PictureDay => ({
  header: {
    slim: false,
    title: "Day 2 · Tue, Dec 22",
    date: "2026-12-22",
    route: "Graz → Milan",
    drive: "620 km · 6 h 10 min",
    times: "Arrives 17:10",
    hours: { day: 2 },
    highlights: null,
  },
  rows,
  strip: {
    summary: "8 to 13 °C, 1.2 mm at Graz",
    path: "M0 10 L300 20",
    bars: [{ left: 0, width: 4, top: 80, height: 20, snow: false }],
    marks: [],
  },
});

const kinds = (...list: Stop["kind"][]) => list.map((kind) => ({ kind }));

describe("dayPicture", () => {
  it("lays out a day's title, route, stops and credits, km marks left out", () => {
    const long = "Sankt Margarethen an der Raab und Umgebung im schönen Steirerland";
    const picture = dayPicture(
      day([
        row(0, "Graz"),
        row(1, "Km 255"),
        row(2, long, { weather: null, note: "No forecast yet" }),
        row(3, "Milan"),
      ]),
      kinds("night", "mark", "town", "end"),
      "geonames",
      t,
    );
    expect(picture).toMatchObject({
      title: "Day 2 · Tue, Dec 22",
      route: "Graz → Milan",
      rows: [
        { name: "Graz", night: true, weather: { kind: "rain", rain: "1.2 mm", wet: true } },
        { name: long, note: "No forecast yet", weather: null },
        { name: "Milan" },
      ],
      more: null,
      credits: [
        "Weather data by Open-Meteo.com (CC BY 4.0)",
        "Town names from GeoNames (CC BY 4.0)",
        "Skywatch",
      ],
    });
    expect(picture && pictureFileName(picture)).toBe("skywatch-day-2-2026-12-22.png");
  });

  it("says whose clock a row in another time zone is on", () => {
    const picture = dayPicture(
      day([row(0, "Lisbon"), row(1, "Badajoz", { otherZone: { short: "11:40 Lisbon" } })]),
      kinds("start", "town"),
      null,
      t,
    );
    expect(picture?.rows.map((kept) => kept.zone)).toEqual([null, "11:40 Lisbon"]);
  });

  it("keeps the km marks when the towns couldn't be named", () => {
    const rows = [row(0, "Graz"), row(1, "Km 40"), row(2, "Km 80"), row(3, "Milan")];
    const picture = dayPicture(day(rows), kinds("start", "mark", "mark", "end"), null, t);
    expect(picture?.rows).toHaveLength(4);
  });

  it("keeps a long day's ends, nights, vias and warnings, saying how many it leaves out", () => {
    const warned = [3, 7, 9, 11, 14, 16, 18, 20, 21, 22, 23, 24, 26, 27, 28];
    const rows = Array.from({ length: 30 }, (_, index) =>
      row(index, `Town ${index}`, {
        highlight: warned.includes(index) ? { types: ["rain"], text: "Rain" } : null,
      }),
    );
    const stopKinds = rows.map(
      (_, index) => ({ kind: index === 12 ? "night" : index === 25 ? "via" : "town" }) as const,
    );
    const picture = dayPicture(day(rows), stopKinds, null, t);
    const names = picture?.rows.map((kept) => kept.name);
    expect(names).toHaveLength(19);
    expect(names).toEqual(
      expect.arrayContaining([0, 12, 25, 29, ...warned].map((index) => `Town ${index}`)),
    );
    expect(picture?.more).toBe("+11 more stops");
    expect(picture?.credits).toHaveLength(2);

    const untimed = day(rows);
    expect(
      dayPicture({ ...untimed, header: { ...untimed.header, date: null } }, stopKinds, null, t),
    ).toBeNull();
    const loading = day(rows.map((each) => ({ ...each, weather: null })));
    expect(dayPicture(loading, stopKinds, null, t)).toBeNull();
  });
});

describe("shareMethod", () => {
  const file = new File(["png"], "day.png", { type: "image/png" });
  it.each([
    { coarse: true, canShare: () => true, method: "share" },
    { coarse: false, canShare: () => true, method: "download" },
    { coarse: true, canShare: undefined, method: "download" },
    { coarse: true, canShare: () => false, method: "download" },
  ])("coarse $coarse gives $method", ({ coarse, canShare, method }) => {
    expect(shareMethod({ canShare }, file, coarse)).toBe(method);
  });
});
