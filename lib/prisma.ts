import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/app/generated/prisma/client";

/**
 * A single shared PrismaClient for the whole server.
 *
 * Why the globalThis trick? In development, Next.js hot-reloads modules on
 * every file save. Without caching the client on globalThis, each reload would
 * open a brand-new database connection until SQLite complains.
 * In production, modules load once, so this is simply a normal singleton.
 */

function createPrismaClient() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    // Fail loudly and early with a clear message instead of a cryptic DB error.
    throw new Error("DATABASE_URL is not set. Add it to your .env file.");
  }

  // Prisma 7 talks to databases through "driver adapters".
  // For SQLite we use better-sqlite3, a fast native Node.js SQLite driver.
  const adapter = new PrismaBetterSqlite3({ url });

  return new PrismaClient({
    adapter,
    // Print SQL queries in dev (handy for learning), only errors in production.
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
