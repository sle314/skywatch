import { useTranslations } from "next-intl";
import { CheckGroup, CheckOption } from "@/shared/check-group";
import type { highlightOptions } from "@/trip/stops/highlight-view.helpers";
import { HighlightIcon } from "@/weather/highlight-icon.style";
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
    <CheckGroup legend={t("highlightLegend")}>
      {options.map((option) => (
        <CheckOption
          key={option.type}
          checked={option.checked}
          onChange={() => toggle(option.type)}
        >
          <HighlightIcon type={option.type} />
          {option.label}
        </CheckOption>
      ))}
    </CheckGroup>
  );
}
