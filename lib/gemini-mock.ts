import { ApiError, type Content, type FunctionCall, type FunctionResponse, type Part } from "@google/genai";
import type { GenerateRequest, ModelTurn } from "@/lib/gemini";

/**
 * MOCK MODE (AI_MODE=mock): an offline stand-in for Gemini.
 * No network, no API key, no cost.
 *
 * It behaves like a small rule-based assistant:
 *  - small talk: greetings, "how are you", "what can you do", thanks, goodbye
 *  - task requests: it calls the SAME tools Gemini would (create_task, get_tasks,
 *    update_task, delete_task), then writes a natural reply from the real results
 *
 * It returns Gemini's own shapes (Content, Part, FunctionCall, ApiError), so the
 * rest of the app runs the exact same code in mock and live mode. Replies never
 * mention that they are mocked; the API's `mode` field says so internally.
 *
 * Developer test tags (used by automated tests, never needed by users):
 *   [mock-tool:name {json}]              force a tool call (";" = parallel, repeat tag = next round)
 *   [mock-tool-loop:name]                call a tool forever (tests the round limit)
 *   [mock-error:quota|auth|forbidden|model|overloaded|timeout]  simulate a Gemini API error
 */

// ---------------------------------------------------------------------------
// Simulated Gemini errors
// ---------------------------------------------------------------------------

const MOCK_ERRORS: Record<string, { status: number; word: string; message: string }> = {
  auth: { status: 400, word: "INVALID_ARGUMENT", message: "API key not valid. Please pass a valid API key." },
  forbidden: { status: 403, word: "PERMISSION_DENIED", message: "Permission denied." },
  model: { status: 404, word: "NOT_FOUND", message: "Model not found." },
  quota: { status: 429, word: "RESOURCE_EXHAUSTED", message: "Quota exceeded." },
  overloaded: { status: 503, word: "UNAVAILABLE", message: "The model is overloaded." },
  timeout: { status: 504, word: "DEADLINE_EXCEEDED", message: "Deadline expired before operation could complete." },
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

type TaskSummary = { id: number; title: string; priority: string; completed: boolean };

function textOf(content: Content): string {
  return (content.parts ?? []).map((part) => part.text ?? "").join("");
}

function reply(parts: Part[]): ModelTurn {
  return {
    content: { role: "model", parts },
    text: parts.map((part) => part.text ?? "").join(""),
    functionCalls: parts.flatMap((part) => (part.functionCall ? [part.functionCall] : [])),
  };
}

const say = (text: string) => reply([{ text }]);

let callCounter = 0;
function call(name: string, args: Record<string, unknown>): ModelTurn {
  callCounter += 1;
  return reply([{ functionCall: { id: `mock-call-${callCounter}`, name, args } }]);
}

/** "Learn react." -> "Learn react" with a capital first letter. */
function cleanTitle(raw: string): string {
  const title = raw
    .replace(/\s*[,(]?\s*(with|as|at)?\s*(a\s+)?(high|medium|low|urgent)[- ]?priority\)?/gi, "")
    .replace(/^["“'\s]+|["”'\s.!?]+$/g, "")
    .trim();
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** Search text for a task the user refers to: "the dashboard task" -> "dashboard". */
function cleanTarget(raw: string): string {
  return raw
    .replace(/^["“'\s]+|["”'\s.!?]+$/g, "")
    .replace(/^(the|my|a|an)\s+/i, "")
    .replace(/\s+task$/i, "")
    .trim();
}

/** Zod messages look like "✖ Title cannot be empty\n  → at title"; keep just the reasons. */
function friendlyError(message: string): string {
  const reasons = message
    .split("\n")
    .filter((line) => line.trim().startsWith("✖"))
    .map((line) => line.replace("✖", "").trim());
  return reasons.length > 0 ? reasons.join("; ") : message;
}

function priorityLabel(priority: string): string {
  return priority.charAt(0) + priority.slice(1).toLowerCase(); // HIGH -> High
}

function priorityFrom(text: string): "HIGH" | "MEDIUM" | "LOW" | undefined {
  if (/high[- ]?priority|urgent|important|critical|asap/i.test(text)) return "HIGH";
  if (/low[- ]?priority/i.test(text)) return "LOW";
  if (/(medium|normal)[- ]?priority/i.test(text)) return "MEDIUM";
  return undefined;
}

// ---------------------------------------------------------------------------
// Understanding the user's message
// ---------------------------------------------------------------------------

type Intent =
  | { kind: "create"; title: string; priority?: string }
  | { kind: "list"; filters: Record<string, unknown> }
  | { kind: "complete"; target: string }
  | { kind: "delete"; target: string }
  | { kind: "chat" };

function detectIntent(text: string): Intent {
  const t = text.toLowerCase().trim();
  const mentionsTasks = /\b(tasks?|todos?|to-dos?)\b/.test(t);

  // Delete: "delete the task about the dashboard"
  const del = /\b(?:delete|remove)\s+(?:the\s+)?(?:task\s+)?(?:about|called|named|titled)?\s*(.+)$/i.exec(text);
  if (del && cleanTarget(del[1])) return { kind: "delete", target: cleanTarget(del[1]) };

  // Complete: "mark learn react as done", "complete the dashboard task"
  const mark = /\bmark\s+(?:the\s+)?(?:task\s+)?(.+?)\s+(?:as\s+)?(?:done|complete|completed|finished)\b/i.exec(text);
  const finish = /\b(?:complete|finish|tick off|check off)\s+(?:the\s+)?(?:task\s+)?(.+)$/i.exec(text);
  const target = mark?.[1] ?? finish?.[1];
  if (target && cleanTarget(target)) return { kind: "complete", target: cleanTarget(target) };

  // Create: "add a high-priority task to learn React", "remind me to call Sam"
  if (/\b(add|create|make|new)\b/.test(t) && mentionsTasks) {
    const m = /\b(?:task|todo|to-do)\s*(?:to|for|called|named|titled|:|-)?\s+(.+)$/i.exec(text);
    return { kind: "create", title: m ? cleanTitle(m[1]) : "", priority: priorityFrom(text) };
  }
  const remind = /\bremind me to\s+(.+)$/i.exec(text);
  if (remind) return { kind: "create", title: cleanTitle(remind[1]), priority: priorityFrom(text) };

  // List: "show my pending tasks", "which tasks are high priority?"
  if ((mentionsTasks && /\b(show|list|see|view|display|get|what|which|any|how many|my)\b/.test(t)) || /^(pending|todo)\b/.test(t)) {
    const filters: Record<string, unknown> = {};
    if (/\b(pending|open|incomplete|remaining|left|to do|unfinished|outstanding)\b/.test(t)) filters.completed = false;
    else if (/\b(completed|done|finished)\b/.test(t)) filters.completed = true;
    const priority = /\b(high|medium|low)\b/.test(t) ? priorityFrom(t.replace(/\b(high|medium|low)\b(?![- ]?priority)/, "$1 priority")) : undefined;
    if (priority) filters.priority = priority;
    return { kind: "list", filters };
  }

  return { kind: "chat" };
}

/** Friendly small talk for messages that aren't task requests. */
function smallTalk(text: string): string {
  const t = text.toLowerCase().trim();
  const greeting = /^(hi|hello|hey|hiya|howdy|yo|greetings|good (morning|afternoon|evening))\b/.test(t);
  const howAreYou = /how are (you|u)|how's it going|how is it going|how are things|how do you do/.test(t);

  if (greeting && howAreYou) {
    return "Hello! 👋 I'm doing great, thanks for asking. How about you? I'm ready to help you plan and organise your tasks whenever you are.";
  }
  if (howAreYou) {
    return "I'm doing great, thanks for asking! 😊 Ready to help you stay on top of your tasks. What would you like to do?";
  }
  if (/what (can|do) you do|what are you (able|capable)|how (can|do) (you|i) (help|use)|^help\b|who are you|what are you\b/.test(t)) {
    return [
      "I'm your AI task assistant. Here's what I can do for you:",
      "- **Create tasks**: “Add a high-priority task to learn React”",
      "- **Find tasks**: “Show my pending tasks”",
      "- **Update tasks**: “Mark learn React as done”",
      "- **Delete tasks**: “Delete the task about the dashboard” (I'll always ask you to confirm first)",
      "",
      "What would you like to start with?",
    ].join("\n");
  }
  if (/\b(thanks|thank you|thank u|thx|ty|cheers|appreciate it)\b/.test(t)) {
    return "You're welcome! 😊 Let me know if there's anything else I can help with.";
  }
  if (/\b(bye|goodbye|see you|see ya|good night)\b/.test(t)) {
    return "Bye for now! 👋 Good luck with your tasks.";
  }
  if (greeting) {
    return "Hey! 👋 Welcome back. I'm your AI task assistant. How can I help you today?";
  }
  return "I'm here to help with your tasks: I can create, find, update and delete them. Try something like “Add a task to call Sam” or “Show my pending tasks”.";
}

// ---------------------------------------------------------------------------
// Turning tool results into natural replies
// ---------------------------------------------------------------------------

function describeList(args: Record<string, unknown>, result: { count: number; tasks: TaskSummary[] }): string {
  const { completed, priority, search } = args as { completed?: boolean; priority?: string; search?: string };
  const what = [
    priority ? `${priorityLabel(priority).toLowerCase()}-priority` : "",
    completed === false ? "pending" : completed === true ? "completed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (result.count === 0) {
    if (completed === false && !priority && !search) return "You have no pending tasks. You're all caught up! 🎉";
    if (search) return `I couldn't find any tasks matching “${search}”.`;
    return `You don't have any ${what || ""} tasks right now.`.replace(/\s+/g, " ");
  }

  const heading = search
    ? `Here's what I found for “${search}” (${result.count}):`
    : `Here are your ${what ? `${what} ` : ""}tasks (${result.count}):`;
  const lines = result.tasks
    .slice(0, 10)
    .map((task, i) => `${i + 1}. **${task.title}** · ${priorityLabel(task.priority)} priority${task.completed ? " · ✓ done" : ""}`);
  if (result.count > 10) lines.push(`…and ${result.count - 10} more.`);
  const outro = completed === false ? "\nWant me to update or complete any of these?" : "";
  return [heading, ...lines].join("\n") + outro;
}

/** Natural-language summary of what the tools just did. */
function describeResults(calls: FunctionCall[], responses: FunctionResponse[]): string {
  const sentences = responses.map((response) => {
    const name = response.name ?? "";
    const args = calls.find((c) => (c.id && c.id === response.id) || c.name === name)?.args ?? {};
    const { result, error } = (response.response ?? {}) as { result?: unknown; error?: string };

    if (error) {
      const reason = friendlyError(error);
      if (name === "create_task") return `Hmm, I couldn't create that task: ${reason}.`;
      if (name === "update_task") return `I couldn't update that task: ${reason}.`;
      if (name === "delete_task") return `I couldn't find that task to delete: ${reason}.`;
      if (name === "get_tasks") return `I couldn't look up your tasks: ${reason}.`;
      return `Sorry, something went wrong: ${reason}.`;
    }

    if (name === "get_tasks") return describeList(args, result as { count: number; tasks: TaskSummary[] });
    if (name === "create_task") {
      const task = result as TaskSummary;
      const priority = task.priority === "MEDIUM" ? "" : ` as a ${task.priority.toLowerCase()}-priority task`;
      return `Done! ✅ I've added **${task.title}**${priority}. Anything else?`;
    }
    if (name === "update_task") {
      const task = result as TaskSummary;
      if (args.completed === true) return `Nice work! 🎉 I've marked **${task.title}** as completed.`;
      if (args.completed === false) return `Got it. **${task.title}** is pending again.`;
      return `Updated! **${task.title}** is now ${priorityLabel(task.priority).toLowerCase()} priority${task.completed ? " and completed" : ""}.`;
    }
    if (name === "delete_task") {
      const { task } = result as { task: { title: string } };
      return `I found **${task.title}**. Please confirm the deletion using the button below. I won't delete anything until you do.`;
    }
    return "Done!";
  });
  return sentences.join("\n\n");
}

// ---------------------------------------------------------------------------
// The mock "model"
// ---------------------------------------------------------------------------

export async function generateMockTurn({ contents, tools = [] }: GenerateRequest): Promise<ModelTurn> {
  // The user's latest message, and everything that happened after it (tool rounds).
  const lastUserIndex = contents.findLastIndex(
    (content) => content.role === "user" && (content.parts ?? []).some((part) => typeof part.text === "string"),
  );
  const userText = lastUserIndex >= 0 ? textOf(contents[lastUserIndex]) : "";
  const afterUser = contents.slice(lastUserIndex + 1);
  const pastCalls = afterUser.flatMap((c) => (c.parts ?? []).flatMap((p) => (p.functionCall ? [p.functionCall] : [])));
  const pastResponses = afterUser.flatMap((c) => (c.parts ?? []).flatMap((p) => (p.functionResponse ? [p.functionResponse] : [])));
  const lastResponses = (afterUser.at(-1)?.parts ?? []).flatMap((p) => (p.functionResponse ? [p.functionResponse] : []));
  const canUseTools = tools.length > 0;

  // ---- Developer test tags ----
  const errorTag = /\[mock-error:(\w+)\]/.exec(userText)?.[1];
  if (errorTag && MOCK_ERRORS[errorTag]) {
    const { status, word, message } = MOCK_ERRORS[errorTag];
    throw new ApiError({ status, message: JSON.stringify({ error: { code: status, status: word, message } }) });
  }
  if (canUseTools) {
    const loopTool = /\[mock-tool-loop:([\w-]+)\]/.exec(userText)?.[1];
    if (loopTool) return call(loopTool, {});
    const rounds = [...userText.matchAll(/\[mock-tool:([^\]]+)\]/g)].map((m) =>
      m[1].split(/\s*;\s*/).map((entry) => {
        const match = /^([\w-]+)\s*(\{[\s\S]*\})?$/.exec(entry.trim());
        let args: Record<string, unknown> = {};
        try {
          args = match?.[2] ? (JSON.parse(match[2]) as Record<string, unknown>) : {};
        } catch {
          args = {};
        }
        return { name: match?.[1] ?? entry.trim(), args };
      }),
    );
    if (rounds.length > 0) {
      const roundsDone = afterUser.filter((c) => (c.parts ?? []).some((p) => p.functionResponse)).length;
      if (roundsDone < rounds.length) {
        return reply(
          rounds[roundsDone].map(({ name, args }) => {
            callCounter += 1;
            return { functionCall: { id: `mock-call-${callCounter}`, name, args } };
          }),
        );
      }
      return say(describeResults(pastCalls, lastResponses));
    }
  }

  // ---- Natural conversation ----
  const intent = canUseTools ? detectIntent(userText) : ({ kind: "chat" } as const);

  if (intent.kind === "chat") return say(smallTalk(userText));

  if (intent.kind === "create") {
    if (pastCalls.length === 0) {
      if (!intent.title) return say("Sure! What should the new task be called?");
      return call("create_task", { title: intent.title, ...(intent.priority ? { priority: intent.priority } : {}) });
    }
    return say(describeResults(pastCalls, lastResponses));
  }

  if (intent.kind === "list") {
    if (pastCalls.length === 0) return call("get_tasks", intent.filters);
    return say(describeResults(pastCalls, lastResponses));
  }

  // complete / delete: like the real agent, search first, then act on the match.
  if (/^(task|it|this|that|this one|that one|one)$/i.test(intent.target)) {
    return say(`Sure! Which task would you like me to ${intent.kind === "delete" ? "delete" : "mark as completed"}?`);
  }
  if (pastCalls.length === 0) return call("get_tasks", { search: intent.target });

  const lastCall = pastCalls.at(-1);
  if (lastCall?.name === "get_tasks") {
    const found = (pastResponses.at(-1)?.response as { result?: { tasks: TaskSummary[] } } | undefined)?.result?.tasks ?? [];
    const exact = found.filter((task) => task.title.toLowerCase() === intent.target.toLowerCase());
    const matches = exact.length > 0 ? exact : found;

    if (matches.length === 0) {
      return say(`I couldn't find a task matching “${intent.target}”. Want me to show all your tasks?`);
    }
    if (matches.length > 1) {
      const options = matches.slice(0, 5).map((task, i) => `${i + 1}. **${task.title}**`);
      return say([`I found a few tasks matching “${intent.target}”:`, ...options, "Which one do you mean?"].join("\n"));
    }
    const task = matches[0];
    if (intent.kind === "complete") {
      if (task.completed) return say(`**${task.title}** is already completed. ✅`);
      return call("update_task", { id: task.id, completed: true });
    }
    return call("delete_task", { id: task.id });
  }

  return say(describeResults(pastCalls, lastResponses));
}
