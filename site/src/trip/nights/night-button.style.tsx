import { Moon } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/shared/ui/button";

/** Spends the night at a row's stop, a moon alone until pressed; a second press drops it. */
export function NightButtonLook({
  ref,
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  ref?: Ref<HTMLButtonElement>;
  label: string;
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
  children: string | null;
}) {
  return (
    <Button
      ref={ref}
      type="button"
      size={children ? "xs" : "icon-xs"}
      variant={pressed ? "secondary" : "ghost"}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Moon aria-hidden="true" />
      {children}
    </Button>
  );
}
