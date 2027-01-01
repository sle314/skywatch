import { CalendarClock, RefreshCw } from "lucide-react";
import type { ReactNode, Ref, RefCallback } from "react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";

export function ToolsArea({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3">{children}</div>;
}

/** The routes and the tools beside them, wrapping under them when the row runs out. */
export function ToolsRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-start gap-x-4 gap-y-3">{children}</div>;
}

// A button wider than the row, as at a large font on a phone, wraps its words rather than run
// off the edge; one that fits keeps to one line as before.
const WRAPPING_BUTTONS = "*:h-auto *:min-h-7 *:max-w-full *:shrink *:whitespace-normal";

export function ToolsActions({
  ref,
  children,
}: {
  ref: RefCallback<HTMLElement>;
  children: ReactNode;
}) {
  return (
    <div ref={ref} className={cn("flex flex-wrap items-center gap-2", WRAPPING_BUTTONS)}>
      {children}
    </div>
  );
}

/** Off as `aria-disabled` while the forecast is on its way, so focus stays on it; its icon turns
 * meanwhile. */
export function RefreshButton({
  busy,
  onClick,
  children,
}: {
  busy: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      aria-disabled={busy}
      onClick={onClick}
      className="aria-disabled:opacity-50"
    >
      <RefreshCw aria-hidden="true" className={cn(busy && "animate-spin")} />
      {children}
    </Button>
  );
}

/** `disabled` as `aria-disabled`, so a press while the stops reload keeps focus. */
export function AdviseButton({
  ref,
  expanded,
  controls,
  disabled,
  onClick,
  children,
}: {
  ref: Ref<HTMLButtonElement>;
  expanded: boolean;
  controls: string;
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      ref={ref}
      variant="outline"
      size="sm"
      aria-expanded={expanded}
      aria-controls={controls}
      aria-disabled={disabled}
      onClick={onClick}
      className="aria-disabled:opacity-50"
    >
      <CalendarClock aria-hidden="true" />
      {children}
    </Button>
  );
}

export function CompareButton({
  refusedId,
  onClick,
  children,
}: {
  /** The note saying why it is off, when it is. */
  refusedId: string | null;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={refusedId !== null}
      aria-describedby={refusedId ?? undefined}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
