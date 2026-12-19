import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HomeLink, ProblemPage, ProblemText, ProblemTitle } from "@/layout/root.style";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return { title: t("title") };
}

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <ProblemPage>
      <ProblemTitle>{t("title")}</ProblemTitle>
      <ProblemText>{t("body")}</ProblemText>
      <HomeLink>{t("home")}</HomeLink>
    </ProblemPage>
  );
}
