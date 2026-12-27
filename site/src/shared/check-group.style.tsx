import type { ReactNode } from "react";
import { Checkbox } from "@/shared/ui/checkbox";

/** Kept at least 6rem wide, so where that won't fit beside the legend, as at a large font, the
 * boxes go under it. */
export function CheckGroupFrame({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="float-left mr-3 py-0.5 text-xs font-medium text-muted-foreground">
        {legend}
      </legend>
      <div className="flex min-w-[min(6rem,100%)] flex-wrap items-center gap-x-4 gap-y-1.5">
        {children}
      </div>
    </fieldset>
  );
}

export function CheckOptionLabel({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      {children}
    </label>
  );
}
