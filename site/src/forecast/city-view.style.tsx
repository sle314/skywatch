import { Cloud } from "lucide-react";
import type { ReactNode } from "react";

export function CenteredNote({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center"
    >
      {children}
    </div>
  );
}

export function NoCityIcon() {
  return <Cloud aria-hidden="true" className="size-12 text-muted-foreground/30" />;
}

export function NoteText({ failed = false, children }: { failed?: boolean; children: string }) {
  return (
    <p className={failed ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
      {children}
    </p>
  );
}

/** The cards' columns follow this box's width, not the screen's, as a dialog is narrower than
 * the page. */
export function DayGridScroll({ children }: { children: ReactNode }) {
  return <div className="@container flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>;
}

// A card's five periods need about 24rem side by side.
const COLUMNS = "grid grid-cols-1 gap-4 @3xl:grid-cols-2 @7xl:grid-cols-3";

export function DayGrid({ children }: { children: ReactNode }) {
  return <div className={COLUMNS}>{children}</div>;
}

export function LoadingGrid({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-label={label} className={COLUMNS}>
      {children}
    </div>
  );
}

export function DayPlaceholder() {
  return <div className="h-48 animate-pulse rounded-xl bg-muted" />;
}
