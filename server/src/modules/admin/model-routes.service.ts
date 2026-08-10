import { eq } from "drizzle-orm";
import { getDb } from "../../config/database.js";
import { modelRoutes } from "../../db/schema/model-routes.js";
import type { ModelRouteItem, UpdateModelRouteRequest, ModelStage } from "@character/shared";

export async function listModelRoutes(): Promise<ModelRouteItem[]> {
  const db = getDb();
  return db.select().from(modelRoutes).orderBy(modelRoutes.stage);
}

export async function updateModelRoute(stage: ModelStage, data: UpdateModelRouteRequest) {
  const db = getDb();
  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (data.provider !== undefined) updateData.provider = data.provider;
  if (data.modelId !== undefined) updateData.modelId = data.modelId;
  if (data.temperature !== undefined) updateData.temperature = data.temperature;
  if (data.maxTokens !== undefined) updateData.maxTokens = data.maxTokens;
  if (data.apiKeyEnv !== undefined) updateData.apiKeyEnv = data.apiKeyEnv;
  if (data.baseUrl !== undefined) updateData.baseUrl = data.baseUrl;
  if (data.isActive !== undefined) updateData.isActive = data.isActive;

  await db.update(modelRoutes).set(updateData).where(eq(modelRoutes.stage, stage));
  const rows = await db.select().from(modelRoutes).where(eq(modelRoutes.stage, stage)).limit(1);
  return rows[0] ?? null;
}
