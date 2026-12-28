import type { Translate } from "@/i18n";
import type { TownsSource } from "@/routing/types";
import type { Stop } from "@/trip/stops/stops";
import type { TripText } from "@/trip/trip-text";
import type { ChanceLevel, ConditionKind } from "@/weather/conditions";
import type { Highlight } from "@/weather/highlights";

/** The towns' credit on a picture, which can't link to the licence as the page does, so names
 * it. */
const TOWNS_PICTURE_CREDITS = {
  geonames: "trip.pictureCreditGeoNames",
  openstreetmap: "trip.pictureCreditOpenStreetMap",
} as const satisfies Record<TownsSource, string>;

export type PictureText = TripText &
  Translate<
    | "trip.pictureMoreStops"
    | "trip.pictureCredit"
    | "trip.pictureSite"
    | "trip.dayRoute"
    | (typeof TOWNS_PICTURE_CREDITS)[TownsSource]
  >;

interface PictureSourceRow {
  index: number;
  time: string | null;
  name: string;
  heading: string | null;
  note: string | null;
  otherZone: { short: string } | null;
  weather: {
    kind: ConditionKind;
    condition: string;
    temperature: { text: string; band: number };
    rain: string | null;
    chance: { text: string; level: ChanceLevel } | null;
  } | null;
  highlight: { types: readonly Highlight[]; text: string } | null;
}

/** What a day's picture reads of the day the stop list shows. */
export interface PictureDay {
  header: {
    slim: boolean;
    title: string | null;
    date: string | null;
    route: string | null;
    drive: string;
    times: string | null;
    hours: { day: number };
    highlights: { kinds: readonly { type: Highlight }[]; text: string } | null;
  };
  rows: readonly PictureSourceRow[];
  strip: {
    summary: string;
    path: string;
    bars: readonly { left: number; width: number; top: number; height: number; snow: boolean }[];
    marks: readonly { left: number; width: number }[];
  } | null;
}

/** The most rows a picture lists, so it reads on a phone without zooming, unless more must be
 * kept. */
export const PICTURE_ROWS = 18;

/** Fewer named stops than this, as when the towns couldn't be looked up, keeps the km marks. */
const FEWEST_NAMED = 3;

/** A chance of rain shown where a row has no rain to tell: from the level the page colours
 * stronger, so a dry row stays clean. */
const SHOWN_CHANCES: readonly ChanceLevel[] = ["medium", "high"];

/** Up to `count` of `items`, spread evenly over them, in their order. */
function spread<T>(items: readonly T[], count: number): T[] {
  if (count >= items.length) return [...items];
  return Array.from(
    { length: count },
    (_, index) => items[Math.floor(((index + 0.5) * items.length) / count)] as T,
  );
}

/** The rows a picture keeps of a long day: always its first and last, its nights, the places the
 * visitor chose to pass and every highlighted row, then others spread evenly up to PICTURE_ROWS. */
function keptRows<Row extends { highlight: unknown }>(
  rows: readonly Row[],
  chosen: (row: Row) => boolean,
) {
  if (rows.length <= PICTURE_ROWS) return [...rows];
  const kept = new Set(
    rows.filter(
      (row, index) =>
        index === 0 || index === rows.length - 1 || chosen(row) || row.highlight !== null,
    ),
  );
  const others = rows.filter((row) => !kept.has(row));
  for (const row of spread(others, Math.max(PICTURE_ROWS - kept.size, 0))) kept.add(row);
  return rows.filter((row) => kept.has(row));
}

/** A day of the trip as a picture to share: its title and route, the day's figures, strip and
 * stops (km marks left out while enough towns are named, a long day's cut to PICTURE_ROWS), and
 * the credits its data's licences ask for. Null without a departure, or while no stop has weather
 * to show. */
export function dayPicture(
  day: PictureDay,
  stops: readonly Pick<Stop, "kind">[],
  towns: TownsSource | null,
  t: PictureText,
) {
  const { header } = day;
  const first = day.rows[0];
  const last = day.rows.at(-1);
  if (header.date === null || !first || !last || !day.rows.some((row) => row.weather)) return null;
  const single = header.slim;
  const kind = (row: PictureSourceRow) => stops[row.index]?.kind;
  const night = (row: PictureSourceRow) => kind(row) === "night";
  const named = day.rows.filter((row) => kind(row) !== "mark");
  const listed = named.length < FEWEST_NAMED ? day.rows : named;
  const kept = keptRows(listed, (row) => night(row) || kind(row) === "via");
  const left = listed.length - kept.length;
  return {
    day: header.hours.day,
    date: header.date,
    single,
    // A trip of one day has no title, its first row heading its date.
    title: header.title ?? first.heading ?? "",
    route: header.route ?? t("trip.dayRoute", { from: first.name, to: last.name }),
    facts: [header.drive, header.times].filter((fact) => fact !== null).join(" · "),
    highlights: header.highlights && {
      kinds: header.highlights.kinds.map(({ type }) => type),
      text: header.highlights.text,
    },
    // Only what is drawn, so the picture compares equal while its look is unchanged.
    strip: day.strip && {
      summary: day.strip.summary,
      path: day.strip.path,
      bars: day.strip.bars.map(({ left, width, top, height, snow }) => ({
        left,
        width,
        top,
        height,
        snow,
      })),
      marks: day.strip.marks.map(({ left, width }) => ({ left, width })),
    },
    rows: kept.map((row) => {
      const { weather } = row;
      const chance =
        weather?.chance && SHOWN_CHANCES.includes(weather.chance.level)
          ? weather.chance.text
          : null;
      return {
        time: row.time ?? "",
        name: row.name,
        night: night(row),
        // The title already says a one-day trip's first date.
        heading: single && row === first ? null : row.heading,
        note: weather ? null : row.note,
        // Each row's time is its own place's, so another zone's says whose clock it is.
        zone: row.otherZone?.short ?? null,
        weather: weather && {
          kind: weather.kind,
          condition: weather.condition,
          temperature: weather.temperature,
          rain: weather.rain ?? chance,
          wet: weather.rain !== null,
        },
        highlight: row.highlight && { types: [...row.highlight.types], text: row.highlight.text },
      };
    }),
    more: left > 0 ? t("trip.pictureMoreStops", { count: left }) : null,
    credits: [
      t("trip.pictureCredit"),
      ...(towns ? [t(TOWNS_PICTURE_CREDITS[towns])] : []),
      t("trip.pictureSite"),
    ],
  };
}

export type DayPicture = NonNullable<ReturnType<typeof dayPicture>>;

/** "skywatch-day-2-2026-12-22.png", by the date its title gives. */
export const pictureFileName = (picture: Pick<DayPicture, "day" | "date">) =>
  `skywatch-day-${picture.day}-${picture.date}.png`;

/** How a picture leaves the page: to the share sheet on a touch screen that can share the file,
 * else as a download, as a desktop's share sheet rarely reaches the chat apps used there. */
export const shareMethod = (
  nav: { canShare?: (data: ShareData) => boolean },
  file: File,
  coarse: boolean,
): "share" | "download" =>
  coarse && nav.canShare?.({ files: [file] }) === true ? "share" : "download";
