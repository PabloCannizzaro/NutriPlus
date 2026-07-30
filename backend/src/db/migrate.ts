import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePool, getPool } from "./pool.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = path.resolve(currentDirectory, "../../../supabase/migrations");
const migrationLockKey = 2_026_073_000_01;

export async function migrate(): Promise<string[]> {
  const client = await getPool().connect();
  const appliedNow: string[] = [];
  try {
    await client.query("SELECT pg_advisory_lock($1)", [migrationLockKey]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(160) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const names = (await fs.readdir(migrationsDirectory))
      .filter((name) => name.endsWith(".sql"))
      .sort();
    const appliedRows = await client.query<{ version: string }>(
      "SELECT version FROM schema_migrations"
    );
    const applied = new Set(appliedRows.rows.map((row) => row.version));

    for (const name of names) {
      if (applied.has(name)) continue;
      const sql = await fs.readFile(path.join(migrationsDirectory, name), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [name]);
        await client.query("COMMIT");
        appliedNow.push(name);
        process.stdout.write(`Migración aplicada: ${name}\n`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
    if (!appliedNow.length) process.stdout.write("Migraciones al día.\n");
    return appliedNow;
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock($1)", [migrationLockKey]);
    } finally {
      client.release();
    }
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  try {
    await migrate();
  } finally {
    await closePool();
  }
}
