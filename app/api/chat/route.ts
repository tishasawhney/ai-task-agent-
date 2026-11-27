import type { NextRequest } from "next/server";
import { errorResponse, parseOrThrow } from "@/lib/errors";
import { runChat } from "@/lib/chat";
import { getAIConfig } from "@/lib/gemini";
import { ChatRequestSchema } from "@/lib/validation";

/**
 * POST /api/chat
 *
 * Request:  { "messages": [ { "role": "user", "content": "Hi!" }, … ] }
 * Response: { "message": { "role": "assistant", "content": "…" },
 *             "model": "gemini-3.5-flash-lite", "mode": "mock" | "live" }
 *
 * Flow: browser -> this route (server) -> Gemini (or the offline mock) -> browser.
 * The browser never talks to Gemini directly and never sees the API key.
 *
 * The server is "stateless": the browser sends the whole conversation each
 * time, because the model only knows what's in the current request.
 *
 * Phase 5: plain chat (no tools yet). Phase 6 passes task tools to runChat().
 */

const SYSTEM_INSTRUCTION = `You are the assistant inside "AI Task Agent", a task management app.
Be concise, friendly and practical. Help the user plan, prioritise and break down their work.
You cannot view or change the user's tasks yet; if asked to, explain that this ability is coming soon.`;

export async function POST(request: NextRequest) {
  try {
    // 1. Validate the input (400 for bad JSON or invalid messages).
    const body: unknown = await request.json();
    const { messages } = parseOrThrow(ChatRequestSchema, body);

    // 2. Read the AI settings (503 if AI_MODE is invalid).
    const { mode, model } = getAIConfig();

    // 3. Run the conversation (mock or live; errors become friendly AppErrors).
    const { text } = await runChat({ messages, systemInstruction: SYSTEM_INSTRUCTION });

    // 4. Same JSON shape as before, plus `mode` so it's always clear whether
    //    the reply came from the real AI or the offline mock.
    return Response.json({ message: { role: "assistant", content: text }, model, mode });
  } catch (error) {
    return errorResponse(error);
  }
}
