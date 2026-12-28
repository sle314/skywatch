import { ArrowUpToLine, CalendarRange, ChevronDown, Moon } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";
import { HighlightIcon } from "@/weather/highlight-icon.style";
import type { Highlight } from "@/weather/highlights";

const COLUMNS = {
  timed:
    "grid-cols-[3.5rem_minmax(0,1fr)] @max-[16rem]:grid-cols-[minmax(0,1fr)] @xl:grid-cols-[4rem_minmax(0,14rem)_minmax(0,1fr)]",
  untimed: "grid-cols-[minmax(0,1fr)]",
} as const;

/** A row of the stop list: its date when it starts one, its simple line (time, place, weather)
 * with the toggles for its coming days and details beside it, and those under it. Without a
 * departure there is no time column, and on a card narrower than any phone's at a normal font
 * the time sits over the rest. A `highlighted` row, bringing weather ticked to watch for, gets a
 * bar down its left edge, a shape beside the colour. */
export function StopItem({
  chosen,
  timed,
  highlighted,
  heading,
  toggle,
  details,
  days,
  children,
}: {
  chosen: boolean;
  timed: boolean;
  highlighted: boolean;
  heading: ReactNode;
  toggle: ReactNode;
  details: ReactNode;
  days: ReactNode;
  children: ReactNode;
}) {
  return (
    <li
      // Absent rather than "false" when not highlighted, so `[data-highlighted]` finds only these.
      data-highlighted={highlighted || undefined}
      className={cn(
        "flex flex-col gap-1.5 px-3 py-2.5 @md:px-4",
        chosen && "bg-secondary/50",
        highlighted && "shadow-[inset_3px_0_0_var(--color-highlight)]",
      )}
    >
      {heading}
      <div className="flex items-center gap-2">
        <div
          className={cn(
            "grid min-w-0 flex-1 items-center gap-x-3 gap-y-1.5",
            COLUMNS[timed ? "timed" : "untimed"],
          )}
        >
          {children}
        </div>
        {toggle}
      </div>
      {details}
      {days}
    </li>
  );
}

/** The date over a row reached on another date than the row before it. */
export function StopRowDate({ children }: { children: string }) {
  return (
    <p className="pt-1 text-2xs font-semibold tracking-wider text-primary uppercase @md:text-xs">
      {children}
    </p>
  );
}

/** The row's time, with the start's under it for a stop in another zone. */
export function StopTimes({ children }: { children: ReactNode }) {
  return <span className="flex flex-col font-mono tabular-nums">{children}</span>;
}

export function StopTime({ children }: { children: string }) {
  return <span className="text-sm font-semibold">{children}</span>;
}

/** The start's time, short, under the row's; read out, and shown on hover, in full. */
export function StopZoneHint({ label, children }: { label: string; children: string }) {
  return (
    <span title={label} className="text-2xs leading-tight text-muted-foreground @md:text-xs">
      <span aria-hidden="true">{children}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function StopPlace({ children }: { children: ReactNode }) {
  return <span className="flex min-w-0 flex-wrap items-center gap-x-2">{children}</span>;
}

/** The stop's name, which opens its forecast in a dialog: padded to 32 px tall to be easier to
 * tap, the padding taken back by as much margin so the row doesn't move. */
export function TownButton({
  label,
  onOpen,
  children,
}: {
  label: string;
  onOpen: (button: HTMLButtonElement) => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      onClick={(event) => onOpen(event.currentTarget)}
      className="-my-1.5 truncate rounded-sm py-1.5 text-left text-sm font-medium underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 hover:decoration-solid focus-visible:decoration-solid"
    >
      {children}
    </button>
  );
}

export function StopCountry({ children }: { children: string }) {
  return <span className="truncate text-xs text-muted-foreground">{children}</span>;
}

/** A short fact on the row beside the place: its km, or its height. */
export function StopFact({ children }: { children: string }) {
  return <span className="text-xs whitespace-nowrap text-muted-foreground">{children}</span>;
}

/** Moves the stop and the stops before it in its day into the day before; disabled, as the moon
 * is, while no night may be chosen. */
export function MoveBackButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      size="icon-xs"
      variant="ghost"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <ArrowUpToLine aria-hidden="true" />
    </Button>
  );
}

/** Spends the night at a row's stop, a moon alone until pressed; a second press drops it. */
export function NightButton({
  ref,
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  ref?: Ref<HTMLButtonElement>;
  label: string;
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
  children: string | null;
}) {
  return (
    <Button
      ref={ref}
      type="button"
      size={children ? "xs" : "icon-xs"}
      variant={pressed ? "secondary" : "ghost"}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Moon aria-hidden="true" />
      {children}
    </Button>
  );
}

export function StopWeather({ children }: { children: ReactNode }) {
  return (
    <span className="col-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs @max-[16rem]:col-start-1 @xl:col-start-3">
      {children}
    </span>
  );
}

export function StopCondition({ children }: { children: string }) {
  return <span className="text-muted-foreground @xl:min-w-24">{children}</span>;
}

export function WeatherFigure({ children }: { children: string }) {
  return <span className="font-mono tabular-nums">{children}</span>;
}

export function StopNote({ children }: { children: string }) {
  return (
    <span className="col-start-2 text-xs text-muted-foreground italic @max-[16rem]:col-start-1 @xl:col-start-3">
      {children}
    </span>
  );
}

/** The row's toggles, its details' at the right edge (or bottom) so the columns line up; stacked
 * on a narrow card, where side by side they squeeze the place until it is cut. */
export function RowToggles({ children }: { children: ReactNode }) {
  return <span className="flex shrink-0 gap-1 @max-md:flex-col">{children}</span>;
}

/** Opens and closes the row's details or its coming days; 28 px square, above the 24 px least
 * target size. The days' calendar has no turn to show it
 * open, so it is filled while open. */
export function RowToggle({
  ref,
  kind,
  label,
  open,
  controls,
  onClick,
}: {
  ref?: Ref<HTMLButtonElement>;
  kind: "details" | "days";
  label: string;
  open: boolean;
  controls: string;
  onClick: () => void;
}) {
  return (
    <Button
      ref={ref}
      type="button"
      size="icon-sm"
      variant={kind === "days" && open ? "secondary" : "ghost"}
      aria-label={label}
      aria-expanded={open}
      aria-controls={controls}
      title={label}
      onClick={onClick}
    >
      {kind === "details" ? (
        <ChevronDown
          aria-hidden="true"
          className={cn("transition-transform motion-reduce:transition-none", open && "rotate-180")}
        />
      ) : (
        <CalendarRange aria-hidden="true" />
      )}
    </Button>
  );
}

/** Keeps the toggle's place on a row with no details, so its columns line up with the rows'
 * around it and nothing moves when details arrive (heights load on their own). */
export function TogglePlace() {
  return <span aria-hidden="true" className="size-7 shrink-0" />;
}

/** The row's details, lined up under its place; kept in the page while closed, so the toggle
 * always has what it controls. */
export function StopDetails({
  id,
  open,
  timed,
  children,
}: {
  id: string;
  open: boolean;
  timed: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      hidden={!open}
      className={cn(
        "flex flex-col gap-1.5 text-xs",
        timed && "pl-[4.25rem] @max-[16rem]:pl-0 @xl:pl-[4.75rem]",
      )}
    >
      {children}
    </div>
  );
}

/** The row's coming days, the row's full width so a card fits a phone; kept in the page while
 * closed, so its toggle always has what it controls. */
export function TownDaysPanel({
  id,
  open,
  children,
}: {
  id: string;
  open: boolean;
  children: ReactNode;
}) {
  return (
    <div id={id} hidden={!open}>
      {children}
    </div>
  );
}

export function DetailList({ children }: { children: ReactNode }) {
  return <dl className="flex flex-wrap gap-x-4 gap-y-1">{children}</dl>;
}

export function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="font-mono tabular-nums">{children}</dd>
    </div>
  );
}

/** The weather ticked to watch for that the stop brings: each kind's icon, then its words, on the
 * row's line or in its details (never both, so one `data-highlight` per row). */
export function StopHighlight({
  lead,
  types,
  children,
}: {
  lead: string;
  types: readonly Highlight[];
  children: string;
}) {
  return (
    <span data-highlight className="flex items-center gap-1 font-medium text-highlight">
      {types.map((type) => (
        <HighlightIcon key={type} type={type} found />
      ))}
      <span className="sr-only">{lead}</span>
      {children}
    </span>
  );
}
