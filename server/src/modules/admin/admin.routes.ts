import type { FastifyInstance } from "fastify";
import { listModelRoutes, updateModelRoute } from "./model-routes.service.js";
import { testRouteConnection } from "./model-routes-test.js";
import { clearModelCache } from "../ai/model-router.js";
import { getDb } from "../../config/database.js";
import { modelRoutes } from "../../db/schema/model-routes.js";
import { eq } from "drizzle-orm";
import type { ModelStage, ModelRouteConfig, UpdateModelRouteRequest } from "@character/shared";

const VALID_STAGES: ModelStage[] = ["narrative", "options", "state_extraction", "summary", "free_input"];

export async function adminRoutes(app: FastifyInstance) {
  // GET /api/v1/admin/model-routes (public — for now, add admin auth later)
  app.get("/admin/model-routes", async () => {
    return listModelRoutes();
  });

  // PUT /api/v1/admin/model-routes/:stage
  app.put<{ Params: { stage: string } }>("/admin/model-routes/:stage", async (request, reply) => {
    await app.authenticate(request, reply);
    const body = request.body as UpdateModelRouteRequest;
    const stage = request.params.stage as ModelStage;
    if (!VALID_STAGES.includes(stage)) {
      return reply.status(400).send({ error: `Invalid stage. Must be one of: ${VALID_STAGES.join(", ")}` });
    }
    const result = await updateModelRoute(stage, body);
    // Invalidate the model-router cache so the new config takes effect immediately.
    clearModelCache();
    return reply.send(result);
  });

  // POST /api/v1/admin/model-routes/test — connectivity test for a stage config
  app.post<{ Body: { stage: string } & Partial<ModelRouteConfig> }>("/admin/model-routes/test", async (request, reply) => {
    await app.authenticate(request, reply);
    const body = request.body;
    if (!VALID_STAGES.includes(body.stage as ModelStage)) {
      return reply.status(400).send({ error: `Invalid stage. Must be one of: ${VALID_STAGES.join(", ")}` });
    }

    const db = getDb();
    const rows = await db.select().from(modelRoutes).where(eq(modelRoutes.stage, body.stage)).limit(1);
    const row = rows[0];
    if (!row) return reply.status(404).send({ error: `No model route configured for stage: ${body.stage}` });

    const input = {
      stage: body.stage as ModelStage,
      provider: body.provider ?? row.provider,
      modelId: body.modelId ?? row.modelId,
      temperature: body.temperature ?? row.temperature,
      maxTokens: body.maxTokens ?? row.maxTokens,
      apiKeyEnv: body.apiKeyEnv ?? row.apiKeyEnv,
      baseUrl: body.baseUrl !== undefined ? body.baseUrl : row.baseUrl,
    };

    const result = await testRouteConnection(input);
    return reply.send(result);
  });
}
