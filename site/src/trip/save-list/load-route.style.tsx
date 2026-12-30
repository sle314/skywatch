import { FolderOpen, List } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Skeleton } from "@/layout/page-frame.style";
import { Button } from "@/shared/ui/button";
import { DialogContent, DialogTrigger } from "@/shared/ui/dialog";

export function LoadRouteTrigger({ small, children }: { small: boolean; children: string }) {
  return (
    <DialogTrigger render={<Button variant="outline" size={small ? "sm" : "default"} />}>
      <FolderOpen aria-hidden="true" />
      {children}
    </DialogTrigger>
  );
}

export function LoadRouteDialog({ children }: { children: ReactNode }) {
  return (
    <DialogContent showCloseButton={false} className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
      {children}
    </DialogContent>
  );
}

/** Rows standing in for the routes on their way; a live region reads out its text, not a name. */
export function LoadingRoutes({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="sr-only">{label}</span>
      <Skeleton size="row" />
      <Skeleton size="row" />
      <Skeleton size="row" />
    </div>
  );
}

export function RouteChoices({ children }: { children: ReactNode }) {
  return <ul className="flex flex-col gap-2">{children}</ul>;
}

export function RouteChoice({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className="flex w-full flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-colors hover:bg-secondary"
      >
        {children}
      </button>
    </li>
  );
}

export function RouteChoiceName({ children }: { children: string }) {
  return <span className="text-sm font-medium break-words">{children}</span>;
}

export function RouteChoiceSummary({ children }: { children: string }) {
  return <span className="line-clamp-2 text-xs break-words text-muted-foreground">{children}</span>;
}

export function AllSavedLink({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Link
      href="/lists"
      onClick={onClick}
      className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
    >
      <List aria-hidden="true" className="size-4" />
      {children}
    </Link>
  );
}
