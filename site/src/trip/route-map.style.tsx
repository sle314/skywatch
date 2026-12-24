import { LoaderCircle, MapIcon } from "lucide-react";
import type { MouseEvent, ReactNode, Ref } from "react";
import { cn } from "@/shared/utils";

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
