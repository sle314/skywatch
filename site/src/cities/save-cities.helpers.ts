import { listContent } from "@/accounts/merge-lists";
import type { CityListDraft } from "@/cities/city-lists";
import type { ListsAnswer } from "@/cities/list-source";
import type { SavedCityList } from "@/cities/list-validation";
import { showsHeld, updateDraft } from "@/cities/saved-lists.helpers";
import { listStamp, type TripList, type WorkingTrip } from "@/cities/working-trip";
import type { Translate } from "@/i18n";

export type SaveChoiceText = Translate<
  | "savedLists.openedFrom"
  | "savedLists.updateNamed"
  | "savedLists.unchanged"
  | "savedLists.changedSince"
  | "savedLists.confirmReplace"
  | "savedLists.cantReach"
>;

/** The list the cities came from, as Save offers to update it. */
export interface SourceChoice {
  list: SavedCityList;
  /** What Update stores: the trip's own first day, never the day the panel shows. */
  draft: CityListDraft;
  openedFrom: string;
  updateLabel: string;
  /** Set when the cities are what the list opens as today, so there is nothing to update. */
  unchanged: string | null;
  /** Set when the list was changed since the cities were taken from it. */
  changedSince: string | null;
  /** What Update asks before replacing a change made elsewhere. */
  confirm: string | null;
  canUpdate: boolean;
}

/** The list the trip was tied to (`from`): by its id, else the only one holding what it held
 * then, as a move into the account may store a list held here under another id, or find it there.
 * Two lists holding the same leave it unknown, so Update never replaces one the trip isn't from. */
export function sourceList(
  lists: SavedCityList[],
  from: Pick<TripList, "id" | "stamp">,
): SavedCityList | undefined {
  const byId = lists.find((list) => list.id === from.id);
  if (byId) return byId;
  const alike = lists.filter((list) => listStamp(list) === from.stamp);
  return alike.length === 1 ? alike[0] : undefined;
}

/** The first day Update stores for a trip starting on `start`: the list's own while the trip
 * still starts on the day it had when tied to the unchanged list (`from`), so a day planned
 * beyond the forecast is never replaced by the last day the forecast reached. */
const keptStart = (list: SavedCityList, start: string | undefined, from: TripList) =>
  start !== undefined && start === from.tiedStart && listStamp(list) === from.stamp
    ? list.start
    : start;

/** What Save offers for the working `trip` given the lists read (`shown`): to update the list
 * it came from when that list is among them, and why not; `cantReach` when the account is out
 * of reach and the list isn't among those held here. Saving as a new list is always offered. */
export function saveChoice(
  shown: ListsAnswer | null,
  trip: WorkingTrip,
  t: SaveChoiceText,
): { source: SourceChoice | null; cantReach: string | null } {
  const from = trip.list;
  const lists = shown?.ok ? shown.lists : [];
  const list = from ? sourceList(lists, from) : undefined;
  const holding = showsHeld(shown);
  if (!from || !list) {
    return { source: null, cantReach: from && holding ? t("savedLists.cantReach") : null };
  }
  const draft = updateDraft(list, trip.cities, keptStart(list, trip.start, from));
  // The list opens on its own first day, which a trip opened from it stands for.
  const same = listContent(draft) === listContent(updateDraft(list, list.cities, list.start));
  const changed = listStamp(list) !== from.stamp;
  const name = { name: list.name };
  return {
    source: {
      list,
      draft,
      openedFrom: t("savedLists.openedFrom", name),
      updateLabel: t("savedLists.updateNamed", name),
      unchanged: same ? t("savedLists.unchanged", name) : null,
      changedSince: changed ? t("savedLists.changedSince", name) : null,
      confirm: changed ? t("savedLists.confirmReplace", name) : null,
      canUpdate: !same && !holding,
    },
    cantReach: null,
  };
}
