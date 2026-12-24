"use client";

import { useTranslations } from "next-intl";
import type { CityListDraft } from "@/cities/city-lists";
import { MAX_LIST_NAME } from "@/cities/list-validation";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import {
  CloseButton,
  NameInput,
  NameLabel,
  Note,
  OpenInCompareButton,
  SaveButton,
  SaveListDialog,
  SaveListForm,
  SaveListTrigger,
  StatusMessage,
} from "@/trip/save-route-list.style";
import { useSaveRouteList } from "@/trip/use-save-route-list";

/** Saves the route's named stops as a city list, in the account when signed in and in this
 * browser otherwise, each on the day it is reached, and offers to open it in Compare cities.
 * `draft` is null while the stops are found again, its button then kept in place, doing nothing. */
export function SaveRouteList({ draft }: { draft: CityListDraft | null }) {
  const t = useTranslations();
  const save = useSaveRouteList(draft, t);
  return (
    <Dialog open={save.open} onOpenChange={save.openChange}>
      <SaveListTrigger disabled={!save.ready}>{t("trip.saveList")}</SaveListTrigger>
      <SaveListDialog>
        <DialogHeader>
          <DialogTitle>{t("trip.saveListTitle")}</DialogTitle>
          <DialogDescription>{t("trip.saveListDescription")}</DialogDescription>
        </DialogHeader>
        <CloseButton label={t("savedLists.close")} />
        {save.kept.failed ? (
          <StatusMessage failed>{save.kept.text}</StatusMessage>
        ) : (
          <Note>{save.kept.text}</Note>
        )}
        {save.expired && <StatusMessage failed>{t("savedLists.signedOut")}</StatusMessage>}
        {save.countsDays && <Note>{t("trip.saveListDays")}</Note>}
        {save.keepsSettings && <Note>{t("trip.saveListSettings")}</Note>}
        {save.settingsTooLong && <Note>{t("trip.saveListSettingsTooLong")}</Note>}
        <SaveListForm onSubmit={save.save}>
          <NameLabel>{t("savedLists.name")}</NameLabel>
          <NameInput value={save.name} maxLength={MAX_LIST_NAME} onChange={save.changeName} />
          <SaveButton disabled={!save.canSave}>{t("savedLists.save")}</SaveButton>
        </SaveListForm>
        {save.status && (
          <StatusMessage failed={save.status.failed}>{save.status.text}</StatusMessage>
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
