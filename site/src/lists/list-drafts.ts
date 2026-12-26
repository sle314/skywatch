import type { CityListDraft } from "@/cities/city-lists";
import type { ListWhere } from "@/cities/list-source";
import { isCity, isIsoDate } from "@/cities/list-validation";
import { isFromHere } from "@/cities/saved-lists.helpers";
import { isRecord } from "@/shared/json";
import type { KeyStorage } from "@/shared/page-storage";
import { storedValue } from "@/shared/stored-value";

/** A list being edited, kept per tab while it differs from the list as first read (`base`), as
 * Next may drop the page and the nav's Lists link leaves the editor. */
export interface KeptDraft {
  where: ListWhere;
  base: CityListDraft;
  draft: CityListDraft;
}

const DRAFTS_KEY = "weather-list-drafts";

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

const draftsJson = storedValue<Record<string, KeptDraft>>({
  key: DRAFTS_KEY,
  isValue: (value): value is Record<string, KeptDraft> =>
    isRecord(value) && Object.values(value).every(isKept),
  logEvents: { readFailed: "list_drafts_read_failed", saveFailed: "list_drafts_save_failed" },
});

const readDrafts = (storage: KeyStorage | null) => draftsJson.load(storage) ?? {};

/** The draft kept for `id`, never one of `Object.prototype`'s members (an id such as
 * "constructor" comes straight from the address). */
const ownDraft = (drafts: Record<string, KeptDraft>, id: string) =>
  Object.hasOwn(drafts, id) ? drafts[id] : undefined;

const writeDrafts = (storage: KeyStorage | null, drafts: Record<string, KeptDraft>) =>
  draftsJson.save(storage, Object.keys(drafts).length > 0 ? drafts : null);

/** The draft kept for the list `id` where lists are kept `now`; one kept for another place or
 * account is dropped. */
export function keptDraft(storage: KeyStorage | null, id: string, now: ListWhere) {
  const drafts = readDrafts(storage);
  const kept = ownDraft(drafts, id);
  if (!kept) return null;
  if (isFromHere(kept.where, now)) return kept;
  const { [id]: _, ...rest } = drafts;
  writeDrafts(storage, rest);
  return null;
}

/** Keeps the draft for the list `id`, or drops it for null. */
export function keepDraft(storage: KeyStorage | null, id: string, kept: KeptDraft | null) {
  const { [id]: _, ...rest } = readDrafts(storage);
  writeDrafts(storage, kept ? { ...rest, [id]: kept } : rest);
}

/** Drops the draft for the list `id` only when it was kept where lists are kept `now`, so a
 * list missing after a switch of place or account never costs the draft kept for it there. */
export function dropDraftHere(storage: KeyStorage | null, id: string, now: ListWhere) {
  const drafts = readDrafts(storage);
  const kept = ownDraft(drafts, id);
  if (!kept || !isFromHere(kept.where, now)) return;
  const { [id]: _, ...rest } = drafts;
  writeDrafts(storage, rest);
}

/** The ids of the lists with a draft kept where lists are kept `now`. */
export function draftIds(storage: KeyStorage | null, now: ListWhere): Set<string> {
  const here = Object.entries(readDrafts(storage)).filter(([, kept]) =>
    isFromHere(kept.where, now),
  );
  return new Set(here.map(([id]) => id));
}
