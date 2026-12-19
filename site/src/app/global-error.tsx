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
import messages from "../../messages/en.json";
import "./globals.css";

// Shown when the root layout itself fails, so without its translation provider: the text is
// read from the messages file directly.
const text = messages.error;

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
