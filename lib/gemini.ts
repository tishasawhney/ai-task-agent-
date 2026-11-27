// Build-time guard: if a Client Component ever imports this file (even
// indirectly), `next build` fails. The API key code can never reach the browser.
import "server-only";

import {
  ApiError,
  GoogleGenAI,
  type Content,
  type FunctionCall,
  type FunctionDeclaration,
} from "@google/genai";
import { AppError } from "@/lib/errors";
import { generateMockTurn } from "@/lib/gemini-mock";

/**
 * Everything that talks to Google Gemini lives here.
 *
 * Settings (all in .env.local, read on the server only):
 *   AI_MODE        "mock" (default) = offline fake replies, no key, no cost
 *                  "live"           = real Gemini API calls
 *   GEMINI_API_KEY your key from Google AI Studio (only needed in live mode)
 *   GEMINI_MODEL   which model to call (default below)
 */

export type AIMode = "mock" | "live";

/**
 * Free-tier eligible, fast model with function calling support.
 * (Verified with a live call; gemini-3.8-flash timed out on the free tier in our test.)
 */
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

/** Read and validate the AI settings. Reading at call time lets tests switch modes. */
export function getAIConfig(): { mode: AIMode; model: string } {
  const mode = (process.env.AI_MODE ?? "mock").trim().toLowerCase();
  if (mode !== "mock" && mode !== "live") {
    throw new AppError(503, "AI_NOT_CONFIGURED", 'AI_MODE in .env.local must be "mock" or "live".');
  }
  return { mode, model: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL };
}

let client: GoogleGenAI | undefined;

/** Shared Gemini client, created on first use (live mode only). */
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AppError(
      503,
      "AI_NOT_CONFIGURED",
      "AI_MODE is live but GEMINI_API_KEY is missing. Add it to .env.local (or set AI_MODE=mock) and restart the server.",
    );
  }
  client ??= new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 30_000, // milliseconds; give up instead of hanging
      // Retry once, and only for brief server errors. We deliberately do NOT retry:
      //  - 429 (quota): on the free tier, retrying just burns more quota
      //  - 504 (deadline exceeded): the request already waited a long time; a
      //    retry would double the wait and send a second request to Google
      retryOptions: { attempts: 2, httpStatusCodes: [500, 502, 503] },
    },
  });
  return client;
}

/** What we ask the model: the conversation, our instructions, and optional tools. */
export type GenerateRequest = {
  contents: Content[];
  systemInstruction: string;
  tools?: FunctionDeclaration[];
};

/** One model reply, simplified: its text and/or the tools it wants us to call. */
export type ModelTurn = {
  /** The model's full reply, kept as-is to send back in the next round (preserves thought signatures). */
  content: Content;
  text: string;
  functionCalls: FunctionCall[];
};

/** Pull the visible text and any function calls out of a model reply. */
export function readModelContent(content: Content): ModelTurn {
  const parts = content.parts ?? [];
  return {
    content,
    // `thought` parts are the model's internal reasoning summaries; never show them.
    text: parts
      .filter((part) => typeof part.text === "string" && !part.thought)
      .map((part) => part.text)
      .join(""),
    functionCalls: parts.flatMap((part) => (part.functionCall ? [part.functionCall] : [])),
  };
}

/**
 * Ask the model for its next turn. In mock mode this never touches the network.
 * Tool calling uses Gemini's native "function declarations".
 */
export async function generateTurn(request: GenerateRequest): Promise<ModelTurn> {
  const { mode, model } = getAIConfig();
  try {
    // Mock and live share this try/catch, so their errors are handled identically.
    if (mode === "mock") return await generateMockTurn(request);

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model,
      contents: request.contents,
      config: {
        systemInstruction: request.systemInstruction,
        ...(request.tools?.length ? { tools: [{ functionDeclarations: request.tools }] } : {}),
      },
    });

    if (response.promptFeedback?.blockReason) {
      throw new AppError(422, "AI_SERVICE_ERROR", "Gemini declined to respond to this message. Try rephrasing it.");
    }
    return readModelContent(response.candidates?.[0]?.content ?? { role: "model", parts: [] });
  } catch (error) {
    throw toAIError(error, model);
  }
}

/** Extract Google's status word (e.g. "RESOURCE_EXHAUSTED") from an ApiError, if present. */
function googleStatus(error: ApiError): string {
  try {
    const body = JSON.parse(error.message) as { error?: { status?: string; message?: string } };
    return `${body.error?.status ?? ""} ${body.error?.message ?? ""}`;
  } catch {
    return error.message;
  }
}

/**
 * Translate Gemini SDK / network errors into our AppError format, with messages
 * that say what to do. Never includes the API key or raw provider responses.
 */
export function toAIError(error: unknown, model: string): unknown {
  if (error instanceof AppError) return error;

  if (error instanceof ApiError) {
    const detail = googleStatus(error);
    // Log only the HTTP status and Google's status word: safe to show in the terminal.
    console.error(`Gemini API error ${error.status} ${detail.split(" ")[0] ?? ""}`.trim());

    if (/API_KEY_INVALID|API key not valid|API key expired/i.test(detail) || error.status === 401) {
      return new AppError(502, "AI_SERVICE_ERROR", "Gemini rejected the API key. Check GEMINI_API_KEY in .env.local.");
    }
    if (error.status === 403) {
      return new AppError(
        502,
        "AI_SERVICE_ERROR",
        "Gemini refused access for this API key (403). Check the key and that the Gemini API is enabled for its project.",
      );
    }
    if (error.status === 404) {
      return new AppError(
        502,
        "AI_SERVICE_ERROR",
        `The model "${model}" isn't available. Set GEMINI_MODEL in .env.local to a model you can use.`,
      );
    }
    if (error.status === 429) {
      return new AppError(
        429,
        "AI_SERVICE_ERROR",
        "Gemini rate limit or free-tier daily quota reached. Wait a minute and try again, or set GEMINI_MODEL to a lighter model such as gemini-3.5-flash-lite.",
      );
    }
    // Google's own servers ran out of time while generating (504 / DEADLINE_EXCEEDED).
    // This is a timeout, not an outage, so say so.
    if (error.status === 504 || /DEADLINE_EXCEEDED/.test(detail)) {
      return new AppError(
        504,
        "AI_SERVICE_ERROR",
        "Gemini took too long to respond. Please try again, or set GEMINI_MODEL to a faster model such as gemini-3.5-flash-lite.",
      );
    }
    if (error.status >= 500) {
      return new AppError(503, "AI_SERVICE_ERROR", "Gemini is temporarily unavailable or overloaded. Please try again shortly.");
    }
    return new AppError(502, "AI_SERVICE_ERROR", "Gemini could not process this request. Please try again.");
  }

  // Our 30-second timeout aborts the request.
  if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
    return new AppError(504, "AI_SERVICE_ERROR", "Gemini took too long to respond. Please try again.");
  }
  // fetch() throws a TypeError when the network is unreachable.
  if (error instanceof TypeError && /fetch failed|network/i.test(error.message)) {
    return new AppError(502, "AI_SERVICE_ERROR", "Could not connect to Gemini. Check your internet connection.");
  }
  return error;
}
