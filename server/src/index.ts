import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { loadEnv } from "./config/env.js";
import { getDb, closeDb } from "./config/database.js";
import { dbPlugin } from "./plugins/db.js";
import { authPlugin } from "./plugins/auth.js";
import { userRoutes } from "./modules/user/user.routes.js";
import { worldRoutes } from "./modules/world/world.routes.js";
import { worldChildRoutes } from "./modules/world/world-child.routes.js";
import { gameRoutes } from "./modules/game/game.routes.js";
import { saveRoutes } from "./modules/game/save.routes.js";
import { adminRoutes } from "./modules/admin/admin.routes.js";

// Load environment first
loadEnv();

const app = Fastify({
  logger: true,
});

// --- Plugins ---
await app.register(cors, { origin: true, credentials: true });
await app.register(rateLimit, { max: 100, timeWindow: "1 minute" });

// Custom plugins
await app.register(dbPlugin);
await app.register(authPlugin);

// --- Routes ---
await app.register(userRoutes, { prefix: "/api/v1" });
await app.register(worldRoutes, { prefix: "/api/v1" });
await app.register(worldChildRoutes, { prefix: "/api/v1" });
await app.register(gameRoutes, { prefix: "/api/v1" });
await app.register(saveRoutes, { prefix: "/api/v1" });
await app.register(adminRoutes, { prefix: "/api/v1" });

// --- Health check ---
app.get("/api/health", async () => {
  return { status: "ok", timestamp: new Date().toISOString() };
});

// --- Graceful shutdown ---
const signals: NodeJS.Signals[] = ["SIGINT", "SIGTERM"];
for (const signal of signals) {
  process.on(signal, async () => {
    app.log.info(`Received ${signal}, shutting down...`);
    await app.close();
    await closeDb();
    process.exit(0);
  });
}

// --- Start ---
try {
  const env = loadEnv();
  const db = getDb();
  await db.execute("SELECT 1");
  app.log.info("Database connection verified");

  await app.listen({ port: env.PORT, host: env.HOST });
  console.log(`🚀 Server running at http://${env.HOST}:${env.PORT}`);
} catch (err) {
  app.log.error(err);
  await closeDb();
  process.exit(1);
}

export default app;
