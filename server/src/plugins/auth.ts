import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import fp from "fastify-plugin";
import jwt from "jsonwebtoken";
import { getEnv } from "../config/env.js";

declare module "fastify" {
  interface FastifyRequest {
    userId?: string;
    userOpenid?: string;
  }
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export const authPlugin = fp(async function (fastify: FastifyInstance) {
  fastify.decorateRequest("userId", undefined);
  fastify.decorateRequest("userOpenid", undefined);

  fastify.decorate("authenticate", async function (request: FastifyRequest, reply: FastifyReply) {
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      reply.status(401).send({ error: "Missing or invalid Authorization header" });
      return;
    }

    const token = authHeader.slice(7);
    try {
      const env = getEnv();
      const payload = jwt.verify(token, env.JWT_SECRET) as { userId: string; openid: string };
      request.userId = payload.userId;
      request.userOpenid = payload.openid;
    } catch {
      reply.status(401).send({ error: "Invalid or expired token" });
    }
  });
});
