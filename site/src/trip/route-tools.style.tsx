import {
  CalendarClock,
  ChartSpline,
  ChevronDown,
  LoaderCircle,
  type LucideIcon,
  MapIcon,
} from "lucide-react";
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

export function GraphToggle(props: PanelToggleProps) {
  return <PanelToggle icon={ChartSpline} {...props} />;
}

export function MapToggle(props: PanelToggleProps) {
  return <PanelToggle icon={MapIcon} {...props} />;
}

interface PanelToggleProps {
  ref?: Ref<HTMLButtonElement>;
  expanded: boolean;
  controls: string;
  onClick: () => void;
  children: string;
}

/** A button opening a panel under the row, its chevron turning as it opens. */
function PanelToggle({
  icon: Icon,
  ref,
  expanded,
  controls,
  onClick,
  children,
}: PanelToggleProps & { icon: LucideIcon }) {
  return (
    <Button
      ref={ref}
      variant="outline"
      size="sm"
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onClick}
    >
      <Icon aria-hidden="true" />
      {children}
      <ChevronDown
        aria-hidden="true"
        className={cn("transition-transform", expanded && "rotate-180")}
      />
    </Button>
  );
}

export function GraphPanel({ id, children }: { id: string; children: ReactNode }) {
  return <div id={id}>{children}</div>;
}

/** Mounted with the panel, so each later note is announced; empty, it takes no room. */
export function GraphNote({ busy, children }: { busy: boolean; children: string | null }) {
  return (
    <p
      role="status"
      className={cn(
        children &&
          "flex items-center gap-2 rounded-xl bg-card p-4 text-sm text-muted-foreground ring-1 ring-foreground/10",
      )}
    >
      {busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
      {children}
    </p>
  );
}
