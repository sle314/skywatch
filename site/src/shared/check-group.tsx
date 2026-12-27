import type { ReactNode } from "react";
import { CheckGroupFrame, CheckOptionLabel } from "@/shared/check-group.style";

/** Checkboxes as one group named by `legend`, wrapping on a narrow screen. */
export function CheckGroup({ legend, children }: { legend: string; children: ReactNode }) {
  return <CheckGroupFrame legend={legend}>{children}</CheckGroupFrame>;
}

/** One checkbox, named by what follows it (an icon may lead its words). */
export function CheckOption({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <CheckOptionLabel checked={checked} onChange={onChange}>
      {children}
    </CheckOptionLabel>
  );
}
