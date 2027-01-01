import { RefusedButtonLook } from "@/shared/refused-button.style";

/** A button off while `refusedId` names the note saying why, which it is then described by. */
export function RefusedButton({
  variant = "outline",
  refusedId,
  onClick,
  children,
}: {
  variant?: "default" | "outline";
  refusedId: string | null;
  onClick: () => void;
  children: string;
}) {
  return (
    <RefusedButtonLook variant={variant} refusedId={refusedId} onClick={onClick}>
      {children}
    </RefusedButtonLook>
  );
}
