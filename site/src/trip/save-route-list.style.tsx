import { ListPlus, RefreshCw, Save, XIcon } from "lucide-react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { DialogClose, DialogContent, DialogTrigger } from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/utils";
import type { UpdateOff } from "@/trip/save-route-list.helpers";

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

/** Outlined beside an Update, which is then the main action. */
export function SaveButton({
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

export function SourceBlock({ children }: { children: ReactNode }) {
  return <div className="space-y-2 rounded-lg border p-3">{children}</div>;
}

export function SourceName({ children }: { children: string }) {
  return <p className="text-sm font-medium break-words">{children}</p>;
}

const OFF_NOTES: Record<UpdateOff, string> = {
  lost: "route-list-lost",
  unchanged: "route-list-unchanged",
  held: "route-list-held",
  busy: "route-list-busy",
};

/** `disabled` as `aria-disabled`, so focus stays on it while an update is saved, with no hover or
 * press look then; described by the note on each reason it is off (`offBecause`). Its label
 * wraps, as a long list name would overflow a phone. */
export function UpdateButton({
  disabled,
  offBecause,
  onClick,
  children,
}: {
  disabled: boolean;
  offBecause: readonly UpdateOff[];
  onClick: () => void;
  children: string;
}) {
  const notes = offBecause.map((reason) => OFF_NOTES[reason]).join(" ");
  return (
    <Button
      className="h-auto min-h-8 w-full py-1.5 whitespace-normal aria-disabled:pointer-events-none aria-disabled:opacity-50"
      aria-disabled={disabled}
      aria-describedby={notes || undefined}
      onClick={onClick}
    >
      <RefreshCw aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </Button>
  );
}

export function UnchangedNote({ children }: { children: string }) {
  return (
    <p id={OFF_NOTES.unchanged} className="text-xs text-muted-foreground">
      {children}
    </p>
  );
}

export function LostNote({ children }: { children: string }) {
  return (
    <p id={OFF_NOTES.lost} role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );
}

export function HeldNote({ children }: { children: string }) {
  return (
    <p id={OFF_NOTES.held} role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );
}

/** Heard only, as the wait is short and its look is the button's. */
export function UpdateWaitsNote({ children }: { children: string }) {
  return (
    <p id={OFF_NOTES.busy} className="sr-only">
      {children}
    </p>
  );
}
