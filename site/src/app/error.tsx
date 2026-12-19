"use client";

import { useTranslations } from "next-intl";
import { ProblemPage, ProblemText, ProblemTitle } from "@/layout/root.style";
import { Button } from "@/shared/ui/button";

export default function ErrorPage({ retry }: { retry: () => void }) {
  const t = useTranslations("error");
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
