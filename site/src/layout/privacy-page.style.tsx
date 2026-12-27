import type { ReactNode } from "react";

export function PrivacyArticle({ children }: { children: ReactNode }) {
  return (
    <article className="relative mx-auto w-full max-w-2xl space-y-6 overflow-y-auto px-4 py-10 text-sm leading-relaxed">
      {children}
    </article>
  );
}

export function PrivacyTitle({ children }: { children: string }) {
  return <h1 className="font-heading text-2xl font-semibold">{children}</h1>;
}

export function PrivacyUpdated({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function PrivacySection({ children }: { children: ReactNode }) {
  return <section className="space-y-2">{children}</section>;
}

export function PrivacyHeading({ children }: { children: string }) {
  return <h2 className="font-heading text-base font-semibold">{children}</h2>;
}

export function PrivacyText({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function PrivacyLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-foreground underline underline-offset-4"
    >
      {children}
    </a>
  );
}
