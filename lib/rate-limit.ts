import "server-only";

import { createHash } from "node:crypto";
import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

/**
 * Rate limiting for the public demo.
 *
 * Counters live in the DATABASE (RateLimit table), not in memory, because a
 * serverless host runs many short-lived instances that don't share memory.
 *
 * Visitors are identified by a one-way hash of their IP address, so no raw
 * IP addresses are stored. Set RATE_LIMIT=off to disable (e.g. automated tests).
 */

export type RateRule = { bucket: string; limit: number; windowMs: number; message: string };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const RATE_LIMITS = {
  chatPerMinute: {
    bucket: "chat-min",
    limit: 10,
    windowMs: MINUTE,
    message: "You're sending messages too quickly. Please wait a minute and try again.",
  },
  chatPerDay: {
    bucket: "chat-day",
    limit: 100,
    windowMs: DAY,
    message: "You've reached today's AI message limit for this demo. Please come back tomorrow.",
  },
  writesPerMinute: {
    bucket: "write-min",
    limit: 30,
    windowMs: MINUTE,
    message: "Too many changes in a short time. Please wait a minute and try again.",
  },
} satisfies Record<string, RateRule>;

/** Hashed visitor id from the client IP (set by the hosting platform's proxy). */
function visitorId(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = request.headers.get("x-real-ip") ?? forwarded ?? "local";
  const salt = process.env.RATE_LIMIT_SALT ?? "ai-task-agent";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

/** Count this request against each rule; throws a 429 AppError when a limit is exceeded. */
export async function enforceRateLimit(request: Request, ...rules: RateRule[]): Promise<void> {
  if (process.env.RATE_LIMIT === "off") return;

  const id = visitorId(request);
  const now = Date.now();

  for (const rule of rules) {
    const window = Math.floor(now / rule.windowMs);
    const key = `${rule.bucket}:${id}:${window}`;
    const row = await prisma.rateLimit.upsert({
      where: { key },
      create: { key, count: 1, expiresAt: new Date((window + 1) * rule.windowMs) },
      update: { count: { increment: 1 } },
    });
    if (row.count > rule.limit) throw new AppError(429, "RATE_LIMITED", rule.message);
  }

  // Occasionally delete expired counters so the table stays small.
  if (Math.random() < 0.02) {
    await prisma.rateLimit.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
  }
}
