import type { NextRequest } from "next/server";
import { errorResponse, parseOrThrow } from "@/lib/errors";
import { runChat } from "@/lib/chat";
import { getAIConfig } from "@/lib/gemini";
import { AGENT_INSTRUCTION, TASK_TOOLS, getPendingConfirmations } from "@/lib/agent";
import { ChatRequestSchema } from "@/lib/validation";
import { RATE_LIMITS, enforceRateLimit } from "@/lib/rate-limit";

/**
 * POST /api/chat: talk to the AI task agent.
 *
 * Request:  { "messages": [ { "role": "user", "content": "Add a task to call Sam" }, … ] }
 * Response: {
 *   "message": { "role": "assistant", "content": "Done! I created …" },
 *   "model": "gemini-3.5-flash-lite",
 *   "mode": "mock" | "live",
 *   "toolCalls": [ { "name": "create_task", "ok": true }, … ],        // what the agent did
 *   "pendingConfirmations": [ { "type": "delete_task", "task": { "id": 3, "title": "…" } } ]
 * }
 *
 * - toolCalls lets the UI refresh the dashboard after the agent changes tasks.
 * - pendingConfirmations: deletions the AI REQUESTED. Nothing is deleted until
 *   the user confirms in the UI, which calls DELETE /api/tasks/:id.
 *
 * Flow: browser -> this route -> Gemini (or the offline mock) <-> task tools -> browser.
 * The browser never talks to Gemini directly and never sees the API key.
 */

export async function POST(request: NextRequest) {
  try {
    // 0. Public demo protection: limit AI messages per visitor (429 when exceeded).
    await enforceRateLimit(request, RATE_LIMITS.chatPerMinute, RATE_LIMITS.chatPerDay);

    // 1. Validate the input (400 for bad JSON or invalid messages).
    const body: unknown = await request.json();
    const { messages } = parseOrThrow(ChatRequestSchema, body);

    // 2. Read the AI settings (503 if AI_MODE is invalid).
    const { mode, model } = getAIConfig();

    // 3. Run the agent: the model may call tools for several rounds before answering.
    const { text, toolCalls } = await runChat({
      messages,
      systemInstruction: AGENT_INSTRUCTION,
      tools: TASK_TOOLS,
      maxRounds: 6,
    });

    // 4. Reply. Tool results stay on the server; the UI only needs a summary.
    return Response.json({
      message: { role: "assistant", content: text },
      model,
      mode,
      toolCalls: toolCalls.map(({ name, ok, error }) => ({ name, ok, ...(error ? { error } : {}) })),
      pendingConfirmations: getPendingConfirmations(toolCalls),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
