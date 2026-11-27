import type { Task } from "@/lib/api-client";
import { PriorityBadge } from "@/components/PriorityBadge";
import { CheckIcon, PencilIcon, Spinner, TrashIcon } from "@/components/icons";
import { card, iconButton } from "@/components/styles";

type TaskItemProps = {
  task: Task;
  /** True while this task's "completed" toggle is being saved. */
  busy: boolean;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
};

const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/**
 * One task row. It doesn't change anything itself: buttons call the callback
 * props, and the parent decides what happens (API call, open a dialog, …).
 */
export function TaskItem({ task, busy, onToggle, onEdit, onDelete }: TaskItemProps) {
  return (
    <li
      data-testid="task-item"
      className={`${card} group flex items-start gap-3 p-4 transition-shadow hover:shadow-md sm:gap-4`}
    >
      <button
        type="button"
        onClick={() => onToggle(task)}
        disabled={busy}
        aria-pressed={task.completed}
        aria-label={task.completed ? `Mark "${task.title}" as pending` : `Mark "${task.title}" as completed`}
        className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:cursor-wait ${
          task.completed
            ? "border-emerald-500 bg-emerald-500 text-white"
            : "border-zinc-300 hover:border-emerald-500 dark:border-zinc-600"
        }`}
      >
        {busy ? <Spinner className="size-3" /> : task.completed && <CheckIcon className="size-3" strokeWidth={3} />}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3
            className={`font-medium break-words ${
              task.completed ? "text-zinc-400 line-through dark:text-zinc-500" : "text-zinc-900 dark:text-zinc-100"
            }`}
          >
            {task.title}
          </h3>
          <PriorityBadge priority={task.priority} />
        </div>
        {task.description && (
          <p className="mt-1 line-clamp-2 text-sm break-words text-zinc-500 dark:text-zinc-400">{task.description}</p>
        )}
        <p className="mt-2 text-xs text-zinc-400 dark:text-zinc-500">
          Created {dateFormatter.format(new Date(task.createdAt))}
          {task.completed && " · Completed"}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:opacity-60 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100">
        <button type="button" onClick={() => onEdit(task)} aria-label={`Edit "${task.title}"`} className={iconButton}>
          <PencilIcon className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(task)}
          aria-label={`Delete "${task.title}"`}
          className={`${iconButton} hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400`}
        >
          <TrashIcon className="size-4" />
        </button>
      </div>
    </li>
  );
}
