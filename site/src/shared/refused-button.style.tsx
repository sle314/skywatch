import { Button } from "@/shared/ui/button";

/** Off, a button keeps its resting look when hovered. */
const OFF_LOOK = {
  default: "aria-disabled:opacity-50 aria-disabled:hover:bg-primary",
  outline:
    "aria-disabled:opacity-50 aria-disabled:hover:bg-background dark:aria-disabled:hover:bg-input/30",
};

export function RefusedButtonLook({
  variant,
  refusedId,
  onClick,
  children,
}: {
  variant: "default" | "outline";
  refusedId: string | null;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      variant={variant}
      size="sm"
      // Focusable while off, unlike `disabled`, so a screen reader reads the note saying why.
      aria-disabled={refusedId !== null}
      aria-describedby={refusedId ?? undefined}
      onClick={refusedId === null ? onClick : undefined}
      className={OFF_LOOK[variant]}
    >
      {children}
    </Button>
  );
}
