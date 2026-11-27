"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { XIcon } from "@/components/icons";

type ModalProps = {
  title: string;
  description?: string;
  onClose: () => void;
  /** Set false while saving, so Esc / backdrop clicks can't close mid-request. */
  dismissible?: boolean;
  children: ReactNode;
};

/**
 * Accessible modal built on the browser's native <dialog> element, which
 * gives us focus trapping, Esc-to-close and a backdrop for free.
 *
 * The parent shows the modal by rendering it and hides it by not rendering it:
 *   {isOpen && <Modal onClose={() => setIsOpen(false)}>…</Modal>}
 */
export function Modal({ title, description, onClose, dismissible = true, children }: ModalProps) {
  // useRef gives us a handle to the real DOM element after React renders it.
  const dialogRef = useRef<HTMLDialogElement>(null);

  // useEffect runs AFTER React puts the element on the page. A <dialog> must
  // be opened with showModal() (a DOM method), which is why we need an effect.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="modal-title"
      // Esc fires "cancel". Block it while saving; otherwise let it close.
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      // A click directly on <dialog> (not its content) means the backdrop was clicked.
      onClick={(event) => {
        if (event.target === dialogRef.current && dismissible) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-0 text-zinc-900 shadow-2xl ring-1 ring-zinc-900/10 backdrop:bg-zinc-950/60 backdrop:backdrop-blur-sm dark:bg-zinc-900 dark:text-zinc-100 dark:ring-white/10"
    >
      <div className="p-6">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={!dismissible}
            aria-label="Close"
            className="-m-1 rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <XIcon className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
