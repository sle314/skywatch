"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import type { ReactElement } from "react";
import { HintPopup, HintPositioner } from "@/shared/hint.style";

/** Names a control on hover or keyboard focus, sooner than the browser's own title would. */
export function Hint({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={150} render={children} />
      <Tooltip.Portal>
        <HintPositioner sideOffset={6} collisionPadding={8}>
          <HintPopup>{label}</HintPopup>
        </HintPositioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
