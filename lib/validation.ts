import { z } from "zod";

/**
 * Zod schemas = runtime validation rules for every piece of data that enters
 * our server (from the browser OR from the AI). TypeScript types disappear at
 * runtime; Zod checks the actual values and gives us typed, cleaned data back.
 */

export const PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;

/**
 * Priority accepts any casing ("high", "High", "HIGH") and normalises it to
 * uppercase. Forgiving input matters for the AI, which may not match our casing.
 */
export const PrioritySchema = z
  .string({ error: "Priority must be a string" })
  .trim()
  .toUpperCase()
  .pipe(z.enum(PRIORITIES, { error: "Priority must be LOW, MEDIUM or HIGH" }));

/**
 * Task IDs arrive as strings from URLs ("/api/tasks/3") and as numbers from
 * JSON. z.coerce.number() converts "3" -> 3, then we require a positive integer.
 */
export const TaskIdSchema = z.coerce
  .number({ error: "Task id must be a number" })
  .int("Task id must be a whole number")
  .positive("Task id must be positive");

const TitleSchema = z
  .string({ error: "Title is required" })
  .trim()
  .min(1, "Title cannot be empty")
  .max(200, "Title must be 200 characters or fewer");

/** Optional description. An empty/whitespace string is stored as null. */
const DescriptionSchema = z
  .string({ error: "Description must be a string" })
  .trim()
  .max(2000, "Description must be 2000 characters or fewer")
  .transform((value) => (value === "" ? null : value))
  .nullable();

const CompletedSchema = z.boolean({ error: "Completed must be true or false" });

/**
 * Creating a task: title is required, everything else optional.
 * strictObject rejects unknown keys, so a typo like { "complete": true }
 * produces a clear error instead of being silently ignored.
 */
export const CreateTaskSchema = z.strictObject({
  title: TitleSchema,
  description: DescriptionSchema.optional(),
  priority: PrioritySchema.optional(), // database default: MEDIUM
  completed: CompletedSchema.optional(), // database default: false
});

/** Updating a task: every field optional, but at least one must be present. */
export const UpdateTaskSchema = z
  .strictObject({
    title: TitleSchema.optional(),
    description: DescriptionSchema.optional(),
    priority: PrioritySchema.optional(),
    completed: CompletedSchema.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    error: "Provide at least one field to update",
  });

/** Filters for listing tasks. All optional; no filters = all tasks. */
export const TaskFilterSchema = z.strictObject({
  completed: CompletedSchema.optional(),
  priority: PrioritySchema.optional(),
  search: z.string().trim().max(200, "Search must be 200 characters or fewer").optional(),
});

/**
 * Chat request from the browser: the conversation so far.
 * Only "user" and "assistant" roles are accepted. The browser may NOT send
 * "system"/"developer" messages: those carry our instructions to the AI, and
 * letting a client inject them would let anyone rewrite the assistant's rules.
 */
export const ChatMessageSchema = z.strictObject({
  role: z.enum(["user", "assistant"], { error: 'Message role must be "user" or "assistant"' }),
  content: z
    .string({ error: "Message content must be a string" })
    .trim()
    .min(1, "Message cannot be empty")
    .max(4000, "Message must be 4000 characters or fewer"),
});

export const ChatRequestSchema = z
  .strictObject({
    messages: z
      .array(ChatMessageSchema, { error: "messages must be an array" })
      .min(1, "Send at least one message")
      .max(50, "Conversation is too long (max 50 messages). Start a new chat."),
  })
  .refine((body) => body.messages.at(-1)?.role === "user", {
    error: "The last message must be from the user",
    path: ["messages"],
  });

// Types inferred from the schemas: one source of truth, no duplicate interfaces.
// z.input = what callers may send; z.output = cleaned data after validation.
export type Priority = (typeof PRIORITIES)[number];
export type CreateTaskInput = z.input<typeof CreateTaskSchema>;
export type UpdateTaskInput = z.input<typeof UpdateTaskSchema>;
export type TaskFilters = z.input<typeof TaskFilterSchema>;
export type ChatMessage = z.output<typeof ChatMessageSchema>;
