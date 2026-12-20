import { ListPlus, Save, XIcon } from "lucide-react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { DialogClose, DialogContent, DialogTrigger } from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/utils";

/** `disabled` as `aria-disabled`, so a press while the stops reload keeps focus. */
export function SaveListTrigger({ disabled, children }: { disabled: boolean; children: string }) {
  return (
    <DialogTrigger
      aria-disabled={disabled}
      render={<Button variant="outline" size="sm" className="aria-disabled:opacity-50" />}
    >
      <ListPlus aria-hidden="true" />
      {children}
    </DialogTrigger>
  );
}

export function SaveListDialog({ children }: { children: ReactNode }) {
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

export function SaveListForm({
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
    <label htmlFor="route-list-name" className="text-sm font-medium">
      {children}
    </label>
  );
}

export function NameInput({
  value,
  maxLength,
  onChange,
}: {
  value: string;
  maxLength: number;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return <Input id="route-list-name" value={value} onChange={onChange} maxLength={maxLength} />;
}

export function SaveButton({ disabled, children }: { disabled: boolean; children: string }) {
  return (
    <Button type="submit" className="w-full" disabled={disabled}>
      <Save aria-hidden="true" />
      {children}
    </Button>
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

export function OpenInCompareButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: string;
}) {
  return (
    <Button variant="outline" className="w-full" onClick={onClick}>
      {children}
    </Button>
  );
}
