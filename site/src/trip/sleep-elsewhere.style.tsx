import { BedDouble, XIcon } from "lucide-react";
import type { ReactNode, Ref, RefObject } from "react";
import { Button } from "@/shared/ui/button";
import { DialogClose, DialogContent, DialogTrigger } from "@/shared/ui/dialog";

type FinalFocus = () => boolean;

export function SleepElsewhereTrigger({ label }: { label: string }) {
  return (
    <DialogTrigger
      aria-label={label}
      title={label}
      render={<Button type="button" variant="ghost" size="icon-xs" />}
    >
      <BedDouble aria-hidden="true" />
    </DialogTrigger>
  );
}

/** Not a scrolling box, so the town search's results can hang below it uncut. */
export function SleepElsewhereDialog({
  initialFocus,
  finalFocus,
  children,
}: {
  initialFocus: RefObject<HTMLInputElement | null>;
  finalFocus: FinalFocus;
  children: ReactNode;
}) {
  return (
    <DialogContent
      showCloseButton={false}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      className="sm:max-w-md"
    >
      {children}
    </DialogContent>
  );
}

export function SleepElsewhereClose({ label }: { label: string }) {
  return (
    <DialogClose
      aria-label={label}
      render={<Button variant="ghost" size="icon-sm" className="absolute top-2 right-2" />}
    >
      <XIcon aria-hidden="true" />
    </DialogClose>
  );
}

export function SleepQuestion({ children }: { children: string }) {
  return <p className="text-sm">{children}</p>;
}

/** Mounted with the dialog, so each question is announced as it appears. */
export function SleepStatus({ children }: { children: string }) {
  return (
    <p role="status" className="sr-only">
      {children}
    </p>
  );
}

export function SleepActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-end gap-2">{children}</div>;
}

export function SleepButton({
  ref,
  primary,
  onClick,
  children,
}: {
  ref: Ref<HTMLButtonElement>;
  primary?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button ref={ref} type="button" variant={primary ? "default" : "outline"} onClick={onClick}>
      {children}
    </Button>
  );
}
