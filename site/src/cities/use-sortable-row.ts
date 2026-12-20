import { KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { dragTransform } from "@/cities/city-panel.helpers";

/** How a list of places is reordered: dragged with a mouse or a finger, or by keyboard. */
export function useSortableSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    // A short hold, so a swipe still scrolls the list on touch screens.
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}

/** One place's row in a sortable list, and its drag handle. */
export function useSortableRow(id: string) {
  const sortable = useSortable({ id });
  return {
    rowRef: sortable.setNodeRef,
    handleRef: sortable.setActivatorNodeRef,
    attributes: sortable.attributes,
    listeners: sortable.listeners,
    transform: dragTransform(sortable.transform),
    transition: sortable.transition,
    dragging: sortable.isDragging,
  };
}
