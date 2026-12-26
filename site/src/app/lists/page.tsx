import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { GridFallback, PageFrame } from "@/layout/page-frame.style";
import { pageMetadata } from "@/layout/page-metadata";
import { ListsWorkspace } from "@/lists/lists-workspace";

export const generateMetadata = pageMetadata("lists");

export default async function SavedListsPage() {
  const t = await getTranslations("lists");
  return (
    <PageFrame>
      <Suspense fallback={<GridFallback label={t("loading")} />}>
        <ListsWorkspace />
      </Suspense>
    </PageFrame>
  );
}
