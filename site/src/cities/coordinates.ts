import type { City } from "@/weather/types";

/** "38.7167, -9.1333" */
export function coordinates(city: Pick<City, "latitude" | "longitude">, digits = 4): string {
  return `${city.latitude.toFixed(digits)}, ${city.longitude.toFixed(digits)}`;
}
