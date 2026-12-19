import { Monitor, Moon, Sun } from "lucide-react";
import type { Theme } from "@/layout/theme";

const ICONS = { system: Monitor, light: Sun, dark: Moon } satisfies Record<Theme, unknown>;

export function ThemeIcon({ theme }: { theme: Theme }) {
  const Icon = ICONS[theme];
  return <Icon />;
}
