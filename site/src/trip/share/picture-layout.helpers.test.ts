import { describe, expect, it } from "vitest";
import { STRIP } from "@/trip/days/day-strip.helpers";
import type { DayPicture } from "@/trip/share/day-picture.helpers";
import { BAND_HEX, PICTURE_HEX } from "@/trip/share/picture-colours";
import { pictureLayout } from "@/trip/share/picture-layout.helpers";

const measure = (text: string) => Array.from(text).length * 10;

const LONG = "Sankt Margarethen an der Raab und Umgebung im schönen Steirerland";

const row = (name: string, extra: Partial<DayPicture["rows"][number]> = {}) => ({
  time: "10:00",
  name,
  night: false,
  heading: null,
  note: null,
  zone: null,
  weather: {
    kind: "rain" as const,
    condition: "Rain",
    temperature: { text: "8 °C", band: 3 },
    rain: "1.2 mm",
    wet: true,
  },
  highlight: null,
  ...extra,
});

const picture: DayPicture = {
  day: 2,
  date: "2026-12-22",
  single: false,
  title: "Day 2 · Tue, Dec 22",
  route: "Graz → Milan",
  facts: "620 km · 6 h 10 min",
  highlights: null,
  strip: {
    summary: "8 to 13 °C, 1.2 mm at Graz",
    path: "M0 10 L300 20",
    bars: [{ left: 0, width: 4, top: 80, height: 20, snow: false }],
    marks: [],
  },
  rows: [
    row("Graz", { night: true }),
    row(LONG, { weather: null, note: "No forecast yet", zone: "11:00 Graz" }),
  ],
  more: null,
  credits: ["Weather data by Open-Meteo.com (CC BY 4.0)", "Skywatch"],
};

const MADE = "Made Tue, Dec 22, 09:12";

describe("pictureLayout", () => {
  it("draws the day in the light palette, 1080 wide, cutting what doesn't fit", () => {
    const layout = pictureLayout(picture, MADE, measure);
    const texts = layout.items.flatMap((item) => (item.type === "text" ? [item] : []));
    expect(texts.find((item) => item.text === "8 °C")?.colour).toBe(BAND_HEX[3]);
    expect(texts.find((item) => item.text === picture.title)?.colour).toBe(PICTURE_HEX.primary);
    expect(texts.some((item) => item.text.startsWith("Sankt") && item.text.endsWith("…"))).toBe(
      true,
    );
    expect(texts.some((item) => item.text === "11:00 Graz")).toBe(true);
    expect(texts.some((item) => item.text === picture.strip?.summary)).toBe(true);
    expect(texts.at(-1)?.text).toBe(MADE);
    const strip = layout.items.find((item) => item.type === "path");
    expect(strip?.type === "path" && strip.scaleY).toBe(120 / STRIP.height);
    expect(layout.width).toBe(1080);
  });

  it("grows with its rows", () => {
    const layout = pictureLayout(picture, MADE, measure);
    const longer = pictureLayout(
      { ...picture, rows: [...picture.rows, ...picture.rows] },
      MADE,
      measure,
    );
    expect(longer.height).toBeGreaterThan(layout.height);
  });

  it("never cuts a name through an emoji", () => {
    const name = `${"A".repeat(60)}😀😀😀`;
    const layout = pictureLayout({ ...picture, rows: [row(name)] }, MADE, measure);
    const drawn = layout.items.find((item) => item.type === "text" && item.text.startsWith("AAA"));
    expect(drawn?.type === "text" && drawn.text.endsWith("…")).toBe(true);
    expect(drawn?.type === "text" && drawn.text.isWellFormed()).toBe(true);
  });
});
