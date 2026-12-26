"use client";

import { useTranslations } from "next-intl";
import { CitySearch } from "@/cities/city-search";
import { DialogCloseButton } from "@/shared/dialog-close-button";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import {
  SleepActions,
  SleepButton,
  SleepElsewhereDialog,
  SleepElsewhereTrigger,
  SleepQuestion,
  SleepStatus,
} from "@/trip/nights/sleep-elsewhere.style";
import { type SleepElsewhereActions, useSleepElsewhere } from "@/trip/nights/use-sleep-elsewhere";

/** A stop's button to spend the night in a town off the route instead, the route then passing it
 * once confirmed, as a search costs credits. */
export function SleepElsewhere({
  index,
  label,
  actions,
}: {
  index: number;
  label: string;
  actions: SleepElsewhereActions;
}) {
  const t = useTranslations();
  const sleep = useSleepElsewhere(index, actions, t);
  return (
    <Dialog open={sleep.open} onOpenChange={sleep.openChange}>
      <SleepElsewhereTrigger label={label} />
      <SleepElsewhereDialog initialFocus={sleep.searchRef} finalFocus={sleep.finalFocus}>
        <DialogHeader>
          <DialogTitle>{t("trip.sleepElsewhereTitle")}</DialogTitle>
          <DialogDescription>{t("trip.sleepElsewhereIntro")}</DialogDescription>
        </DialogHeader>
        <DialogCloseButton label={t("savedLists.close")} />
        {sleep.question === null ? (
          <CitySearch
            onPick={sleep.pick}
            label={t("trip.sleepElsewhereSearch")}
            inputRef={sleep.searchRef}
            choose
          />
        ) : (
          <>
            <SleepQuestion>{sleep.question}</SleepQuestion>
            <SleepActions>
              <SleepButton ref={sleep.backRef} onClick={sleep.back}>
                {t("trip.sleepElsewhereBack")}
              </SleepButton>
              {sleep.canChoose && (
                <SleepButton ref={sleep.answerRef} primary onClick={sleep.choose}>
                  {t("trip.sleepElsewhereChoose")}
                </SleepButton>
              )}
              {sleep.canFind && (
                <SleepButton ref={sleep.answerRef} primary onClick={sleep.find}>
                  {t("trip.sleepElsewhereFind")}
                </SleepButton>
              )}
            </SleepActions>
          </>
        )}
        <SleepStatus>{sleep.status}</SleepStatus>
      </SleepElsewhereDialog>
    </Dialog>
  );
}
