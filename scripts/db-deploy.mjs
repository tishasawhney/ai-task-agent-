// Applies Prisma migrations (prisma/migrations/*/migration.sql) to a hosted
// Turso/libSQL database. `prisma migrate deploy` only talks to local SQLite
// files, so production migrations are applied with the libSQL client instead.
//
// Usage (reads DATABASE_URL and DATABASE_AUTH_TOKEN from .env.production.local):
//   npm run db:deploy
//
// Applied migrations are recorded in the _deploy_migrations table, so running
// this again only applies new migrations. Secrets are never printed.

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@libsql/client";

const url = process.env.DATABASE_URL;
const authToken = process.env.DATABASE_AUTH_TOKEN;
if (!url || !/^(libsql|https|wss):\/\//.test(url)) {
  console.error("DATABASE_URL must be a libsql:// URL (set it in .env.production.local).");
  process.exit(1);
}
if (!authToken) {
  console.error("DATABASE_AUTH_TOKEN is missing (set it in .env.production.local).");
  process.exit(1);
}

const client = createClient({ url, authToken });
console.log(`Target database: ${new URL(url).host}`);

await client.execute(
  "CREATE TABLE IF NOT EXISTS _deploy_migrations (name TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL)",
);
const applied = new Set((await client.execute("SELECT name FROM _deploy_migrations")).rows.map((r) => r.name));

const dir = path.join(process.cwd(), "prisma", "migrations");
const migrations = (await readdir(dir, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

let count = 0;
for (const name of migrations) {
  if (applied.has(name)) continue;
  const sql = await readFile(path.join(dir, name, "migration.sql"), "utf8");
  await client.executeMultiple(sql);
  await client.execute({
    sql: "INSERT INTO _deploy_migrations (name, applied_at) VALUES (?, ?)",
    args: [name, new Date().toISOString()],
  });
  console.log(`Applied ${name}`);
  count++;
}
console.log(count === 0 ? "Database is up to date." : `Applied ${count} migration(s).`);
client.close();
