import type { Priority } from "@/lib/validation";
import { SearchIcon, XIcon } from "@/components/icons";
import { inputBase } from "@/components/styles";

export type StatusFilter = "all" | "pending" | "completed";
export type PriorityFilter = "ALL" | Priority;

type TaskToolbarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  priority: PriorityFilter;
  onPriorityChange: (value: PriorityFilter) => void;
  status: StatusFilter;
  onStatusChange: (value: StatusFilter) => void;
  onClear: () => void;
  shown: number;
  total: number;
};

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "completed", label: "Completed" },
];

/**
 * Search box + filters. This component holds NO state of its own: the values
 * come in as props and every change is reported back through a callback prop
 * (onSearchChange, …). The parent owns the state. This pattern is called
 * "lifting state up": the parent needs the filters to decide which tasks to show.
 */
export function TaskToolbar(props: TaskToolbarProps) {
  const { search, priority, status, shown, total } = props;
  const hasFilters = search !== "" || priority !== "ALL" || status !== "all";

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => props.onSearchChange(event.target.value)}
            placeholder="Search tasks by title…"
            aria-label="Search tasks by title"
            className={`${inputBase} pl-9`}
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <select
            value={priority}
            onChange={(event) => props.onPriorityChange(event.target.value as PriorityFilter)}
            aria-label="Filter by priority"
            className={`${inputBase} sm:w-40`}
          >
            <option value="ALL">All priorities</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <div role="group" aria-label="Filter by status" className="grid grid-cols-3 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800/80">
            {STATUS_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => props.onStatusChange(option.value)}
                aria-pressed={status === option.value}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  status === option.value
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-950 dark:text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex min-h-6 items-center justify-between text-sm text-zinc-500 dark:text-zinc-400">
        <p aria-live="polite">
          Showing <span className="font-medium text-zinc-900 dark:text-zinc-100">{shown}</span> of {total}{" "}
          {total === 1 ? "task" : "tasks"}
        </p>
        {hasFilters && (
          <button
            type="button"
            onClick={props.onClear}
            className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            <XIcon className="size-3.5" />
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
