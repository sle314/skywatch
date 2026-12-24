import { describe, expect, it } from "vitest";
import { checkedList, MAX_LIST_CITIES, readList } from "@/cities/list-validation";
import {
  dayChoices,
  draftOf,
  draftOnRead,
  editedDraft,
  editHref,
  editorNotice,
  editorOnSave,
  editorRead,
  editorView,
  freshDraft,
  isDirty,
  isEdited,
  isEditing,
  mayWrite,
  placeAfterRemoving,
  sentDraft,
} from "@/lists/list-editor.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? ` ${Object.values(values).join("|")}` : ""}`;
const lisbon = { id: "a", name: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 };
const oslo = { id: "b", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
const list = { id: "l", name: "Trip", cities: [lisbon, { ...oslo, day: 2 }], start: "2026-12-21" };
const found = { kind: "found", list } as const;

describe("isDirty", () => {
  it("is false for the list as stored, and by surrounding spaces in the name", () => {
    expect(isDirty(draftOf(list), list)).toBe(false);
    expect(isDirty({ ...draftOf(list), name: "  Trip " }, list)).toBe(false);
  });

  it("is true for a rename alone, a first day and a place's day", () => {
    expect(isDirty({ ...draftOf(list), name: "Holiday" }, list)).toBe(true);
    expect(isDirty({ ...draftOf(list), start: "2026-12-22" }, list)).toBe(true);
    expect(isDirty({ name: "Trip", cities: list.cities }, list)).toBe(true);
    expect(isDirty({ ...draftOf(list), cities: [lisbon, oslo] }, list)).toBe(true);
  });
});

describe("editorView", () => {
  it("turns Save off while nothing changed, the name is empty or a change is running", () => {
    const editor = freshDraft(list);
    expect(editorView(editor, found, false, t).canSave).toBe(false);
    const renamed = { ...editor, draft: { ...editor.draft, name: "Holiday" } };
    expect(editorView(renamed, found, false, t).canSave).toBe(true);
    expect(editorView(renamed, found, true, t).canSave).toBe(false);
    const blank = { ...editor, draft: { ...editor.draft, name: "  " } };
    expect(editorView(blank, found, false, t).canSave).toBe(false);
  });

  it("keeps the draft but Save off while the account can't be reached", () => {
    const editor = { ...freshDraft(list), draft: { ...draftOf(list), name: "Holiday" } };
    const view = editorView(editor, { kind: "unreachable" }, false, t);
    expect(view.canSave).toBe(false);
    expect(view.name).toBe("Holiday");
    expect(view.unreachable).toBe("lists.unreachable");
  });

  it("says when the list changed elsewhere, and again after that was shown", () => {
    const changed = { ...draftOf(list), cities: [oslo] };
    const shown = { ...freshDraft(list), changedElsewhere: changed };
    expect(editorView(shown, found, false, t).changedElsewhere).toBe("lists.changedElsewhere");
    const again = { ...shown, changedAgain: true };
    expect(editorView(again, found, false, t).changedElsewhere).toBe("lists.changedAgain");
  });

  it("shows the first day, or a hint without one", () => {
    expect(editorView(freshDraft(list), found, false, t)).toMatchObject({
      start: "2026-12-21",
      hasStart: true,
      startHint: null,
    });
    const undated = freshDraft({ ...list, start: undefined });
    expect(editorView(undated, found, false, t)).toMatchObject({
      start: "",
      hasStart: false,
      startHint: "lists.noFirstDay",
    });
  });
});

describe("editedDraft", () => {
  it("trims the name and keeps only a date as the first day", () => {
    expect(editedDraft({ name: " Holiday ", cities: [lisbon], start: "2026-12-22" })).toEqual({
      name: "Holiday",
      cities: [lisbon],
      start: "2026-12-22",
    });
    expect(editedDraft({ name: "Holiday", cities: [lisbon], start: "soon" })).toEqual({
      name: "Holiday",
      cities: [lisbon],
    });
  });
});

describe("editorOnSave", () => {
  const submitted = { ...draftOf(list), name: " Holiday " };
  const saved = editedDraft(submitted);

  it("holds no edits when nothing changed while saving", () => {
    const after = editorOnSave({ ...freshDraft(list), draft: submitted }, submitted, saved);
    expect(after).toEqual({ draft: saved, base: saved, changedElsewhere: null });
    expect(isEdited(after)).toBe(false);
  });

  it("keeps an edit made while saving, as an edit of the list saved", () => {
    const later = { ...submitted, cities: [oslo] };
    const after = editorOnSave({ ...freshDraft(list), draft: later }, submitted, saved);
    expect(after).toEqual({ draft: later, base: saved, changedElsewhere: null });
    expect(isEdited(after)).toBe(true);
  });
});

describe("draftOnRead", () => {
  const edited = { ...freshDraft(list), draft: { ...draftOf(list), name: "Holiday" } };
  const changed = { ...draftOf(list), cities: [oslo] };

  it("keeps the draft while the stored list is as it started", () => {
    expect(draftOnRead(edited, draftOf(list))).toBe(edited);
  });

  it("takes a list changed elsewhere when the draft holds no edits", () => {
    expect(draftOnRead(freshDraft(list), changed)).toEqual({
      draft: changed,
      base: changed,
      changedElsewhere: null,
    });
  });

  it("keeps an edited draft over a list changed elsewhere, with the note", () => {
    expect(draftOnRead(edited, changed)).toEqual({ ...edited, changedElsewhere: changed });
    const renamed = { ...draftOf(list), name: "Renamed" };
    expect(draftOnRead(edited, renamed).changedElsewhere).toEqual(renamed);
    expect(draftOnRead(edited, renamed).changedAgain).toBeUndefined();
  });

  it("keeps the draft when the account can't be reached", () => {
    expect(draftOnRead(edited, null)).toBe(edited);
  });
});

describe("mayWrite", () => {
  const edited = { ...freshDraft(list), draft: { ...draftOf(list), name: "Holiday" } };
  const read = (lists: (typeof list)[]) => ({ ok: true as const, lists });

  it("writes over the list while it is stored as the draft started", () => {
    expect(mayWrite(edited, read([list]), "l")).toBe(true);
  });

  it("holds the write when the list changed or went elsewhere since, until that is shown", () => {
    const changed = { ...list, cities: [oslo] };
    expect(mayWrite(edited, read([changed]), "l")).toBe(false);
    const shown = { ...edited, changedElsewhere: draftOf(changed) };
    expect(mayWrite(shown, read([changed]), "l")).toBe(true);
    expect(mayWrite(edited, read([]), "l")).toBe(false);
    expect(mayWrite(shown, read([]), "l")).toBe(false);
  });

  it("holds the write again when the list changed once more after its change was shown", () => {
    const shown = { ...edited, changedElsewhere: { ...draftOf(list), cities: [oslo] } };
    const again = { ...list, cities: [lisbon] };
    expect(mayWrite(shown, read([again]), "l")).toBe(false);
    // That read flags the newer change, and the write after it goes ahead.
    const reflagged = draftOnRead(shown, draftOf(again));
    expect(reflagged.changedElsewhere).toEqual(draftOf(again));
    expect(reflagged.changedAgain).toBe(true);
    expect(mayWrite(reflagged, read([again]), "l")).toBe(true);
    // The same change read again flags nothing new.
    expect(draftOnRead(reflagged, draftOf(again))).toBe(reflagged);
  });

  it("holds the write when the account is out of reach, else lets the write report a failed read", () => {
    expect(mayWrite(edited, { ...read([list]), heldHere: true }, "l")).toBe(false);
    expect(mayWrite(edited, { ok: false, error: "unavailable" }, "l")).toBe(true);
  });

  it("never writes once lists are kept elsewhere than where the editor read the list", () => {
    expect(mayWrite(edited, null, "l")).toBe(false);
  });
});

describe("editorRead", () => {
  const read = { loading: false, failure: null, holding: false, lists: [list] };

  it("waits for the lists, and shows a failed read as such, not as gone", () => {
    expect(editorRead("l", { ...read, loading: true })).toEqual({ kind: "loading" });
    expect(editorRead("l", { ...read, failure: "Can't read" })).toEqual({
      kind: "failed",
      text: "Can't read",
    });
  });

  it("finds the list, or says it is gone", () => {
    expect(editorRead("l", read)).toEqual(found);
    expect(editorRead("x", read)).toEqual({ kind: "gone" });
  });

  it("never edits a held list, and never calls a list out of reach gone", () => {
    expect(editorRead("l", { ...read, holding: true })).toEqual({ kind: "held" });
    expect(editorRead("x", { ...read, holding: true })).toEqual({ kind: "unreachable" });
  });
});

describe("editorNotice", () => {
  it("says why there is no form", () => {
    expect(editorNotice({ kind: "loading" }, false, t)).toBeNull();
    expect(editorNotice({ kind: "failed", text: "No" }, false, t)).toEqual({
      text: "No",
      failed: true,
    });
    expect(editorNotice({ kind: "gone" }, false, t)?.text).toBe("lists.gone");
    expect(editorNotice({ kind: "held" }, false, t)?.text).toBe("lists.heldNoEdit");
    expect(editorNotice({ kind: "unreachable" }, false, t)?.text).toBe("lists.unreachable");
    expect(editorNotice({ kind: "unreachable" }, true, t)).toBeNull();
    expect(editorNotice(found, true, t)).toBeNull();
  });
});

describe("the editor's places", () => {
  it("are dirty by a place's day and by their order", () => {
    expect(
      isDirty(
        {
          ...draftOf(list),
          cities: [
            { ...lisbon, day: 1 },
            { ...oslo, day: 2 },
          ],
        },
        list,
      ),
    ).toBe(true);
    expect(isDirty({ ...draftOf(list), cities: [{ ...oslo, day: 2 }, lisbon] }, list)).toBe(true);
  });

  it("name the place in each of its controls' labels", () => {
    const [first] = editorView(freshDraft(list), found, false, t).places;
    expect(first).toMatchObject({
      reorderLabel: "cities.reorder Lisbon",
      visitLabel: "lists.visitDay Lisbon",
      removeLabel: "cities.remove Lisbon",
    });
  });

  it("turn Save off with no place left, and say so", () => {
    const editor = { ...freshDraft(list), draft: { ...draftOf(list), cities: [] } };
    const view = editorView(editor, found, false, t);
    expect(view.canSave).toBe(false);
    expect(view.needsPlace).toBe("lists.needsPlace");
  });

  it("offer days to one past the last, dated only with a first day", () => {
    const far = { name: "Far", cities: [{ ...lisbon, day: 30 }], start: "2026-12-19" };
    const choices = dayChoices(far, 30, t);
    expect(choices).toHaveLength(32);
    expect(choices.at(-1)?.label).toBe("forecast.dayLabel 32|Tue, Jan 19");
    expect(dayChoices({ ...far, start: undefined }, 30, t)[0]?.label).toBe("forecast.dayNumber 1");
    expect(dayChoices({ name: "Last", cities: [{ ...lisbon, day: 99 }] }, 99, t)).toHaveLength(100);
  });

  it("keep a day past the forecast as it is", () => {
    const view = editorView(
      freshDraft({ ...list, cities: [{ ...lisbon, day: 20 }] }),
      found,
      false,
      t,
    );
    expect(view.places[0]?.day).toBe("20");
    expect(view.places[0]?.options.some((option) => option.value === "20")).toBe(true);
  });

  it("stop taking more at the limit", () => {
    const many = Array.from({ length: MAX_LIST_CITIES }, (_, index) => ({
      ...lisbon,
      id: `c${index}`,
    }));
    const view = editorView(freshDraft({ ...list, cities: many }), found, false, t);
    expect(view.canAdd).toBe(false);
    expect(view.limit).toBe(`lists.limit ${MAX_LIST_CITIES}`);
  });

  it("offer Same day for all only when a place has a day", () => {
    expect(editorView(freshDraft(list), found, false, t).hasDays).toBe(true);
    expect(editorView(freshDraft({ ...list, cities: [lisbon] }), found, false, t).hasDays).toBe(
      false,
    );
  });
});

describe("isEditing", () => {
  const at = (url: string) => new URL(url, "https://example.test");

  it("holds only while the address still opens this list's editor", () => {
    expect(isEditing(at("/lists?edit=trip"), "trip")).toBe(true);
    expect(isEditing(at("/lists?edit=a%20b"), "a b")).toBe(true);
    expect(isEditing(at("/lists"), "trip")).toBe(false);
    expect(isEditing(at("/lists?edit=home"), "trip")).toBe(false);
    expect(isEditing(at("/?edit=trip"), "trip")).toBe(false);
  });

  it("holds at the editor's own address", () => {
    expect(isEditing(at(editHref("a b/c")), "a b/c")).toBe(true);
  });
});

describe("placeAfterRemoving", () => {
  it("is the next place, else the one before, else none", () => {
    expect(placeAfterRemoving(["a", "b", "c"], "a")).toBe("b");
    expect(placeAfterRemoving(["a", "b", "c"], "b")).toBe("c");
    expect(placeAfterRemoving(["a", "b", "c"], "c")).toBe("b");
    expect(placeAfterRemoving(["a"], "a")).toBeNull();
    expect(placeAfterRemoving(["a"], "x")).toBeNull();
  });
});

describe("an edited list's route settings", () => {
  const route = {
    address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
    stamp: "abc",
  };
  const routed = { ...list, route };

  it("are kept in the draft, which reads as unedited", () => {
    expect(draftOf(routed).route).toBe(route);
    expect("route" in draftOf(list)).toBe(false);
    expect(isEdited(freshDraft(routed))).toBe(false);
    expect(isDirty(draftOf(routed), routed)).toBe(false);
  });

  it("are left out of what Save changes sends, so the stored ones stay", () => {
    const sent = sentDraft(draftOf({ ...routed, start: "2026-12-21" }));
    expect(sent).toEqual({ name: list.name, cities: list.cities, start: "2026-12-21" });
  });

  it("make a list read back without them a list the editor saves", () => {
    const read = readList({ ...list, route: { ...route, address: "to=x" } });
    expect(checkedList({ ...draftOf(read), id: "l" }).ok).toBe(true);
  });
});
