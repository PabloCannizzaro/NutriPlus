import { checkConnection, closePool } from "./pool.js";
import { migrate } from "./migrate.js";
import { seed } from "./seed.js";

async function setup(): Promise<void> {
  try {
    await checkConnection();
    process.stdout.write("Conexión PostgreSQL verificada.\n");
    await migrate();
    await seed();
    process.stdout.write("Base PostgreSQL preparada.\n");
  } catch (error) {
    process.stderr.write(
      `${JSON.stringify({
        level: "error",
        component: "database-setup",
        message: error instanceof Error ? error.message : String(error)
      })}\n`
    );
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

await setup();
