import type { FastifyInstance } from "fastify";
import { eq, and } from "drizzle-orm";
import { getDb } from "../../config/database.js";
import { saves } from "../../db/schema/saves.js";
import { createSave, listSaves, loadSave, deleteSave } from "./save.service.js";
import type { CreateSaveRequest } from "@character/shared";

export async function saveRoutes(app: FastifyInstance) {
  // GET /api/v1/saves/:instanceId — list saves
  app.get<{ Params: { instanceId: string } }>("/saves/:instanceId", async (request, reply) => {
    await app.authenticate(request, reply);
    try {
      const result = await listSaves(request.params.instanceId);
      return reply.send(result);
    } catch (err: any) {
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  // POST /api/v1/saves/:instanceId — create save (manual)
  app.post<{ Params: { instanceId: string } }>("/saves/:instanceId", async (request, reply) => {
    await app.authenticate(request, reply);
    const { slot, label, thumbnail } = request.body as CreateSaveRequest;
    if (slot === undefined || slot === null) {
      return reply.status(400).send({ error: "Missing slot" });
    }
    if (slot === 0) {
      return reply.status(400).send({ error: "Slot 0 is reserved for auto-save. Use slots 1-5." });
    }

    try {
      // Load current state from auto-save
      const db = getDb();
      const autoSave = await db.select().from(saves)
        .where(and(eq(saves.instanceId, request.params.instanceId), eq(saves.slot, 0)))
        .limit(1);

      if (!autoSave[0]) return reply.status(404).send({ error: "No active game state found" });

      const snapshot = autoSave[0].snapshot;
      const result = await createSave(request.params.instanceId, slot, snapshot, label, thumbnail);
      return reply.status(201).send(result);
    } catch (err: any) {
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  // GET /api/v1/saves/:instanceId/:saveId
  app.get<{ Params: { instanceId: string; saveId: string } }>("/saves/:instanceId/:saveId", async (request, reply) => {
    await app.authenticate(request, reply);
    try {
      const snapshot = await loadSave(request.params.instanceId, request.params.saveId);
      return reply.send({ snapshot });
    } catch (err: any) {
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  // DELETE /api/v1/saves/:instanceId/:saveId
  app.delete<{ Params: { instanceId: string; saveId: string } }>("/saves/:instanceId/:saveId", async (request, reply) => {
    await app.authenticate(request, reply);
    try {
      await deleteSave(request.params.instanceId, request.params.saveId);
      return reply.status(204).send();
    } catch (err: any) {
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });
}
