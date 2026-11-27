import type { Priority } from "@/lib/validation";

/**
 * A colored pill showing a task's priority.
 *
 * PROPS: data passed from a parent, like function arguments. Here the parent
 * writes <PriorityBadge priority="HIGH" /> and we receive { priority: "HIGH" }.
 */
const STYLES: Record<Priority, { label: string; className: string; dot: string }> = {
  HIGH: {
    label: "High",
    className: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30",
    dot: "bg-rose-500",
  },
  MEDIUM: {
    label: "Medium",
    className: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30",
    dot: "bg-amber-500",
  },
  LOW: {
    label: "Low",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30",
    dot: "bg-emerald-500",
  },
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  const style = STYLES[priority];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${style.className}`}
    >
      <span className={`size-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {style.label}
    </span>
  );
}
