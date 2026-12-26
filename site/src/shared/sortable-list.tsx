import { closestCenter, DndContext } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { ReactNode } from "react";
import { useSortableList } from "@/shared/use-sortable-list";

/** Rows (each using `useSortableRow` with its id from `ids`) the person can drag into another
 * order; `onMove` gets the row dropped and the row it was dropped on. */
export function SortableList({
  ids,
  onMove,
  children,
}: {
  ids: string[];
  onMove: (fromId: string, toId: string) => void;
  children: ReactNode;
}) {
  const list = useSortableList(onMove);
  return (
    <DndContext sensors={list.sensors} collisionDetection={closestCenter} onDragEnd={list.dragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}
