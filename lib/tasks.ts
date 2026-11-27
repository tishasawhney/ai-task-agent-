import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError, NotFoundError, parseOrThrow } from "@/lib/errors";
import {
  CreateTaskSchema,
  TaskFilterSchema,
  TaskIdSchema,
  UpdateTaskSchema,
} from "@/lib/validation";

/**
 * The task service: the ONLY place that reads or writes tasks.
 *
 * Both the REST API routes and the AI agent call these functions.
 * Every function accepts `unknown` input and validates it with Zod first,
 * so no caller (human, browser or AI) can skip validation.
 */

/**
 * Prisma error code P2025 = "the record you tried to update/delete doesn't exist".
 * We check existence before writing, so this is a safety net for the rare case
 * where a task is deleted between that check and the write.
 */
function isRecordNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}

/** List tasks, optionally filtered. Incomplete tasks first, then newest first. */
export async function listTasks(filters: unknown = {}) {
  const { completed, priority, search } = parseOrThrow(TaskFilterSchema, filters);

  return prisma.task.findMany({
    where: {
      completed, // undefined = no filter (Prisma ignores undefined values)
      priority,
      ...(search
        ? {
            OR: [
              { title: { contains: search } }, // SQLite LIKE: case-insensitive for English letters
              { description: { contains: search } },
            ],
          }
        : {}),
    },
    orderBy: [{ completed: "asc" }, { createdAt: "desc" }],
  });
}

/** Get one task by id, or throw NotFoundError (-> HTTP 404). */
export async function getTask(id: unknown) {
  const taskId = parseOrThrow(TaskIdSchema, id);
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) throw new NotFoundError(`Task ${taskId} not found`);
  return task;
}

/**
 * Maximum number of tasks the database may hold. Protects the public demo
 * from being flooded. Configurable with the MAX_TASKS environment variable.
 */
const MAX_TASKS = Number(process.env.MAX_TASKS) || 100;

/** Create a task from validated input. */
export async function createTask(input: unknown) {
  const data = parseOrThrow(CreateTaskSchema, input);
  if ((await prisma.task.count()) >= MAX_TASKS) {
    throw new AppError(
      409,
      "LIMIT_REACHED",
      `This demo holds at most ${MAX_TASKS} tasks. Delete some tasks before adding new ones.`,
    );
  }
  return prisma.task.create({ data });
}

/** Update only the fields provided. Throws NotFoundError if the id doesn't exist. */
export async function updateTask(id: unknown, input: unknown) {
  const taskId = parseOrThrow(TaskIdSchema, id);
  const data = parseOrThrow(UpdateTaskSchema, input);
  // Check first so a normal "not found" doesn't log a Prisma error in the terminal.
  await getTask(taskId);
  try {
    return await prisma.task.update({ where: { id: taskId }, data });
  } catch (error) {
    if (isRecordNotFound(error)) throw new NotFoundError(`Task ${taskId} not found`);
    throw error;
  }
}

/** Delete a task and return the deleted row. Throws NotFoundError if missing. */
export async function deleteTask(id: unknown) {
  const taskId = parseOrThrow(TaskIdSchema, id);
  await getTask(taskId);
  try {
    return await prisma.task.delete({ where: { id: taskId } });
  } catch (error) {
    if (isRecordNotFound(error)) throw new NotFoundError(`Task ${taskId} not found`);
    throw error;
  }
}
