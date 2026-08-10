import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import { getDb } from "../config/database.js";

declare module "fastify" {
  interface FastifyInstance {
    db: ReturnType<typeof getDb>;
  }
}

export const dbPlugin = fp(async function (fastify: FastifyInstance) {
  const db = getDb();
  fastify.decorate("db", db);
  fastify.log.info("Database plugin registered");
});
