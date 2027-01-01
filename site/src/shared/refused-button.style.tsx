import { Button } from "@/shared/ui/button";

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
      className="aria-disabled:opacity-50 aria-disabled:hover:bg-transparent"
    >
      {children}
    </Button>
  );
}
