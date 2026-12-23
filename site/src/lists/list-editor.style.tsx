import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import { ArrowDownUp, ArrowLeft, GripVertical, LoaderCircle, Save, X } from "lucide-react";
import Link from "next/link";
import type { ChangeEvent, FocusEvent, FormEvent, MouseEvent, ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/utils";

export function EditorForm({
  label,
  onSubmit,
  children,
}: {
  label: string;
  onSubmit: (event: FormEvent) => void;
  children: ReactNode;
}) {
  return (
    <form aria-label={label} onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-4">
      {children}
    </form>
  );
}

export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {children}
    </Link>
  );
}

export function EditorTitle({ children }: { children: string }) {
  return <h2 className="text-lg font-semibold break-words">{children}</h2>;
}

export function Field({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-1.5">{children}</div>;
}

export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: string }) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-medium">
      {children}
    </label>
  );
}

export function NameField({
  id,
  value,
  maxLength,
  onChange,
}: {
  id: string;
  value: string;
  maxLength: number;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return <Input id={id} value={value} maxLength={maxLength} onChange={onChange} />;
}

export function DateRow({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-2">{children}</div>;
}

export function DateField({
  id,
  value,
  onChange,
  onFocus,
  onClick,
  ref,
}: {
  id: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onFocus: (event: FocusEvent<HTMLInputElement>) => void;
  onClick: (event: MouseEvent<HTMLInputElement>) => void;
  ref: Ref<HTMLInputElement>;
}) {
  return (
    <div className="w-44">
      <Input
        ref={ref}
        id={id}
        type="date"
        value={value}
        onChange={onChange}
        onFocus={onFocus}
        onClick={onClick}
      />
    </div>
  );
}

export function ClearDateButton({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onClick}>
      <X aria-hidden="true" />
      {children}
    </Button>
  );
}

export function Hint({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export function Warning({ children }: { children: string }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );
}

export function PlacesHeading({ children }: { children: string }) {
  return <h3 className="text-sm font-medium">{children}</h3>;
}

export function PlaceRows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ol aria-label={label} className="divide-y rounded-lg border">
      {children}
    </ol>
  );
}

export function PlaceRow({
  ref,
  transform,
  transition,
  dragging,
  children,
}: {
  ref: Ref<HTMLLIElement>;
  transform?: string;
  transition?: string;
  dragging: boolean;
  children: ReactNode;
}) {
  return (
    <li
      ref={ref}
      style={{ transform, transition }}
      className={cn(
        "flex flex-wrap items-center gap-2 bg-card px-2 py-2 text-sm",
        dragging && "relative z-10 rounded-lg opacity-80 shadow-md",
      )}
    >
      {children}
    </li>
  );
}

export function PlaceHandle({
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
      className="shrink-0 cursor-grab touch-none rounded p-1 text-muted-foreground/60 hover:text-muted-foreground active:cursor-grabbing"
    >
      <GripVertical aria-hidden="true" className="size-4" />
    </button>
  );
}

export function PlaceText({ children }: { children: ReactNode }) {
  return <span className="flex min-w-0 flex-1 items-baseline gap-2">{children}</span>;
}

export function VisitSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={onChange}
        className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      >
        {children}
      </select>
    </label>
  );
}

export function RemovePlaceButton({
  ref,
  label,
  onClick,
}: {
  ref: Ref<HTMLButtonElement>;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      ref={ref}
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      onClick={onClick}
    >
      <X aria-hidden="true" />
    </Button>
  );
}

export function PlaceTools({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

export function ToolButton({
  disabled,
  onClick,
  reverse,
  children,
}: {
  disabled?: boolean;
  onClick: () => void;
  reverse?: boolean;
  children: string;
}) {
  return (
    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onClick}>
      {reverse && <ArrowDownUp aria-hidden="true" />}
      {children}
    </Button>
  );
}

export function AddPlace({ ref, children }: { ref: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <div ref={ref} className="w-full sm:max-w-sm">
      {children}
    </div>
  );
}

export function PlaceName({ children }: { children: string }) {
  return <span className="font-medium">{children}</span>;
}

export function PlaceCountry({ children }: { children: string }) {
  return <span className="text-xs text-muted-foreground">{children}</span>;
}

export function EditorActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

export function SaveChangesButton({ disabled, children }: { disabled: boolean; children: string }) {
  return (
    <Button type="submit" disabled={disabled}>
      <Save aria-hidden="true" />
      {children}
    </Button>
  );
}

export function CancelButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button type="button" variant="outline" onClick={onClick}>
      {children}
    </Button>
  );
}

export function EditorMessage({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 py-6 text-sm text-muted-foreground">{children}</div>;
}

export function LoadingEditor({ children }: { children: string }) {
  return (
    <p role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      {children}
    </p>
  );
}
