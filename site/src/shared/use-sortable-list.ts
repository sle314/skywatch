import {
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import type { ButtonHTMLAttributes, DOMAttributes, Ref } from "react";
import { dragTransform } from "@/shared/sortable-list.helpers";

/** The props a row's drag handle spreads onto its button. */
export type SortableHandle = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref: Ref<HTMLButtonElement>;
};

/** `SortableList`'s dragging, with a mouse, a finger or the keyboard. */
export function useSortableList(onMove: (fromId: string, toId: string) => void) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    // A short hold, so a swipe still scrolls the list on touch screens.
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return {
    sensors,
    dragEnd: ({ active, over }: DragEndEvent) => {
      if (over) onMove(String(active.id), String(over.id));
    },
  };
}

/** One row of a sortable list: its element's ref and look while dragged, and its handle. */
export function useSortableRow(id: string) {
  const sortable = useSortable({ id });
  const handle: SortableHandle = {
    ref: sortable.setActivatorNodeRef,
    ...sortable.attributes,
    // dnd-kit types its listeners loosely; they are React's pointer and key handlers.
    ...(sortable.listeners as DOMAttributes<HTMLButtonElement> | undefined),
  };
  return {
    rowRef: sortable.setNodeRef,
    transform: dragTransform(sortable.transform),
    transition: sortable.transition,
    dragging: sortable.isDragging,
    handle,
  };
}
