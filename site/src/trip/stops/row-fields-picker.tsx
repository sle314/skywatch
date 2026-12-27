import { useTranslations } from "next-intl";
import type { RowField, rowFieldOptions } from "@/trip/stops/row-fields";
import { RowFieldOption, RowFieldsGroup } from "@/trip/stops/row-fields-picker.style";

/** The parts of a stop's row a visitor can tick to show on its line, the rest waiting in its
 * details. */
export function RowFieldsPicker({
  options,
  untimed,
  toggle,
}: {
  options: ReturnType<typeof rowFieldOptions>;
  /** No departure set, so the weather and time parts are dimmed and the legend says why. */
  untimed: boolean;
  toggle: (field: RowField) => void;
}) {
  const t = useTranslations("trip");
  return (
    <RowFieldsGroup legend={t("rowFieldsLegend")} note={untimed ? t("rowFieldsUntimed") : null}>
      {options.map((option) => (
        <RowFieldOption
          key={option.field}
          checked={option.checked}
          disabled={option.disabled}
          onChange={() => toggle(option.field)}
        >
          {option.label}
        </RowFieldOption>
      ))}
    </RowFieldsGroup>
  );
}
