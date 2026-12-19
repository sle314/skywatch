import { useSyncExternalStore } from "react";
import { applyTheme, storedTheme, subscribeToTheme } from "@/layout/theme";
import { nextTheme, type ThemeText, themeToggleLabels } from "@/layout/theme-toggle.helpers";

export function useThemeToggle(t: ThemeText) {
  const current = useSyncExternalStore(subscribeToTheme, storedTheme, () => "system" as const);
  return {
    current,
    ...themeToggleLabels(current, t),
    toggle: () => applyTheme(nextTheme(current)),
  };
}
