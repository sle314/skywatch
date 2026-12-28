import { useRef, useState } from "react";
import type { Translate } from "@/i18n";
import { clockTime, instantDay } from "@/i18n/format";
import { errorMessage } from "@/shared/error-message";
import { type DayPicture, pictureFileName, shareMethod } from "@/trip/share/day-picture.helpers";
import {
  drawDayPicture,
  measureWith,
  pictureCanvas,
  pictureFont,
} from "@/trip/share/draw-day-picture";
import { layoutIcons } from "@/trip/share/icon-pictures";
import { pictureLayout } from "@/trip/share/picture-layout.helpers";
import { downloadFile, shareFile, sharingCancelled, sharingRefused } from "@/trip/share/share-file";

export type ShareDayText = Translate<
  | "shareDay"
  | "shareTrip"
  | "shareDayReady"
  | "shareTripReady"
  | "shareFailed"
  | "pictureMade"
  | "pictureShareTitle"
>;

type Status = "idle" | "busy" | "ready" | "failed";

/** Phones and tablets, whose share sheet reaches the chat apps a picture is sent to. */
const coarsePointer = () => window.matchMedia("(pointer: coarse)").matches;

/** Shares a day's picture, drawn on the tap: to the share sheet on a phone, else as a download.
 * When drawing outlasts the phone's allowance for sharing after a tap, the picture is kept and
 * the button asks for a second tap, which shares it at once. */
export function useShareDay(picture: DayPicture, t: ShareDayText) {
  const [state, setState] = useState<{ status: Status; key: string | null }>({
    status: "idle",
    key: null,
  });
  const kept = useRef<{ key: string; file: File } | null>(null);
  const working = useRef(false);
  const warmed = useRef(false);
  // A new forecast or new times make a new picture, so a kept one no longer stands for the day.
  const ready = state.status === "ready" && state.key === JSON.stringify(picture);
  const title = t("pictureShareTitle", { route: picture.route, title: picture.title });

  /** Hands the file on. A refused share asks for a second tap only after the first, drawn try:
   * the second already has a fresh tap, so a refusal then is for another reason and fails. */
  const deliver = async (
    file: File,
    key: string,
    method: "share" | "download",
    { secondTap }: { secondTap: boolean },
  ) => {
    if (method === "download") {
      downloadFile(file);
      setState({ status: "idle", key });
      return;
    }
    try {
      await shareFile(file, title);
      setState({ status: "idle", key });
    } catch (error) {
      if (sharingCancelled(error)) setState({ status: "idle", key });
      else if (sharingRefused(error) && !secondTap) setState({ status: "ready", key });
      else throw error;
    }
  };

  const fail = (error: unknown) => {
    console.warn("day_picture_failed", { message: errorMessage(error) });
    setState({ status: "failed", key: null });
  };

  const share = async () => {
    if (working.current) return;
    const key = JSON.stringify(picture);
    const file = kept.current?.key === key ? kept.current.file : null;
    working.current = true;
    try {
      // Shared before any await, so the tap still allows it.
      if (file) {
        const method = shareMethod(navigator, file, coarsePointer());
        return await deliver(file, key, method, { secondTap: true });
      }
      setState({ status: "busy", key });
      const family = await pictureFont();
      const canvas = pictureCanvas();
      const now = Date.now();
      const made = t("pictureMade", { date: instantDay(now), time: clockTime(now) });
      const layout = pictureLayout(picture, made, measureWith(canvas.context, family));
      const blob = await drawDayPicture(canvas, layout, family);
      const drawn = new File([blob], pictureFileName(picture), { type: "image/png" });
      kept.current = { key, file: drawn };
      const method = shareMethod(navigator, drawn, coarsePointer());
      if (method === "share" && navigator.userActivation?.isActive === false) {
        setState({ status: "ready", key });
        return;
      }
      await deliver(drawn, key, method, { secondTap: false });
    } catch (error) {
      fail(error);
    } finally {
      working.current = false;
    }
  };

  /** Makes the day's icons, as they are at the first touch or focus, ready, so the tap's drawing
   * is shorter. */
  const warm = () => {
    if (warmed.current) return;
    warmed.current = true;
    layoutIcons(pictureLayout(picture, "", () => 0)).catch(() => {
      warmed.current = false;
    });
  };

  const label = picture.single
    ? t(ready ? "shareTripReady" : "shareTrip")
    : t(ready ? "shareDayReady" : "shareDay", { day: picture.day });
  return {
    label,
    busy: state.status === "busy",
    ready,
    failed: state.status === "failed" ? t("shareFailed") : null,
    share,
    warm,
  };
}
