import type { ReactNode } from "react";

export function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>;
}

export function WorkspaceHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b bg-card px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
      {children}
    </div>
  );
}

export function WorkspaceTitleBlock({ children }: { children: ReactNode }) {
  return <div className="min-w-0">{children}</div>;
}

export function WorkspaceTitle({ children }: { children: string }) {
  return <h1 className="truncate text-base font-semibold tracking-tight sm:text-xl">{children}</h1>;
}

export function WorkspaceSubtitle({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}
