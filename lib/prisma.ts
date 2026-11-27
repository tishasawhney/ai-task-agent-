import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/app/generated/prisma/client";

/**
 * A single shared PrismaClient for the whole server.
 *
 * Two databases, one schema:
 *  - Local development: a SQLite FILE (DATABASE_URL="file:./prisma/dev.db"),
 *    accessed with better-sqlite3.
 *  - Production (Vercel): a hosted Turso database (DATABASE_URL="libsql://…"
 *    plus DATABASE_AUTH_TOKEN). Turso speaks the SQLite dialect over the network,
 *    so the same schema and migrations work. Serverless hosts can't keep a local
 *    file between requests, which is why production needs a hosted database.
 *
 * Why the globalThis trick? In development, Next.js hot-reloads modules on
 * every file save. Caching the client on globalThis avoids opening a new
 * connection on every reload. In production this is a normal singleton.
 */

function isRemoteUrl(url: string) {
  return /^(libsql|https|wss):\/\//.test(url);
}

function createPrismaClient() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    // Fail loudly and early with a clear message instead of a cryptic DB error.
    throw new Error("DATABASE_URL is not set. Add it to your .env file.");
  }

  const adapter = isRemoteUrl(url)
    ? new PrismaLibSql({ url, authToken: process.env.DATABASE_AUTH_TOKEN })
    : new PrismaBetterSqlite3({ url });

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
