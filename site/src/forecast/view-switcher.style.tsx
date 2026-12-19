import { Globe, MapPin, Route } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { SiteView } from "@/forecast/forecast-workspace.helpers";
import { cn } from "@/shared/utils";

export function ViewNav({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav
      aria-label={label}
      className="grid grid-cols-3 gap-2 rounded-xl border bg-secondary/50 p-1.5 sm:w-fit"
    >
      {children}
    </nav>
  );
}

const VIEW_ICONS = { compare: Globe, city: MapPin, route: Route } satisfies Record<
  SiteView,
  unknown
>;

export function ViewLink({
  href,
  view,
  current,
  children,
}: {
  href: string;
  view: SiteView;
  current: boolean;
  children: string;
}) {
  const Icon = VIEW_ICONS[view];
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex h-11 items-center justify-center gap-2 rounded-lg px-2 text-xs font-medium whitespace-nowrap transition-colors sm:px-5 sm:text-sm",
        current
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-secondary hover:text-foreground",
      )}
    >
      <Icon aria-hidden="true" className="hidden size-4 shrink-0 sm:block" />
      {children}
    </Link>
  );
}
