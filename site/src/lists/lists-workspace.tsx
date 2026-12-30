"use client";

import { useTranslations } from "next-intl";
import { WorkspacePage } from "@/layout/workspace-page";
import { ListEditor } from "@/lists/list-editor";
import { ListNotes } from "@/lists/list-notes";
import {
  CardActions,
  CardChanges,
  DeleteButton,
  EditButton,
  EmptyLists,
  ListCard,
  ListCards,
  ListFirstDay,
  ListHead,
  ListName,
  ListSection,
  ListSummary,
  ListsBody,
  ListUnsaved,
  LoadingLists,
  OpenButton,
  OpenNote,
} from "@/lists/lists-workspace.style";
import { useListsWorkspace } from "@/lists/use-lists-workspace";

/** Every saved route and city list, under a heading each, to open as a route or in Compare
 * cities, edit or delete; or one list's editor. */
export function ListsWorkspace() {
  const t = useTranslations();
  const page = useListsWorkspace(t);
  return (
    <WorkspacePage view="lists" title={t("lists.title")} subtitle={t("lists.subtitle")}>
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
            {page.sections.map((section) => (
              <ListSection key={section.key} title={section.title}>
                <ListCards label={section.title}>
                  {section.rows.map((row) => (
                    <ListCard key={row.list.id}>
                      <ListHead>
                        <ListName>{row.list.name}</ListName>
                        <CardChanges>
                          <EditButton
                            label={row.editLabel}
                            disabled={!row.canEdit}
                            onClick={() => page.edit(row.list)}
                          >
                            {row.edit}
                          </EditButton>
                          <DeleteButton
                            label={row.deleteLabel}
                            disabled={!page.canChange}
                            onClick={() => page.remove(row.list)}
                          />
                        </CardChanges>
                      </ListHead>
                      <ListSummary>{row.summary}</ListSummary>
                      {row.firstDay && <ListFirstDay>{row.firstDay}</ListFirstDay>}
                      {row.unsaved && <ListUnsaved>{row.unsaved}</ListUnsaved>}
                      {row.primaryRoute ? (
                        <CardActions>
                          <OpenButton
                            label={row.primaryRoute}
                            onClick={() => page.openRoute(row.list)}
                          >
                            {t("lists.openRouteButton")}
                          </OpenButton>
                          <OpenButton
                            secondary
                            label={row.openLabel}
                            onClick={() => page.open(row.list)}
                          >
                            {t("lists.openInCompare")}
                          </OpenButton>
                        </CardActions>
                      ) : (
                        <CardActions>
                          <OpenButton label={row.openLabel} onClick={() => page.open(row.list)}>
                            {t("lists.openInCompare")}
                          </OpenButton>
                          {row.secondaryRoute && (
                            <OpenButton
                              secondary
                              label={row.secondaryRoute}
                              onClick={() => page.openRoute(row.list)}
                            >
                              {t("lists.openAsRoute")}
                            </OpenButton>
                          )}
                        </CardActions>
                      )}
                    </ListCard>
                  ))}
                </ListCards>
              </ListSection>
            ))}
          </>
        )}
      </ListsBody>
    </WorkspacePage>
  );
}
