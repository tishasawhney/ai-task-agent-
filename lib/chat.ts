import "server-only";

import type { Content, FunctionDeclaration, Part } from "@google/genai";
import { AppError, toErrorBody } from "@/lib/errors";
import { generateTurn } from "@/lib/gemini";
import type { ChatMessage } from "@/lib/validation";

/**
 * The conversation engine, including the TOOL-CALLING LOOP that Phase 6's
 * agent will use. It works the same in mock and live mode.
 *
 * How native function calling works:
 *  1. We send the conversation + a list of tool declarations (name, description,
 *     JSON schema of the arguments).
 *  2. The model either answers with text (done), or replies with one or more
 *     "functionCall" parts: "please run get_tasks with {completed:false}".
 *  3. WE run those functions (the model never touches our database directly),
 *     then send the results back as "functionResponse" parts.
 *  4. Repeat until the model answers with text, or we hit maxRounds.
 */

/** A tool the AI may call: its declaration for Gemini + the server code that runs it. */
export type AgentTool = {
  declaration: FunctionDeclaration & { name: string };
  /** Receives the model's raw arguments. Must validate them (e.g. with Zod). */
  execute: (args: Record<string, unknown>) => Promise<unknown>;
};

/** A record of every tool call, returned to the caller (e.g. so the UI can refresh). */
export type ToolCallRecord = {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  result?: unknown;
  error?: string;
};

export type ChatResult = { text: string; toolCalls: ToolCallRecord[]; rounds: number };

/** Our chat roles -> Gemini roles. Gemini calls the assistant "model". */
function toGeminiContents(messages: ChatMessage[]): Content[] {
  return messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));
}

export async function runChat({
  messages,
  systemInstruction,
  tools = [],
  maxRounds = 5,
}: {
  messages: ChatMessage[];
  systemInstruction: string;
  tools?: AgentTool[];
  maxRounds?: number;
}): Promise<ChatResult> {
  const contents = toGeminiContents(messages);
  const toolsByName = new Map(tools.map((tool) => [tool.declaration.name, tool]));
  const toolCalls: ToolCallRecord[] = [];

  for (let round = 1; round <= maxRounds; round++) {
    const turn = await generateTurn({
      contents,
      systemInstruction,
      tools: tools.map((tool) => tool.declaration),
    });

    // No tool requests: this is the final answer.
    if (turn.functionCalls.length === 0) {
      if (!turn.text.trim()) {
        throw new AppError(502, "AI_SERVICE_ERROR", "The AI returned an empty response. Please try again.");
      }
      return { text: turn.text, toolCalls, rounds: round };
    }

    // Keep the model's turn exactly as returned (Gemini needs its thought
    // signatures back in the next request), then run every requested tool.
    contents.push(turn.content);
    const responseParts: Part[] = [];

    for (const call of turn.functionCalls) {
      const name = call.name ?? "";
      const args = call.args ?? {};
      const tool = toolsByName.get(name);
      let response: Record<string, unknown>;

      if (!tool) {
        response = { error: `Unknown tool "${name}".` };
        toolCalls.push({ name, args, ok: false, error: response.error as string });
      } else {
        try {
          const result = await tool.execute(args);
          response = { result };
          toolCalls.push({ name, args, ok: true, result });
        } catch (error) {
          // Send the error message back to the model so it can fix its
          // arguments or explain the problem. (Unexpected errors are logged
          // server-side and replaced with a generic message by toErrorBody.)
          const message = toErrorBody(error).body.error.message;
          response = { error: message };
          toolCalls.push({ name, args, ok: false, error: message });
        }
      }
      responseParts.push({ functionResponse: { id: call.id, name, response } });
    }

    // Tool results go back to the model as a "user" turn.
    contents.push({ role: "user", parts: responseParts });
  }

  throw new AppError(
    502,
    "AI_SERVICE_ERROR",
    `The AI needed more than ${maxRounds} steps to answer. Try a simpler or more specific request.`,
  );
}
