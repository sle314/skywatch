import { describe, expect, it } from "vitest";
import {
  allForecastDays,
  CARD_HOURLY,
  cardForecast,
  cardForecastUrl,
  elevationUrl,
  FORECAST_PLACES_PER_REQUEST,
  firstForecastHour,
  forecastDays,
  forecastUrl,
  inRequests,
  lastForecastHour,
  localDatesCovering,
  MAX_FORECAST_DAYS,
  PERIOD_HOURS,
  parseCitySearch,
  parseElevations,
  parseForecast,
  parseForecasts,
  parseRouteForecast,
  placeKey,
  ROUTE_PLACES_PER_REQUEST,
  routeForecastKey,
  routeForecastUrl,
  routePlacesPerRequest,
  searchUrl,
  utcDays,
  wholeLocalDates,
} from "@/weather/open-meteo.helpers";
import lisbon from "../../e2e/fixtures/forecast-lisbon.json" with { type: "json" };
import search from "../../e2e/fixtures/search-lisbon.json" with { type: "json" };
import elevation from "./fixtures/elevation.json" with { type: "json" };

const hourly = (time: string[], temperature: (number | null)[]) => ({
  hourly: {
    time,
    temperature_2m: temperature,
    weather_code: time.map(() => 61),
    visibility: time.map(() => 12_400),
    precipitation: time.map(() => 0.4),
  },
});

describe("forecastUrl", () => {
  it("asks for the whole forecast in the place's own time zone", () => {
    const url = new URL(forecastUrl([{ latitude: 38.7, longitude: -9.1 }]));
    expect(url.origin).toBe("https://api.open-meteo.com");
    expect(url.searchParams.get("forecast_days")).toBe(String(MAX_FORECAST_DAYS));
    expect(url.searchParams.get("timezone")).toBe("auto");
    expect(url.searchParams.get("hourly")).toContain("temperature_2m");
  });

  it("asks for several places at once, each to 4 decimals like its cache key", () => {
    const places = [
      { latitude: 38.7, longitude: -9.1 },
      { latitude: 59.912734, longitude: 10.746093 },
    ];
    const url = new URL(forecastUrl(places));
    expect(url.searchParams.get("latitude")).toBe("38.7000,59.9127");
    expect(url.searchParams.get("longitude")).toBe("-9.1000,10.7461");
    expect(places.map(placeKey)).toEqual(["38.7000,-9.1000", "59.9127,10.7461"]);
  });

  it("escapes search text", () => {
    expect(new URL(searchUrl("São Paulo & co")).searchParams.get("name")).toBe("São Paulo & co");
  });
});

describe("cardForecastUrl", () => {
  it("asks only what a day card shows over the dates, and reads an answer lacking the rest", () => {
    const url = new URL(
      cardForecastUrl([{ latitude: 45.8, longitude: 16 }], {
        from: "2026-12-20",
        to: "2026-12-22",
      }),
    );
    expect(url.searchParams.get("hourly")?.split(",")).toEqual(CARD_HOURLY);
    expect(CARD_HOURLY.length).toBeLessThanOrEqual(10);
    expect(url.searchParams.get("start_date")).toBe("2026-12-20");
    expect(url.searchParams.get("end_date")).toBe("2026-12-22");
    expect(url.searchParams.has("forecast_days")).toBe(false);

    const parsed = parseForecast(hourly(["2026-12-20T06:00", "2026-12-20T07:00"], [3, 4]));
    const card = parsed && cardForecast(parsed, Date.parse("2026-12-20T08:00Z"));
    expect(card?.days).toEqual([
      {
        date: "2026-12-20",
        periods: [expect.objectContaining({ hour: 6 })],
        hours: [
          expect.objectContaining({ hour: 6, temperature: 3 }),
          expect.objectContaining({ hour: 7 }),
        ],
      },
    ]);
    expect(Object.keys(card?.days[0]?.hours[0] ?? {})).not.toContain("feelsLike");

    // Asked from the viewer's date, which is already over a calendar day ahead.
    const ahead = parseForecast({
      ...hourly(["2026-12-19T23:00", "2026-12-20T06:00"], [3, 4]),
      utc_offset_seconds: 13 * 3600,
    });
    const aheadCard = ahead && cardForecast(ahead, Date.parse("2026-12-19T12:00Z"));
    expect(aheadCard?.days.map((day) => day.date)).toEqual(["2026-12-20"]);
  });
});

describe("parseForecast", () => {
  it("groups hours into days with the five periods picked out", () => {
    const days = parseForecast(lisbon)?.days;
    expect(days).toHaveLength(4);
    expect(days?.[0]?.date).toBe("2026-12-19");
    expect(days?.[0]?.hours).toHaveLength(24);
    expect(days?.[0]?.periods.map((period) => period.hour)).toEqual([...PERIOD_HOURS]);
  });

  it("rounds readings and turns visibility into kilometres", () => {
    const [day] = parseForecast(hourly(["2026-12-19T06:00"], [4.6]))?.days ?? [];
    expect(day?.hours[0]).toMatchObject({
      hour: 6,
      temperature: 5,
      code: 61,
      visibility: 12,
      precipitation: 0.4,
      humidity: 0,
    });
  });

  it("keeps a missing chance of rain unknown, never 0", () => {
    const json = hourly(["2026-12-19T06:00", "2026-12-19T07:00"], [4, 5]);
    const withChance = {
      hourly: { ...json.hourly, precipitation_probability: [null, 37.6] },
    };
    const hours = parseForecast(withChance)?.days[0]?.hours;
    expect(hours?.map((hour) => hour.precipitationProbability)).toEqual([null, 38]);
    const [day] = parseForecast(json)?.days ?? [];
    expect(day?.hours[0]?.precipitationProbability).toBeNull();
  });

  it("reads the hour from the text, whatever the viewer's time zone", () => {
    const [day] = parseForecast(hourly(["2026-12-19T23:00"], [1]))?.days ?? [];
    expect(day?.hours[0]?.hour).toBe(23);
  });

  it("leaves out hours with no temperature", () => {
    const days = parseForecast(hourly(["2026-12-19T06:00", "2026-12-19T10:00"], [3, null]))?.days;
    expect(days?.[0]?.hours.map((hour) => hour.hour)).toEqual([6]);
  });

  it("keeps the offset Open-Meteo labels the hours with", () => {
    for (const offset of [0, 3600, 19800, -18000]) {
      const json = { ...hourly(["2026-12-19T06:00"], [1]), utc_offset_seconds: offset };
      expect(parseForecast(json)?.utcOffsetSeconds).toBe(offset);
    }
  });

  it("keeps no offset when the answer has none that is a number", () => {
    for (const offset of [undefined, "3600", Number.NaN, Number.POSITIVE_INFINITY]) {
      const json = { ...hourly(["2026-12-19T06:00"], [1]), utc_offset_seconds: offset };
      const forecast = parseForecast(json);
      expect(forecast?.utcOffsetSeconds).toBeNull();
      expect(forecast?.days[0]?.hours).toHaveLength(1);
    }
  });

  it("keeps the place's time zone when the browser knows it", () => {
    const zone = (timezone: unknown) =>
      parseForecast({ ...hourly(["2026-12-19T06:00"], [1]), timezone })?.timeZone;
    expect(parseForecast(lisbon)?.timeZone).toBe("Europe/Lisbon");
    expect(zone("America/New_York")).toBe("America/New_York");
    expect(zone("GMT")).toBe("GMT");
    for (const timezone of [undefined, "", "Mars/Olympus", 3600]) expect(zone(timezone)).toBeNull();
  });

  it("rejects what is not a forecast", () => {
    expect(parseForecast(null)).toBeNull();
    expect(parseForecast({ error: true, reason: "Bad" })).toBeNull();
  });
});

describe("parseCitySearch", () => {
  it("lists places with their coordinates as id", () => {
    expect(parseCitySearch(search)[0]).toEqual({
      id: "38.71667--9.13333",
      name: "Lisbon",
      country: "Portugal",
      latitude: 38.71667,
      longitude: -9.13333,
    });
  });

  it("skips malformed results and copes with none", () => {
    expect(parseCitySearch({ results: [{ name: "No place" }] })).toEqual([]);
    expect(parseCitySearch({ generationtime_ms: 1 })).toEqual([]);
  });
});

describe("elevationUrl", () => {
  it("asks the Elevation API for every point at once", () => {
    const url = new URL(
      elevationUrl([
        { latitude: 45.81444, longitude: 15.97798 },
        { latitude: 47.00412, longitude: 11.50759 },
      ]),
    );
    expect(url.origin + url.pathname).toBe("https://api.open-meteo.com/v1/elevation");
    expect(url.searchParams.get("latitude")).toBe("45.8144,47.0041");
    expect(url.searchParams.get("longitude")).toBe("15.9780,11.5076");
  });
});

describe("parseElevations", () => {
  it("reads each point's height in the order asked", () => {
    expect(parseElevations(elevation, 3)).toEqual([123, 1370, 38]);
  });

  it("reads a height that isn't a finite number as unknown", () => {
    expect(parseElevations({ elevation: [12, null, "NaN", 30] }, 4)).toEqual([12, null, null, 30]);
  });

  it("rejects an answer short of a point, or without heights", () => {
    expect(parseElevations(elevation, 2)).toBeNull();
    expect(parseElevations({ error: true, reason: "Latitude must be in range" }, 1)).toBeNull();
  });
});

describe("allForecastDays", () => {
  it("is every whole UTC day the forecast holds, from today's", () => {
    expect(allForecastDays(Date.parse("2026-12-19T08:30Z"))).toEqual({
      from: Date.parse("2026-12-19T00:00Z"),
      to: Date.parse("2027-01-03T23:00Z"),
    });
  });
});

describe("forecastDays", () => {
  const at = (iso: string) => Date.parse(iso);
  const now = at("2026-12-19T09:00Z");

  it("covers the whole UTC days from the departure to the last arrival", () => {
    expect(
      forecastDays({ from: at("2026-12-19T10:20Z"), to: at("2026-12-20T11:40Z") }, now),
    ).toEqual({ from: at("2026-12-19T00:00Z"), to: at("2026-12-20T23:00Z") });
    // An arrival read as the next day's first hour needs that day too.
    expect(
      forecastDays({ from: at("2026-12-19T10:00Z"), to: at("2026-12-20T23:40Z") }, now).to,
    ).toBe(at("2026-12-21T23:00Z"));
  });

  it("asks the same for departures moved within the same days", () => {
    const early = forecastDays({ from: at("2026-12-20T06:00Z"), to: at("2026-12-20T09:00Z") }, now);
    const late = forecastDays({ from: at("2026-12-20T15:00Z"), to: at("2026-12-20T18:00Z") }, now);
    expect(late).toEqual(early);
    const places = [{ latitude: 45.8, longitude: 16 }];
    expect(routeForecastUrl(places, late)).toBe(routeForecastUrl(places, early));
    expect(routeForecastKey(places, late)).toBe(routeForecastKey(places, early));
  });

  it("stays within the forecast's range, today to its sixteenth day (UTC)", () => {
    const last = at("2027-01-03T23:00Z");
    expect(
      forecastDays({ from: at("2026-12-18T22:00Z"), to: at("2027-01-10T00:00Z") }, now),
    ).toEqual({ from: at("2026-12-19T00:00Z"), to: last });
    expect(
      forecastDays({ from: at("2027-02-01T00:00Z"), to: at("2027-02-02T00:00Z") }, now),
    ).toEqual({ from: last, to: last });
  });
});

describe("wholeLocalDates", () => {
  const at = (iso: string) => Date.parse(iso);
  const now = at("2026-12-19T09:00Z");

  it("adds a UTC day either side of the trip's, but stays within the forecast's days", () => {
    expect(
      wholeLocalDates({ from: at("2026-12-20T00:00Z"), to: at("2026-12-21T23:00Z") }, now),
    ).toEqual({ from: at("2026-12-19T00:00Z"), to: at("2026-12-22T23:00Z") });
    expect(wholeLocalDates(allForecastDays(now), now)).toEqual(allForecastDays(now));
  });

  it("keeps a 10-day trip's request within the 14 dates Open-Meteo weighs as one call", () => {
    const trip = { from: at("2026-12-20T00:00Z"), to: at("2026-12-29T23:00Z") };
    expect(utcDays(localDatesCovering(wholeLocalDates(trip, now), now))).toHaveLength(14);
  });
});

describe("utcDays", () => {
  it("lists each UTC day's start within a span over a UTC midnight", () => {
    const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-20T23:00Z") };
    expect(utcDays(days)).toEqual([
      Date.parse("2026-12-19T00:00Z"),
      Date.parse("2026-12-20T00:00Z"),
    ]);
  });
});

describe("firstForecastHour", () => {
  it("is the start of now's UTC day", () => {
    const first = Date.parse("2026-12-19T00:00Z");
    expect(firstForecastHour(first)).toBe(first);
    expect(firstForecastHour(Date.parse("2026-12-19T23:59Z"))).toBe(first);
  });
});

describe("lastForecastHour", () => {
  it("is the last hour of the sixteenth UTC day from now's", () => {
    const last = Date.parse("2027-01-03T23:00Z");
    expect(lastForecastHour(Date.parse("2026-12-19T00:00Z"))).toBe(last);
    expect(lastForecastHour(Date.parse("2026-12-19T23:59Z"))).toBe(last);
  });
});

describe("localDatesCovering", () => {
  it("adds a day either side of the UTC days, but never past the forecast's last", () => {
    const now = Date.parse("2026-12-19T09:00Z");
    expect(
      localDatesCovering(
        { from: Date.parse("2026-12-20T00:00Z"), to: Date.parse("2026-12-21T23:00Z") },
        now,
      ),
    ).toEqual({ from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-22T23:00Z") });
    expect(localDatesCovering(allForecastDays(now), now).to).toBe(lastForecastHour(now));
  });
});

describe("routeForecastUrl", () => {
  it("asks for every place at once, in instants and each place's zone, over the dates given", () => {
    const url = new URL(
      routeForecastUrl(
        [
          { latitude: 45.81444, longitude: 15.97798 },
          { latitude: 38.71667, longitude: -9.13333 },
        ],
        { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-20T23:00Z") },
      ),
    );
    expect(url.searchParams.get("latitude")).toBe("45.8144,38.7167");
    expect(url.searchParams.get("longitude")).toBe("15.9780,-9.1333");
    expect(url.searchParams.get("start_date")).toBe("2026-12-19");
    expect(url.searchParams.get("end_date")).toBe("2026-12-20");
    expect(url.searchParams.has("forecast_days")).toBe(false);
    expect(url.searchParams.get("timezone")).toBe("auto");
    expect(url.searchParams.get("timeformat")).toBe("unixtime");
    expect(url.searchParams.get("hourly")?.split(",")).toEqual([
      "temperature_2m",
      "weather_code",
      "precipitation",
      "precipitation_probability",
      "wind_speed_10m",
      "wind_gusts_10m",
      "relative_humidity_2m",
    ]);
  });
});

describe("inRequests", () => {
  it("splits places into groups of the size given, in order, the last one shorter", () => {
    expect(inRequests([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(inRequests([1, 2], 2)).toEqual([[1, 2]]);
    expect(inRequests([], 2)).toEqual([]);
  });
});

describe("routePlacesPerRequest", () => {
  const span = (dayCount: number) => ({
    from: Date.parse("2026-12-19T00:00Z"),
    to: Date.parse("2026-12-19T23:00Z") + (dayCount - 1) * 86_400_000,
  });

  it("asks 30 places a request over the 16 days alone (without the day before), about 0.47 MB", () => {
    expect(routePlacesPerRequest(allForecastDays(Date.parse("2026-12-19T08:30Z")))).toBe(30);
  });

  it("asks more places a request over fewer days, up to ROUTE_PLACES_PER_REQUEST", () => {
    expect(routePlacesPerRequest(span(8))).toBe(61);
    expect(routePlacesPerRequest(span(7))).toBe(69);
    expect(routePlacesPerRequest(span(5))).toBe(97);
    expect(routePlacesPerRequest(span(4))).toBe(ROUTE_PLACES_PER_REQUEST);
    expect(routePlacesPerRequest(span(1))).toBe(ROUTE_PLACES_PER_REQUEST);
  });

  it("counts a span clamped to one hour as a day", () => {
    const hour = Date.parse("2027-01-03T23:00Z");
    expect(routePlacesPerRequest({ from: hour, to: hour })).toBe(ROUTE_PLACES_PER_REQUEST);
  });
});

describe("FORECAST_PLACES_PER_REQUEST", () => {
  it("keeps a whole-forecast answer under 0.6 MB, at the e2e fixture's size per hour", () => {
    const hoursPerFixture = lisbon.hourly.time.length;
    const placeBytes = (JSON.stringify(lisbon).length * MAX_FORECAST_DAYS * 24) / hoursPerFixture;
    expect(placeBytes * FORECAST_PLACES_PER_REQUEST).toBeLessThan(600_000);
  });
});

describe("parseForecasts", () => {
  it("reads one place's object or several places' list, each on its own", () => {
    expect(parseForecasts(lisbon, 1)?.[0]).toEqual(parseForecast(lisbon));
    expect(parseForecasts([lisbon, {}], 2)?.map((forecast) => forecast !== null)).toEqual([
      true,
      false,
    ]);
    expect(parseForecasts([lisbon], 2)).toBeNull();
  });
});

describe("parseRouteForecast", () => {
  const location = (
    temperature: (number | null)[],
    precipitation: (number | null)[] = [0.4, 0],
  ) => ({
    hourly: {
      time: [1_766_102_400, 1_766_106_000],
      temperature_2m: temperature,
      weather_code: [61, 3],
      precipitation,
      precipitation_probability: [70, null],
      wind_speed_10m: [12.6, 8.2],
      wind_gusts_10m: [31.7, null],
      relative_humidity_2m: [81.4, null],
    },
  });

  it("reads each place's hours as instants, in order, with its zone", () => {
    const places = parseRouteForecast(
      [{ ...location([4.4, 5.6]), timezone: "Europe/Lisbon" }, location([null, 1])],
      2,
    );
    expect(places?.map((place) => place.timeZone)).toEqual(["Europe/Lisbon", null]);
    expect(places?.[0]?.hours).toEqual([
      {
        time: 1_766_102_400_000,
        temperature: 4,
        code: 61,
        precipitation: 0.4,
        precipitationProbability: 70,
        windSpeed: 13,
        windGusts: 32,
        humidity: 81,
      },
      {
        time: 1_766_106_000_000,
        temperature: 6,
        code: 3,
        precipitation: 0,
        precipitationProbability: null,
        windSpeed: 8,
        windGusts: null,
        humidity: 0,
      },
    ]);
    // An hour without a temperature is left out.
    expect(places?.[1]?.hours).toHaveLength(1);
  });

  it("keeps an hour without its rain, the rain unknown rather than dry", () => {
    expect(
      parseRouteForecast(location([4.4, 5.6], [null, 0]), 1)?.[0]?.hours.map(
        (hour) => hour.precipitation,
      ),
    ).toEqual([null, 0]);
  });

  it("leaves the gusts unknown when the answer has none, or one past any measured", () => {
    const { wind_gusts_10m: _, ...withoutGusts } = location([4.4, 5.6]).hourly;
    const gusts = (json: unknown) =>
      parseRouteForecast(json, 1)?.[0]?.hours.map((hour) => hour.windGusts);
    expect(gusts({ hourly: withoutGusts })).toEqual([null, null]);
    expect(
      gusts({ hourly: { ...location([4.4, 5.6]).hourly, wind_gusts_10m: [1e300, -5] } }),
    ).toEqual([null, null]);
  });

  it("reads one place answered as an object", () => {
    expect(parseRouteForecast(location([1, 2]), 1)).toHaveLength(1);
  });

  it("rejects an answer with the wrong number of places", () => {
    expect(parseRouteForecast([location([1, 2])], 2)).toBeNull();
    expect(parseRouteForecast([{ error: true }], 1)).toBeNull();
  });
});
