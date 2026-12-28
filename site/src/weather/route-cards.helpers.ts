import { instantDate, instantTime } from "@/i18n/format";
import { PERIOD_HOURS } from "@/weather/open-meteo.helpers";
import type { CardDay, CardForecast, CardHour, TimedWeather } from "@/weather/types";

const isPeriod = (hour: CardHour) => (PERIOD_HOURS as readonly number[]).includes(hour.hour);

/** A route stop's hours as day cards on the town's own calendar in `zone`, as a city's forecast
 * draws them: from the town's today on, and only dates holding a period hour, as the hours end on
 * a UTC day and the local date it spills into holds an hour or two past midnight. */
export function routeCardForecast(hours: TimedWeather[], zone: string, now: number): CardForecast {
  const today = instantDate(now, zone);
  const byDate = new Map<string, CardHour[]>();
  for (const { time, ...weather } of hours) {
    const date = instantDate(time, zone);
    if (date < today) continue;
    // The hour a half-hour zone's "05:30" falls in is 5, as a city's forecast reads it.
    const hour = Number.parseInt(instantTime(time, zone).slice(0, 2), 10);
    const { precipitation: _, ...card } = weather;
    const dayHours = byDate.get(date) ?? [];
    dayHours.push({ ...card, hour });
    byDate.set(date, dayHours);
  }
  const days: CardDay[] = [...byDate].map(([date, dayHours]) => ({
    date,
    hours: dayHours,
    periods: dayHours.filter(isPeriod),
  }));
  return { days: days.filter((day) => day.periods.length > 0) };
}
