export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
const THEME_CHANGED = "themechange";

/** Runs in <head> before the first paint, so a stored or system dark theme never flashes light. */
export const themeScript = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}");var d=t==="dark"||(t!=="light"&&matchMedia("${DARK_QUERY}").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

// Where storage is refused (some private modes), the choice lasts for this page only.
let unstored: Theme = "system";

export function storedTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return unstored;
  }
}

function paint(theme: Theme): void {
  const dark = theme === "dark" || (theme === "system" && matchMedia(DARK_QUERY).matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function applyTheme(theme: Theme): void {
  unstored = theme;
  try {
    if (theme === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Kept in `unstored` instead.
  }
  paint(theme);
  window.dispatchEvent(new Event(THEME_CHANGED));
}

/** Repaints and notifies on any change: the toggle, another tab, or the system theme. */
export function subscribeToTheme(onChange: () => void): () => void {
  const system = matchMedia(DARK_QUERY);
  const repaint = () => {
    paint(storedTheme());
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
