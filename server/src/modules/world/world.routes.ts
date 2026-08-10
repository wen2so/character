import type { FastifyInstance } from "fastify";
import { listWorlds, getWorld, createWorld, updateWorld, deleteWorld, listMyWorlds, duplicateWorld, updateWorldConfigPartial, WORLD_CONFIG_KEYS } from "./world.service.js";
import type { WorldCreateRequest, WorldUpdateRequest } from "@character/shared";

export async function worldRoutes(app: FastifyInstance) {
  // GET /api/v1/worlds — list all published worlds
  app.get("/worlds", async () => {
    return listWorlds(true);
  });

  // GET /api/v1/worlds/mine — creator's own worlds (drafts included).
  // Must be registered before /worlds/:id so "mine" isn't captured as an id.
  app.get("/worlds/mine", async (request, reply) => {
    await app.authenticate(request, reply);
    return listMyWorlds(request.userId!);
  });

  // POST /api/v1/worlds/:id/duplicate — copy any world into the caller's own worlds
  app.post<{ Params: { id: string } }>("/worlds/:id/duplicate", async (request, reply) => {
    await app.authenticate(request, reply);
    try {
      const world = await duplicateWorld(request.params.id, request.userId!);
      return reply.status(201).send(world);
    } catch (err: any) {
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  // GET /api/v1/worlds/:id
  app.get<{ Params: { id: string } }>("/worlds/:id", async (request, reply) => {
    try {
      return await getWorld(request.params.id);
    } catch (err: any) {
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  // POST /api/v1/worlds — create custom world (requires auth)
  app.post("/worlds", async (request, reply) => {
    await app.authenticate(request, reply);
    const body = request.body as WorldCreateRequest;
    if (!body.name || !body.config) {
      return reply.status(400).send({ error: "Missing name or config" });
    }
    const world = await createWorld(request.userId!, body);
    return reply.status(201).send(world);
  });

  // PUT /api/v1/worlds/:id
  app.put<{ Params: { id: string } }>("/worlds/:id", async (request, reply) => {
    await app.authenticate(request, reply);
    const body = request.body as WorldUpdateRequest;
    try {
      return await updateWorld(request.params.id, request.userId!, body);
    } catch (err: any) {
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  // PATCH /api/v1/worlds/:id/config — partial config update (shallow merge).
  // Each page submits only the top-level config keys it owns, so concurrent
  // edits to different sections no longer overwrite each other.
  app.patch<{ Params: { id: string } }>("/worlds/:id/config", async (request, reply) => {
    await app.authenticate(request, reply);
    const body = request.body as { config?: Record<string, unknown> };
    if (!body || typeof body.config !== "object" || body.config === null) {
      return reply.status(400).send({ error: "Missing config patch object" });
    }
    const keys = Object.keys(body.config);
    if (keys.length === 0) {
      return reply.status(400).send({ error: "Empty config patch" });
    }
    const illegal = keys.filter((k) => !WORLD_CONFIG_KEYS.includes(k));
    if (illegal.length > 0) {
      return reply.status(400).send({ error: `Unknown config keys: ${illegal.join(", ")}` });
    }
    try {
      return await updateWorldConfigPartial(request.params.id, request.userId!, body.config);
    } catch (err: any) {
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  // DELETE /api/v1/worlds/:id
  app.delete<{ Params: { id: string } }>("/worlds/:id", async (request, reply) => {
    await app.authenticate(request, reply);
    try {
      await deleteWorld(request.params.id, request.userId!);
      return reply.status(204).send();
    } catch (err: any) {
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });
}
