import { HandleButton } from "@/shared/drag-handle.style";
import type { SortableHandle } from "@/shared/use-sortable-list";

/** The grip a sortable row is dragged by; `offset` lowers it to a row's first line of text. */
export function DragHandle({
  label,
  handle,
  offset,
}: {
  label: string;
  handle: SortableHandle;
  offset?: boolean;
}) {
  return <HandleButton label={label} handle={handle} offset={offset} />;
}
