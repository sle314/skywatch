import { useTranslations } from "next-intl";
import { HighlightGroup, HighlightOption } from "@/trip/stops/highlight-picker.style";
import type { highlightOptions } from "@/trip/stops/highlight-view.helpers";
import type { Highlight } from "@/weather/highlights";

/** The kinds of weather a driver can tick to have the stops bringing them stand out. */
export function HighlightPicker({
  options,
  toggle,
}: {
  options: ReturnType<typeof highlightOptions>;
  toggle: (type: Highlight) => void;
}) {
  const t = useTranslations("trip");
  return (
    <HighlightGroup legend={t("highlightLegend")}>
      {options.map((option) => (
        <HighlightOption
          key={option.type}
          type={option.type}
          checked={option.checked}
          onChange={() => toggle(option.type)}
        >
          {option.label}
        </HighlightOption>
      ))}
    </HighlightGroup>
  );
}
