import { List, LoaderCircle, RefreshCw, Save, XIcon } from "lucide-react";
import Link from "next/link";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { DialogClose, DialogContent, DialogTrigger } from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/utils";

export function SaveTrigger({ disabled, children }: { disabled: boolean; children: string }) {
  return (
    <DialogTrigger
      disabled={disabled}
      render={<Button variant="outline" size="sm" className="mt-2 w-full" />}
    >
      <Save aria-hidden="true" />
      {children}
    </DialogTrigger>
  );
}

export function SaveDialog({ children }: { children: ReactNode }) {
  return (
    <DialogContent showCloseButton={false} className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
      {children}
    </DialogContent>
  );
}

export function CloseButton({ label }: { label: string }) {
  return (
    <DialogClose
      aria-label={label}
      render={<Button variant="ghost" size="icon-sm" className="absolute top-2 right-2" />}
    >
      <XIcon aria-hidden="true" />
    </DialogClose>
  );
}

export function Note({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export function StatusMessage({ failed, children }: { failed: boolean; children: string }) {
  return (
    <p
      role={failed ? "alert" : "status"}
      className={cn("text-sm", failed ? "text-destructive" : "text-muted-foreground")}
    >
      {children}
    </p>
  );
}

export function Loading({ children }: { children: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      {children}
    </p>
  );
}

export function SourceBlock({ children }: { children: ReactNode }) {
  return <div className="space-y-2 rounded-lg border p-3">{children}</div>;
}

export function SourceName({ children }: { children: string }) {
  return <p className="text-sm font-medium break-words">{children}</p>;
}

export function UpdateButton({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button className="w-full" disabled={disabled} onClick={onClick}>
      <RefreshCw aria-hidden="true" />
      {children}
    </Button>
  );
}

export function SaveForm({
  onSubmit,
  children,
}: {
  onSubmit: (event: FormEvent) => void;
  children: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {children}
    </form>
  );
}

export function NameLabel({ children }: { children: string }) {
  return (
    <label htmlFor="save-cities-name" className="text-sm font-medium">
      {children}
    </label>
  );
}

export function NameInput({
  value,
  maxLength,
  placeholder,
  onChange,
}: {
  value: string;
  maxLength: number;
  placeholder: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <Input
      id="save-cities-name"
      value={value}
      onChange={onChange}
      maxLength={maxLength}
      placeholder={placeholder}
    />
  );
}

export function SaveNewButton({
  outline,
  disabled,
  children,
}: {
  outline: boolean;
  disabled: boolean;
  children: string;
}) {
  return (
    <Button
      type="submit"
      variant={outline ? "outline" : "default"}
      className="w-full"
      disabled={disabled}
    >
      <Save aria-hidden="true" />
      {children}
    </Button>
  );
}

export function AllListsLink({ onClick, children }: { onClick: () => void; children: string }) {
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
