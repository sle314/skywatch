import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

/** A row of the grid holding a day of a compared trip, so each column's day 1 sits beside the
 * others'; the last row holds every day left. */
export function DayCell({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-4 border-t border-border py-2">{children}</div>;
}

export function DayBlock({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-2">{children}</div>;
}

export function StopsDisclosure({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="group text-sm">
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden="true"
          className="size-3.5 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none"
        />
        {summary}
      </summary>
      <ul className="mt-2 flex flex-col gap-1">{children}</ul>
    </details>
  );
}

export function CompactRow({ children }: { children: ReactNode }) {
  return <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5">{children}</li>;
}

export function CompactTime({ children }: { children: string }) {
  return <span className="w-12 shrink-0 tabular-nums text-muted-foreground">{children}</span>;
}

export function CompactPlace({ children }: { children: string }) {
  return <span className="min-w-0 flex-1 truncate">{children}</span>;
}

export function CompactWeather({ children }: { children: ReactNode }) {
  return <span className="flex items-center gap-1">{children}</span>;
}

export function CompactCondition({ children }: { children: string }) {
  return <span className="sr-only">{children}</span>;
}

export function CompactRain({ children }: { children: string }) {
  return <span className="font-mono tabular-nums">{children}</span>;
}

export function CompactNote({ children }: { children: string }) {
  return <span className="text-xs text-muted-foreground">{children}</span>;
}
