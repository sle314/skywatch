import { GripVertical } from "lucide-react";
import type { SortableHandle } from "@/shared/use-sortable-list";
import { cn } from "@/shared/utils";

export function HandleButton({
  label,
  handle,
  offset,
}: {
  label: string;
  handle: SortableHandle;
  offset?: boolean;
}) {
  return (
    <button
      {...handle}
      type="button"
      aria-label={label}
      className={cn(
        "shrink-0 cursor-grab touch-none rounded p-1 text-muted-foreground/60 hover:text-muted-foreground active:cursor-grabbing",
        offset && "mt-0.5",
      )}
    >
      <GripVertical aria-hidden="true" className="size-4" />
    </button>
  );
}
