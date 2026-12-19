"use client";

import { useTranslations } from "next-intl";
import { ProblemPage, ProblemText, ProblemTitle } from "@/layout/root.style";
import { useErrorPage } from "@/layout/use-error-page";
import { Button } from "@/shared/ui/button";

export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations("error");
  useErrorPage(error);
  return (
    <ProblemPage>
      <ProblemTitle>{t("title")}</ProblemTitle>
      <ProblemText>{t("body")}</ProblemText>
      <Button variant="outline" onClick={retry}>
        {t("retry")}
      </Button>
    </ProblemPage>
  );
}
