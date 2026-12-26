import { applyTheme, themeStore } from "@/layout/theme";
import { nextTheme, type ThemeText, themeToggleLabels } from "@/layout/theme-toggle.helpers";
import { useStore } from "@/shared/use-store";

export function useThemeToggle(t: ThemeText) {
  const current = useStore(themeStore);
  return {
    current,
    ...themeToggleLabels(current, t),
    toggle: () => applyTheme(nextTheme(current)),
  };
}
