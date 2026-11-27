import { ApiError, type Content, type FunctionCall, type Part } from "@google/genai";
import type { GenerateRequest, ModelTurn } from "@/lib/gemini";

/**
 * MOCK MODE: a fake Gemini for offline development and tests (AI_MODE=mock).
 * No network, no API key, no cost. Replies always start with "[mock]" so they
 * can never be mistaken for real AI output.
 *
 * It returns the SAME shapes as the real SDK (Content, Part, FunctionCall,
 * ApiError), so the rest of the app runs exactly the same code in both modes.
 *
 * Special tags in the user's message control the mock:
 *   [mock-tool:get_tasks {"completed":false}]          call one tool (one round)
 *   [mock-tool:get_tasks {} ; get_tasks {"x":1}]       call two tools in the SAME round
 *   [mock-tool:a {}] [mock-tool:b {}]                  round 1 calls a, round 2 calls b
 *   [mock-tool-loop:get_tasks]                         keep calling forever (tests the round limit)
 *   [mock-error:quota|auth|forbidden|model|overloaded|timeout] simulate a Gemini API error
 * Without tags it simply echoes the message.
 */

const MOCK_ERRORS: Record<string, { status: number; word: string; message: string }> = {
  auth: { status: 400, word: "INVALID_ARGUMENT", message: "API key not valid. Please pass a valid API key." },
  forbidden: { status: 403, word: "PERMISSION_DENIED", message: "Permission denied." },
  model: { status: 404, word: "NOT_FOUND", message: "Model not found." },
  quota: { status: 429, word: "RESOURCE_EXHAUSTED", message: "Quota exceeded." },
  overloaded: { status: 503, word: "UNAVAILABLE", message: "The model is overloaded." },
  // Same status and status word Gemini returned in our live test.
  timeout: { status: 504, word: "DEADLINE_EXCEEDED", message: "Deadline expired before operation could complete." },
};

function textOf(content: Content): string {
  return (content.parts ?? []).map((part) => part.text ?? "").join("");
}

/** Parse "name {json} ; name2 {json}" into function calls. */
function parseCalls(spec: string, round: number): FunctionCall[] {
  return spec.split(/\s*;\s*/).map((entry, index) => {
    const match = /^([\w-]+)\s*(\{[\s\S]*\})?$/.exec(entry.trim());
    let args: Record<string, unknown> = {};
    try {
      args = match?.[2] ? (JSON.parse(match[2]) as Record<string, unknown>) : {};
    } catch {
      args = {}; // invalid JSON in a test tag: call with no arguments
    }
    return { id: `mock-call-${round}-${index + 1}`, name: match?.[1] ?? entry.trim(), args };
  });
}

function reply(parts: Part[]): ModelTurn {
  const content: Content = { role: "model", parts };
  return {
    content,
    text: parts.map((part) => part.text ?? "").join(""),
    functionCalls: parts.flatMap((part) => (part.functionCall ? [part.functionCall] : [])),
  };
}

export async function generateMockTurn({ contents, systemInstruction, tools = [] }: GenerateRequest): Promise<ModelTurn> {
  // The human's latest message, and how many tool rounds happened since then.
  const lastUserIndex = contents.findLastIndex(
    (content) => content.role === "user" && (content.parts ?? []).some((part) => typeof part.text === "string"),
  );
  const userText = lastUserIndex >= 0 ? textOf(contents[lastUserIndex]) : "";
  const afterUser = contents.slice(lastUserIndex + 1);
  const toolRoundsDone = afterUser.filter((c) => (c.parts ?? []).some((p) => p.functionResponse)).length;

  // Simulated API errors are thrown exactly like the real SDK throws them.
  const errorTag = /\[mock-error:(\w+)\]/.exec(userText)?.[1];
  if (errorTag && MOCK_ERRORS[errorTag]) {
    const { status, word, message } = MOCK_ERRORS[errorTag];
    throw new ApiError({ status, message: JSON.stringify({ error: { code: status, status: word, message } }) });
  }

  // A real model can only call tools it was given, so tags are ignored without tools.
  if (tools.length > 0) {
    const loopTool = /\[mock-tool-loop:([\w-]+)\]/.exec(userText)?.[1];
    if (loopTool) {
      return reply([{ functionCall: { id: `mock-call-${toolRoundsDone + 1}-1`, name: loopTool, args: {} } }]);
    }
    const rounds = [...userText.matchAll(/\[mock-tool:([^\]]+)\]/g)].map((m, i) => parseCalls(m[1], i + 1));
    if (toolRoundsDone < rounds.length) {
      return reply(rounds[toolRoundsDone].map((functionCall) => ({ functionCall })));
    }
  }

  // After tool calls: summarise what the tools returned (like a real model would).
  if (toolRoundsDone > 0) {
    const responses = afterUser
      .flatMap((c) => c.parts ?? [])
      .flatMap((p) => (p.functionResponse ? [p.functionResponse] : []));
    const summary = responses
      .map((r) => `${r.name} → ${JSON.stringify(r.response).slice(0, 200)}`)
      .join("; ");
    return reply([{ text: `[mock] Finished ${toolRoundsDone} tool round(s). Results: ${summary}` }]);
  }

  // Default: echo, proving history and system instruction arrived.
  const turns = contents.filter((c) => (c.parts ?? []).some((p) => typeof p.text === "string")).length;
  return reply([
    {
      text: `[mock] You said: "${userText}". I received ${turns} message(s) of history; system instruction ${
        systemInstruction ? "received" : "missing"
      }.`,
    },
  ]);
}
