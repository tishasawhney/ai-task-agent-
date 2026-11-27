import { z } from "zod";

/**
 * Every error our API returns has the same JSON shape:
 *
 *   { "error": { "code": "NOT_FOUND", "message": "Task 42 not found", "details": … } }
 *
 * A predictable shape means the frontend (and the AI agent) can always read
 * error.message without guessing.
 */
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_JSON"
  | "NOT_FOUND"
  | "INTERNAL_ERROR"
  | "AI_NOT_CONFIGURED" // AI settings missing or invalid on the server (e.g. GEMINI_API_KEY)
  | "AI_SERVICE_ERROR" // the AI provider rejected the request, rate-limited us, or was unreachable
  | "RATE_LIMITED" // this visitor sent too many requests (public demo protection)
  | "LIMIT_REACHED"; // a demo capacity limit, e.g. maximum number of tasks

export type ErrorBody = {
  error: { code: ErrorCode; message: string; details?: unknown };
};

/** Base class for errors we throw on purpose, each carrying its HTTP status. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(404, "NOT_FOUND", message);
    this.name = "NotFoundError";
  }
}

export class ValidationError extends AppError {
  constructor(zodError: z.ZodError) {
    // prettifyError -> one human-readable string (great for the UI and the AI).
    // flattenError -> per-field messages, e.g. { fieldErrors: { title: ["Title cannot be empty"] } }.
    super(400, "VALIDATION_ERROR", z.prettifyError(zodError), z.flattenError(zodError));
    this.name = "ValidationError";
  }
}

/**
 * Validate `input` against `schema`. Returns typed, cleaned data or throws a
 * ValidationError. safeParse never throws by itself, so we decide how to fail.
 */
export function parseOrThrow<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw new ValidationError(result.error);
  return result.data;
}

/** Convert any thrown value into the standard { error } body and an HTTP status. */
export function toErrorBody(error: unknown): { status: number; body: ErrorBody } {
  if (error instanceof AppError) {
    return {
      status: error.status,
      body: { error: { code: error.code, message: error.message, details: error.details } },
    };
  }

  // request.json() throws a SyntaxError when the body is not valid JSON.
  if (error instanceof SyntaxError) {
    return {
      status: 400,
      body: { error: { code: "INVALID_JSON", message: "Request body must be valid JSON" } },
    };
  }

  // Anything else is a bug or an outage. Log the real cause on the server, but
  // never leak internals (stack traces, SQL, file paths) to the client.
  console.error("Unexpected error:", error);
  return {
    status: 500,
    body: { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } },
  };
}

/** Route Handler helper: turn any error into a JSON Response. */
export function errorResponse(error: unknown): Response {
  const { status, body } = toErrorBody(error);
  return Response.json(body, { status });
}
