import { Trash2, Upload } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";

export function NotesStack({ children }: { children: ReactNode }) {
  return <div className="space-y-2">{children}</div>;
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

export function HeldNote({ children }: { children: ReactNode }) {
  return <div className="flex items-start justify-between gap-2">{children}</div>;
}

export function RemoveHeldButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button size="sm" variant="ghost" disabled={disabled} aria-label={label} onClick={onClick}>
      <Trash2 aria-hidden="true" />
    </Button>
  );
}

export function MoveBanner({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/50 p-3">
      {children}
    </div>
  );
}

export function MoveText({ children }: { children: string }) {
  return <p className="text-sm">{children}</p>;
}

export function MoveButton({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button size="sm" disabled={disabled} onClick={onClick}>
      <Upload aria-hidden="true" />
      {children}
    </Button>
  );
}

export function MoveRefusals({ children }: { children: ReactNode }) {
  return (
    <ul role="alert" className="space-y-1 text-sm text-destructive">
      {children}
    </ul>
  );
}

export function MoveRefusal({ children }: { children: string }) {
  return <li className="break-words">{children}</li>;
}
