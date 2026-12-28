import { type KeyStorage, tabStorage } from "@/shared/page-storage";
import { storedValue } from "@/shared/stored-value";
import { isKeptSlots, KEPT_VERSION, type KeptSlot } from "@/weather/route-forecast-keep.helpers";

const keptJson = storedValue({
  key: "weather-route-forecast",
  isValue: isKeptSlots,
  logEvents: {
    readFailed: "route_forecast_read_failed",
    saveFailed: "route_forecast_save_failed",
  },
});

/** The route forecast's place-days this tab kept across a reload, by slot key. */
export function keptSlots(storage: KeyStorage | null = tabStorage()): Record<string, KeptSlot> {
  return keptJson.load(storage)?.slots ?? {};
}

/** Keeps `slots` in place of those kept before. Storage refusing the write drops them all, so a
 * half-kept forecast never holds space. */
export function keepSlots(
  slots: Record<string, KeptSlot>,
  storage: KeyStorage | null = tabStorage(),
): void {
  if (!keptJson.save(storage, { v: KEPT_VERSION, slots })) keptJson.save(storage, null);
}
