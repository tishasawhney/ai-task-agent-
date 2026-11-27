"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import {
  applyTheme,
  readThemePreference,
  saveThemePreference,
  subscribeToTheme,
  type ThemePreference,
} from "@/lib/theme";
import { MonitorIcon, MoonIcon, SunIcon } from "@/components/icons";

const OPTIONS: { value: ThemePreference; label: string; Icon: typeof SunIcon }[] = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
  { value: "system", label: "Auto", Icon: MonitorIcon },
];

/**
 * Three-way theme switcher: Light / Dark / Auto.
 *
 * The preference lives OUTSIDE React (in localStorage), so instead of useState
 * we use useSyncExternalStore, React's hook for reading external data:
 *   - subscribeToTheme: how React gets notified when the value changes
 *   - readThemePreference: how to read the current value in the browser
 *   - () => "system": the value to use on the server, where localStorage
 *     doesn't exist. React swaps in the real value right after hydration.
 */
export function ThemeSwitcher() {
  const preference = useSyncExternalStore(subscribeToTheme, readThemePreference, () => "system");

  // In development, React Strict Mode remounts the page and resets attributes
  // on <html>, wiping the data-theme the inline script set. Re-apply it before
  // paint. In production this changes nothing.
  useLayoutEffect(() => {
    applyTheme(readThemePreference());
  }, []);

  return (
    <div role="group" aria-label="Theme" className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800/80">
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = preference === value;
        return (
          <button
            key={value}
            type="button"
            // EVENT HANDLING: onClick receives a function that React calls on click.
            onClick={() => saveThemePreference(value)}
            aria-pressed={active}
            title={value === "system" ? "Follow system appearance" : `${label} mode`}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
              active
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-950 dark:text-zinc-50"
                : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
