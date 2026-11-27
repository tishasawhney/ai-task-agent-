"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import * as api from "@/lib/api-client";
import type { ChatMessagePayload, ToolCallSummary } from "@/lib/api-client";
import { FormattedText } from "@/components/FormattedText";
import { AlertIcon, CheckIcon, RefreshIcon, SendIcon, SparklesIcon, Spinner, TrashIcon, XIcon } from "@/components/icons";
import { buttonDanger, buttonSecondary, iconButton } from "@/components/styles";

type ChatPanelProps = {
  open: boolean;
  onClose: () => void;
  /** Called after the agent (or a confirmed deletion) changed tasks, so the dashboard reloads. */
  onTasksChanged: () => void;
};

/** A deletion the AI requested, and what the user did about it. */
type Confirmation = {
  taskId: number;
  title: string;
  status: "pending" | "deleting" | "deleted" | "cancelled" | "failed";
  error?: string;
};

type UIMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolCallSummary[];
  confirmations?: Confirmation[];
};

const SUGGESTIONS = [
  "What tasks are still pending?",
  "Add a high-priority task to prepare the sprint demo",
  "Which tasks are high priority?",
];

const TOOL_LABELS: Record<string, string> = {
  get_tasks: "Looked up tasks",
  create_task: "Created a task",
  update_task: "Updated a task",
  delete_task: "Requested a deletion",
};

const MAX_HISTORY = 40; // the API accepts up to 50 messages

/**
 * Turn UI messages into the history the API expects. The server is stateless,
 * so we resend the conversation every time. We also tell the AI what the user
 * did with each deletion request, so it never assumes a task was (or wasn't) deleted.
 */
function toHistory(messages: UIMessage[]): ChatMessagePayload[] {
  const history = messages.map(({ role, content, confirmations }) => {
    const notes = (confirmations ?? []).map((c) => {
      const what = `the task "${c.title}" (id ${c.taskId})`;
      if (c.status === "deleted") return `(App note: the user confirmed and ${what} was deleted.)`;
      if (c.status === "cancelled") return `(App note: the user cancelled; ${what} was NOT deleted.)`;
      return `(App note: the user has not confirmed deleting ${what}; it still exists.)`;
    });
    return { role, content: [content, ...notes].join("\n\n") };
  });
  const recent = history.slice(-MAX_HISTORY);
  // Start the history with a user message.
  while (recent.length > 1 && recent[0].role !== "user") recent.shift();
  return recent;
}

export function ChatPanel({ open, onClose, onTasksChanged }: ChatPanelProps) {
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<{ mode: "mock" | "live"; model: string } | null>(null);

  const nextId = useRef(1);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Effect: keep the newest message in view.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, sending]);

  // Effect: focus the input whenever the panel opens.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || sending) return;

    const userMessage: UIMessage = { id: nextId.current++, role: "user", content };
    const conversation = [...messages, userMessage];
    setMessages(conversation); // show the user's message immediately
    setInput("");
    setError(null);
    setSending(true);

    try {
      const response = await api.sendChat(toHistory(conversation));
      setConnection({ mode: response.mode, model: response.model });
      setMessages((current) => [
        ...current,
        {
          id: nextId.current++,
          role: "assistant",
          content: response.message.content,
          toolCalls: response.toolCalls,
          confirmations: response.pendingConfirmations.map((p) => ({
            taskId: p.task.id,
            title: p.task.title,
            status: "pending" as const,
          })),
        },
      ]);
      // Create/update changed the database: reload the dashboard.
      if (response.toolCalls.some((call) => call.ok && (call.name === "create_task" || call.name === "update_task"))) {
        onTasksChanged();
      }
    } catch (err) {
      // Not sent: remove the message and put the text back so the user can retry.
      setMessages((current) => current.filter((m) => m.id !== userMessage.id));
      setInput(content);
      setError(api.getErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  function updateConfirmation(messageId: number, taskId: number, patch: Partial<Confirmation>) {
    setMessages((current) =>
      current.map((m) =>
        m.id !== messageId
          ? m
          : { ...m, confirmations: m.confirmations?.map((c) => (c.taskId === taskId ? { ...c, ...patch } : c)) },
      ),
    );
  }

  /** The human clicked "Delete": only now is the task actually deleted. */
  async function confirmDeletion(messageId: number, taskId: number) {
    updateConfirmation(messageId, taskId, { status: "deleting", error: undefined });
    try {
      await api.deleteTask(taskId); // the same REST endpoint the dashboard uses
      updateConfirmation(messageId, taskId, { status: "deleted" });
      onTasksChanged();
    } catch (err) {
      updateConfirmation(messageId, taskId, { status: "failed", error: api.getErrorMessage(err) });
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(input);
  }

  /** Enter sends; Shift+Enter makes a new line. */
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(input);
    }
  }

  function newChat() {
    setMessages([]);
    setError(null);
    setInput("");
    inputRef.current?.focus();
  }

  return (
    <aside
      id="assistant-panel"
      aria-label="AI assistant"
      // `inert` hides the closed panel from keyboard and screen readers.
      inert={!open}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      className={`fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-zinc-200 bg-white shadow-2xl transition-transform duration-200 dark:border-zinc-800 dark:bg-zinc-900 sm:w-[420px] xl:shadow-none ${
        open ? "translate-x-0" : "translate-x-full"
      }`}
    >
      {/* Header */}
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-zinc-200 px-4 dark:border-zinc-800">
        <div className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
          <SparklesIcon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">AI Assistant</h2>
          {connection ? (
            <p data-testid="ai-mode" className="flex items-center gap-1.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
              <span
                className={`size-1.5 rounded-full ${connection.mode === "live" ? "bg-emerald-500" : "bg-amber-500"}`}
                aria-hidden="true"
              />
              {connection.mode === "live" ? `Powered by Gemini · ${connection.model}` : "Demo mode"}
            </p>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Manage tasks by chatting</p>
          )}
        </div>
        <button type="button" onClick={newChat} disabled={sending || messages.length === 0} title="New chat" aria-label="New chat" className={`${iconButton} disabled:opacity-40`}>
          <RefreshIcon className="size-4" />
        </button>
        <button type="button" onClick={onClose} aria-label="Close assistant" className={iconButton}>
          <XIcon className="size-4" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5" aria-live="polite">
        {messages.length === 0 && !sending && (
          <div className="flex flex-col items-center gap-4 pt-6 text-center">
            <span className="rounded-full bg-indigo-50 p-3 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
              <SparklesIcon className="size-6" />
            </span>
            <div>
              <p className="font-medium">How can I help?</p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Ask about your tasks, or tell me to create, update or delete them.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void send(suggestion)}
                  className="rounded-lg border border-zinc-200 px-3 py-2 text-left text-sm text-zinc-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-indigo-500/40 dark:hover:bg-indigo-500/10"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) =>
          message.role === "user" ? (
            <div key={message.id} className="flex justify-end">
              <div data-testid="chat-user" className="max-w-[85%] rounded-2xl rounded-br-md bg-indigo-600 px-3.5 py-2 text-sm whitespace-pre-wrap break-words text-white">
                {message.content}
              </div>
            </div>
          ) : (
            <div key={message.id} className="space-y-2">
              <div data-testid="chat-assistant" className="max-w-[90%] rounded-2xl rounded-bl-md bg-zinc-100 px-3.5 py-2.5 text-sm text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100">
                <FormattedText text={message.content} />
              </div>

              {/* What the agent did */}
              {message.toolCalls && message.toolCalls.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {message.toolCalls.map((call, i) => (
                    <span
                      key={i}
                      data-testid="tool-chip"
                      title={call.error}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                        call.ok
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                          : "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
                      }`}
                    >
                      {call.ok ? <CheckIcon className="size-3" strokeWidth={3} /> : <XIcon className="size-3" strokeWidth={3} />}
                      {TOOL_LABELS[call.name] ?? call.name}
                      {!call.ok && " (failed)"}
                    </span>
                  ))}
                </div>
              )}

              {/* Deletion requests: nothing is deleted until the user clicks Delete */}
              {message.confirmations?.map((c) => (
                <div
                  key={c.taskId}
                  data-testid="delete-confirmation"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-500/40 dark:bg-amber-500/10"
                >
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">Delete “{c.title}”?</p>
                  {c.status === "pending" || c.status === "deleting" || c.status === "failed" ? (
                    <>
                      <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                        The assistant asked to delete this task. Nothing is deleted until you confirm.
                      </p>
                      {c.error && (
                        <p role="alert" className="mt-2 text-rose-600 dark:text-rose-400">
                          {c.error}
                        </p>
                      )}
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => updateConfirmation(message.id, c.taskId, { status: "cancelled", error: undefined })}
                          disabled={c.status === "deleting"}
                          className={`${buttonSecondary} px-3 py-1.5`}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void confirmDeletion(message.id, c.taskId)}
                          disabled={c.status === "deleting"}
                          className={`${buttonDanger} px-3 py-1.5`}
                        >
                          {c.status === "deleting" ? <Spinner /> : <TrashIcon className="size-4" />}
                          {c.status === "deleting" ? "Deleting…" : "Delete"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="mt-1 flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                      {c.status === "deleted" ? (
                        <>
                          <CheckIcon className="size-4 text-emerald-600" /> Deleted.
                        </>
                      ) : (
                        <>
                          <XIcon className="size-4" /> Cancelled. The task was kept.
                        </>
                      )}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ),
        )}

        {sending && (
          <div role="status" className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
            <span className="flex gap-1 rounded-2xl rounded-bl-md bg-zinc-100 px-3.5 py-3 dark:bg-zinc-800" aria-hidden="true">
              <span className="size-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.3s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.15s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-zinc-400" />
            </span>
            Thinking…
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Error + input */}
      <div className="shrink-0 border-t border-zinc-200 p-3 dark:border-zinc-800">
        {error && (
          <div role="alert" className="mb-2 flex gap-2 rounded-lg bg-rose-50 p-2.5 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            <p className="flex-1">
              Message not sent: {error}
            </p>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss error" className="opacity-70 hover:opacity-100">
              <XIcon className="size-4" />
            </button>
          </div>
        )}
        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            maxLength={4000}
            placeholder="Ask about your tasks…"
            aria-label="Message the AI assistant"
            className="block max-h-40 min-h-[2.75rem] w-full flex-1 resize-none rounded-xl border-0 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-900 ring-1 ring-inset ring-zinc-300 placeholder:text-zinc-400 focus:ring-2 focus:ring-indigo-500 focus:outline-none dark:bg-zinc-950 dark:text-zinc-100 dark:ring-zinc-700"
          />
          <button
            type="submit"
            disabled={sending || input.trim() === ""}
            aria-label="Send message"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {sending ? <Spinner /> : <SendIcon className="size-4" />}
          </button>
        </form>
        <p className="mt-1.5 px-1 text-[11px] text-zinc-400 dark:text-zinc-500">
          Enter to send · Shift+Enter for a new line · AI can make mistakes
        </p>
        {process.env.NEXT_PUBLIC_PUBLIC_DEMO === "true" && (
          <p className="mt-0.5 px-1 text-[11px] text-zinc-400 dark:text-zinc-500">
            Public demo: messages are processed by Google Gemini. Don&apos;t share personal or sensitive information.
          </p>
        )}
      </div>
    </aside>
  );
}
