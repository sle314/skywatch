import { CalendarDays, ChartSpline, Columns3, MapIcon, Rows3 } from "lucide-react";
import type { ReactNode, Ref, RefCallback } from "react";
import { Skeleton } from "@/layout/page-frame.style";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { type RouteView, viewTabId } from "@/trip/views/route-views.helpers";

export function ViewsArea({
  ref,
  children,
}: {
  ref: RefCallback<HTMLElement>;
  children: ReactNode;
}) {
  return (
    <div ref={ref} className="flex flex-col gap-3">
      {children}
    </div>
  );
}

export function ViewTabs({
  value,
  onValueChange,
  children,
}: {
  value: RouteView;
  onValueChange: (value: unknown) => void;
  children: ReactNode;
}) {
  return (
    <Tabs value={value} onValueChange={onValueChange} className="gap-3">
      {children}
    </Tabs>
  );
}

/** The tab list over a rule across the results, so the tabs read as tabs, the open one
 * underlined; wrapping, at a large font, rather than running off a phone. */
export function ViewTabList({
  ref,
  label,
  children,
}: {
  ref: Ref<HTMLDivElement>;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="border-b border-border">
      <TabsList
        ref={ref}
        variant="line"
        aria-label={label}
        className="flex-wrap group-data-horizontal/tabs:h-auto"
      >
        {children}
      </TabsList>
    </div>
  );
}

const TAB_ICONS = {
  days: CalendarDays,
  graphs: ChartSpline,
  map: MapIcon,
  trips: Rows3,
  compare: Columns3,
} as const;

export function ViewTab({ value, children }: { value: RouteView; children: string }) {
  const Icon = TAB_ICONS[value];
  return (
    <TabsTrigger id={viewTabId(value)} value={value} className="flex-none px-3 py-1.5">
      <Icon aria-hidden="true" />
      {children}
    </TabsTrigger>
  );
}

/** Mounted while the tabs are, so each change of what loads or failed is announced. Empty, it
 * takes back the gap before it rather than hide, as a hidden live region may not be read out once
 * it shows. */
export function StatusArea({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3 empty:-mt-3">
      {children}
    </div>
  );
}

/** Rows standing in for the stops on their way, with what is happening under them. */
export function StatusLoading({ children }: { children: string }) {
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Skeleton size="row" />
        <Skeleton size="row" />
        <Skeleton size="row" />
      </div>
      <p className="text-xs text-muted-foreground">{children}</p>
    </div>
  );
}

export function UndoNote({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <p>{text}</p>
      {children}
    </div>
  );
}

export function StatusFailed({ message, children }: { message: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <p className="text-sm text-destructive">{message}</p>
      {children}
    </div>
  );
}

export function ViewPanel({
  ref,
  value,
  children,
}: {
  ref: RefCallback<HTMLElement>;
  value: RouteView;
  children: ReactNode;
}) {
  return (
    <TabsContent
      ref={ref}
      value={value}
      className="flex flex-col gap-3 text-base data-ending-style:hidden"
    >
      {children}
    </TabsContent>
  );
}
