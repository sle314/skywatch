"use client";

import { useTranslations } from "next-intl";
import type { CityListDraft } from "@/cities/city-lists";
import { MAX_LIST_NAME } from "@/cities/list-validation";
import { DialogCloseButton } from "@/shared/dialog-close-button";
import { Note, StatusMessage } from "@/shared/notes";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import {
  HeldNote,
  LostNote,
  NameInput,
  NameLabel,
  OpenInCompareButton,
  SaveButton,
  SaveListDialog,
  SaveListForm,
  SaveListTrigger,
  SourceBlock,
  SourceName,
  UnchangedNote,
  UpdateButton,
  UpdateWaitsNote,
} from "@/trip/save-list/save-route-list.style";
import { useSaveRouteList } from "@/trip/save-list/use-save-route-list";

/** Saves the route: its named stops as a list with its settings, in the account when signed in and in this
 * browser otherwise, each on the day it is reached, and offers to open it in Compare cities.
 * `draft` is null while the stops are found again, its button then kept in place, doing nothing. */
export function SaveRouteList({ draft }: { draft: CityListDraft | null }) {
  const t = useTranslations();
  const save = useSaveRouteList(draft, t);
  const { notes, source } = save;
  return (
    <Dialog open={save.open} onOpenChange={save.openChange}>
      <SaveListTrigger disabled={!save.ready}>{t("trip.saveList")}</SaveListTrigger>
      <SaveListDialog>
        <DialogHeader>
          <DialogTitle>{t("trip.saveListTitle")}</DialogTitle>
          <DialogDescription>{t("trip.saveListDescription")}</DialogDescription>
        </DialogHeader>
        <DialogCloseButton label={t("savedLists.close")} />
        {notes.kept.failed ? (
          <StatusMessage failed>{notes.kept.text}</StatusMessage>
        ) : (
          <Note>{notes.kept.text}</Note>
        )}
        {notes.expired && <StatusMessage failed>{t("savedLists.signedOut")}</StatusMessage>}
        {notes.held && <HeldNote>{notes.held}</HeldNote>}
        {save.countsDays && <Note>{t("trip.saveListDays")}</Note>}
        {save.keepsSettings && <Note>{t("trip.saveListSettings")}</Note>}
        {save.settingsTooLong && <Note>{t("trip.saveListSettingsTooLong")}</Note>}
        {source && (
          <SourceBlock>
            {source.openedFrom && <SourceName>{source.openedFrom}</SourceName>}
            {source.changedSince && <StatusMessage failed>{source.changedSince}</StatusMessage>}
            {save.lostNote && <LostNote>{save.lostNote}</LostNote>}
            <UpdateButton
              disabled={!save.canUpdate}
              offBecause={save.updateOff}
              onClick={save.update}
            >
              {source.updateLabel}
            </UpdateButton>
            {source.unchanged && <UnchangedNote>{source.unchanged}</UnchangedNote>}
            {save.updateWaits && <UpdateWaitsNote>{save.updateWaits}</UpdateWaitsNote>}
          </SourceBlock>
        )}
        <SaveListForm onSubmit={save.save}>
          <NameLabel>{save.nameLabel}</NameLabel>
          <NameInput value={save.name} maxLength={MAX_LIST_NAME} onChange={save.changeName} />
          <SaveButton outline={source !== null} disabled={!save.canSave}>
            {t("trip.saveRoute")}
          </SaveButton>
        </SaveListForm>
        {notes.status && (
          <StatusMessage failed={notes.status.failed}>{notes.status.text}</StatusMessage>
        )}
        {save.saved && (
          <OpenInCompareButton onClick={save.openInCompare}>
            {t("trip.openInCompare")}
          </OpenInCompareButton>
        )}
      </SaveListDialog>
    </Dialog>
  );
}
