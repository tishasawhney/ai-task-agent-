"use client";

import Link from "next/link";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { DashboardIcon, SparklesIcon, XIcon } from "@/components/icons";

type SidebarProps = {
  /** Mobile only: whether the slide-in drawer is open. Always visible on desktop. */
  open: boolean;
  onClose: () => void;
  /** Whether the AI assistant panel is open, and how to toggle it. */
  assistantOpen: boolean;
  onToggleAssistant: () => void;
};

/**
 * Sidebar navigation.
 * - Desktop (lg and up): fixed on the left, always visible.
 * - Mobile/tablet: hidden off-screen, slides in when `open` is true.
 */
export function Sidebar({ open, onClose, assistantOpen, onToggleAssistant }: SidebarProps) {
  return (
    <>
      {/* Dark overlay behind the drawer on small screens; clicking it closes the drawer. */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-30 bg-zinc-950/50 backdrop-blur-sm transition-opacity lg:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        id="sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-zinc-200 bg-white transition-transform duration-200 dark:border-zinc-800 dark:bg-zinc-900 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
              <SparklesIcon className="size-4" />
            </div>
            <span className="font-semibold tracking-tight">AI Task Agent</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 lg:hidden"
          >
            <XIcon className="size-5" />
          </button>
        </div>

        <nav aria-label="Main" className="flex-1 space-y-1 px-3 py-4">
          <p className="px-3 pb-2 text-xs font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Workspace
          </p>
          <Link
            href="/"
            aria-current="page"
            onClick={onClose}
            className="flex items-center gap-3 rounded-lg bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300"
          >
            <DashboardIcon className="size-4" />
            Dashboard
          </Link>
          <button
            type="button"
            onClick={() => {
              onToggleAssistant();
              onClose(); // close the mobile drawer
            }}
            aria-pressed={assistantOpen}
            aria-controls="assistant-panel"
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              assistantOpen
                ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            }`}
          >
            <SparklesIcon className="size-4" />
            AI Assistant
          </button>
        </nav>

        <div className="border-t border-zinc-200 p-4 dark:border-zinc-800">
          <p className="mb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">Appearance</p>
          <ThemeSwitcher />
        </div>
      </aside>
    </>
  );
}
