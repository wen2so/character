import type { FastifyInstance } from "fastify";
import { getWorld } from "./world.service.js";

/**
 * Sub-routes for world child resources: NPCs, locations, items, quests, events.
 * These read/write the world template's JSONB config directly.
 */
export async function worldChildRoutes(app: FastifyInstance) {
  // ---- NPCs ----
  app.get<{ Params: { id: string } }>("/worlds/:id/npcs", async (request) => {
    const world = await getWorld(request.params.id);
    return world.config.characters ?? [];
  });

  app.post<{ Params: { id: string } }>("/worlds/:id/npcs", async (request, reply) => {
    await app.authenticate(request, reply);
    // The actual create/update is done via PUT /worlds/:id with full config
    const world = await getWorld(request.params.id);
    const newNpc = request.body as any;
    const characters = world.config.characters ?? [];
    characters.push(newNpc);
    const { updateWorld } = await import("./world.service.js");
    await updateWorld(request.params.id, request.userId!, { config: world.config } as any);
    return reply.status(201).send(newNpc);
  });

  app.put<{ Params: { id: string; npcId: string } }>("/worlds/:id/npcs/:npcId", async (request, reply) => {
    await app.authenticate(request, reply);
    const world = await getWorld(request.params.id);
    const characters = world.config.characters ?? [];
    const idx = characters.findIndex((c: any) => c.id === request.params.npcId);
    if (idx === -1) return reply.status(404).send({ error: "NPC not found" });
    characters[idx] = { ...characters[idx], ...request.body as any };
    const { updateWorld } = await import("./world.service.js");
    await updateWorld(request.params.id, request.userId!, { config: world.config } as any);
    return reply.send(characters[idx]);
  });

  // ---- Locations ----
  app.get<{ Params: { id: string } }>("/worlds/:id/locations", async (request) => {
    const world = await getWorld(request.params.id);
    return world.config.locations ?? [];
  });

  // ---- Quests ----
  app.get<{ Params: { id: string } }>("/worlds/:id/quests", async (request) => {
    const world = await getWorld(request.params.id);
    return world.config.quests ?? [];
  });

  // ---- Events ----
  app.get<{ Params: { id: string } }>("/worlds/:id/events", async (request) => {
    const world = await getWorld(request.params.id);
    return world.config.events ?? [];
  });

  // ---- Items ----
  app.get<{ Params: { id: string } }>("/worlds/:id/items", async (request) => {
    const world = await getWorld(request.params.id);
    return world.config.items ?? [];
  });

  // ---- Story Graph ----
  app.get<{ Params: { id: string } }>("/worlds/:id/story", async (request) => {
    const world = await getWorld(request.params.id);
    return world.config.storyGraph ?? { chapters: [], endings: [] };
  });
}
