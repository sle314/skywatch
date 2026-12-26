"use client";

import { Menu } from "@base-ui/react/menu";
import { useTranslations } from "next-intl";
import { THEMES } from "@/layout/theme";
import {
  ThemeIcon,
  ThemeMenuCheck,
  ThemeMenuItem,
  ThemeMenuPopup,
  ThemeMenuPositioner,
  ThemeMenuTrigger,
  ThemeSwitchArrow,
  ThemeSwitchButton,
  ThemeSwitcher,
} from "@/layout/theme-toggle.style";
import { useThemeToggle } from "@/layout/use-theme-toggle";
import { Hint } from "@/shared/hint";

/** A click switches to the next theme, which the button shows; the arrow lists them all. */
export function ThemeToggle() {
  const t = useTranslations("theme");
  const { current, next, toggle, choose } = useThemeToggle();
  const switchLabel = t("switch", { current: t(current), next: t(next) });
  return (
    <ThemeSwitcher>
      <Hint label={switchLabel}>
        <ThemeSwitchButton onClick={toggle} aria-label={switchLabel}>
          <ThemeIcon theme={current} />
          <ThemeSwitchArrow />
          <ThemeIcon theme={next} upcoming />
        </ThemeSwitchButton>
      </Hint>
      <Menu.Root>
        <Hint label={t("choose")}>
          <ThemeMenuTrigger aria-label={t("choose")} />
        </Hint>
        <Menu.Portal>
          <ThemeMenuPositioner sideOffset={6} align="end" collisionPadding={8}>
            <ThemeMenuPopup>
              <Menu.RadioGroup value={current} onValueChange={choose}>
                {THEMES.map((theme) => (
                  <ThemeMenuItem key={theme} value={theme} closeOnClick>
                    <ThemeIcon theme={theme} />
                    {t(theme)}
                    <ThemeMenuCheck />
                  </ThemeMenuItem>
                ))}
              </Menu.RadioGroup>
            </ThemeMenuPopup>
          </ThemeMenuPositioner>
        </Menu.Portal>
      </Menu.Root>
    </ThemeSwitcher>
  );
}
