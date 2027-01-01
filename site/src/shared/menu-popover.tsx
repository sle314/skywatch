import type { ComponentProps } from "react";
import { MenuPopoverLook } from "@/shared/menu-popover.style";

/** A small button opening `children` in a panel under it, closed by Escape or a click outside;
 * `open` and `onOpenChange` when the caller closes it too. */
export function MenuPopover(props: ComponentProps<typeof MenuPopoverLook>) {
  return <MenuPopoverLook {...props} />;
}
