import type { CheckedList, SavedCityList, WrittenList } from "@/cities/list-validation";
import { checkedList, MAX_LIST_NAME, nameKey } from "@/cities/list-validation";

/** What moving a browser list into an account takes: nothing, as the account has it already,
 * or saving `list`, under a new id and a free name where the account's lists need it. */
export type MergeStep = { moved: true } | { moved: false; list: CheckedList };

/** What a list holds beyond its id and name, in a form two copies can be compared by: a
 * database may give the places' fields back in another order, and day 0 back as no day. The
 * route settings are added only when there are some, so a list without them reads as it always
 * did, and stamps stored from it still match. */
export function listContent(list: Pick<WrittenList, "start" | "cities" | "route">): string {
  const content = [
    list.start ?? null,
    list.cities.map((city) => [
      city.id,
      city.name,
      city.country,
      city.latitude,
      city.longitude,
      city.day ?? 0,
    ]),
  ];
  const { route } = list;
  if (!route) return JSON.stringify(content);
  return JSON.stringify([...content, [route.address, route.stamp, route.highlights ?? null]]);
}

/** `name`, or the first of "name (2)", "name (3)"… no list in `lists` has (in any case), cut
 * short to stay within `MAX_LIST_NAME`. */
export function freeName(lists: SavedCityList[], name: string): string {
  const taken = (candidate: string) =>
    lists.some((list) => nameKey(list.name) === nameKey(candidate));
  if (!taken(name)) return name;
  for (let count = 2; ; count += 1) {
    const suffix = ` (${count})`;
    // A cut through an emoji would leave half of it, which no store can hold.
    const cut = name.slice(0, MAX_LIST_NAME - suffix.length).replace(/[\uD800-\uDBFF]$/, "");
    const candidate = `${cut.trimEnd()}${suffix}`;
    if (!taken(candidate)) return candidate;
  }
}

/**
 * How the `browser` list moves into the `account` lists. Any account list with the same content
 * counts as moved, whatever its id and name: a move whose answer was lost may have saved it under
 * a new id and a free name, and a retry must not copy it again. The same id with other content
 * keeps both, the browser's under a new id, so an edit made in either place is never dropped.
 */
export function mergeLists(
  account: SavedCityList[],
  browser: CheckedList,
  newId: () => string = () => crypto.randomUUID(),
): MergeStep {
  const content = listContent(browser);
  if (account.some((list) => listContent(list) === content)) return { moved: true };
  const idTaken = account.some((list) => list.id === browser.id);
  const id = idTaken ? newId() : browser.id;
  const merged = checkedList({ ...browser, id, name: freeName(account, browser.name) });
  // Only a `newId` answering an id past the limit gets here: `freeName` keeps the name valid.
  if (!merged.ok) throw new Error("merged_list_invalid");
  return { moved: false, list: merged.list };
}
