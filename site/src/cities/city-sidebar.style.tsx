import { Menu } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { SheetContent, SheetTrigger } from "@/shared/ui/sheet";

export function DesktopSidebar({ children }: { children: ReactNode }) {
  return (
    <aside className="hidden h-full w-72 shrink-0 flex-col border-r md:flex">{children}</aside>
  );
}

export function MobileTrigger({ label }: { label: string }) {
  return (
    <SheetTrigger
      aria-label={label}
      render={<Button variant="outline" size="icon" className="shrink-0 md:hidden" />}
    >
      <Menu aria-hidden="true" />
    </SheetTrigger>
  );
}

export function MobileSheet({ children }: { children: ReactNode }) {
  return (
    <SheetContent side="left" showCloseButton={false} className="w-72 gap-0 p-0">
      {children}
    </SheetContent>
  );
}
