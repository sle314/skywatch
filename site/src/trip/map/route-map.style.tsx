import { CloudSun, LoaderCircle, MapIcon, Moon, TriangleAlert } from "lucide-react";
import type { MouseEvent, ReactNode, Ref } from "react";
import { cn } from "@/shared/utils";
import type { LegendMark } from "@/trip/map/route-map.helpers";

export function MapRegion({
  ref,
  id,
  label,
  describedBy,
  children,
}: {
  ref: Ref<HTMLElement>;
  id: string;
  label: string;
  describedBy: string;
  children: ReactNode;
}) {
  return (
    <section
      ref={ref}
      id={id}
      aria-label={label}
      aria-describedby={describedBy}
      className="flex flex-col gap-2"
    >
      {children}
    </section>
  );
}

export function SkipLink({
  href,
  onClick,
  children,
}: {
  href: string;
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
  children: string;
}) {
  return (
    <a
      href={href}
      onClick={onClick}
      className="sr-only self-start rounded-md bg-card px-3 py-1.5 text-sm underline focus:not-sr-only"
    >
      {children}
    </a>
  );
}

export function MapAside({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="sr-only">
      {children}
    </p>
  );
}

/** Where "Skip the map" lands, always last in the region. */
export function MapEnd({
  ref,
  id,
  children,
}: {
  ref: Ref<HTMLDivElement>;
  id: string;
  children?: ReactNode;
}) {
  return (
    <div ref={ref} id={id} tabIndex={-1} className="outline-none">
      {children}
    </div>
  );
}

/** Stands where the map will be, the same size, so the panel doesn't jump as it loads; the one
 * live region from loading to failing, so the failure is announced where loading was. */
export function MapPlaceholder({
  busy,
  hidden,
  children,
}: {
  busy: boolean;
  /** The map drawn in its place. */
  hidden: boolean;
  children: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex h-72 w-full flex-col items-center justify-center gap-2 rounded-xl bg-muted p-4 text-center text-sm text-muted-foreground ring-1 ring-foreground/10 sm:h-96 lg:h-[28rem]",
        hidden && "hidden",
      )}
    >
      {busy ? (
        <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
      ) : (
        <MapIcon aria-hidden="true" className="size-5" />
      )}
      {children}
    </div>
  );
}

export function MapNote({ children }: { children: string }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** Empty, it takes no room. */
export function LegendList({ children }: { children: ReactNode }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground empty:hidden">
      {children}
    </ul>
  );
}

const LEGEND_MARKS: Record<LegendMark, ReactNode> = {
  weather: (
    <span className="flex size-4 items-center justify-center rounded-full bg-card ring-1 ring-foreground/20">
      <CloudSun className="size-3 text-amber-400" />
    </span>
  ),
  watch: (
    <span className="flex size-4 items-center justify-center rounded-full bg-card ring-2 ring-highlight">
      <TriangleAlert className="size-2.5 text-highlight" />
    </span>
  ),
  beyond: (
    <span className="block size-4 rounded-full border-2 border-dashed border-muted-foreground bg-card/70" />
  ),
  night: (
    <span className="flex size-4 items-center justify-center rounded-full bg-card ring-1 ring-foreground/20">
      <Moon className="size-2.5 text-foreground" />
    </span>
  ),
};

/** A mark the map holds, drawn as small as on the map, then told in words. */
export function LegendItem({ mark, children }: { mark: LegendMark; children: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true" className="flex shrink-0">
        {LEGEND_MARKS[mark]}
      </span>
      {children}
    </li>
  );
}
