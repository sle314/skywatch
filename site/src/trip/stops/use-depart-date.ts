import { type ChangeEvent, useId, useState } from "react";
import { pickerOpener } from "@/shared/open-picker";

export interface DepartDateField {
  /** "YYYY-MM-DD". */
  value: string;
  min: string;
  max: string;
  /** Moves the departure to the date; answers why it was refused, or null when taken. */
  change: (date: string) => string | null;
}

/** The departure's date: a date the forecast covers is written as it is typed; one left outside
 * it, or half typed, goes back to the date held, saying why when it was outside. */
export function useDepartDate(field: DepartDateField) {
  const inputId = useId();
  const errorId = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  return {
    inputId,
    errorId,
    value: typed ?? field.value,
    error: refusal,
    picker: pickerOpener,
    type: (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setTyped(value);
      setRefusal(null);
      // Refusals wait for leaving: typing a year passes through others (0002, 0020) on the way.
      // A date input gives "" while a part is missing.
      if (value) field.change(value);
    },
    leave: () => {
      if (typed) setRefusal(field.change(typed));
      setTyped(null);
    },
  };
}
