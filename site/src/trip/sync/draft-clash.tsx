import { useTranslations } from "next-intl";
import type { RefCallback } from "react";
import {
  ClashChoices,
  ClashHint,
  ClashNotice,
  ClashText,
  ClashTitle,
  KeepButton,
  UseOtherButton,
} from "@/trip/sync/draft-clash.style";

export interface DraftClashProps {
  /** Whether the account's trip was cleared on the other device, not changed. */
  cleared: boolean;
  keepMine: () => void;
  useOther: () => void;
  noticeRef: RefCallback<HTMLElement>;
}

/** Asks which trip to keep when the account's changed on another device as this one did. */
export function DraftClash({ cleared, keepMine, useOther, noticeRef }: DraftClashProps) {
  const t = useTranslations("trip");
  return (
    <ClashNotice ref={noticeRef}>
      <ClashText>
        <ClashTitle>{cleared ? t("draftClashCleared") : t("draftClash")}</ClashTitle>
        <ClashHint>{t("draftClashHeld")}</ClashHint>
      </ClashText>
      <ClashChoices>
        <KeepButton onClick={keepMine}>{t("keepThisTrip")}</KeepButton>
        <UseOtherButton onClick={useOther}>{t("useOtherTrip")}</UseOtherButton>
      </ClashChoices>
    </ClashNotice>
  );
}
