import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePool, getPool } from "./pool.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const seedFile = path.resolve(currentDirectory, "../../../supabase/seed.sql");
const seedVersion = "seed:supabase/seed.sql";
const seedLockKey = 2_026_073_000_02;

export async function seed(): Promise<boolean> {
  const client = await getPool().connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [seedLockKey]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(160) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    const existing = await client.query<{ version: string }>(
      "SELECT version FROM schema_migrations WHERE version = $1",
      [seedVersion]
    );
    if (existing.rowCount) {
      process.stdout.write("Semillas al día.\n");
      return false;
    }

    const sql = await fs.readFile(seedFile, "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [seedVersion]);
      await client.query("COMMIT");
      process.stdout.write(`Datos iniciales aplicados: ${seedVersion}\n`);
      return true;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock($1)", [seedLockKey]);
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
    await seed();
  } finally {
    await closePool();
  }
}
