import type { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { createTask, listTasks } from "@/lib/tasks";
import { RATE_LIMITS, enforceRateLimit } from "@/lib/rate-limit";

/**
 * Route Handler for the collection URL: /api/tasks
 *
 * The folder path becomes the URL (app/api/tasks/route.ts -> /api/tasks), and
 * each exported function name handles that HTTP method.
 *
 * Route handlers stay thin: read the HTTP request, call the task service
 * (which validates), and turn the result or error into JSON.
 */

/**
 * GET /api/tasks?completed=false&priority=high&search=api
 * Query-string values are always text, so we convert "true"/"false" into
 * real booleans. Anything else (e.g. "maybe") is passed through unchanged so
 * Zod rejects it with a clear message. Unknown query params are ignored.
 */
export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const filters: Record<string, unknown> = {};

    const completed = params.get("completed");
    if (completed !== null) {
      filters.completed = completed === "true" ? true : completed === "false" ? false : completed;
    }
    const priority = params.get("priority");
    if (priority !== null) filters.priority = priority;
    const search = params.get("search");
    if (search) filters.search = search;

    const tasks = await listTasks(filters);
    return Response.json({ tasks });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * POST /api/tasks   body: { "title": "...", "description"?: "...", "priority"?: "HIGH", "completed"?: false }
 * request.json() throws a SyntaxError for invalid JSON, which errorResponse
 * turns into a 400 INVALID_JSON. 201 Created signals a new resource.
 */
export async function POST(request: NextRequest) {
  try {
    await enforceRateLimit(request, RATE_LIMITS.writesPerMinute);
    const body: unknown = await request.json();
    const task = await createTask(body);
    return Response.json({ task }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
