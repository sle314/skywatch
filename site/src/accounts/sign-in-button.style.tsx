import { Button } from "@/shared/ui/button";

export function SignInSubmit({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button type="submit" variant="outline" size="sm" onClick={onClick}>
      {children}
    </Button>
  );
}
