"use client";

import { useEffect, useState, type ReactNode } from "react";
import * as api from "@/lib/api-client";
import type { Task, TaskInput } from "@/lib/api-client";
import { Sidebar } from "@/components/Sidebar";
import { StatsCards } from "@/components/StatsCards";
import { TaskToolbar, type PriorityFilter, type StatusFilter } from "@/components/TaskToolbar";
import { TaskItem } from "@/components/TaskItem";
import { TaskFormDialog } from "@/components/TaskFormDialog";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { ChatPanel } from "@/components/ChatPanel";
import { AlertIcon, ChatIcon, CircleCheckIcon, ListIcon, MenuIcon, PlusIcon, RefreshIcon, SparklesIcon, Spinner, XIcon } from "@/components/icons";
import { buttonPrimary, buttonSecondary, card } from "@/components/styles";

/**
 * The main dashboard. "use client" (top of file) makes this a Client Component:
 * it runs in the browser, so it can hold state, respond to clicks and call fetch().
 *
 * This component OWNS the data (the task list) and passes it DOWN to child
 * components as props. Children report user actions back UP through callback
 * props like onEdit / onDelete.
 */

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready" };
type FormState = { mode: "create" } | { mode: "edit"; task: Task } | null;
type Toast = { id: number; kind: "success" | "error"; message: string } | null;

/** Same order as the API: pending first, then newest first. */
function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) => Number(a.completed) - Number(b.completed) || b.createdAt.localeCompare(a.createdAt),
  );
}

export function Dashboard() {
  // ---- State: data that, when changed, makes React re-render the UI ----
  const [tasks, setTasks] = useState<Task[]>([]);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [reloadCount, setReloadCount] = useState(0);

  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [form, setForm] = useState<FormState>(null); // which dialog is open
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [togglingIds, setTogglingIds] = useState<number[]>([]);
  const [toast, setToast] = useState<Toast>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  // ---- Effect: load tasks from the API when the page opens (and on "Retry") ----
  // useEffect runs AFTER the component appears on screen. The [reloadCount]
  // dependency array means: run once at first, then again whenever reloadCount changes.
  useEffect(() => {
    let cancelled = false; // ignore a slow response if the effect re-ran meanwhile

    api
      .fetchTasks()
      .then((list) => {
        if (cancelled) return;
        setTasks(list);
        setLoad({ status: "ready" });
      })
      .catch((error) => {
        if (cancelled) return;
        setLoad({ status: "error", message: api.getErrorMessage(error) });
      });

    // Cleanup function: React calls it before re-running the effect or on unmount.
    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  // ---- Effect: hide the toast message automatically after 4 seconds ----
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  function showToast(kind: "success" | "error", message: string) {
    setToast({ id: Date.now(), kind, message });
  }

  /**
   * Reload tasks quietly (no loading spinner). Called by the chat panel after
   * the AI agent creates or updates tasks, or after a confirmed deletion.
   */
  async function refreshTasks() {
    try {
      setTasks(await api.fetchTasks());
      setLoad({ status: "ready" });
    } catch (error) {
      showToast("error", `Couldn’t refresh tasks: ${api.getErrorMessage(error)}`);
    }
  }

  function retryLoad() {
    setLoad({ status: "loading" });
    setReloadCount((count) => count + 1);
  }

  // ---- Event handlers: functions that run in response to user actions ----

  /** Called by TaskFormDialog. Errors are re-thrown so the form can show them. */
  async function handleSave(input: TaskInput) {
    if (form?.mode === "edit") {
      const updated = await api.updateTask(form.task.id, input);
      // Replace the old task with the updated one. We create a NEW array
      // (never mutate state directly) so React notices the change.
      setTasks((current) => sortTasks(current.map((t) => (t.id === updated.id ? updated : t))));
      showToast("success", "Task updated");
    } else {
      const created = await api.createTask(input);
      setTasks((current) => sortTasks([created, ...current]));
      showToast("success", "Task created");
    }
    setForm(null); // close the dialog
  }

  async function handleToggle(task: Task) {
    setTogglingIds((ids) => [...ids, task.id]);
    try {
      const updated = await api.updateTask(task.id, { completed: !task.completed });
      setTasks((current) => sortTasks(current.map((t) => (t.id === updated.id ? updated : t))));
    } catch (error) {
      showToast("error", api.getErrorMessage(error));
    } finally {
      setTogglingIds((ids) => ids.filter((id) => id !== task.id));
    }
  }

  /** Called only after the user confirms in ConfirmDeleteDialog. */
  async function handleConfirmDelete() {
    if (!taskToDelete) return;
    const deleted = await api.deleteTask(taskToDelete.id);
    setTasks((current) => current.filter((t) => t.id !== deleted.id));
    setTaskToDelete(null);
    showToast("success", `Deleted “${deleted.title}”`);
  }

  function clearFilters() {
    setSearch("");
    setPriorityFilter("ALL");
    setStatusFilter("all");
  }

  // ---- Derived data: computed from state on every render, never stored ----
  const query = search.trim().toLowerCase();
  const visibleTasks = tasks.filter((task) => {
    if (query && !task.title.toLowerCase().includes(query)) return false;
    if (priorityFilter !== "ALL" && task.priority !== priorityFilter) return false;
    if (statusFilter === "pending" && task.completed) return false;
    if (statusFilter === "completed" && !task.completed) return false;
    return true;
  });

  // ---- Render: describe what the UI should look like for the current state ----
  return (
    <div className="flex flex-1">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        assistantOpen={assistantOpen}
        onToggleAssistant={() => setAssistantOpen((isOpen) => !isOpen)}
      />

      <div className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 lg:pl-64 ${assistantOpen ? "xl:pr-[420px]" : ""}`}>
        {/* Top bar: only on small screens, with a button that opens the sidebar */}
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-zinc-200 bg-white/80 px-4 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/80 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
            aria-controls="sidebar"
            aria-expanded={sidebarOpen}
            className="-ml-1 rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <MenuIcon className="size-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <SparklesIcon className="size-3.5" />
            </div>
            <span className="font-semibold tracking-tight">AI Task Agent</span>
          </div>
          <button
            type="button"
            onClick={() => setAssistantOpen(true)}
            aria-label="Open AI assistant"
            aria-controls="assistant-panel"
            className="ml-auto rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
          >
            <ChatIcon className="size-5" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Dashboard</h1>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Track, prioritise and complete your work.
              </p>
              {process.env.NEXT_PUBLIC_PUBLIC_DEMO === "true" && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30">
                  Public demo · everyone shares this task list, so please don&apos;t add personal information
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAssistantOpen((isOpen) => !isOpen)}
                aria-pressed={assistantOpen}
                aria-controls="assistant-panel"
                className={`${buttonSecondary} flex-1 sm:flex-none`}
              >
                <SparklesIcon className="size-4 text-indigo-500" />
                Ask AI
              </button>
              <button type="button" onClick={() => setForm({ mode: "create" })} className={`${buttonPrimary} flex-1 sm:flex-none`}>
                <PlusIcon className="size-4" />
                New task
              </button>
            </div>
          </div>

          {/* Conditional rendering: show different UI for loading / error / ready */}
          {load.status === "loading" && (
            <div className={`${card} flex items-center justify-center gap-3 p-12 text-sm text-zinc-500 dark:text-zinc-400`} role="status">
              <Spinner className="size-5 text-indigo-500" />
              Loading tasks…
            </div>
          )}

          {load.status === "error" && (
            <div role="alert" className={`${card} flex flex-col items-center gap-3 p-10 text-center`}>
              <span className="rounded-full bg-rose-50 p-3 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
                <AlertIcon className="size-6" />
              </span>
              <div>
                <p className="font-medium">Couldn’t load your tasks</p>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{load.message}</p>
              </div>
              <button type="button" onClick={retryLoad} className={buttonSecondary}>
                <RefreshIcon className="size-4" />
                Try again
              </button>
            </div>
          )}

          {load.status === "ready" && (
            <>
              <StatsCards tasks={tasks} />

              <section aria-label="Tasks" className="space-y-4">
                <TaskToolbar
                  search={search}
                  onSearchChange={setSearch}
                  priority={priorityFilter}
                  onPriorityChange={setPriorityFilter}
                  status={statusFilter}
                  onStatusChange={setStatusFilter}
                  onClear={clearFilters}
                  shown={visibleTasks.length}
                  total={tasks.length}
                />

                {tasks.length === 0 ? (
                  <EmptyState
                    icon={<ListIcon className="size-6" />}
                    title="No tasks yet"
                    text="Create your first task to get started."
                    action={
                      <button type="button" onClick={() => setForm({ mode: "create" })} className={buttonPrimary}>
                        <PlusIcon className="size-4" />
                        New task
                      </button>
                    }
                  />
                ) : visibleTasks.length === 0 ? (
                  <EmptyState
                    icon={<CircleCheckIcon className="size-6" />}
                    title="No matching tasks"
                    text="Try a different search or clear the filters."
                    action={
                      <button type="button" onClick={clearFilters} className={buttonSecondary}>
                        Clear filters
                      </button>
                    }
                  />
                ) : (
                  // Rendering a list: .map() turns each task into a <TaskItem>.
                  // `key` lets React track which item is which between renders.
                  <ul className="space-y-3">
                    {visibleTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        busy={togglingIds.includes(task.id)}
                        onToggle={handleToggle}
                        onEdit={(t) => setForm({ mode: "edit", task: t })}
                        onDelete={setTaskToDelete}
                      />
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </main>
      </div>

      {/* AI assistant. Below xl it slides over the page with a backdrop; on xl it sits beside the dashboard. */}
      <div
        onClick={() => setAssistantOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-zinc-950/40 backdrop-blur-sm transition-opacity xl:hidden ${
          assistantOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <ChatPanel open={assistantOpen} onClose={() => setAssistantOpen(false)} onTasksChanged={refreshTasks} />

      {/* Dialogs are rendered only while open. A new `key` gives a fresh form each time. */}
      {form && (
        <TaskFormDialog
          key={form.mode === "edit" ? `edit-${form.task.id}` : "create"}
          task={form.mode === "edit" ? form.task : undefined}
          onSubmit={handleSave}
          onClose={() => setForm(null)}
        />
      )}
      {taskToDelete && (
        <ConfirmDeleteDialog
          key={taskToDelete.id}
          task={taskToDelete}
          onConfirm={handleConfirmDelete}
          onClose={() => setTaskToDelete(null)}
        />
      )}

      {toast && (
        <div
          key={toast.id}
          role={toast.kind === "error" ? "alert" : "status"}
          className={`fixed left-4 z-50 flex ${assistantOpen ? "right-4 bottom-28 sm:right-[436px] sm:bottom-4" : "right-4 bottom-4"} items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium shadow-lg sm:left-auto sm:max-w-sm ${
            toast.kind === "success"
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "bg-rose-600 text-white"
          }`}
        >
          {toast.kind === "success" ? <CircleCheckIcon className="size-4 shrink-0" /> : <AlertIcon className="size-4 shrink-0" />}
          <p className="flex-1">{toast.message}</p>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="opacity-70 hover:opacity-100">
            <XIcon className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/** Friendly placeholder when there is nothing to show. */
function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-zinc-200 p-10 text-center dark:border-zinc-800">
      <span className="rounded-full bg-zinc-100 p-3 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">{icon}</span>
      <div>
        <p className="font-medium">{title}</p>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{text}</p>
      </div>
      {action}
    </div>
  );
}
