import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import { ArrowDownUp, GripVertical, MapPin, X } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";

export function PanelRoot({ children }: { children: ReactNode }) {
  return <div className="flex h-full min-h-0 flex-col bg-card">{children}</div>;
}

export function PanelTop({ children }: { children: ReactNode }) {
  return <div className="border-b p-4">{children}</div>;
}

export function PanelTitle({ children }: { children: string }) {
  return (
    <h2 className="mb-3 text-xs font-medium tracking-wider text-muted-foreground uppercase">
      {children}
    </h2>
  );
}

export function ReverseButton({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="mt-3 w-full"
      disabled={disabled}
      onClick={onClick}
    >
      <ArrowDownUp aria-hidden="true" />
      {children}
    </Button>
  );
}

export function PanelList({ children }: { children: ReactNode }) {
  return <ul className="min-h-0 flex-1 overflow-y-auto">{children}</ul>;
}

export function PanelEmpty({ children }: { children: string }) {
  return <p className="p-4 text-center text-xs text-muted-foreground">{children}</p>;
}

export function PanelFooter({ children }: { children: string }) {
  return (
    <p className="border-t p-3 text-center font-mono text-xs text-muted-foreground">{children}</p>
  );
}

export function CityRowItem({
  ref,
  transform,
  transition,
  selected,
  dragging,
  children,
}: {
  ref: Ref<HTMLLIElement>;
  transform?: string;
  transition?: string;
  selected: boolean;
  dragging: boolean;
  children: ReactNode;
}) {
  return (
    <li
      ref={ref}
      style={{ transform, transition }}
      className={cn(
        "group relative flex items-start gap-1 border-b px-2 py-3 transition-colors",
        selected ? "bg-secondary" : "hover:bg-secondary/50",
        dragging && "z-10 rounded-lg bg-secondary opacity-80 shadow-md",
      )}
    >
      {children}
    </li>
  );
}

export function DragHandle({
  ref,
  label,
  attributes,
  listeners,
}: {
  ref: Ref<HTMLButtonElement>;
  label: string;
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners;
}) {
  return (
    <button
      ref={ref}
      type="button"
      {...attributes}
      {...listeners}
      aria-label={label}
      className="mt-0.5 shrink-0 cursor-grab touch-none rounded p-1 text-muted-foreground/60 hover:text-muted-foreground active:cursor-grabbing"
    >
      <GripVertical aria-hidden="true" className="size-4" />
    </button>
  );
}

export function SelectCityButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={selected ? "true" : undefined}
      className="flex min-w-0 flex-1 items-start gap-2 rounded text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <MapPin aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

export function CityName({ children }: { children: string }) {
  return <span className="block truncate text-sm font-semibold tracking-tight">{children}</span>;
}

export function CityCoordinates({ children }: { children: string }) {
  return <span className="block font-mono text-xs text-muted-foreground">{children}</span>;
}

export function CityCountry({ children }: { children: string }) {
  return <span className="block text-xs text-muted-foreground">{children}</span>;
}

/** Shown on hover and focus with a mouse; always on touch screens, which have no hover. */
export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="mt-0.5 rounded p-1 transition-opacity hover:bg-destructive/10 focus-visible:opacity-100 group-hover:opacity-100 pointer-fine:opacity-0"
    >
      <X aria-hidden="true" className="size-3 text-muted-foreground" />
    </button>
  );
}
