import { applyTheme, THEMES, themeStore } from "@/layout/theme";
import { nextTheme } from "@/layout/theme-toggle.helpers";
import { useStore } from "@/shared/use-store";

export function useThemeToggle() {
  const current = useStore(themeStore);
  return {
    current,
    next: nextTheme(current),
    toggle: () => applyTheme(nextTheme(current)),
    choose: (value: unknown) => {
      const chosen = THEMES.find((theme) => theme === value);
      if (chosen) applyTheme(chosen);
    },
  };
}
