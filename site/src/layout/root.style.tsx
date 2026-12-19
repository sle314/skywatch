import Link from "next/link";
import type { ReactNode } from "react";
import { locale } from "@/i18n";

interface Font {
  variable: string;
}

export function RootHtml({
  sans,
  mono,
  children,
}: {
  sans: Font;
  mono: Font;
  children: ReactNode;
}) {
  return (
    <html
      lang={locale}
      className={`${sans.variable} ${mono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      {children}
    </html>
  );
}

export function RootBody({ children }: { children: ReactNode }) {
  return <body className="flex h-dvh flex-col bg-background text-foreground">{children}</body>;
}

export function RootMain({ children }: { children: ReactNode }) {
  return <main className="flex min-h-0 w-full flex-1 flex-col">{children}</main>;
}

export function ProblemPage({ children }: { children: ReactNode }) {
  return (
    <section className="mx-auto w-full max-w-6xl space-y-3 overflow-y-auto px-4 py-16 text-center">
      {children}
    </section>
  );
}

export function ProblemTitle({ children }: { children: string }) {
  return <h1 className="font-heading text-2xl font-semibold">{children}</h1>;
}

export function ProblemText({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function HomeLink({ children }: { children: string }) {
  return (
    <Link href="/" className="underline underline-offset-4">
      {children}
    </Link>
  );
}

export function GlobalErrorBody({ children }: { children: ReactNode }) {
  return <body className="bg-background text-foreground">{children}</body>;
}

export function GlobalErrorMain({ children }: { children: ReactNode }) {
  return <main className="space-y-3 px-4 py-16 text-center">{children}</main>;
}

export function GlobalErrorTitle({ children }: { children: string }) {
  return <h1 className="text-2xl font-semibold">{children}</h1>;
}

export function GlobalRetryButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: string;
}) {
  return (
    <button type="button" className="underline" onClick={onClick}>
      {children}
    </button>
  );
}
