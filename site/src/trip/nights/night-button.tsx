import type { ComponentProps } from "react";
import { NightButtonLook } from "@/trip/nights/night-button.style";

/** Spends the night at a stop, in the Days tab's rows and in a compared trip's. */
export function NightButton(props: ComponentProps<typeof NightButtonLook>) {
  return <NightButtonLook {...props} />;
}
