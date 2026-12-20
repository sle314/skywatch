import type { CityListDraft } from "@/cities/city-lists";
import type { ListWhere } from "@/cities/list-source";
import { isCity, isIsoDate } from "@/cities/list-validation";
import { isFromHere } from "@/cities/saved-lists.helpers";
import { isRecord } from "@/shared/json";

/** The parts of `sessionStorage` used here, so tests can hand in a fake. */
export type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** A list being edited, kept per tab while it differs from the list as first read (`base`), as
 * Next may drop the page and the nav's Lists link leaves the editor. */
export interface KeptDraft {
  where: ListWhere;
  base: CityListDraft;
  draft: CityListDraft;
}

const DRAFTS_KEY = "weather-list-drafts";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const isDraft = (value: unknown): value is CityListDraft =>
  isRecord(value) &&
  typeof value.name === "string" &&
  (value.start === undefined || isIsoDate(value.start)) &&
  Array.isArray(value.cities) &&
  value.cities.every(isCity);

const isKept = (value: unknown): value is KeptDraft =>
  isRecord(value) &&
  isRecord(value.where) &&
  typeof value.where.place === "string" &&
  (value.where.account === null || typeof value.where.account === "string") &&
  isDraft(value.base) &&
  isDraft(value.draft);

function readDrafts(storage: DraftStorage | null): Record<string, KeptDraft> {
  if (!storage) return {};
  try {
    const text = storage.getItem(DRAFTS_KEY);
    if (text === null) return {};
    const value: unknown = JSON.parse(text);
    if (isRecord(value) && Object.values(value).every(isKept)) {
      return value as Record<string, KeptDraft>;
    }
    console.warn("stored_value_unreadable", { key: DRAFTS_KEY });
    return {};
  } catch (error) {
    console.warn("list_drafts_load_failed", { error: message(error) });
    return {};
  }
}

/** The draft kept for `id`, never one of `Object.prototype`'s members (an id such as
 * "constructor" comes straight from the address). */
const ownDraft = (drafts: Record<string, KeptDraft>, id: string) =>
  Object.hasOwn(drafts, id) ? drafts[id] : undefined;

function writeDrafts(storage: DraftStorage | null, drafts: Record<string, KeptDraft>): void {
  try {
    if (Object.keys(drafts).length === 0) storage?.removeItem(DRAFTS_KEY);
    else storage?.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  } catch (error) {
    console.warn("list_drafts_save_failed", { error: message(error) });
  }
}

/** The draft kept for the list `id` where lists are kept `now`; one kept for another place or
 * account is dropped. */
export function keptDraft(storage: DraftStorage | null, id: string, now: ListWhere) {
  const drafts = readDrafts(storage);
  const kept = ownDraft(drafts, id);
  if (!kept) return null;
  if (isFromHere(kept.where, now)) return kept;
  const { [id]: _, ...rest } = drafts;
  writeDrafts(storage, rest);
  return null;
}

/** Keeps the draft for the list `id`, or drops it for null. */
export function keepDraft(storage: DraftStorage | null, id: string, kept: KeptDraft | null) {
  const { [id]: _, ...rest } = readDrafts(storage);
  writeDrafts(storage, kept ? { ...rest, [id]: kept } : rest);
}

/** Drops the draft for the list `id` only when it was kept where lists are kept `now`, so a
 * list missing after a switch of place or account never costs the draft kept for it there. */
export function dropDraftHere(storage: DraftStorage | null, id: string, now: ListWhere) {
  const drafts = readDrafts(storage);
  const kept = ownDraft(drafts, id);
  if (!kept || !isFromHere(kept.where, now)) return;
  const { [id]: _, ...rest } = drafts;
  writeDrafts(storage, rest);
}

/** The ids of the lists with a draft kept where lists are kept `now`. */
export function draftIds(storage: DraftStorage | null, now: ListWhere): Set<string> {
  const here = Object.entries(readDrafts(storage)).filter(([, kept]) =>
    isFromHere(kept.where, now),
  );
  return new Set(here.map(([id]) => id));
}
