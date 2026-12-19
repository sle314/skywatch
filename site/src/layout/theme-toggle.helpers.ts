import type { Translate } from "@/i18n";
import { THEMES, type Theme } from "@/layout/theme";

export type ThemeText = Translate<"theme.name" | "theme.toggle">;

export function nextTheme(current: Theme): Theme {
  return THEMES[(THEMES.indexOf(current) + 1) % THEMES.length] ?? "system";
}

/** The current theme's name, and the toggle's name, which says it changes it. */
export function themeToggleLabels(current: Theme, t: ThemeText) {
  const name = t("theme.name", { theme: current });
  return { title: name, label: t("theme.toggle", { current: name }) };
}
