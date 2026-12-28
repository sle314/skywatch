import { LoaderCircle, Share2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";

/** The button, with why it failed floating under it, so a failure never moves the heading. */
export function ShareDaySlot({ children }: { children: ReactNode }) {
  return <div className="relative flex">{children}</div>;
}

/** Shares the day; while drawing, `aria-disabled` rather than disabled, so focus stays on it,
 * and `ready` once a picture waits for a second tap. */
export function ShareDayIconButton({
  label,
  busy,
  ready,
  onClick,
  onWarm,
}: {
  label: string;
  busy: boolean;
  ready: boolean;
  onClick: () => void;
  onWarm: () => void;
}) {
  return (
    <Button
      type="button"
      size="icon-xs"
      variant={ready ? "default" : "outline"}
      aria-label={label}
      aria-disabled={busy}
      title={label}
      onClick={onClick}
      onPointerDown={onWarm}
      onFocus={onWarm}
      className="aria-disabled:opacity-60"
    >
      {busy ? (
        <LoaderCircle aria-hidden="true" className="animate-spin" />
      ) : (
        <Share2 aria-hidden="true" />
      )}
    </Button>
  );
}

/** Always there, so a screen reader announces a failure as its text arrives. */
export function ShareDayStatus({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute end-0 top-full z-10 mt-1 w-max max-w-48"
    >
      {children}
    </div>
  );
}

export function ShareDayFailed({ children }: { children: string }) {
  return (
    <p className="rounded-md border bg-popover px-2 py-1 text-right text-xs text-destructive shadow-sm">
      {children}
    </p>
  );
}
