import { Button } from "@/shared/ui/button";

export function SignInPress({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick}>
      {children}
    </Button>
  );
}
