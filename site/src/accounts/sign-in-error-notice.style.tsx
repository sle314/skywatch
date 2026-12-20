import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";

export function SignInNotice({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex items-center gap-1 rounded-lg border border-destructive/30 bg-destructive/5 py-0.5 pl-2.5"
    >
      {children}
    </div>
  );
}

export function NoticeText({ children }: { children: string }) {
  return <span className="text-sm">{children}</span>;
}

export function DismissNoticeButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="ghost" size="icon-xs" aria-label={label} onClick={onClick}>
      <X aria-hidden="true" />
    </Button>
  );
}
