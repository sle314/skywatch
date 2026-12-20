import { ArrowLeft, LoaderCircle, Save, X } from "lucide-react";
import Link from "next/link";
import type { ChangeEvent, FormEvent, ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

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
    <form aria-label={label} onSubmit={onSubmit} className="flex flex-col gap-4">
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
  ref,
}: {
  id: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  ref: Ref<HTMLInputElement>;
}) {
  return (
    <div className="w-44">
      <Input ref={ref} id={id} type="date" value={value} onChange={onChange} />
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

export function PlaceRow({ children }: { children: ReactNode }) {
  return <li className="flex items-baseline gap-2 px-3 py-2 text-sm">{children}</li>;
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
