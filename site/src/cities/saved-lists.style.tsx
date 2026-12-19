import { FolderOpen, Save, Trash2, XIcon } from "lucide-react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { DialogClose, DialogContent, DialogTrigger } from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/utils";

export function ListsTrigger({ children }: { children: string }) {
  return (
    <DialogTrigger render={<Button variant="outline" size="sm" className="mt-2 w-full" />}>
      <FolderOpen aria-hidden="true" />
      {children}
    </DialogTrigger>
  );
}

export function ListsDialog({ children }: { children: ReactNode }) {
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

export function SaveForm({
  onSubmit,
  children,
}: {
  onSubmit: (event: FormEvent) => void;
  children: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-3 border-b pb-4">
      {children}
    </form>
  );
}

export function NameLabel({ children }: { children: string }) {
  return (
    <label htmlFor="city-list-name" className="text-sm font-medium">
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
      id="city-list-name"
      value={value}
      onChange={onChange}
      maxLength={maxLength}
      placeholder={placeholder}
    />
  );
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

export function EmptyLists({ children }: { children: string }) {
  return <p className="py-4 text-center text-sm text-muted-foreground">{children}</p>;
}

export function ListStack({ children }: { children: ReactNode }) {
  return <ul className="space-y-3">{children}</ul>;
}

export function ListCard({ children }: { children: ReactNode }) {
  return <li className="rounded-lg border p-3">{children}</li>;
}

export function ListName({ children }: { children: string }) {
  return <h3 className="text-sm font-semibold break-words">{children}</h3>;
}

export function ListSummary({ children }: { children: string }) {
  return <p className="mt-1 text-xs break-words text-muted-foreground">{children}</p>;
}

export function ListActions({ children }: { children: ReactNode }) {
  return <div className="mt-3 flex flex-wrap gap-2">{children}</div>;
}

export function DeleteIcon() {
  return <Trash2 aria-hidden="true" />;
}
