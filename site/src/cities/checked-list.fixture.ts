import { type CheckedList, checkedList } from "@/cities/list-validation";

/** `value` through `checkedList`, for tests whose lists are always valid. */
export function checked(value: unknown): CheckedList {
  const result = checkedList(value);
  if (!result.ok) throw new Error(`list_refused: ${result.problem}`);
  return result.list;
}
