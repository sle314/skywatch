import type { CityListDraft } from "@/cities/city-lists";
import { type ListsAnswer, listSource, newListId } from "@/cities/list-source";
import type { SavedCityList } from "@/cities/list-validation";
import {
  answerHere,
  type ListErrorText,
  listErrorText,
  type SavedText,
  savedText,
  thrownAnswer,
} from "@/cities/saved-lists.helpers";

export type ListStatus = { text: string; failed: boolean } | null;

export type SaveNewListText = ListErrorText & SavedText;

/** What saving a new list came to: the answer (null when dropped, as a session was found
 * expired or switched meanwhile, which has its own note), the list saved, and what to say. */
export interface SavedNew {
  answer: ListsAnswer | null;
  saved: SavedCityList | null;
  status: ListStatus;
}

/** Saves `draft` as a new list under a fresh id, so the list saved can be found in the answer. */
export async function saveNewList(draft: CityListDraft, t: SaveNewListText): Promise<SavedNew> {
  const id = newListId();
  const from = listSource.where();
  let saving: ListsAnswer;
  try {
    saving = await listSource.create(draft, id);
  } catch (error) {
    saving = thrownAnswer(error, from.place);
  }
  const answer = answerHere({ ...from, answer: saving }, listSource.where());
  if (answer === null) return { answer, saved: null, status: null };
  if (!answer.ok) {
    return { answer, saved: null, status: { text: listErrorText(answer.error, t), failed: true } };
  }
  return {
    answer,
    saved: answer.lists.find((list) => list.id === id) ?? null,
    status: { text: savedText(answer, draft.name, t), failed: false },
  };
}
