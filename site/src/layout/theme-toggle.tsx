"use client";

import type { ThemeLabels } from "@/layout/theme-toggle.helpers";
import { ThemeIcon } from "@/layout/theme-toggle.style";
import { useThemeToggle } from "@/layout/use-theme-toggle";
import { Button } from "@/shared/ui/button";

export function ThemeToggle({
  labels,
  toggleLabels,
}: {
  labels: ThemeLabels;
  /** The button's name for each theme, naming the change and the current theme. */
  toggleLabels: ThemeLabels;
}) {
  const { current, title, label, toggle } = useThemeToggle(labels, toggleLabels);
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={label} title={title}>
      <ThemeIcon theme={current} />
    </Button>
  );
}
