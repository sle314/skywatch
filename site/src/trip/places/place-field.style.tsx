import { MapPin, X } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";

export function PlaceFieldRoot({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-1.5">{children}</div>;
}

export function PlaceCaption({ children }: { children: string }) {
  return (
    <span className="text-2xs font-medium tracking-wider text-muted-foreground uppercase sm:text-xs">
      {children}
    </span>
  );
}

export function PlaceChip({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center gap-2 rounded-lg bg-secondary py-1 pr-1 pl-3">
      <MapPin aria-hidden="true" className="size-4 shrink-0 text-primary" />
      {children}
    </div>
  );
}

export function PlaceName({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="min-w-0 flex-1 truncate rounded-sm text-left text-sm font-medium hover:underline hover:underline-offset-4"
    >
      {children}
    </button>
  );
}

export function ClearPlace({
  ref,
  label,
  onClick,
}: {
  ref?: Ref<HTMLButtonElement>;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button ref={ref} variant="ghost" size="icon-sm" aria-label={label} onClick={onClick}>
      <X aria-hidden="true" />
    </Button>
  );
}
