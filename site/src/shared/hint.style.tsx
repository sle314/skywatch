import { Tooltip } from "@base-ui/react/tooltip";
import type { ComponentProps } from "react";

export function HintPositioner(
  props: Omit<ComponentProps<typeof Tooltip.Positioner>, "className">,
) {
  return <Tooltip.Positioner {...props} className="z-50" />;
}

export function HintPopup(props: Omit<ComponentProps<typeof Tooltip.Popup>, "className">) {
  return (
    <Tooltip.Popup
      {...props}
      className="rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md"
    />
  );
}
