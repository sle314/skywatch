import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";

export function SignInForm({
  action,
  children,
}: {
  action: () => Promise<void>;
  children: ReactNode;
}) {
  return <form action={action}>{children}</form>;
}

export function SignInArea({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>;
}

export function SignInButton({ children }: { children: string }) {
  return (
    <Button type="submit" variant="outline" size="sm">
      {children}
    </Button>
  );
}

export function AccountBar({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 items-center gap-2">{children}</div>;
}

/** Decorative: the name is beside it. */
export function Avatar({ src }: { src: string }) {
  return (
    // biome-ignore lint/performance/noImgElement: Google's avatar, shown small; next/image would need a remote pattern and fetch it through this site
    <img
      src={src}
      alt=""
      width={28}
      height={28}
      referrerPolicy="no-referrer"
      className="size-7 shrink-0 rounded-full"
    />
  );
}

export function AccountName({ children }: { children: string }) {
  return <span className="max-w-40 truncate text-sm">{children}</span>;
}
