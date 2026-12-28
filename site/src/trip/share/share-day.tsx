"use client";

import { useTranslations } from "next-intl";
import type { DayPicture } from "@/trip/share/day-picture.helpers";
import {
  ShareDayFailed,
  ShareDayIconButton,
  ShareDaySlot,
  ShareDayStatus,
} from "@/trip/share/share-day.style";
import { useShareDay } from "@/trip/share/use-share-day";

/** Shares a day of the trip as a picture, saying so when it couldn't be made. */
export function ShareDayButton({ picture }: { picture: DayPicture }) {
  const t = useTranslations("trip");
  const { label, busy, ready, failed, share, warm } = useShareDay(picture, t);
  return (
    <ShareDaySlot>
      <ShareDayIconButton label={label} busy={busy} ready={ready} onClick={share} onWarm={warm} />
      <ShareDayStatus>{failed && <ShareDayFailed>{failed}</ShareDayFailed>}</ShareDayStatus>
    </ShareDaySlot>
  );
}
