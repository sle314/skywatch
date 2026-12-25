"use client";

import { useTranslations } from "next-intl";
import { MAX_LIST_NAME } from "@/cities/list-validation";
import {
  AllListsLink,
  Loading,
  NameInput,
  NameLabel,
  SaveDialog,
  SaveForm,
  SaveNewButton,
  SaveTrigger,
  SourceBlock,
  SourceName,
  UpdateButton,
} from "@/cities/save-cities.style";
import { type SaveCitiesProps, useSaveCities } from "@/cities/use-save-cities";
import { DialogCloseButton } from "@/shared/dialog-close-button";
import { Note, StatusMessage } from "@/shared/notes";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";

/** Saves the cities: updates the list they came from, or saves them as a new list. */
export function SaveCities(props: SaveCitiesProps) {
  const t = useTranslations();
  const save = useSaveCities(props, t);
  const { notes, source } = save;
  return (
    <Dialog open={save.open} onOpenChange={save.openChange}>
      <SaveTrigger disabled={!save.hasCities}>{t("savedLists.saveButton")}</SaveTrigger>
      <SaveDialog>
        <DialogHeader>
          <DialogTitle>{t("savedLists.title")}</DialogTitle>
          <DialogDescription>{t("savedLists.description")}</DialogDescription>
        </DialogHeader>
        <DialogCloseButton label={t("savedLists.close")} />
        {notes.kept.failed ? (
          <StatusMessage failed>{notes.kept.text}</StatusMessage>
        ) : (
          <Note>{notes.kept.text}</Note>
        )}
        {notes.expired && <StatusMessage failed>{t("savedLists.signedOut")}</StatusMessage>}
        {notes.held && <StatusMessage failed>{notes.held}</StatusMessage>}
        {notes.failure && <StatusMessage failed>{notes.failure}</StatusMessage>}
        {save.loading && <Loading>{t("savedLists.loading")}</Loading>}
        {source && (
          <SourceBlock>
            <SourceName>{source.openedFrom}</SourceName>
            {source.changedSince && <StatusMessage failed>{source.changedSince}</StatusMessage>}
            <UpdateButton disabled={!save.canUpdate} onClick={save.update}>
              {source.updateLabel}
            </UpdateButton>
            {source.unchanged && <Note>{source.unchanged}</Note>}
          </SourceBlock>
        )}
        {save.cantReach && <StatusMessage failed>{save.cantReach}</StatusMessage>}
        <SaveForm onSubmit={save.save}>
          <NameLabel>{save.nameLabel}</NameLabel>
          <NameInput
            value={save.name}
            maxLength={MAX_LIST_NAME}
            placeholder={t("savedLists.namePlaceholder")}
            onChange={save.changeName}
          />
          <SaveNewButton outline={save.updates} disabled={!save.canSave}>
            {t("savedLists.save")}
          </SaveNewButton>
        </SaveForm>
        {notes.status && (
          <StatusMessage failed={notes.status.failed}>{notes.status.text}</StatusMessage>
        )}
        {save.moveHint && <Note>{save.moveHint}</Note>}
        <AllListsLink onClick={() => save.openChange(false)}>{t("savedLists.seeAll")}</AllListsLink>
      </SaveDialog>
    </Dialog>
  );
}
