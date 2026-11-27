import type { Task } from "@/lib/api-client";
import { CircleCheckIcon, ClockIcon, FlagIcon, ListIcon } from "@/components/icons";
import { card } from "@/components/styles";

/**
 * Four summary cards. The numbers are DERIVED from the task list on every
 * render, not stored in separate state, so they can never get out of sync.
 * This component has no state or effects, so it doesn't need "use client";
 * it runs in the browser because its parent (Dashboard) is a Client Component.
 */
export function StatsCards({ tasks }: { tasks: Task[] }) {
  const total = tasks.length;
  const completed = tasks.filter((task) => task.completed).length;
  const pending = total - completed;
  const highPriority = tasks.filter((task) => task.priority === "HIGH").length;
  const highPending = tasks.filter((task) => task.priority === "HIGH" && !task.completed).length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  const stats = [
    { label: "Total tasks", value: total, hint: "All tasks", Icon: ListIcon, tone: "text-indigo-600 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-500/10" },
    { label: "Completed", value: completed, hint: `${percent}% done`, Icon: CircleCheckIcon, tone: "text-emerald-600 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-500/10" },
    { label: "Pending", value: pending, hint: pending === 1 ? "1 task to go" : `${pending} tasks to go`, Icon: ClockIcon, tone: "text-amber-600 bg-amber-50 dark:text-amber-300 dark:bg-amber-500/10" },
    { label: "High priority", value: highPriority, hint: `${highPending} still pending`, Icon: FlagIcon, tone: "text-rose-600 bg-rose-50 dark:text-rose-300 dark:bg-rose-500/10" },
  ];

  return (
    <section aria-label="Task statistics" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {stats.map(({ label, value, hint, Icon, tone }) => (
        <div key={label} className={`${card} p-4 sm:p-5`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
            <span className={`rounded-lg p-1.5 ${tone}`}>
              <Icon className="size-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl" data-testid={`stat-${label}`}>
            {value}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>
          {label === "Completed" && (
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800" aria-hidden="true">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
