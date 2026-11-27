import type { ErrorBody } from "@/lib/errors";
import type { Priority } from "@/lib/validation";

/**
 * Browser-side helpers for our REST API. Components never call fetch()
 * directly; they call these functions. One place to handle JSON, errors and
 * network failures means every component behaves the same way.
 *
 * Note the `import type` above: only TypeScript types are imported, so no
 * server code (Prisma, Zod schemas) is ever bundled into the browser.
 */

/** A task as it arrives over HTTP. Dates are ISO strings in JSON, not Date objects. */
export type Task = {
  id: number;
  title: string;
  description: string | null;
  priority: Priority;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TaskInput = {
  title?: string;
  description?: string | null;
  priority?: Priority;
  completed?: boolean;
};

/** An error with the HTTP status and per-field messages from our API. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly fieldErrors: Record<string, string[] | undefined> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Send a request and return the parsed JSON, or throw an ApiError.
 * fetch() only rejects on network failure; HTTP errors like 400/404 still
 * "succeed", so we must check `response.ok` ourselves.
 */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: init.body ? { "Content-Type": "application/json" } : undefined,
    });
  } catch {
    throw new ApiError("Could not reach the server. Check that the app is running.", 0);
  }

  // Parse JSON safely: a crashed server may return HTML or nothing at all.
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const body = data as Partial<ErrorBody> | null;
    const details = body?.error?.details as
      | { fieldErrors?: Record<string, string[] | undefined> }
      | undefined;
    throw new ApiError(
      body?.error?.message ?? `Request failed with status ${response.status}`,
      response.status,
      details?.fieldErrors,
    );
  }

  return data as T;
}

export async function fetchTasks(): Promise<Task[]> {
  const data = await request<{ tasks: Task[] }>("/api/tasks");
  return data.tasks;
}

export async function createTask(input: TaskInput): Promise<Task> {
  const data = await request<{ task: Task }>("/api/tasks", {
    method: "POST",
    body: JSON.stringify(input), // JS object -> JSON text for the request body
  });
  return data.task;
}

export async function updateTask(id: number, input: TaskInput): Promise<Task> {
  const data = await request<{ task: Task }>(`/api/tasks/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return data.task;
}

export async function deleteTask(id: number): Promise<Task> {
  const data = await request<{ task: Task }>(`/api/tasks/${id}`, { method: "DELETE" });
  return data.task;
}

// ---------------- AI chat ----------------

/** One message of the conversation, as POST /api/chat expects it. */
export type ChatMessagePayload = { role: "user" | "assistant"; content: string };

/** What the agent did during a reply (results stay on the server). */
export type ToolCallSummary = { name: string; ok: boolean; error?: string };

/** A deletion the AI requested; nothing is deleted until the user confirms. */
export type PendingConfirmation = { type: "delete_task"; task: { id: number; title: string } };

export type ChatResponse = {
  message: { role: "assistant"; content: string };
  model: string;
  mode: "mock" | "live";
  toolCalls: ToolCallSummary[];
  pendingConfirmations: PendingConfirmation[];
};

/**
 * Send the whole conversation to the AI agent. The server is stateless, so
 * the browser keeps the history and sends it every time.
 */
export async function sendChat(messages: ChatMessagePayload[]): Promise<ChatResponse> {
  return request<ChatResponse>("/api/chat", {
    method: "POST",
    body: JSON.stringify({ messages }),
  });
}

/** Turn any thrown value into a message we can show to the user. */
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}
