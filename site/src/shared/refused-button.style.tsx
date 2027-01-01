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
      disabled={refusedId !== null}
      aria-describedby={refusedId ?? undefined}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
