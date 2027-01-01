import { cn } from "@/shared/utils";

export function NoteText({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export function RefusedText({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="text-xs text-muted-foreground">
      {children}
    </p>
  );
}

export function StatusText({ failed, children }: { failed: boolean; children: string }) {
  return (
    <p
      role={failed ? "alert" : "status"}
      className={cn("text-sm", failed ? "text-destructive" : "text-muted-foreground")}
    >
      {children}
    </p>
  );
}
