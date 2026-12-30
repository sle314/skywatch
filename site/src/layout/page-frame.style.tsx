import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

/** The frame each workspace page's content fills below the site header. */
export function PageFrame({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
}

const SKELETON_HEIGHT = {
  row: "h-14",
  card: "h-24",
  sm: "h-32",
  md: "h-48",
  lg: "h-56",
} as const;

/** A block standing in for a card still loading. */
export function Skeleton({ size }: { size: keyof typeof SKELETON_HEIGHT }) {
  return <div className={cn("animate-pulse rounded-xl bg-muted", SKELETON_HEIGHT[size])} />;
}

/** The loading region a fallback's parts fill: a column, or side by side `beside` a sidebar. */
function FallbackStatus({
  label,
  beside,
  children,
}: {
  label: string;
  beside?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className={cn("flex min-h-0 flex-1", !beside && "flex-col")}
    >
      {children}
    </div>
  );
}

function SidebarSkeleton() {
  return <div className="hidden w-72 shrink-0 animate-pulse border-r bg-card md:block" />;
}

function FallbackColumn({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col">{children}</div>;
}

function HeaderSkeleton({ tall }: { tall?: boolean }) {
  return <div className={cn("animate-pulse border-b bg-card", tall ? "h-36" : "h-28")} />;
}

const CARDS_LAYOUT = {
  grid: "grid max-w-3xl gap-3 p-6 sm:grid-cols-2",
  stack: "flex flex-col gap-6 p-6",
  column: "flex-1 space-y-4 p-6",
} as const;

function SkeletonCards({
  layout,
  children,
}: {
  layout: keyof typeof CARDS_LAYOUT;
  children: ReactNode;
}) {
  return <div className={CARDS_LAYOUT[layout]}>{children}</div>;
}

/** What the server sends until the browser has read the page: cards in a grid. */
export function GridFallback({ label }: { label: string }) {
  return (
    <FallbackStatus label={label}>
      <HeaderSkeleton />
      <SkeletonCards layout="grid">
        <Skeleton size="sm" />
        <Skeleton size="sm" />
      </SkeletonCards>
    </FallbackStatus>
  );
}

/** What the server sends until the browser has read the page: a stack of panels. */
export function StackFallback({ label }: { label: string }) {
  return (
    <FallbackStatus label={label}>
      <HeaderSkeleton />
      <SkeletonCards layout="stack">
        <Skeleton size="lg" />
        <Skeleton size="md" />
      </SkeletonCards>
    </FallbackStatus>
  );
}

/** What the server sends until the browser has read the page: a sidebar beside its panels. */
export function SidebarFallback({ label }: { label: string }) {
  return (
    <FallbackStatus label={label} beside>
      <SidebarSkeleton />
      <FallbackColumn>
        <HeaderSkeleton tall />
        <SkeletonCards layout="column">
          <Skeleton size="md" />
          <Skeleton size="md" />
        </SkeletonCards>
      </FallbackColumn>
    </FallbackStatus>
  );
}
