import { createStoredChoice } from "@/shared/stored-choice";
import type { ExternalStore } from "@/shared/use-store";

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Runs in <head> before the first paint, so a stored or system dark theme never flashes light. */
export const themeScript = `(function(){var t=null;try{t=localStorage.getItem("${STORAGE_KEY}")}catch(e){}var d=t==="dark"||(t!=="light"&&matchMedia("${DARK_QUERY}").matches);document.documentElement.classList.toggle("dark",d)})()`;

const themeChoice = createStoredChoice<Theme>({
  key: STORAGE_KEY,
  parse: (text) => THEMES.find((theme) => theme === text) ?? "system",
  format: (theme) => theme,
  empty: "system",
  logEvents: { readFailed: "theme_read_failed", saveFailed: "theme_save_failed" },
});

function paint(theme: Theme): void {
  const dark = theme === "dark" || (theme === "system" && matchMedia(DARK_QUERY).matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function paintChosenTheme(): void {
  paint(themeChoice.getSnapshot());
}

export function applyTheme(theme: Theme): void {
  themeChoice.set(theme);
  paintChosenTheme();
}

/** Repaints and notifies on any change: the toggle, another tab, or the system theme. */
function subscribeToTheme(onChange: () => void): () => void {
  // A root re-rendered on the client (after the error page's retry, or with the head script
  // blocked) starts without the `dark` class.
  paintChosenTheme();
  const system = matchMedia(DARK_QUERY);
  const repaint = () => {
    paintChosenTheme();
    onChange();
  };
  const stopFollowingChoice = themeChoice.subscribe(repaint);
  system.addEventListener("change", repaint);
  return () => {
    stopFollowingChoice();
    system.removeEventListener("change", repaint);
  };
}

/** The chosen theme, painted on the page while anything follows it. */
export const themeStore: ExternalStore<Theme> = {
  subscribe: subscribeToTheme,
  getSnapshot: themeChoice.getSnapshot,
  getServerSnapshot: themeChoice.getServerSnapshot,
};
