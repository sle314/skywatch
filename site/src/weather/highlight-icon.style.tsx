import { HIGHLIGHT_LOOKS } from "@/weather/highlight-looks";
import type { Highlight } from "@/weather/highlights";

/** A kind of weather to watch for, by the same icon wherever it is shown: in the warning colour
 * where the weather was found, so each kind found reads at a glance. */
export function HighlightIcon({ type, found = false }: { type: Highlight; found?: boolean }) {
  const { icon: Icon, color } = HIGHLIGHT_LOOKS[type];
  return (
    <Icon aria-hidden="true" className={`size-3.5 shrink-0 ${found ? "text-highlight" : color}`} />
  );
}
