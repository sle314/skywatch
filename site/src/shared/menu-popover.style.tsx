import { Popover } from "@base-ui/react/popover";
import { Rows3, SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";

const ICONS = { sliders: SlidersHorizontal, rows: Rows3 } as const;
const WIDTHS = {
  wide: "w-[min(26rem,calc(100vw-2rem))] p-3",
  narrow: "w-[min(18rem,calc(100vw-2rem))] p-2",
} as const;

export function MenuPopoverLook({
  label,
  icon,
  width,
  open,
  onOpenChange,
  children,
}: {
  label: string;
  icon: keyof typeof ICONS;
  width: keyof typeof WIDTHS;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const Icon = ICONS[icon];
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger render={<Button type="button" size="sm" variant="outline" />}>
        <Icon aria-hidden="true" />
        {label}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50">
          <Popover.Popup
            aria-label={label}
            className={`${WIDTHS[width]} rounded-lg border bg-popover text-popover-foreground shadow-md`}
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
