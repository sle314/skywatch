import { listContent } from "@/accounts/merge-lists";
import { type CityListDraft, hasDays, lastDay } from "@/cities/city-lists";
import type { ListsAnswer } from "@/cities/list-source";
import type { SavedCityList } from "@/cities/list-validation";
import { isIsoDate, MAX_LIST_CITIES, validName } from "@/cities/list-validation";
import { type CityDayText, dayOptions } from "@/forecast/compare-view.helpers";
import type { Translate } from "@/i18n";

export const LISTS_PAGE = "/lists";

/** The address of the editor of the list `id`. */
export const editHref = (id: string) => `${LISTS_PAGE}?edit=${encodeURIComponent(id)}`;

/** Whether the page at `location` is still the editor of the list `id`. */
export function isEditing(location: { pathname: string; search: string }, id: string) {
  return (
    location.pathname === LISTS_PAGE && new URLSearchParams(location.search).get("edit") === id
  );
}

/** The place whose row takes the focus when `removed` goes: the next one, else the one before;
 * null when none is left. */
export function placeAfterRemoving(ids: string[], removed: string): string | null {
  const at = ids.indexOf(removed);
  if (at === -1) return null;
  return ids[at + 1] ?? ids[at - 1] ?? null;
}

/** A saved list as the editor's draft: what Save changes writes, without its id. */
export function draftOf({
  name,
  cities,
  start,
  route,
}: SavedCityList | CityListDraft): CityListDraft {
  const draft = start ? { name, cities, start } : { name, cities };
  return route === undefined ? draft : { ...draft, route };
}

/** Whether two drafts hold the same name and content. */
const sameDraft = (a: CityListDraft, b: CityListDraft) =>
  a.name === b.name && listContent(a) === listContent(b);

/** What the editor holds: the draft, the list as it was when the draft started (`base`), and,
 * when the stored list changed since under an edited draft, that change as last shown, and
 * whether it changed again after that was first shown (`changedAgain`). */
export interface EditorDraft {
  draft: CityListDraft;
  base: CityListDraft;
  changedElsewhere: CityListDraft | null;
  changedAgain?: boolean;
}

/** A draft starting from `list`. */
export const freshDraft = (list: SavedCityList): EditorDraft => ({
  draft: draftOf(list),
  base: draftOf(list),
  changedElsewhere: null,
});

/** Whether the draft holds edits of its own. */
export const isEdited = ({ draft, base }: EditorDraft) => !sameDraft(draft, base);

/** The editor once the list is read again: the draft kept while the stored list (`fresh`) is as
 * it started, or null (the account out of reach, so it can't be told); taken over by the fresh
 * copy when it changed and the draft holds no edits; kept, flagged with it, when both changed,
 * and flagged as changed again when it differs from the change already shown, so a Save held
 * for it says why. */
export function draftOnRead(editor: EditorDraft, fresh: CityListDraft | null): EditorDraft {
  if (fresh === null || sameDraft(fresh, editor.base)) return editor;
  if (!isEdited(editor)) return { draft: fresh, base: fresh, changedElsewhere: null };
  const shown = editor.changedElsewhere;
  if (shown !== null && sameDraft(fresh, shown)) return editor;
  if (shown === null) return { ...editor, changedElsewhere: fresh };
  return { ...editor, changedElsewhere: fresh, changedAgain: true };
}

/** Whether Save changes may write the list `id` once the lists are read again (`answer`, a
 * failed read letting the write say why; null when lists are no longer kept where the editor
 * read it): while it is stored as the draft started, or as its change elsewhere was shown.
 * Otherwise that read shows why: the (further) change, the list gone, or the account out of
 * reach. */
export function mayWrite(editor: EditorDraft, answer: ListsAnswer | null, id: string): boolean {
  if (answer === null) return false;
  if (!answer.ok) return true;
  if (answer.heldHere) return false;
  const list = answer.lists.find((entry) => entry.id === id);
  if (!list) return false;
  const stored = draftOf(list);
  const shown = editor.changedElsewhere;
  return sameDraft(stored, editor.base) || (shown !== null && sameDraft(stored, shown));
}

/** The editor once `submitted` is stored as `saved`: edits made while it was saving stay, as
 * edits of what is stored now. */
export const editorOnSave = (
  editor: EditorDraft,
  submitted: CityListDraft,
  saved: CityListDraft,
): EditorDraft => ({
  draft: sameDraft(editor.draft, submitted) ? saved : editor.draft,
  base: saved,
  changedElsewhere: null,
});

/** The draft as Save changes writes it: its name trimmed, a first day only when it is a date. */
export function editedDraft(draft: CityListDraft): CityListDraft {
  const name = validName(draft.name) ?? draft.name;
  return draftOf({ ...draft, name, start: isIsoDate(draft.start) ? draft.start : undefined });
}

/** The draft as Save changes sends it: without the route settings, which the editor never
 * changes, so settings stored since (by another tab, or a newer version) stay. The draft keeps
 * them only to tell such a change apart. */
export function sentDraft({ name, cities, start }: CityListDraft): CityListDraft {
  return start ? { name, cities, start } : { name, cities };
}

/** Whether the draft differs from the stored `list`: by its places and first day, or by its name,
 * which `listContent` leaves out. */
export const isDirty = (draft: CityListDraft, list: SavedCityList) =>
  listContent(draft) !== listContent(list) || (validName(draft.name) ?? draft.name) !== list.name;

/** What the editor shows for the list it is asked for, from the lists read: still loading, a
 * read that failed, the list gone, a list held for an account out of reach (not editable), the
 * account out of reach without it (`unreachable`, a draft kept but not saved), or the list. */
export type EditorRead =
  | { kind: "loading" }
  | { kind: "failed"; text: string }
  | { kind: "gone" }
  | { kind: "held" }
  | { kind: "unreachable" }
  | { kind: "found"; list: SavedCityList };

export function editorRead(
  id: string,
  read: { loading: boolean; failure: string | null; holding: boolean; lists: SavedCityList[] },
): EditorRead {
  if (read.loading) return { kind: "loading" };
  if (read.failure !== null) return { kind: "failed", text: read.failure };
  const list = read.lists.find((entry) => entry.id === id);
  if (read.holding) return list ? { kind: "held" } : { kind: "unreachable" };
  return list ? { kind: "found", list } : { kind: "gone" };
}

export type EditorText = CityDayText &
  Translate<
    | "cities.reorder"
    | "cities.remove"
    | "lists.limit"
    | "lists.needsPlace"
    | "lists.gone"
    | "lists.heldNoEdit"
    | "lists.editTitle"
    | "lists.noFirstDay"
    | "lists.placeCount"
    | "lists.changedElsewhere"
    | "lists.changedAgain"
    | "lists.visitDay"
    | "lists.unreachable"
  >;

/** The days a place in the draft can be set to: dated from its first day when it has one, and
 * on to one past its last day, so a trip can grow a day at a time. */
export const dayChoices = (draft: CityListDraft, own: number, t: CityDayText) =>
  dayOptions(draft.start ?? null, own, t, { through: lastDay(draft.cities) + 1 });

/** What the editor says in place of its form, or null when there is a draft to show. */
export function editorNotice(
  read: EditorRead,
  editing: boolean,
  t: EditorText,
): { text: string; failed: boolean } | null {
  switch (read.kind) {
    case "loading":
      return null;
    case "failed":
      return { text: read.text, failed: true };
    case "gone":
      return { text: t("lists.gone"), failed: false };
    case "held":
      return { text: t("lists.heldNoEdit"), failed: false };
    default:
      return editing ? null : { text: t("lists.unreachable"), failed: false };
  }
}

/** The editor's form: its title, fields, notes and whether Save changes is on. */
export function editorView(
  editor: EditorDraft | null,
  read: EditorRead,
  busy: boolean,
  t: EditorText,
) {
  const list = read.kind === "found" ? read.list : null;
  const draft = editor?.draft ?? null;
  const dirty = draft !== null && list !== null && isDirty(draft, list);
  const named = draft !== null && validName(draft.name) !== null;
  const cities = draft?.cities ?? [];
  return {
    title: t("lists.editTitle", { name: list?.name ?? draft?.name ?? "" }),
    name: draft?.name ?? "",
    start: draft?.start ?? "",
    hasStart: Boolean(draft?.start),
    startHint: draft?.start ? null : t("lists.noFirstDay"),
    ids: cities.map((city) => city.id),
    places: cities.map((city) => ({
      id: city.id,
      name: city.name,
      country: city.country,
      day: String(city.day ?? 0),
      options: draft ? dayChoices(draft, city.day ?? 0, t) : [],
      reorderLabel: t("cities.reorder", { name: city.name }),
      visitLabel: t("lists.visitDay", { name: city.name }),
      removeLabel: t("cities.remove", { name: city.name }),
    })),
    canReverse: cities.length > 1,
    hasDays: draft !== null && hasDays(draft.cities),
    canAdd: cities.length < MAX_LIST_CITIES,
    limit: cities.length >= MAX_LIST_CITIES ? t("lists.limit", { max: MAX_LIST_CITIES }) : null,
    needsPlace: draft !== null && draft.cities.length === 0 ? t("lists.needsPlace") : null,
    placeCount: t("lists.placeCount", { count: cities.length }),
    changedElsewhere: editor?.changedElsewhere
      ? t(editor.changedAgain ? "lists.changedAgain" : "lists.changedElsewhere")
      : null,
    unreachable: read.kind === "unreachable" ? t("lists.unreachable") : null,
    dirty,
    canSave: dirty && named && cities.length > 0 && !busy,
  };
}
