import { THEMES, type Theme } from "@/layout/theme";

export type ThemeLabels = Record<Theme, string>;

export function nextTheme(current: Theme): Theme {
  return THEMES[(THEMES.indexOf(current) + 1) % THEMES.length] ?? "system";
}
