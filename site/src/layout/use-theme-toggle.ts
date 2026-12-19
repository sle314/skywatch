import { useSyncExternalStore } from "react";
import { applyTheme, chosenTheme, subscribeToTheme } from "@/layout/theme";
import { nextTheme, type ThemeText, themeToggleLabels } from "@/layout/theme-toggle.helpers";

export function useThemeToggle(t: ThemeText) {
  const current = useSyncExternalStore(subscribeToTheme, chosenTheme, () => "system" as const);
  return {
    current,
    ...themeToggleLabels(current, t),
    toggle: () => applyTheme(nextTheme(current)),
  };
}
