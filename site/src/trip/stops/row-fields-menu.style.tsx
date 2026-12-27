import { Popover } from "@base-ui/react/popover";
import { SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";

/** A small button opening `children` in a panel under it, closed by Escape or a click outside. */
export function RowFieldsPopover({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger render={<Button type="button" size="sm" variant="outline" />}>
        <SlidersHorizontal aria-hidden="true" />
        {label}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50">
          <Popover.Popup
            aria-label={label}
            className="w-[min(26rem,calc(100vw-2rem))] rounded-lg border bg-popover p-3 text-popover-foreground shadow-md"
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
