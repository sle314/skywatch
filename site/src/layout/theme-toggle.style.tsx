import { Menu } from "@base-ui/react/menu";
import { ArrowRight, Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { Theme } from "@/layout/theme";
import { Button } from "@/shared/ui/button";

const ICONS = { system: Monitor, light: Sun, dark: Moon } satisfies Record<Theme, unknown>;

/** `upcoming` is the theme a click switches to: shown quieter than the current one. */
export function ThemeIcon({ theme, upcoming = false }: { theme: Theme; upcoming?: boolean }) {
  const Icon = ICONS[theme];
  return <Icon className={upcoming ? "size-3.5 text-muted-foreground" : "size-4"} />;
}

export function ThemeSwitcher({ children }: { children: ReactNode }) {
  return <div className="flex items-center">{children}</div>;
}

export function ThemeSwitchButton(
  props: Omit<ComponentProps<typeof Button>, "className" | "variant" | "size">,
) {
  return <Button variant="ghost" className="gap-0.5 rounded-r-none px-1.5" {...props} />;
}

export function ThemeSwitchArrow() {
  return <ArrowRight className="size-3 text-muted-foreground" />;
}

export function ThemeMenuTrigger(
  props: Omit<ComponentProps<typeof Menu.Trigger>, "className" | "children">,
) {
  return (
    <Menu.Trigger
      {...props}
      className="inline-flex h-8 w-6 items-center justify-center rounded-lg rounded-l-none text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted data-popup-open:text-foreground"
    >
      <ChevronDown className="size-3.5" />
    </Menu.Trigger>
  );
}

export function ThemeMenuPositioner(
  props: Omit<ComponentProps<typeof Menu.Positioner>, "className">,
) {
  return <Menu.Positioner {...props} className="z-50" />;
}

export function ThemeMenuPopup(props: Omit<ComponentProps<typeof Menu.Popup>, "className">) {
  return (
    <Menu.Popup
      {...props}
      className="min-w-40 rounded-lg border bg-popover p-1 text-sm text-popover-foreground shadow-lg outline-none"
    />
  );
}

export function ThemeMenuItem(props: Omit<ComponentProps<typeof Menu.RadioItem>, "className">) {
  return (
    <Menu.RadioItem
      {...props}
      className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 outline-none select-none data-highlighted:bg-muted sm:min-h-8"
    />
  );
}

export function ThemeMenuCheck() {
  return (
    <Menu.RadioItemIndicator className="ml-auto">
      <Check className="size-4" />
    </Menu.RadioItemIndicator>
  );
}
