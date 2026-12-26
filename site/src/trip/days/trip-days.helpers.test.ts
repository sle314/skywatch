import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import {
  dayTimeline,
  type FerrySpan,
  type StopTimes,
  stopTimes,
  type TimelineStop,
} from "@/trip/days/timeline";
import { chosenDayRows, setAsideNotes, tripDays } from "@/trip/days/trip-days.helpers";
import { stopRows } from "@/trip/stops/stop-rows.helpers";
import type { Stop } from "@/trip/stops/stops";
import { everyStopBetween } from "@/trip/stops/stops.fixture";
import type { Highlight } from "@/weather/highlights";
import type { TimedWeather } from "@/weather/types";

const t = createTranslator({ locale: "en", messages });

const stop = (kind: Stop["kind"], name: string, km: number, hours: number): Stop => ({
  id: name,
  kind,
  name,
  countryCode: "SI",
  latitude: 0,
  longitude: 0,
  km,
  seconds: hours * 3600,
  altitude: null,
});

const HOUR = 3_600_000;

/** The trip's days, ending at the `overnights`, with a forecast hour at every arrival and every
 * night's leaving, so each row has weather: dry unless `weather` changes it at an instant. */
function daysOf(
  stops: Stop[],
  drive: number[],
  overnights: number[],
  times: (timeline: TimelineStop[]) => StopTimes | null,
  choices = { nights: [] as number[], canChoose: true },
  ferries: FerrySpan[] = [],
  weather: (instant: number) => Partial<TimedWeather> = () => ({}),
  ticked: readonly Highlight[] = [],
) {
  const timeline = dayTimeline(stops, overnights, ferries);
  const at = times(timeline);
  const arrivals = at?.arrivals ?? stops.map(() => 0);
  const hour = (instant: number): TimedWeather => ({
    time: Math.floor(instant / HOUR) * HOUR,
    temperature: 3,
    code: 0,
    precipitation: 0,
    precipitationProbability: 0,
    windSpeed: 10,
    windGusts: null,
    ...weather(instant),
  });
  const hours = arrivals.map((arrival, index) => {
    const leaves = at?.leaves[index];
    return leaves == null ? [hour(arrival)] : [hour(arrival), hour(leaves)];
  });
  const forecast = { days: { from: 0, to: Date.parse("2027-01-01T00:00Z") }, hours };
  return tripDays(
    {
      stops,
      timeline,
      times: at,
      rows: stopRows({ stops, times: at, forecast, timeZone: "UTC", ticked }, t),
      drive,
      ...choices,
      timeZone: "UTC",
    },
    t,
  );
}

describe("tripDays", () => {
  // Driving 2 h a day from Sat 22:00 UTC: the first night is at Ljubljana (1 h on), as Celje
  // (2.5 h) is past 2 h + 10%; the second day leaves Sun 22:00 and crosses midnight before
  // Maribor.
  const driven = [
    stop("start", "Zagreb", 0, 0),
    stop("town", "Ljubljana", 140, 1),
    stop("town", "Celje", 200, 2.5),
    stop("end", "Maribor", 260, 3),
  ];
  const departure = Date.parse("2026-12-19T22:00:00Z");
  const leaving = (timeline: TimelineStop[]) => stopTimes(timeline, departure);
  // Days start at the departure's time on the viewer's clock.
  beforeEach(() => vi.stubEnv("TZ", "UTC"));
  afterEach(() => vi.unstubAllEnvs());

  it("keeps a trip without nights one list with a slim header, dated where the date changes", () => {
    const [day, ...more] = daysOf(driven, [], [], leaving);
    expect(more).toEqual([]);
    expect(day).toMatchObject({ key: "day-1", label: "Along the way", night: null });
    expect(day?.header).toEqual({
      slim: true,
      title: null,
      route: null,
      drive: "260 km · 3 h 0 min driving",
      times: null,
      leave: null,
      highest: null,
      hours: {
        day: 1,
        days: 1,
        value: "",
        label: "Hours per day (blank: non-stop)",
        unit: "h a day",
        placeholder: "non-stop",
        fixed: null,
      },
      longDay: null,
      highlights: null,
    });
    expect(day?.rows.map((row) => [row.name, row.time, row.heading])).toEqual([
      ["Zagreb", "22:00", "Sat, Dec 19"],
      ["Ljubljana", "23:00", null],
      ["Celje", "00:30", "Sun, Dec 20"],
      ["Maribor", "01:00", null],
    ]);
  });

  it("gives each day its route, distance, driving time, times and night", () => {
    const days = daysOf(driven, [2], [1], leaving);
    expect(days.map((day) => [day.key, day.label, day.header, day.night])).toMatchObject([
      [
        "day-1",
        "Day 1 stops",
        {
          title: "Day 1 · Sat, Dec 19",
          route: "Zagreb → Ljubljana",
          drive: "140 km · 1 h 0 min driving",
          times: "Arrives 23:00",
          leave: { day: 1, value: "22:00", label: "Day 1 leaves at" },
          hours: { day: 1, value: "2", label: "Hours driven on day 1, in its section", unit: "h" },
        },
        "Night in Ljubljana · leaves Sun 22:00",
      ],
      [
        "day-2",
        "Day 2 stops",
        {
          title: "Day 2 · Sun, Dec 20",
          route: "Ljubljana → Maribor",
          drive: "120 km · 2 h 0 min driving",
          times: "Arrives 00:00",
          leave: { day: 2, value: "22:00", label: "Day 2 leaves at" },
          hours: { day: 2, value: "2", label: "Hours driven on day 2, in its section" },
        },
        null,
      ],
    ]);
  });

  it("opens a day at the night's stop, leaving then, without its weather or a date", () => {
    const [first, second] = daysOf(driven, [2], [1], leaving);
    expect(first?.rows.map((row) => [row.name, row.time, row.heading])).toEqual([
      ["Zagreb", "22:00", null],
      ["Ljubljana", "23:00", null],
    ]);
    expect(first?.rows[1]?.weather).not.toBeNull();
    // Driven past midnight, the first row after it is dated, once.
    expect(second?.rows.map((row) => [row.name, row.time, row.heading])).toEqual([
      ["Ljubljana", "22:00", null],
      ["Celje", "23:30", null],
      ["Maribor", "00:00", "Mon, Dec 21"],
    ]);
    expect(second?.rows[0]).toMatchObject({ weather: null, note: null });
  });

  describe("highlights", () => {
    const rainAt = (iso: string) => (instant: number) =>
      instant === Date.parse(iso) ? { code: 61 } : {};
    const highlighted = (days: ReturnType<typeof daysOf>) =>
      days.map((day) => day.rows.map((row) => row.highlighted));
    const nights = { nights: [] as number[], canChoose: true };

    it("judges a later day's opening stop by the morning it is left, not the evening before", () => {
      // Wet on arriving at Ljubljana on Saturday night, dry when leaving on Sunday.
      const evening = daysOf(driven, [2], [1], leaving, nights, [], rainAt("2026-12-19T23:00Z"), [
        "rain",
      ]);
      expect(highlighted(evening)).toEqual([
        [false, true],
        [false, false, false],
      ]);
      expect(evening[1]?.rows[0]?.highlight).toBeNull();

      const morning = daysOf(driven, [2], [1], leaving, nights, [], rainAt("2026-12-20T22:00Z"), [
        "rain",
      ]);
      expect(highlighted(morning)).toEqual([
        [false, false],
        [true, false, false],
      ]);
      expect(morning[1]?.rows[0]?.highlight).toEqual({ types: ["rain"], text: "Rain on leaving" });
    });

    const counts = (days: ReturnType<typeof daysOf>) => days.map((day) => day.header.highlights);

    it("counts each day's stops per kind ticked, in order, one stop under each of its kinds", () => {
      const wet = { code: 61, windGusts: 70 };
      const both = daysOf(driven, [2], [1], leaving, nights, [], () => wet, ["wind", "rain"]);
      // Celje's arrival falls between the hours given, so it has no weather.
      expect(counts(both)).toEqual([
        "2 stops with rain and 2 stops with strong wind",
        "2 stops with rain and 2 stops with strong wind",
      ]);
      const mixed = (instant: number) =>
        instant === Date.parse("2026-12-19T22:00Z")
          ? { code: 45 }
          : rainAt("2026-12-19T23:00Z")(instant);
      expect(counts(daysOf(driven, [2], [1], leaving, nights, [], mixed, ["fog", "rain"]))).toEqual(
        ["1 stop with rain and 1 stop in fog", null],
      );
    });

    it("counts a night's stop on its evening's day and its morning's, by each hour", () => {
      const evening = rainAt("2026-12-19T23:00Z");
      const morning = rainAt("2026-12-20T22:00Z");
      const ticked: Highlight[] = ["rain"];
      expect(counts(daysOf(driven, [2], [1], leaving, nights, [], evening, ticked))).toEqual([
        "1 stop with rain",
        null,
      ]);
      expect(counts(daysOf(driven, [2], [1], leaving, nights, [], morning, ticked))).toEqual([
        null,
        "1 stop with rain",
      ]);
      const both = (instant: number) => ({ ...evening(instant), ...morning(instant) });
      expect(counts(daysOf(driven, [2], [1], leaving, nights, [], both, ticked))).toEqual([
        "1 stop with rain",
        "1 stop with rain",
      ]);
    });

    it("names the last stop judged when the forecast ends within the day", () => {
      const forecastEnd = Date.parse("2026-12-20T23:00Z");
      const days = daysOf(driven, [2], [1], leaving, nights, [], () => ({ code: 61 }), ["rain"]);
      const shortened = daysOf(
        driven,
        [2],
        [1],
        leaving,
        nights,
        [],
        // An hour with no time is one the forecast doesn't hold.
        (instant) => (instant > forecastEnd ? { time: Number.NaN } : { code: 61 }),
        ["rain"],
      );
      expect(counts(days)[1]).not.toMatch(/forecast until/);
      expect(counts(shortened)[1]).toBe("1 stop with rain; forecast until Ljubljana");
    });

    it("counts nothing when nothing ticked is found, or nothing is ticked", () => {
      const rain = () => ({ code: 61 });
      expect(counts(daysOf(driven, [2], [1], leaving, nights, [], rain, ["snow"]))).toEqual([
        null,
        null,
      ]);
      expect(counts(daysOf(driven, [2], [1], leaving, nights, [], rain))).toEqual([null, null]);
    });

    it("highlights no row with nothing ticked", () => {
      const days = daysOf(driven, [2], [1], leaving, nights, [], () => ({ code: 61 }));
      expect(
        highlighted(days)
          .flat()
          .every((each) => !each),
      ).toBe(true);
    });
  });

  it("heads each day by its number without a departure, and names the night", () => {
    const days = daysOf(driven, [2], [1], () => null);
    expect(days.map((day) => [day.header?.title, day.header?.times, day.night])).toEqual([
      ["Day 1", null, "Night in Ljubljana"],
      ["Day 2", null, null],
    ]);
    expect(days[1]?.header?.drive).toBe("120 km · 2 h 0 min driving");
    expect(days.flatMap((day) => day.rows.map((row) => [row.time, row.heading]))).toEqual(
      days.flatMap((day) => day.rows.map(() => [null, null])),
    );
  });

  it("names no night where the car leaves as soon as it gets in, after a ferry", () => {
    // 30 h to Ljubljana, 28 h on board: in Mon 04:00, past Sunday's 22:00, so it drives straight
    // on.
    const ferry = [
      stop("start", "Zagreb", 0, 0),
      stop("town", "Ljubljana", 140, 30),
      stop("end", "Maribor", 260, 31),
    ];
    const crossing = [{ fromSeconds: 3600, toSeconds: 29 * 3600 }];
    const days = daysOf(ferry, [2], [1], leaving, undefined, crossing);
    expect(days).toHaveLength(2);
    expect(days.map((day) => day.night)).toEqual([null, null]);
    // Its input shows the departure's time, so the header says when it really leaves.
    expect(days[1]?.header?.times).toBe("Leaves 04:00, arrives 05:00");
    expect(days[1]?.header?.leave?.value).toBe("22:00");
    // Chosen, that night is named all the same.
    const chosen = daysOf(ferry, [], [1], leaving, { nights: [1], canChoose: true }, crossing);
    expect(chosen[0]?.night).toBe("Night in Ljubljana · leaves Mon 04:00");
    // No bed to look for where the car drives on, but one for the night chosen: in at 04:00,
    // booked from the evening before.
    expect(days.map((day) => day.sleep)).toEqual([null, null]);
    expect(chosen[0]?.sleep?.links[0]?.href).toContain("checkin=2026-12-20&checkout=2026-12-21");
  });

  it("links each night spent but the trip's end to places to stay there", () => {
    const [first, second] = daysOf(driven, [2], [1], leaving);
    expect(first?.sleep?.label).toBe("Places to stay in Ljubljana");
    expect(first?.sleep?.links.map((link) => [link.site, link.text])).toEqual([
      ["booking", "Booking.com"],
      ["maps", "Google Maps"],
      ["airbnb", "Airbnb"],
    ]);
    // In Sat 23:00, out Sun 22:00.
    expect(first?.sleep?.links[0]?.href).toBe(
      "https://www.booking.com/searchresults.html?ss=Ljubljana%2C+Slovenia&checkin=2026-12-19&checkout=2026-12-20",
    );
    expect(first?.sleep?.links[0]?.label).toBe(
      "Booking.com: places to stay in Ljubljana, Dec 19 to Dec 20 (opens in a new tab)",
    );
    // Google Maps takes no dates, so its label claims none.
    expect(first?.sleep?.links[1]?.label).toBe(
      "Google Maps: places to stay in Ljubljana (opens in a new tab)",
    );
    expect(second?.sleep).toBeNull();
  });

  it("links an untimed trip's nights without dates, and a km mark to Google Maps near it", () => {
    const [first] = daysOf(driven, [2], [1], () => null);
    expect(first?.sleep?.links[2]?.href).toBe(
      "https://www.airbnb.com/s/Ljubljana%2C%20Slovenia/homes",
    );
    expect(first?.sleep?.links[2]?.label).toBe(
      "Airbnb: places to stay in Ljubljana (opens in a new tab)",
    );
    const mark = { ...stop("mark", "", 140, 1), id: "km-140", latitude: 46.05, longitude: 14.5 };
    const marked = [driven[0], mark, driven[3]].filter((stop) => stop !== undefined);
    const sleep = daysOf(marked, [2], [1], leaving)[0]?.sleep;
    expect(sleep?.label).toBe("Places to stay near Km 140");
    expect(sleep?.links).toEqual([
      {
        site: "maps",
        href: "https://www.google.com/maps/search/?api=1&query=hotels+near+46.0500%2C14.5000",
        text: "Google Maps",
        label: "Google Maps: places to stay near Km 140 (opens in a new tab)",
      },
    ]);
  });

  describe("each day's leaving time", () => {
    const hourly = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        stop(
          index === 0 ? "start" : index === count - 1 ? "end" : "town",
          `T${index}`,
          index * 90,
          index,
        ),
      );

    it("shows a later day's own time, or the departure's, on days 1 to 14 of a timed trip", () => {
      const stops = hourly(17);
      const leaveAt = ["06:00", null];
      const days = tripDays(
        {
          stops,
          timeline: dayTimeline(stops, everyStopBetween(stops)),
          times: stopTimes(dayTimeline(stops, everyStopBetween(stops)), departure, leaveAt),
          rows: stopRows({ stops, times: null, forecast: null }, t),
          drive: [1],
          nights: [],
          canChoose: true,
          timeZone: "UTC",
          leaveAt,
        },
        t,
      );
      expect(days.map((day) => day.header.leave?.value ?? null)).toEqual([
        "22:00",
        "06:00",
        ...Array(12).fill("22:00"),
        null,
        null,
      ]);
      expect(days[13]?.header.leave?.label).toBe("Day 14 leaves at");
      // Day 15 has no input, so its header keeps when it leaves.
      expect(days[14]?.header.times).toMatch(/^Leaves 22:00, arrives /);
    });

    it("has none on an untimed or one-day trip", () => {
      expect(daysOf(driven, [2], [1], () => null).map((day) => day.header.leave)).toEqual([
        null,
        null,
      ]);
      expect(daysOf(driven, [], [], leaving)[0]?.header.leave).toBeNull();
    });

    it("keeps when a day really leaves in its header when that is later than its time", () => {
      // Leaving Sat 22:00, 16 h on arrives Sun 14:00: day 2's 13:00 is too soon, so it leaves
      // 6 h after arriving, which it says.
      const long = [
        stop("start", "A", 0, 0),
        stop("town", "B", 1000, 16),
        stop("end", "C", 1100, 17),
      ];
      const leaveAt = ["13:00"];
      const timeline = dayTimeline(long, [1]);
      const [, second] = tripDays(
        {
          stops: long,
          timeline,
          times: stopTimes(timeline, departure, leaveAt),
          rows: stopRows({ stops: long, times: null, forecast: null }, t),
          drive: [16],
          nights: [],
          canChoose: true,
          timeZone: "UTC",
          leaveAt,
        },
        t,
      );
      expect(second?.header.leave?.value).toBe("13:00");
      expect(second?.header.times).toBe("Leaves 20:00, after a 6 h rest, arrives 21:00");
    });
  });

  it("gives each day's header its highest point on the road, or none without heights", () => {
    // A pass at km 100, on day 1 (to Ljubljana, km 140); day 2 climbs to Maribor.
    const points = [0, 100, 140, 200, 260].map((km, index) => ({
      latitude: 0,
      longitude: 0,
      km,
      seconds: km * 36,
      altitude: [120, 1370, 300, 250, 400][index] ?? 0,
    }));
    const timeline = dayTimeline(driven, [1]);
    const days = tripDays(
      {
        stops: driven,
        timeline,
        times: null,
        rows: stopRows({ stops: driven, times: null, forecast: null }, t),
        drive: [2],
        nights: [],
        canChoose: true,
        timeZone: "UTC",
        leaveAt: [],
        points,
      },
      t,
    );
    expect(days.map((day) => day.header.highest)).toEqual([
      "Highest point about 1,370 m at km 100",
      "Highest point about 400 m at km 260",
    ]);
    expect(daysOf(driven, [2], [1], () => null).map((day) => day.header.highest)).toEqual([
      null,
      null,
    ]);
  });

  describe("each day's hours", () => {
    const hoursOf = (stops: Stop[], drive: number[], overnights: number[]) =>
      tripDays(
        {
          stops,
          timeline: dayTimeline(stops, overnights),
          times: null,
          rows: stopRows({ stops, times: null, forecast: null }, t),
          drive,
          nights: [],
          canChoose: true,
        },
        t,
      ).map((day) => day.header.hours);

    it("shows a one-day trip's hours, when short enough for its hours", () => {
      expect(hoursOf(driven, [8], [])).toEqual([
        expect.objectContaining({ value: "8", label: "Hours per day (blank: non-stop)" }),
      ]);
    });

    it("sets every day from any day's input on a trip of several days without stops", () => {
      expect(hoursOf(driven, [], [1])).toEqual([
        expect.objectContaining({
          value: "",
          label: "Hours per day, from day 1's section (blank: non-stop)",
        }),
        expect.objectContaining({
          value: "",
          label: "Hours per day, from day 2's section (blank: non-stop)",
        }),
      ]);
    });

    // An hour between towns on a one-hour day: a night at each.
    const long = Array.from({ length: 17 }, (_, index) =>
      stop(
        index === 0 ? "start" : index === 16 ? "end" : "town",
        `Town ${index}`,
        index * 90,
        index,
      ),
    );

    it("lets day 14 set every day after it, which show its hours", () => {
      const hours = hoursOf(long, [1, 1.5], everyStopBetween(long));
      expect(hours).toHaveLength(16);
      expect(hours[12]).toMatchObject({
        value: "1.5",
        label: "Hours driven on day 13, in its section",
      });
      expect(hours[13]).toMatchObject({
        value: "1.5",
        label: "Hours driven on day 14 and after, in its section",
        fixed: null,
      });
      expect(hours.slice(14)).toEqual([
        expect.objectContaining({ label: null, fixed: "1.5 h, as day 14" }),
        expect.objectContaining({ label: null, fixed: "1.5 h, as day 14" }),
      ]);
    });

    it("says day 14 alone when it is the last", () => {
      const fourteen = [...long.slice(0, 14), { ...long[14], kind: "end" } as Stop];
      const hours = hoursOf(fourteen, [1], everyStopBetween(fourteen));
      expect(hours).toHaveLength(14);
      expect(hours[13]?.label).toBe("Hours driven on day 14, in its section");
    });
  });
});

describe("setAsideNotes", () => {
  const lyon = { id: "l", name: "Lyon", country: "France", latitude: 45.76, longitude: 4.83 };
  it("says why each night set aside ends no day", () => {
    const notes = setAsideNotes(
      [
        { night: { place: lyon, leg: 0 }, reason: "offRoute", offRoadKm: 40.4 },
        { night: { place: lyon, leg: 1 }, reason: "atEnd", offRoadKm: 1 },
        {
          night: { place: { ...lyon, name: "Zagreb" }, leg: 0 },
          reason: "atStart",
          offRoadKm: 0,
        },
      ],
      t,
    );
    expect(notes.map((note) => note.text)).toEqual([
      "Lyon is 40 km off this route, so no night is spent there; choose a place on it.",
      "Lyon is where the trip ends, so no night is spent there.",
      "Zagreb is where the trip starts, so no night is spent there.",
    ]);
    expect(new Set(notes.map((note) => note.key)).size).toBe(3);
  });
});

describe("choosing nights", () => {
  // Driving 2 h a day; Celje (2.5 h) chosen: day 1 runs on past its hours' night at Ljubljana.
  const stops = [
    stop("start", "Zagreb", 0, 0),
    stop("town", "Ljubljana", 140, 1),
    stop("mark", "", 170, 2),
    stop("town", "Celje", 200, 2.5),
    stop("end", "Maribor", 260, 3),
  ];
  const daysWith = (nights: number[], canChoose = true, drive = [2]) =>
    daysOf(stops, drive, nights, () => null, { nights, canChoose });
  const buttons = (days: ReturnType<typeof daysWith>) =>
    days.flatMap((day) =>
      day.rows.map((row) => [row.name, row.night ? (row.night.text ?? "moon") : null]),
    );

  it("offers a night at each town, never at the ends, a km mark or a day's repeated start", () => {
    expect(buttons(daysWith([3]))).toEqual([
      ["Zagreb", null],
      ["Ljubljana", "moon"],
      ["Km 170", null],
      ["Celje", "Night chosen"],
      ["Celje", null],
      ["Maribor", null],
    ]);
    const celje = daysWith([3])[0]?.rows.at(-1);
    expect(celje?.night).toMatchObject({ pressed: true, label: "Spend a night at Celje" });
  });

  it("lets a chosen night be dropped, and no other be chosen once full", () => {
    const [first, second] = daysWith([3], false);
    expect(first?.rows[1]?.night?.disabled).toBe(true);
    expect(first?.rows.at(-1)?.night?.disabled).toBe(false);
    expect(second?.removeNight).toBeNull();
    expect(first?.removeNight).toEqual({
      index: 3,
      place: "Celje",
      duration: "2 h 30 min",
      label: "Remove the night at Celje",
    });
  });

  it("offers to sleep off the route where a night can still be chosen, or replaces one", () => {
    const sleep = (days: ReturnType<typeof daysWith>) =>
      days.flatMap((day) =>
        day.rows.flatMap((row) =>
          row.night ? [[row.name, row.night.canSleepElsewhere, row.night.sleepElsewhereLabel]] : [],
        ),
      );
    expect(sleep(daysWith([3]))).toEqual([
      ["Ljubljana", true, "Sleep somewhere off the route near Ljubljana"],
      ["Celje", true, "Sleep somewhere off the route instead of Celje"],
    ]);
    expect(sleep(daysWith([3], false))).toEqual([
      ["Ljubljana", false, "Sleep somewhere off the route near Ljubljana"],
      ["Celje", true, "Sleep somewhere off the route instead of Celje"],
    ]);
  });

  it("warns of a day ending at a chosen night past its hours and the tenth they may run over", () => {
    expect(daysWith([3])[0]?.header.longDay).toBe("Long day: 2 h 30 min driving");
    expect(daysWith([3], true, [2.5])[0]?.header.longDay).toBeNull();
    expect(daysWith([1])[0]?.header.longDay).toBeNull();
    // Without hours, past the most a day drives.
    const long = [
      stop("start", "Zagreb", 0, 0),
      stop("town", "Far", 1500, 17),
      stop("end", "End", 1600, 18),
    ];
    const [day] = daysOf(long, [], [1], () => null, { nights: [1], canChoose: true });
    expect(day?.header.longDay).toBe("Long day: 17 h 0 min driving");
    const [byHours] = daysOf(long, [16], [1], () => null);
    expect(byHours?.header.longDay).toBeNull();
  });

  it("says in the settings' row of a day ending at a chosen night where and after how long", () => {
    expect(chosenDayRows(daysWith([3]), t)).toEqual([
      {
        index: 3,
        text: "Ends at Celje: 2 h 30 min",
        inputLabel: "Hours driven on day 1, which ends at Celje",
        removeLabel: "Remove the night at Celje",
      },
      null,
    ]);
  });
});
