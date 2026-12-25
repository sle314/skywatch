import { XIcon } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { DialogClose } from "@/shared/ui/dialog";

export function CornerClose({ label }: { label: string }) {
  return (
    <DialogClose
      aria-label={label}
      render={<Button variant="ghost" size="icon-sm" className="absolute top-2 right-2" />}
    >
      <XIcon aria-hidden="true" />
    </DialogClose>
  );
}
