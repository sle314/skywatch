import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { MenuPopover } from "@/shared/menu-popover";
import { RowFieldsPicker } from "@/trip/stops/row-fields-picker";

/** A button by the stop list opening the row fields' checkboxes beside it. */
export function RowFieldsMenu(props: ComponentProps<typeof RowFieldsPicker>) {
  const t = useTranslations("trip");
  return (
    <MenuPopover label={t("rowFieldsButton")} icon="sliders" width="wide">
      <RowFieldsPicker {...props} />
    </MenuPopover>
  );
}
