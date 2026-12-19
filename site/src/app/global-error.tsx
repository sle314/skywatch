"use client";

import { locale } from "@/i18n";
import {
  GlobalErrorBody,
  GlobalErrorMain,
  GlobalErrorTitle,
  GlobalRetryButton,
  ProblemText,
} from "@/layout/root.style";
import { themeScript } from "@/layout/theme";
import { useGlobalError } from "@/layout/use-global-error";
import text from "../../messages/en/error.json";
import "./globals.css";

// Shown when the root layout itself fails, so without its translation provider: the text is
// read from its own messages file. This page loads on every page, so it must not import the
// other namespaces.

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useGlobalError(error);
  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a constant script, no user input */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <GlobalErrorBody>
        <title>{text.title}</title>
        <GlobalErrorMain>
          <GlobalErrorTitle>{text.title}</GlobalErrorTitle>
          <ProblemText>{text.body}</ProblemText>
          <GlobalRetryButton onClick={retry}>{text.retry}</GlobalRetryButton>
        </GlobalErrorMain>
      </GlobalErrorBody>
    </html>
  );
}
