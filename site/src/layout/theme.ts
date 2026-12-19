export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
const THEME_CHANGED = "themechange";

/** Runs in <head> before the first paint, so a stored or system dark theme never flashes light. */
export const themeScript = `(function(){var t=null;try{t=localStorage.getItem("${STORAGE_KEY}")}catch(e){}var d=t==="dark"||(t!=="light"&&matchMedia("${DARK_QUERY}").matches);document.documentElement.classList.toggle("dark",d)})()`;

// A choice storage refused to save (private mode, quota full) lasts for this page only, and
// wins over whatever storage still holds.
let unstored: Theme | null = null;

export function chosenTheme(): Theme {
  if (unstored) return unstored;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

function paint(theme: Theme): void {
  const dark = theme === "dark" || (theme === "system" && matchMedia(DARK_QUERY).matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function paintChosenTheme(): void {
  paint(chosenTheme());
}

export function applyTheme(theme: Theme): void {
  try {
    if (theme === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
    unstored = null;
  } catch {
    unstored = theme;
  }
  paint(theme);
  window.dispatchEvent(new Event(THEME_CHANGED));
}

/** Repaints and notifies on any change: the toggle, another tab, or the system theme. */
export function subscribeToTheme(onChange: () => void): () => void {
  // A root re-rendered on the client (after the error page's retry, or with the head script
  // blocked) starts without the `dark` class.
  paintChosenTheme();
  const system = matchMedia(DARK_QUERY);
  const repaint = () => {
    paintChosenTheme();
    onChange();
  };
  window.addEventListener(THEME_CHANGED, onChange);
  window.addEventListener("storage", repaint);
  system.addEventListener("change", repaint);
  return () => {
    window.removeEventListener(THEME_CHANGED, onChange);
    window.removeEventListener("storage", repaint);
    system.removeEventListener("change", repaint);
  };
}
