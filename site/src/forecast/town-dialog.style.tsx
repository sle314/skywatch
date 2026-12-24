import { XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";

/** Fills a phone's screen; a tall centred panel from `sm`. The base popup's centring is spelled
 * out again for `sm`, since the phone's `inset-0` and `translate-0` replace it. */
export function TownDialogPopup({
  finalFocus,
  children,
}: {
  finalFocus: () => HTMLElement | true;
  children: ReactNode;
}) {
  return (
    <DialogContent
      showCloseButton={false}
      finalFocus={finalFocus}
      className="inset-0 flex h-dvh w-full max-w-none translate-0 flex-col gap-0 rounded-none p-0 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:h-[85dvh] sm:max-w-5xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl"
    >
      {children}
    </DialogContent>
  );
}

export function TownDialogHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 items-start gap-3 border-b px-4 py-3 sm:px-6 sm:py-4">
      {children}
    </div>
  );
}

export function TownDialogHeading({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-1 flex-col gap-1 break-words">{children}</div>;
}

export function TownDialogTitle({ children }: { children: string }) {
  return <DialogTitle className="text-lg font-semibold tracking-tight">{children}</DialogTitle>;
}

export function TownDialogDescription({ children }: { children: ReactNode }) {
  return <DialogDescription className="flex flex-col gap-0.5">{children}</DialogDescription>;
}

export function TownDialogLine({ children }: { children: string }) {
  return <span>{children}</span>;
}

export function TownDialogNote({ children }: { children: string }) {
  return <span className="text-xs">{children}</span>;
}

export function TownDialogClose({ label }: { label: string }) {
  return (
    <DialogClose render={<Button variant="ghost" size="icon-sm" />}>
      <XIcon aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </DialogClose>
  );
}
