export interface City {
  /** Unique per place: its coordinates, as the geocoder gives them. */
  id: string;
  name: string;
  country: string;
  latitude: number;
  longitude: number;
}

/** The weather at one hour of one day, in the place's own time. */
export interface HourForecast {
  hour: number;
  temperature: number;
  feelsLike: number;
  dewPoint: number;
  /** WMO weather interpretation code. */
  code: number;
  humidity: number;
  /** Percent, or null where Open-Meteo gives none (about the forecast's last day). */
  precipitationProbability: number | null;
  /** Millimetres in the hour. */
  precipitation: number;
  windSpeed: number;
  windGusts: number;
  /** Degrees, where the wind comes from. */
  windDirection: number;
  pressure: number;
  cloudCover: number;
  /** Kilometres. */
  visibility: number;
  uvIndex: number;
}

export interface DayForecast {
  /** Calendar day in the place's own time zone, e.g. "2026-12-19". */
  date: string;
  /** The day's key hours (see `PERIOD_HOURS`), earliest first. */
  periods: HourForecast[];
  hours: HourForecast[];
}

/** The parts of an hour a day card reads, which a city's hour and a route's both hold. */
export interface CardHour {
  hour: number;
  temperature: number;
  code: number;
  precipitationProbability: number | null;
  windSpeed: number;
  windGusts: number | null;
  humidity: number;
}

/** One day as a day card shows it; a whole `DayForecast` is one too. */
export interface CardDay {
  date: string;
  periods: CardHour[];
  hours: CardHour[];
}

/** A place's days as its day cards show them. */
export interface CardForecast {
  days: CardDay[];
}

/** A place's whole forecast. */
export interface PlaceForecast {
  /** The one offset from UTC Open-Meteo labels every hour with, fixed when asked (a daylight
   * saving change within the days does not move it); null when the answer lacks it. */
  utcOffsetSeconds: number | null;
  /** The place's time zone ("Europe/Lisbon"), which does follow a daylight saving change; null
   * when the answer lacks one the browser knows. */
  timeZone: string | null;
  days: DayForecast[];
}

/** The weather at one hour, timed as an instant, for places along a route. */
export interface TimedWeather {
  /** Epoch milliseconds at the start of the hour. */
  time: number;
  temperature: number;
  /** WMO weather interpretation code. */
  code: number;
  /** Millimetres in the hour, or null where Open-Meteo gives none. */
  precipitation: number | null;
  /** Percent, or null where Open-Meteo gives none (about the forecast's last day). */
  precipitationProbability: number | null;
  windSpeed: number;
  /** Km/h, or null where Open-Meteo gives none. */
  windGusts: number | null;
  /** Relative humidity in percent. */
  humidity: number;
}
