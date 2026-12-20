"use client";

import { useTranslations } from "next-intl";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { MAX_LIST_NAME } from "@/cities/list-validation";
import {
  CloseButton,
  DeleteIcon,
  EmptyLists,
  ListActions,
  ListCard,
  ListName,
  ListStack,
  ListSummary,
  ListsDialog,
  ListsTrigger,
  NameInput,
  NameLabel,
  Note,
  SaveButton,
  SaveForm,
  StatusMessage,
} from "@/cities/saved-lists.style";
import { useSavedLists } from "@/cities/use-saved-lists";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";

/** Named lists of cities kept in this browser, to save the current cities as or load. */
export function SavedLists({
  cities,
  start,
  onLoad,
}: {
  cities: ListCity[];
  /** The trip's first day, kept with a list saved from it. */
  start: string | undefined;
  onLoad: (list: SavedCityList) => void;
}) {
  const t = useTranslations();
  const lists = useSavedLists(cities, start, onLoad, t);
  return (
    <Dialog open={lists.open} onOpenChange={lists.openChange}>
      <ListsTrigger>{t("savedLists.open")}</ListsTrigger>
      <ListsDialog>
        <DialogHeader>
          <DialogTitle>{t("savedLists.title")}</DialogTitle>
          <DialogDescription>{t("savedLists.description")}</DialogDescription>
        </DialogHeader>
        <CloseButton label={t("savedLists.close")} />
        <SaveForm onSubmit={lists.save}>
          <NameLabel>{t("savedLists.name")}</NameLabel>
          <NameInput
            value={lists.name}
            maxLength={MAX_LIST_NAME}
            placeholder={t("savedLists.namePlaceholder")}
            onChange={lists.changeName}
          />
          <SaveButton disabled={!lists.canSave}>{t("savedLists.save")}</SaveButton>
          {!lists.hasCities && <Note>{t("savedLists.needCities")}</Note>}
        </SaveForm>
        {lists.status && (
          <StatusMessage failed={lists.status.failed}>{lists.status.text}</StatusMessage>
        )}
        <Note>{t("savedLists.loadNote")}</Note>
        {lists.empty && <EmptyLists>{t("savedLists.empty")}</EmptyLists>}
        {lists.unreadable && <EmptyLists>{t("savedLists.unreadable")}</EmptyLists>}
        <ListStack>
          {lists.rows.map((row) => (
            <ListCard key={row.list.id}>
              <ListName>{row.list.name}</ListName>
              <ListSummary>{row.summary}</ListSummary>
              <ListActions>
                <Button size="sm" aria-label={row.loadLabel} onClick={() => lists.load(row.list)}>
                  {t("savedLists.load")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!lists.hasCities}
                  aria-label={row.updateLabel}
                  onClick={() => lists.update(row.list)}
                >
                  {t("savedLists.update")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={row.deleteLabel}
                  onClick={() => lists.remove(row.list)}
                >
                  <DeleteIcon />
                </Button>
              </ListActions>
            </ListCard>
          ))}
        </ListStack>
      </ListsDialog>
    </Dialog>
  );
}
