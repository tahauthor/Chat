import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withClient } from "./pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function ensureMigrationsTable() {
  await withClient(async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      );
    `);
  });
}

async function getApplied(): Promise<Set<string>> {
  return await withClient(async (client) => {
    const { rows } = await client.query<{ id: string }>("SELECT id FROM schema_migrations");
    return new Set(rows.map((r: { id: string }) => r.id));
  });
}

async function applyOne(id: string, sql: string) {
  await withClient(async (client) => {
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [id]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    }
  });
}

async function main() {
  await ensureMigrationsTable();
  const applied = await getApplied();

  const migrationsDir = path.resolve(__dirname, "../../db/migrations");
  const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const fullPath = path.join(migrationsDir, file);
    const sql = await fs.readFile(fullPath, "utf-8");
    console.log(`Applying ${file}...`);
    await applyOne(file, sql);
  }

  console.log("Migrations complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

