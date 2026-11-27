"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";
import { AlertIcon, Spinner } from "@/components/icons";
import { ApiError, getErrorMessage, type Task, type TaskInput } from "@/lib/api-client";
import type { Priority } from "@/lib/validation";
import { buttonPrimary, buttonSecondary, inputBase, inputError, label } from "@/components/styles";

type TaskFormDialogProps = {
  /** The task to edit, or undefined to create a new one. */
  task?: Task;
  /** Saves the task. Throws an error if the server rejects it. */
  onSubmit: (input: TaskInput) => Promise<void>;
  onClose: () => void;
};

/**
 * One form for both creating and editing a task.
 *
 * useState: each input has a piece of state. Typing calls the setter
 * (e.g. setTitle), React re-renders, and the input shows the new value.
 * This is called a "controlled input": React state is the source of truth.
 */
export function TaskFormDialog({ task, onSubmit, onClose }: TaskFormDialogProps) {
  const isEdit = task !== undefined;

  // Initial values come from the task being edited (or blanks for a new task).
  // The parent gives this component a new `key` each time it opens, so these
  // initial values are always fresh.
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "MEDIUM");
  const [completed, setCompleted] = useState(task?.completed ?? false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});

  /** Remove a field's error message as soon as the user edits that field. */
  function clearFieldError(field: string) {
    if (!fieldErrors[field]) return;
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Stop the browser's default form behavior (a full page reload).
    event.preventDefault();

    // Quick client-side check for instant feedback. The server validates again,
    // because client checks can always be bypassed.
    if (title.trim() === "") {
      setFieldErrors({ title: ["Title cannot be empty"] });
      return;
    }

    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    try {
      await onSubmit({
        title,
        description: description.trim() === "" ? null : description,
        priority,
        ...(isEdit ? { completed } : {}),
      });
      // Success: the parent closes this dialog, so nothing else to do here.
    } catch (err) {
      setError(getErrorMessage(err));
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors);
      setSubmitting(false);
    }
  }

  const titleError = fieldErrors.title?.[0];
  const descriptionError = fieldErrors.description?.[0];

  return (
    <Modal
      title={isEdit ? "Edit task" : "New task"}
      description={isEdit ? "Update the details of this task." : "Add a task to your list."}
      onClose={onClose}
      dismissible={!submitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && (
          <div role="alert" className="flex gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            <p className="whitespace-pre-line">{error}</p>
          </div>
        )}

        <div>
          <label htmlFor="task-title" className={label}>
            Title <span className="text-rose-500">*</span>
          </label>
          <input
            id="task-title"
            value={title}
            // onChange fires on every keystroke; event.target.value is the new text.
            onChange={(event) => {
              setTitle(event.target.value);
              clearFieldError("title");
            }}
            maxLength={200}
            autoFocus
            disabled={submitting}
            placeholder="e.g. Prepare sprint demo"
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? "task-title-error" : undefined}
            className={`${inputBase} ${titleError ? inputError : ""}`}
          />
          {titleError && (
            <p id="task-title-error" className="mt-1.5 text-sm text-rose-600 dark:text-rose-400">
              {titleError}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="task-description" className={label}>
            Description <span className="font-normal text-zinc-400">(optional)</span>
          </label>
          <textarea
            id="task-description"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              clearFieldError("description");
            }}
            maxLength={2000}
            rows={3}
            disabled={submitting}
            placeholder="Add more details…"
            className={`${inputBase} resize-y ${descriptionError ? inputError : ""}`}
          />
          {descriptionError && (
            <p className="mt-1.5 text-sm text-rose-600 dark:text-rose-400">{descriptionError}</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="task-priority" className={label}>
              Priority
            </label>
            <select
              id="task-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value as Priority)}
              disabled={submitting}
              className={inputBase}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>

          {isEdit && (
            <div className="flex items-end">
              <label className="flex cursor-pointer items-center gap-2.5 pb-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={completed}
                  onChange={(event) => setCompleted(event.target.checked)}
                  disabled={submitting}
                  className="size-4 rounded border-zinc-300 accent-indigo-600"
                />
                Mark as completed
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={submitting} className={buttonSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={submitting} className={buttonPrimary}>
            {submitting && <Spinner />}
            {submitting ? "Saving…" : isEdit ? "Save changes" : "Create task"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
