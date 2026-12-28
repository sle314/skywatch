import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode, RefCallback } from "react";
import { Button } from "@/shared/ui/button";

export function TownDaysFrame({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-1.5 text-xs">{children}</div>;
}

export function TownDaysNote({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

/** What is loading or went wrong, with its retry: one polite region whose words change in place,
 * so a failure after loading is read out. Only visually hidden while empty, as a live region
 * shown again with its new words isn't read out, and a row can become another town that loads. */
export function TownDaysStatus({
  failed,
  text,
  children,
}: {
  failed: boolean;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 has-[[role=status]:empty]:sr-only">
      <p role="status" className={failed ? "text-destructive" : "text-muted-foreground"}>
        {text}
      </p>
      {children}
    </div>
  );
}

/** The arrows either side of the cards, never over one. */
export function TownDaysRow({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-1">{children}</div>;
}

const ARROW_ICONS = { earlier: ChevronLeft, later: ChevronRight };

/** Moves the cards by one. At an end it stays focusable, so focus isn't dropped to the page; that
 * marks it `data-disabled` rather than `disabled`, so it is dimmed here. */
export function TownDaysArrow({
  direction,
  label,
  disabled,
  onClick,
}: {
  direction: keyof typeof ARROW_ICONS;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = ARROW_ICONS[direction];
  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      aria-label={label}
      title={label}
      disabled={disabled}
      focusableWhenDisabled
      onClick={onClick}
      className="data-disabled:opacity-50"
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}

/** The cards side by side, scrolled sideways; positioned, so a card's `offsetLeft` counts from
 * its start. Padded all round, as the scrolling box would clip a card's ring and focus outline
 * at its edges. */
export function TownDaysScroller({
  ref,
  label,
  onScroll,
  children,
}: {
  ref: RefCallback<HTMLUListElement>;
  label: string;
  onScroll: () => void;
  children: ReactNode;
}) {
  return (
    <ul
      ref={ref}
      // biome-ignore lint/a11y/noRedundantRoles: Safari drops the list role from a list without markers.
      role="list"
      aria-label={label}
      onScroll={onScroll}
      className="relative flex min-w-0 flex-1 snap-x snap-mandatory scroll-px-1 gap-2 overflow-x-auto p-1"
    >
      {children}
    </ul>
  );
}

/** One day, a fixed width so several fit a wide row, never wider than the strip on a phone at a
 * large font. */
export function TownDay({ children }: { children: ReactNode }) {
  return <li className="w-[min(14rem,100%)] shrink-0 snap-start">{children}</li>;
}
