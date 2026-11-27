/**
 * Theme logic shared by the inline <head> script and the ThemeSwitcher.
 *
 * - The user's PREFERENCE ("light" | "dark" | "system") is saved in localStorage.
 * - The RESOLVED theme ("light" | "dark") is written to <html data-theme="…">,
 *   which turns Tailwind's `dark:` classes on or off (see globals.css).
 * - "system" (shown as "Auto") follows the OS appearance and updates live.
 *
 * The functions below touch `window`, so they must only run in the browser
 * (inside event handlers, effects or the useSyncExternalStore callbacks).
 */

export type ThemePreference = "light" | "dark" | "system";

const STORAGE_KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Read the saved preference. Anything missing or unknown means "system". */
export function readThemePreference(): ThemePreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system"; // localStorage can be blocked (e.g. some private modes)
  }
}

/** Turn a preference into the actual theme to show. */
function resolveTheme(preference: ThemePreference): "light" | "dark" {
  if (preference === "system") {
    return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
  }
  return preference;
}

/** Apply a preference to the page by setting <html data-theme="…">. */
export function applyTheme(preference: ThemePreference) {
  document.documentElement.dataset.theme = resolveTheme(preference);
}

// Components that want to know when the theme changes register here.
const listeners = new Set<() => void>();

/** Save the user's choice, apply it, and notify every subscribed component. */
export function saveThemePreference(preference: ThemePreference) {
  try {
    if (preference === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // Not fatal: the theme still applies, it just won't be remembered.
  }
  applyTheme(preference);
  listeners.forEach((notify) => notify());
}

/**
 * Subscribe to theme changes (used with React's useSyncExternalStore).
 * Also listens for:
 *  - OS appearance changes, re-applying the theme while in "system" mode
 *  - changes made in another browser tab (the "storage" event)
 * Returns a cleanup function that removes every listener.
 */
export function subscribeToTheme(onChange: () => void) {
  listeners.add(onChange);

  const media = window.matchMedia(DARK_QUERY);
  const handleSystemChange = () => {
    if (readThemePreference() === "system") applyTheme("system");
    onChange();
  };
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      applyTheme(readThemePreference());
      onChange();
    }
  };

  media.addEventListener("change", handleSystemChange);
  window.addEventListener("storage", handleStorage);

  return () => {
    listeners.delete(onChange);
    media.removeEventListener("change", handleSystemChange);
    window.removeEventListener("storage", handleStorage);
  };
}

/**
 * Tiny script inlined into <head> by app/layout.tsx. It runs while the HTML is
 * still being parsed, BEFORE the first paint, so a dark-mode user never sees a
 * white flash. It repeats the logic above in plain ES5 because it runs before
 * React or any of our bundles load.
 */
export const themeInitScript = `(function(){try{var p=localStorage.getItem("${STORAGE_KEY}");var d=p==="dark"||(p!=="light"&&window.matchMedia("${DARK_QUERY}").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})()`;
