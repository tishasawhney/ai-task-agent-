"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import { AlertIcon, Spinner } from "@/components/icons";
import { getErrorMessage, type Task } from "@/lib/api-client";
import { buttonDanger, buttonSecondary } from "@/components/styles";

type ConfirmDeleteDialogProps = {
  task: Task;
  onConfirm: () => Promise<void>;
  onClose: () => void;
};

/** Asks "are you sure?" before deleting. Nothing is deleted until the user confirms. */
export function ConfirmDeleteDialog({ task, onConfirm, onClose }: ConfirmDeleteDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setDeleting(true);
    setError(null);
    try {
      await onConfirm(); // on success the parent closes this dialog
    } catch (err) {
      setError(getErrorMessage(err));
      setDeleting(false);
    }
  }

  return (
    <Modal title="Delete task?" onClose={onClose} dismissible={!deleting}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        <span className="font-medium text-zinc-900 dark:text-zinc-100">“{task.title}”</span> will be
        permanently deleted. This can’t be undone.
      </p>

      {error && (
        <div role="alert" className="mt-4 flex gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} disabled={deleting} className={buttonSecondary}>
          Cancel
        </button>
        <button type="button" onClick={handleConfirm} disabled={deleting} className={buttonDanger}>
          {deleting && <Spinner />}
          {deleting ? "Deleting…" : "Delete task"}
        </button>
      </div>
    </Modal>
  );
}
