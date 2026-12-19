import { closePool, rows } from "./pool.js";

const expectedMigrations = [
  "202607300001_initial_schema.sql",
  "202607300002_compliance_rules.sql",
  "202612180001_personalization.sql",
  "seed:supabase/seed.sql"
];

async function verify(): Promise<void> {
  try {
    const migrations = await rows<{ version: string }>(
      "SELECT version FROM schema_migrations WHERE version = ANY($1::text[])",
      [expectedMigrations]
    );
    const rules = await rows<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM compliance_rules"
    );
    const missing = expectedMigrations.filter(
      (version) => !migrations.some((migration) => migration.version === version)
    );
    if (missing.length) {
      throw new Error(`Faltan migraciones o semilla: ${missing.join(", ")}`);
    }
    if (rules[0]?.count !== 3) {
      throw new Error("La semilla de compliance_rules no contiene exactamente tres objetivos");
    }
    process.stdout.write("PostgreSQL conectado; migraciones y semilla verificadas.\n");
  } catch (error) {
    process.stderr.write(
      `${JSON.stringify({
        level: "error",
        component: "database-verification",
        message: error instanceof Error ? error.message : String(error)
      })}\n`
    );
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

await verify();
