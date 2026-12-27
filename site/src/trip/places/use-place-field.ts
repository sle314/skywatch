import { type Ref, useRef } from "react";

/** `change` drops the place chosen for a search, which takes the focus as it shows, so a click on
 * the place goes straight to typing another. */
export function usePlaceField(clear: () => void, inputRef?: Ref<HTMLInputElement>) {
  const changing = useRef(false);
  return {
    change: () => {
      changing.current = true;
      clear();
    },
    searchRef: (input: HTMLInputElement | null) => {
      if (typeof inputRef === "function") inputRef(input);
      else if (inputRef) inputRef.current = input;
      if (input && changing.current) {
        changing.current = false;
        input.focus();
      }
    },
  };
}
