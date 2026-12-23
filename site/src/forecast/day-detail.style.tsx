import {
  ArrowLeft,
  CloudRain,
  Droplets,
  Gauge,
  Navigation,
  Sun,
  Thermometer,
  Wind,
} from "lucide-react";
import type { ReactNode, Ref } from "react";
import type { SummaryKey } from "@/forecast/day-detail.helpers";
import { cn } from "@/shared/utils";
import type { ConditionKind } from "@/weather/conditions";
import { washOf } from "@/weather/weather-looks";

export function DetailPanel({ children }: { children: ReactNode }) {
  return <section className="flex-1 overflow-y-auto">{children}</section>;
}

export function DetailHeader({ children }: { children: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 flex items-center gap-3 border-b bg-card px-3 py-3 sm:gap-4 sm:px-6">
      {children}
    </header>
  );
}

export function BackButton({
  onClick,
  ref,
  children,
}: {
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
  children: string;
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      <span>{children}</span>
    </button>
  );
}

export function DetailHeading({ children }: { children: ReactNode }) {
  return <div className="min-w-0 flex-1">{children}</div>;
}

export function DetailTitle({ children }: { children: string }) {
  return <h2 className="truncate text-sm font-semibold tracking-tight">{children}</h2>;
}

export function DetailDate({ children }: { children: string }) {
  return <p className="font-mono text-[10px] text-muted-foreground sm:text-xs">{children}</p>;
}

export function DetailRange({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center gap-2 sm:gap-3">{children}</div>;
}

export function RangeSeparator() {
  return <span className="text-xs text-muted-foreground">/</span>;
}

export function DetailBody({ children }: { children: ReactNode }) {
  return <div className="space-y-4 p-3 sm:space-y-6 sm:p-6">{children}</div>;
}

export function SummaryGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-6">
      {children}
    </div>
  );
}

const SUMMARY_ICONS = {
  range: Thermometer,
  total: CloudRain,
  chance: Droplets,
  wind: Wind,
  pressure: Gauge,
  uv: Sun,
} satisfies Record<SummaryKey, unknown>;

export function SummaryCard({
  summary,
  label,
  highlight,
  children,
}: {
  summary: SummaryKey;
  label: string;
  highlight: boolean;
  children: string;
}) {
  const Icon = SUMMARY_ICONS[summary];
  return (
    <div
      className={cn(
        "rounded-xl p-3 ring-1",
        highlight ? "bg-blue-500/10 ring-blue-500/20" : "bg-card ring-foreground/10",
      )}
    >
      <div className="mb-1 flex items-center gap-1.5">
        <Icon
          aria-hidden="true"
          className={cn("size-3.5", highlight ? "text-blue-500" : "text-muted-foreground")}
        />
        <span className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
          {label}
        </span>
      </div>
      <div className={cn("font-mono text-sm font-semibold", highlight && "text-blue-500")}>
        {children}
      </div>
    </div>
  );
}

export function HourlyPanel({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">{children}</div>
  );
}

export function HourlyTitle({ children }: { children: string }) {
  return (
    <h3 className="border-b px-3 py-3 text-xs font-medium tracking-wider text-muted-foreground uppercase sm:px-4">
      {children}
    </h3>
  );
}

/** Phones get a list of hours; wider screens the table. */
export function HourList({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-border/50 sm:hidden">{children}</ul>;
}

const MARKED_HOUR = "font-semibold ring-2 ring-primary ring-inset";

export function HourItem({
  kind,
  marked,
  ref,
  children,
}: {
  kind: ConditionKind;
  marked: boolean;
  ref?: Ref<HTMLLIElement>;
  children: ReactNode;
}) {
  return (
    <li ref={ref} className={cn("px-3 py-2.5", washOf(kind), marked && MARKED_HOUR)}>
      {children}
    </li>
  );
}

/** An hour picked out on the day, such as when a trip gets there; drawn as the day card's. */
export function HourMarkTag({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap text-primary-foreground">
      {children}
    </span>
  );
}

/** A phone's hour mark, on its own line under the time, where a full label fits; it wraps
 * rather than overflow when two marks share the hour. Rounded to look as `HourMarkTag` on one
 * line, without a pill's round ends on two. */
export function HourMarkLine({ children }: { children: string }) {
  return (
    <div className="mt-1.5">
      <span className="inline-block rounded-[0.6rem] bg-primary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary-foreground">
        {children}
      </span>
    </div>
  );
}

export function HourMain({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-3">{children}</div>;
}

export function HourTime({ children }: { children: string }) {
  return <span className="w-12 font-mono text-sm font-medium">{children}</span>;
}

export function HourCondition({ children }: { children: string }) {
  return (
    <span className="ml-auto max-w-28 truncate text-[10px] text-muted-foreground">{children}</span>
  );
}

export function HourFacts({ children }: { children: ReactNode }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-3 pl-12 text-[10px] text-muted-foreground">
      {children}
    </div>
  );
}

export function FactIcon({ fact }: { fact: "chance" | "wind" }) {
  const Icon = fact === "chance" ? Droplets : Wind;
  return <Icon aria-hidden="true" className="size-3" />;
}

export function Fact({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-0.5">{children}</span>;
}

export function Warning({ tone, children }: { tone: "strong" | "moderate"; children: string }) {
  return (
    <span className={tone === "strong" ? "font-semibold text-orange-500" : "text-amber-500"}>
      {children}
    </span>
  );
}

export function HourTableScroll({ children }: { children: ReactNode }) {
  return <div className="hidden overflow-x-auto sm:block">{children}</div>;
}

export function HourTable({ children }: { children: ReactNode }) {
  return <table className="w-full text-xs">{children}</table>;
}

export function HeadRow({ children }: { children: ReactNode }) {
  return <tr className="border-b bg-secondary/40">{children}</tr>;
}

export function HeadCell({ start = false, children }: { start?: boolean; children: string }) {
  return (
    <th
      scope="col"
      className={cn(
        "px-3 py-2 font-medium tracking-wider whitespace-nowrap text-muted-foreground uppercase",
        start ? "text-left" : "text-right",
      )}
    >
      {children}
    </th>
  );
}

export function HourTableRow({
  kind,
  marked,
  ref,
  children,
}: {
  kind: ConditionKind;
  marked: boolean;
  ref?: Ref<HTMLTableRowElement>;
  children: ReactNode;
}) {
  return (
    <tr
      ref={ref}
      className={cn(
        "border-b border-border/50 transition-colors hover:bg-secondary/30",
        washOf(kind),
        marked && MARKED_HOUR,
      )}
    >
      {children}
    </tr>
  );
}

export function TimeCell({ children }: { children: ReactNode }) {
  return (
    <th scope="row" className="px-3 py-2 text-left font-mono font-medium whitespace-nowrap">
      <span className="inline-flex items-center gap-2">{children}</span>
    </th>
  );
}

export function ConditionCell({ children }: { children: ReactNode }) {
  return (
    <td className="px-3 py-2 whitespace-nowrap">
      <span className="flex items-center gap-1.5">{children}</span>
    </td>
  );
}

const CELL_TONES = {
  plain: "text-muted-foreground",
  strong: "font-semibold text-orange-500",
  moderate: "text-amber-500",
  wet: "font-semibold text-blue-400",
  value: "",
};

export function NumberCell({
  tone = "plain",
  children,
}: {
  tone?: keyof typeof CELL_TONES;
  children: ReactNode;
}) {
  return (
    <td className={cn("px-3 py-2 text-right font-mono whitespace-nowrap", CELL_TONES[tone])}>
      {children}
    </td>
  );
}

export function WindDirection({ degrees, children }: { degrees: number; children: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <Navigation
        aria-hidden="true"
        className="size-3"
        style={{ transform: `rotate(${degrees}deg)` }}
      />
      <span className="font-mono">{children}</span>
    </span>
  );
}
