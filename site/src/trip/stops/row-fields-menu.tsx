import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { RowFieldsPopover } from "@/trip/stops/row-fields-menu.style";
import { RowFieldsPicker } from "@/trip/stops/row-fields-picker";

/** A button by the stop list opening the row fields' checkboxes beside it. */
export function RowFieldsMenu(props: ComponentProps<typeof RowFieldsPicker>) {
  const t = useTranslations("trip");
  return (
    <RowFieldsPopover label={t("rowFieldsButton")}>
      <RowFieldsPicker {...props} />
    </RowFieldsPopover>
  );
}
