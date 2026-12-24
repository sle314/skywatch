import type { ReactNode, RefCallback } from "react";
import { Button } from "@/shared/ui/button";

export function ClashNotice({
  ref,
  children,
}: {
  ref: RefCallback<HTMLElement>;
  children: ReactNode;
}) {
  return (
    <div
      ref={ref}
      role="alert"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10"
    >
      {children}
    </div>
  );
}

export function ClashText({ children }: { children: ReactNode }) {
  return <div className="min-w-0 flex-1 basis-64 space-y-0.5 text-sm">{children}</div>;
}

export function ClashTitle({ children }: { children: string }) {
  return <p className="font-medium">{children}</p>;
}

export function ClashHint({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function ClashChoices({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

export function KeepButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button size="sm" onClick={onClick}>
      {children}
    </Button>
  );
}

export function UseOtherButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button size="sm" variant="outline" onClick={onClick}>
      {children}
    </Button>
  );
}
