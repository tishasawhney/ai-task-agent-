import type { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { deleteTask, getTask, updateTask } from "@/lib/tasks";
import { RATE_LIMITS, enforceRateLimit } from "@/lib/rate-limit";

/**
 * Route Handler for a single task: /api/tasks/:id
 *
 * The [id] folder is a dynamic segment: /api/tasks/7 gives params.id === "7".
 * In this Next.js version, params is a Promise, so we `await` it.
 * RouteContext<'/api/tasks/[id]'> is a global type Next.js generates for us,
 * giving `params` the correct shape ({ id: string }) with no manual typing.
 *
 * The id is still a string here; TaskIdSchema in the service converts and
 * validates it, so "abc" or "-1" become a 400 error.
 */

/** GET /api/tasks/:id */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/tasks/[id]">) {
  try {
    const { id } = await ctx.params;
    const task = await getTask(id);
    return Response.json({ task });
  } catch (error) {
    return errorResponse(error);
  }
}

/** PATCH /api/tasks/:id   body: any subset of { title, description, priority, completed } */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/tasks/[id]">) {
  try {
    await enforceRateLimit(request, RATE_LIMITS.writesPerMinute);
    const { id } = await ctx.params;
    const body: unknown = await request.json();
    const task = await updateTask(id, body);
    return Response.json({ task });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * DELETE /api/tasks/:id
 * Returns the deleted task so the UI (or AI) can say what was removed.
 * Confirmation happens BEFORE this request, in the UI dialog or the AI chat.
 */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/tasks/[id]">) {
  try {
    await enforceRateLimit(request, RATE_LIMITS.writesPerMinute);
    const { id } = await ctx.params;
    const task = await deleteTask(id);
    return Response.json({ task });
  } catch (error) {
    return errorResponse(error);
  }
}
