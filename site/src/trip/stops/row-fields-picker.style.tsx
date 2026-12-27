import type { ReactNode } from "react";
import { Checkbox } from "@/shared/ui/checkbox";

export function RowFieldsGroup({
  legend,
  note,
  children,
}: {
  legend: string;
  note: string | null;
  children: ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      {/* In the legend, so a screen reader says why the dimmed boxes can't be ticked. */}
      <legend className="mb-2 text-xs font-medium text-muted-foreground">
        {legend}
        {note && <span className="block font-normal">{note}</span>}
      </legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(11rem,100%),1fr))] gap-x-4 gap-y-2">
        {children}
      </div>
    </fieldset>
  );
}

export function RowFieldOption({
  checked,
  disabled,
  onChange,
  children,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: () => void;
  children: string;
}) {
  return (
    <label className="flex items-center gap-2 text-xs has-disabled:opacity-50">
      <Checkbox checked={checked} disabled={disabled} onCheckedChange={onChange} />
      {children}
    </label>
  );
}
