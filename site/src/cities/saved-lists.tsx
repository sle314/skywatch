"use client";

import { useTranslations } from "next-intl";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { MAX_LIST_NAME } from "@/cities/list-validation";
import {
  CloseButton,
  DeleteIcon,
  EmptyLists,
  HeldNote,
  ListActions,
  ListCard,
  ListName,
  ListStack,
  ListSummary,
  ListsDialog,
  ListsTrigger,
  LoadingLists,
  MoveBanner,
  MoveButton,
  MoveRefusal,
  MoveRefusals,
  MoveText,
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

/** Named lists of cities, kept in the account when signed in and in this browser otherwise, to
 * save the current cities as or load. */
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
        {lists.kept.failed ? (
          <StatusMessage failed>{lists.kept.text}</StatusMessage>
        ) : (
          <Note>{lists.kept.text}</Note>
        )}
        {lists.expired && <StatusMessage failed>{t("savedLists.signedOut")}</StatusMessage>}
        {lists.held && <StatusMessage failed>{lists.held}</StatusMessage>}
        {lists.heldMove.notes.map((note) => (
          <StatusMessage key={note} failed={false}>
            {note}
          </StatusMessage>
        ))}
        {lists.heldMove.kept.map((kept) => (
          <HeldNote key={kept.list.id}>
            <StatusMessage failed>{kept.text}</StatusMessage>
            <Button
              size="sm"
              variant="ghost"
              disabled={!lists.canChange}
              aria-label={kept.removeLabel}
              onClick={() => lists.removeHeld(kept.list)}
            >
              <DeleteIcon />
            </Button>
          </HeldNote>
        ))}
        {lists.browserUnreadable && <StatusMessage failed>{lists.browserUnreadable}</StatusMessage>}
        {lists.move && (
          <MoveBanner>
            <MoveText>{lists.move.label}</MoveText>
            <MoveButton disabled={!lists.canChange} onClick={lists.moveToAccount}>
              {t("savedLists.moveToAccount")}
            </MoveButton>
          </MoveBanner>
        )}
        {lists.refusals && (
          <MoveRefusals>
            {lists.refusals.map((refusal) => (
              <MoveRefusal key={refusal.id}>{refusal.text}</MoveRefusal>
            ))}
          </MoveRefusals>
        )}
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
        {lists.loading && <LoadingLists>{t("savedLists.loading")}</LoadingLists>}
        {lists.empty && <EmptyLists>{t("savedLists.empty")}</EmptyLists>}
        {lists.failure && <EmptyLists>{lists.failure}</EmptyLists>}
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
                  disabled={!lists.canUpdate}
                  aria-label={row.updateLabel}
                  onClick={() => lists.update(row.list)}
                >
                  {t("savedLists.update")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!lists.canChange}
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
