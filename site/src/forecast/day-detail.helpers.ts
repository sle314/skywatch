import type { HourMark } from "@/forecast/city-view.helpers";
import type { Translate } from "@/i18n";
import { hourOfDay, longDay, weekday } from "@/i18n/format";
import {
  type CompassPoint,
  compassPoint,
  conditionKind,
  STRONG_GUSTS,
  temperatureBand,
  uvLevel,
} from "@/weather/conditions";
import {
  type ConditionText,
  conditionText,
  knownChanceMark,
  rainAmount,
  rainText,
  temperatureMark,
  temperatureRange,
} from "@/weather/describe";
import type { DayForecast, HourForecast } from "@/weather/types";

export type SummaryKey = "range" | "total" | "chance" | "wind" | "pressure" | "uv";

export type DayDetailText = ConditionText &
  Translate<
    | "day.degrees"
    | "day.percent"
    | "day.chanceUnknown"
    | "day.speed"
    | "day.range"
    | "day.millimetres"
    | "detail.hectopascals"
    | "detail.kilometres"
    | "detail.windAndGusts"
    | "detail.feelsLike"
    | "detail.gustsValue"
    | "detail.humidityValue"
    | "detail.uvValue"
    | "detail.tempRange"
    | "detail.totalPrecipitation"
    | "detail.maxChance"
    | "detail.windGusts"
    | "detail.averagePressure"
    | "detail.maxUv"
    | `compass.${CompassPoint}`
  >;

const max = (values: number[]) => Math.max(...values);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const average = (values: number[]) => Math.round(sum(values) / values.length);

function summaries(hours: HourForecast[], t: DayDetailText) {
  const pick = <K extends keyof HourForecast>(key: K) => hours.map((hour) => hour[key]);
  const temperatures = pick("temperature");
  const total = sum(pick("precipitation"));
  const chances = pick("precipitationProbability").filter((chance) => chance !== null);
  const chance = chances.length ? max(chances) : null;
  const uv = max(pick("uvIndex"));
  return [
    {
      key: "range",
      label: t("detail.tempRange"),
      value: t("day.range", { min: Math.min(...temperatures), max: max(temperatures) }),
      highlight: false,
    },
    {
      key: "total",
      label: t("detail.totalPrecipitation"),
      value: rainText(total, t),
      highlight: rainAmount(total) > 0,
    },
    {
      key: "chance",
      label: t("detail.maxChance"),
      value: knownChanceMark(chance, t).text,
      highlight: chance !== null && chance >= 50,
    },
    {
      key: "wind",
      label: t("detail.windGusts"),
      value: t("detail.windAndGusts", {
        wind: max(pick("windSpeed")),
        gusts: max(pick("windGusts")),
      }),
      highlight: false,
    },
    {
      key: "pressure",
      label: t("detail.averagePressure"),
      value: t("detail.hectopascals", { value: average(pick("pressure")) }),
      highlight: false,
    },
    {
      key: "uv",
      label: t("detail.maxUv"),
      value: uv.toFixed(1),
      highlight: uvLevel(uv) === "high",
    },
  ] satisfies { key: SummaryKey; label: string; value: string; highlight: boolean }[];
}

const UV_TONES = { low: "plain", moderate: "moderate", high: "strong" } as const;

function hourRow(hour: HourForecast, t: DayDetailText) {
  const strongGusts = hour.windGusts > STRONG_GUSTS;
  const uv = uvLevel(hour.uvIndex);
  const rain = rainAmount(hour.precipitation);
  return {
    hour: hour.hour,
    time: hourOfDay(hour.hour),
    kind: conditionKind(hour.code),
    condition: conditionText(hour.code, t),
    temperature: temperatureMark(hour.temperature, t),
    feelsLike: temperatureMark(hour.feelsLike, t),
    feelsLikeNote: {
      text: t("detail.feelsLike", { value: hour.feelsLike }),
      band: temperatureBand(hour.feelsLike),
    },
    dewPoint: temperatureMark(hour.dewPoint, t),
    chance: knownChanceMark(hour.precipitationProbability, t),
    precipitation: {
      text: String(rain),
      tone: rain > 0 ? ("wet" as const) : ("plain" as const),
    },
    humidity: t("day.percent", { value: hour.humidity }),
    humidityShort: t("detail.humidityValue", { value: hour.humidity }),
    wind: String(hour.windSpeed),
    windSpeed: t("day.speed", { value: hour.windSpeed }),
    gusts: {
      text: String(hour.windGusts),
      tone: strongGusts ? ("strong" as const) : ("plain" as const),
    },
    strongGusts: strongGusts ? t("detail.gustsValue", { value: hour.windGusts }) : null,
    direction: {
      degrees: hour.windDirection,
      text: t(`compass.${compassPoint(hour.windDirection)}`),
    },
    cloud: t("day.percent", { value: hour.cloudCover }),
    visibility: t("detail.kilometres", { value: hour.visibility }),
    uv: { text: hour.uvIndex.toFixed(1), tone: UV_TONES[uv] },
    notableUv:
      uv === "low"
        ? null
        : { text: t("detail.uvValue", { value: hour.uvIndex.toFixed(1) }), tone: UV_TONES[uv] },
    pressure: String(hour.pressure),
  };
}

/** One day's hours; `marks` are the day's picked-out hours, the first of which is scrolled to. */
export function dayDetailView(day: DayForecast, t: DayDetailText, marks: HourMark[] = []) {
  const markOf = (hour: number) => {
    const labels = marks.filter((mark) => mark.hour === hour).map((mark) => mark.label);
    return labels.length ? labels.join(", ") : null;
  };
  const scrollHour = day.hours.find((hour) => markOf(hour.hour) !== null)?.hour ?? null;
  return {
    weekday: weekday(day.date),
    date: longDay(day.date),
    scrollHour,
    ...temperatureRange(
      day.hours.map((hour) => hour.temperature),
      t,
    ),
    summaries: summaries(day.hours, t),
    hours: day.hours.map((hour) => {
      const mark = markOf(hour.hour);
      return {
        ...hourRow(hour, t),
        mark,
        marked: mark !== null,
        scrollTarget: hour.hour === scrollHour,
      };
    }),
  };
}
