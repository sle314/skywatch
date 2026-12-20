import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ListsFallback, ListsPage } from "@/lists/lists-page.style";
import { ListsWorkspace } from "@/lists/lists-workspace";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("lists") };
}

export default async function SavedListsPage() {
  const t = await getTranslations("lists");
  return (
    <ListsPage>
      <Suspense fallback={<ListsFallback label={t("loading")} />}>
        <ListsWorkspace />
      </Suspense>
    </ListsPage>
  );
}
