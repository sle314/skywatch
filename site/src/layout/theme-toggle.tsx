"use client";

import { useTranslations } from "next-intl";
import { ThemeIcon } from "@/layout/theme-toggle.style";
import { useThemeToggle } from "@/layout/use-theme-toggle";
import { Button } from "@/shared/ui/button";

export function ThemeToggle() {
  const t = useTranslations();
  const { current, title, label, toggle } = useThemeToggle(t);
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={label} title={title}>
      <ThemeIcon theme={current} />
    </Button>
  );
}
