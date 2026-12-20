"use client";

import { useTranslations } from "next-intl";
import { ViewSwitcher } from "@/layout/view-switcher";
import { ListEditor } from "@/lists/list-editor";
import { ListNotes } from "@/lists/list-notes";
import {
  CardActions,
  CardChanges,
  CardOpens,
  DeleteButton,
  EmptyLists,
  ListCard,
  ListCards,
  ListFirstDay,
  ListName,
  ListSummary,
  ListsBody,
  ListsHeader,
  ListsLayout,
  ListsSubtitle,
  ListsTitle,
  ListsTitleBlock,
  ListUnsaved,
  LoadingLists,
  OpenNote,
} from "@/lists/lists-workspace.style";
import { useListsWorkspace } from "@/lists/use-lists-workspace";
import { Button } from "@/shared/ui/button";

/** Every saved city list, to open in Compare cities or as a route, edit or delete; or one list's
 * editor. */
export function ListsWorkspace() {
  const t = useTranslations();
  const page = useListsWorkspace(t);
  return (
    <ListsLayout>
      <ListsHeader>
        <ListsTitleBlock>
          <ListsTitle>{t("lists.title")}</ListsTitle>
          <ListsSubtitle>{t("lists.subtitle")}</ListsSubtitle>
        </ListsTitleBlock>
        <ViewSwitcher view="lists" />
      </ListsHeader>
      <ListsBody>
        <ListNotes {...page.notes} />
        {page.editing ? (
          <ListEditor key={page.editing} id={page.editing} library={page.library} />
        ) : (
          <>
            <OpenNote>{t("lists.openNote")}</OpenNote>
            {page.loading && <LoadingLists>{t("savedLists.loading")}</LoadingLists>}
            {page.empty && <EmptyLists>{t("lists.empty")}</EmptyLists>}
            {page.failure && <EmptyLists>{page.failure}</EmptyLists>}
            <ListCards label={t("lists.cards")}>
              {page.rows.map((row) => (
                <ListCard key={row.list.id}>
                  <ListName>{row.list.name}</ListName>
                  <ListSummary>{row.summary}</ListSummary>
                  {row.firstDay && <ListFirstDay>{row.firstDay}</ListFirstDay>}
                  {row.unsaved && <ListUnsaved>{row.unsaved}</ListUnsaved>}
                  <CardActions>
                    <CardOpens>
                      <Button
                        size="sm"
                        aria-label={row.openLabel}
                        onClick={() => page.open(row.list)}
                      >
                        {t("lists.openInCompare")}
                      </Button>
                      {row.routeLabel && (
                        <Button
                          size="sm"
                          variant="secondary"
                          aria-label={row.routeLabel}
                          onClick={() => page.openRoute(row.list)}
                        >
                          {t("lists.openAsRoute")}
                        </Button>
                      )}
                    </CardOpens>
                    <CardChanges>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!row.canEdit}
                        aria-label={row.editLabel}
                        onClick={() => page.edit(row.list)}
                      >
                        {row.edit}
                      </Button>
                      <DeleteButton
                        label={row.deleteLabel}
                        disabled={!page.canChange}
                        onClick={() => page.remove(row.list)}
                      />
                    </CardChanges>
                  </CardActions>
                </ListCard>
              ))}
            </ListCards>
          </>
        )}
      </ListsBody>
    </ListsLayout>
  );
}
