import { CornerClose } from "@/shared/dialog-close-button.style";

/** The close button in a dialog's top corner, for dialogs that leave out their own. */
export function DialogCloseButton({ label }: { label: string }) {
  return <CornerClose label={label} />;
}
