import type { FastifyInstance } from "fastify";
import { loginWithWechat, getUserProfile } from "./user.service.js";
import type { LoginRequest } from "@character/shared";

export async function userRoutes(app: FastifyInstance) {
  // POST /api/v1/auth/login
  app.post("/auth/login", async (request, reply) => {
    const { code } = request.body as LoginRequest;
    if (!code) {
      return reply.status(400).send({ error: "Missing code" });
    }
    const result = await loginWithWechat(code);
    return reply.send(result);
  });

  // GET /api/v1/user/profile
  app.get("/user/profile", async (request, reply) => {
    await app.authenticate(request, reply);
    const profile = await getUserProfile(request.userId!);
    if (!profile) {
      return reply.status(404).send({ error: "User not found" });
    }
    return reply.send(profile);
  });
}
