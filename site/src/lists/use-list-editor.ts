import type { DragEndEvent } from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import {
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import type { CityListDraft } from "@/cities/city-lists";
import {
  addCity,
  clearDays,
  moveCity,
  removeCity,
  reverseCities,
  setCityDay,
} from "@/cities/city-lists";
import { listSource } from "@/cities/list-source";
import { MAX_LIST_CITIES } from "@/cities/list-validation";
import type { ListLibrary } from "@/cities/use-list-library";
import { useSortableRow, useSortableSensors } from "@/cities/use-sortable-row";
import type { Translate } from "@/i18n";
import { dropDraftHere, keepDraft, keptDraft } from "@/lists/list-drafts";
import {
  draftOf,
  draftOnRead,
  type EditorDraft,
  type EditorText,
  editedDraft,
  editorNotice,
  editorOnSave,
  editorRead,
  editorView,
  freshDraft,
  isEdited,
  isEditing,
  LISTS_PAGE,
  mayWrite,
  placeAfterRemoving,
  sentDraft,
} from "@/lists/list-editor.helpers";
import { pickerOpener } from "@/shared/open-picker";
import { tabStorage } from "@/shared/page-storage";
import type { City } from "@/weather/types";

export type ListEditorText = EditorText & Translate<"lists.confirmCancel" | "savedLists.updated">;

/** The editor of the saved list `id`: a draft of it, kept in this tab while it holds edits, so
 * leaving the editor by any way and coming back finds it again; written only on Save changes. */
export function useListEditor(
  { id, library }: { id: string; library: ListLibrary },
  t: ListEditorText,
) {
  const router = useRouter();
  const sensors = useSortableSensors();
  const { place, account } = library.where;
  const whereKey = `${place}|${account}`;
  const read = editorRead(id, library);
  // Tied to where lists are kept: a draft from another place or account is never shown.
  const [held, setHeld] = useState<{ whereKey: string; editor: EditorDraft | null } | null>(null);
  const editor = held?.whereKey === whereKey ? held.editor : null;
  const setEditor = (next: EditorDraft | null) => setHeld({ whereKey, editor: next });

  // Each read (on opening, on showing again, on a place change) is checked against the draft.
  const [followed, setFollowed] = useState(library.shown);
  const readable = read.kind === "found" || read.kind === "unreachable";
  if (readable && (followed !== library.shown || held?.whereKey !== whereKey)) {
    setFollowed(library.shown);
    const fresh = read.kind === "found" ? draftOf(read.list) : null;
    const kept = editor ?? keptEditor(id, library.where);
    const start = kept ?? (read.kind === "found" ? freshDraft(read.list) : null);
    setEditor(start && draftOnRead(start, fresh));
  }

  useEffect(() => {
    if (editor === null) return;
    keepDraft(
      tabStorage(),
      id,
      isEdited(editor)
        ? { where: { place, account }, base: editor.base, draft: editor.draft }
        : null,
    );
  }, [editor, id, place, account]);
  const gone = read.kind === "gone";
  useEffect(() => {
    if (gone) dropDraftHere(tabStorage(), id, { place, account });
  }, [gone, id, place, account]);
  // The editor as last shown, for a save's answer to build on edits made while it was saving.
  const latest = useRef(editor);
  useEffect(() => {
    latest.current = editor;
  });
  const startField = useRef<HTMLInputElement>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const addPlace = useRef<HTMLDivElement>(null);

  const view = editorView(editor, read, !library.canChange, t);
  const edit = (change: (draft: CityListDraft) => CityListDraft) => {
    if (editor) setEditor({ ...editor, draft: change(editor.draft) });
  };
  const leave = () => {
    keepDraft(tabStorage(), id, null);
    router.push(LISTS_PAGE);
  };

  return {
    loading: read.kind === "loading",
    notice: editorNotice(read, editor !== null, t),
    view,
    changeName: (event: ChangeEvent<HTMLInputElement>) =>
      edit((draft) => ({ ...draft, name: event.target.value })),
    changeStart: (event: ChangeEvent<HTMLInputElement>) =>
      edit((draft) => draftOf({ ...draft, start: event.target.value || undefined })),
    startPicker: pickerOpener,
    startField,
    clearStart: () => {
      // The button disables itself, which would drop focus to the page.
      startField.current?.focus();
      edit((draft) => draftOf({ ...draft, start: undefined }));
    },
    sensors,
    dragEnd: ({ active, over }: DragEndEvent) => {
      if (over)
        edit((draft) => ({
          ...draft,
          cities: moveCity(draft.cities, String(active.id), String(over.id)),
        }));
    },
    changeDay: (id: string, event: ChangeEvent<HTMLSelectElement>) =>
      edit((draft) => ({
        ...draft,
        cities: setCityDay(draft.cities, id, Number(event.target.value)),
      })),
    removeButton: (id: string) => (button: HTMLButtonElement) => {
      removeButtons.current.set(id, button);
      return () => {
        removeButtons.current.delete(id);
      };
    },
    remove: (id: string) => {
      // The row goes with its button: the focus moves on rather than drop to the page.
      const next = placeAfterRemoving(view.ids, id);
      const target = next
        ? removeButtons.current.get(next)
        : addPlace.current?.querySelector("input");
      target?.focus();
      edit((draft) => ({ ...draft, cities: removeCity(draft.cities, id) }));
    },
    reverse: () => edit((draft) => ({ ...draft, cities: reverseCities(draft.cities) })),
    sameDay: () => edit((draft) => ({ ...draft, cities: clearDays(draft.cities) })),
    addPlace,
    /** Enter in the place search would submit the form, saving and closing the editor. */
    keepEnter: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") event.preventDefault();
    },
    add: (city: City) =>
      edit((draft) =>
        draft.cities.length < MAX_LIST_CITIES
          ? { ...draft, cities: addCity(draft.cities, city) }
          : draft,
      ),
    save: async (event: FormEvent) => {
      event.preventDefault();
      if (!editor || !view.canSave) return;
      // Another tab may have changed or deleted the list since it was last read.
      if (!mayWrite(editor, await library.reread(), id)) return;
      const saving = editedDraft(editor.draft);
      const saved = await library.change(
        () => listSource.update(sentDraft(saving), id),
        () => t("savedLists.updated", { name: saving.name }),
      );
      if (!saved) return;
      const after = editorOnSave(latest.current ?? editor, editor.draft, saving);
      setEditor(after);
      // Edits made while saving stay unsaved, and so does the visitor, with them.
      if (isEdited(after)) return;
      keepDraft(tabStorage(), id, null);
      // Visited pages stay mounted, hidden: one left while saving must not pull the visitor back.
      if (isEditing(window.location, id)) router.push(LISTS_PAGE);
    },
    cancel: () => {
      const edited = editor !== null && (view.dirty || isEdited(editor));
      if (edited && !library.confirmed(t("lists.confirmCancel"))) return;
      leave();
    },
  };
}

function keptEditor(id: string, where: ListLibrary["where"]): EditorDraft | null {
  const kept = keptDraft(tabStorage(), id, where);
  return kept && { draft: kept.draft, base: kept.base, changedElsewhere: null };
}

/** One place's row in the editor, dragged by its handle. */
export function useEditorPlace(id: string) {
  return useSortableRow(id);
}
