"use client";

import { useTranslations } from "next-intl";
import { CityPanel } from "@/cities/city-panel";
import { DesktopSidebar, MobileSheet, MobileTrigger } from "@/cities/city-sidebar.style";
import type { CityPanelProps } from "@/cities/use-city-panel";
import { useMobileCitySidebar } from "@/cities/use-city-sidebar";
import { Sheet, SheetDescription, SheetTitle } from "@/shared/ui/sheet";

/** The city panel beside the forecast on wider screens. */
export function CitySidebar(props: CityPanelProps) {
  return (
    <DesktopSidebar>
      <CityPanel {...props} />
    </DesktopSidebar>
  );
}

/** A button that opens the city panel from the side on phones, closing it once a city is picked. */
export function MobileCitySidebar(props: CityPanelProps) {
  const t = useTranslations("cities");
  const { open, openChange, close } = useMobileCitySidebar();
  return (
    <Sheet open={open} onOpenChange={openChange}>
      <MobileTrigger label={t("open")} />
      <MobileSheet>
        <SheetTitle render={<span hidden />}>{t("title")}</SheetTitle>
        <SheetDescription render={<span hidden />}>{t("description")}</SheetDescription>
        <CityPanel {...props} onPicked={close} />
      </MobileSheet>
    </Sheet>
  );
}
