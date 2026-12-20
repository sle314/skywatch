import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function SiteHeaderBar({ children }: { children: ReactNode }) {
  return <header className="shrink-0 border-b">{children}</header>;
}

export function SiteHeaderRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">{children}</div>;
}

export function SiteNameLink(props: Omit<ComponentProps<typeof Link>, "className">) {
  return (
    <Link
      {...props}
      className="mr-auto shrink-0 font-heading text-lg font-semibold tracking-tight"
    />
  );
}

export function SiteHeaderLink(props: Omit<ComponentProps<typeof Link>, "className">) {
  return (
    <Link
      {...props}
      className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
    />
  );
}
