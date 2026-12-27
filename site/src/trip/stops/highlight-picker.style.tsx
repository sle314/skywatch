import type { ReactNode } from "react";
import { Checkbox } from "@/shared/ui/checkbox";
import { HighlightIcon } from "@/weather/highlight-icon.style";
import type { Highlight } from "@/weather/highlights";

/** The checkboxes as one group, named by `legend`, wrapping on a narrow screen. Kept at least
 * 6rem wide, so where that won't fit beside the legend, as at a large font, they go under it. */
export function HighlightGroup({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 px-1">
      <legend className="float-left mr-3 py-0.5 text-xs font-medium text-muted-foreground">
        {legend}
      </legend>
      <div className="flex min-w-[min(6rem,100%)] flex-wrap items-center gap-x-4 gap-y-1.5">
        {children}
      </div>
    </fieldset>
  );
}

export function HighlightOption({
  type,
  checked,
  onChange,
  children,
}: {
  type: Highlight;
  checked: boolean;
  onChange: () => void;
  children: string;
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      <HighlightIcon type={type} />
      {children}
    </label>
  );
}
