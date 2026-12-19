import { cleanupPhotos } from "./storage/meal-photos.js";
import cron from "node-cron";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { closePool } from "./db/pool.js";
import { closeDueDays } from "./jobs/daily-close.js";
import { cleanupExpiredDrafts } from "./modules/meals/meals.service.js";
import { cleanupExpiredImages } from "./storage/images.js";

const app = createApp();
const server = app.listen(env.PORT, "0.0.0.0", () => {
  process.stdout.write(`M-Team Nutri backend escuchando en 0.0.0.0:${env.PORT}\n`);
});

cron.schedule("5 * * * *", async () => {
  try {
    await closeDueDays();
    await cleanupExpiredDrafts();
    await cleanupExpiredImages();
    await cleanupPhotos();
  } catch (error) {
    process.stderr.write(
      JSON.stringify({
        level: "error",
        job: "hourly-maintenance",
        error: error instanceof Error ? error.message : String(error)
      }) + "\n"
    );
  }
});

async function shutdown(signal: string): Promise<void> {
  process.stdout.write(`Cerrando por ${signal}\n`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
