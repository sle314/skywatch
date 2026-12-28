import { describe, expect, it } from "vitest";
import { HOUR_MS } from "@/shared/clock";
import { hourWeather } from "@/weather/hour-weather.fixture";
import { routeCardForecast } from "@/weather/route-cards.helpers";

describe("routeCardForecast", () => {
  it("draws each town's hours as cards on its own calendar, from its today, period dates only", () => {
    const first = Date.parse("2026-12-19T00:00Z");
    const hours = Array.from({ length: 48 }, (_, index) =>
      hourWeather(first + index * HOUR_MS, { temperature: index }),
    );
    const now = Date.parse("2026-12-20T09:00Z");

    const zagreb = routeCardForecast(hours, "Europe/Zagreb", now);
    // Dec 19 is before Zagreb's today; Dec 21 holds only 00:00 there, no period.
    expect(zagreb.days.map((day) => day.date)).toEqual(["2026-12-20"]);
    const [day] = zagreb.days;
    expect(day?.hours.map((hour) => hour.hour)).toEqual(Array.from({ length: 24 }, (_, h) => h));
    expect(day?.periods.map((period) => [period.hour, period.temperature])).toEqual([
      [6, 29],
      [10, 33],
      [14, 37],
      [18, 41],
      [22, 45],
    ]);
    expect(day?.periods[0]).not.toHaveProperty("precipitation");

    const lisbon = routeCardForecast(hours, "Europe/Lisbon", Date.parse("2026-12-19T09:00Z"));
    expect(lisbon.days.map((day) => [day.date, day.hours.length])).toEqual([
      ["2026-12-19", 24],
      ["2026-12-20", 24],
    ]);
    expect(lisbon.days[1]?.periods[0]).toMatchObject({ hour: 6, temperature: 30 });
  });
});
