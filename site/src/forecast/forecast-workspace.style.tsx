import type { ReactNode } from "react";

export function Workspace({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 overflow-hidden">{children}</div>;
}

export function WorkspaceColumn({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</div>;
}
