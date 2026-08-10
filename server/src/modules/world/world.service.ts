import { eq, and, desc } from "drizzle-orm";
import { getDb } from "../../config/database.js";
import { worldTemplates } from "../../db/schema/world-templates.js";
import { users } from "../../db/schema/users.js";
import type { WorldTemplateConfig } from "@character/shared";
import type { WorldCreateRequest, WorldListResponse, WorldDetailResponse } from "@character/shared";
import { NotFoundError } from "../../utils/errors.js";

function toDetail(row: typeof worldTemplates.$inferSelect): WorldDetailResponse {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    era: row.era,
    tags: row.tags,
    coverImage: row.coverImage ?? undefined,
    isPreset: row.isPreset,
    isPublished: row.isPublished,
    version: row.version,
    creatorId: row.creatorId,
    config: row.config as WorldTemplateConfig,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listWorlds(publishedOnly: boolean = true): Promise<WorldListResponse[]> {
  const db = getDb();
  const rows = await db
    .select({
      world: worldTemplates,
      creatorName: users.nickname,
    })
    .from(worldTemplates)
    .leftJoin(users, eq(worldTemplates.creatorId, users.id))
    .orderBy(desc(worldTemplates.updatedAt));
  return rows
    .filter(row => !publishedOnly || row.world.isPublished)
    .map(row => ({
      id: row.world.id,
      name: row.world.name,
      description: row.world.description,
      era: row.world.era,
      tags: row.world.tags,
      coverImage: row.world.coverImage ?? undefined,
      isPreset: row.world.isPreset,
      creatorName: row.creatorName ?? "System",
      createdAt: row.world.createdAt.toISOString(),
    }));
}

export async function listMyWorlds(userId: string): Promise<WorldDetailResponse[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(worldTemplates)
    .where(eq(worldTemplates.creatorId, userId))
    .orderBy(desc(worldTemplates.updatedAt));
  return rows.map(toDetail);
}

export async function getWorld(id: string): Promise<WorldDetailResponse> {
  const db = getDb();
  const rows = await db.select().from(worldTemplates).where(eq(worldTemplates.id, id)).limit(1);
  const row = rows[0];
  if (!row) throw new NotFoundError("World template");

  return toDetail(row);
}

export async function createWorld(creatorId: string, data: WorldCreateRequest) {
  const db = getDb();
  const rows = await db.insert(worldTemplates).values({
    creatorId,
    name: data.name,
    description: data.description,
    era: data.era,
    tags: data.tags,
    coverImage: data.coverImage,
    config: data.config as WorldTemplateConfig,
  }).returning();
  return rows[0]!;
}

export async function duplicateWorld(id: string, userId: string): Promise<WorldDetailResponse> {
  const world = await getWorld(id);
  const copy: WorldCreateRequest = {
    name: `${world.name} 副本`,
    description: world.description,
    era: world.era,
    tags: world.tags,
    coverImage: world.coverImage,
    config: JSON.parse(JSON.stringify(world.config)) as WorldTemplateConfig,
  };
  const created = await createWorld(userId, copy);
  return getWorld(created.id);
}

/**
 * Top-level keys of WorldTemplateConfig — whitelist for partial config updates
 * (PATCH /worlds/:id/config). Must be kept in sync with the shared type.
 */
export const WORLD_CONFIG_KEYS: readonly string[] = [
  "rules",
  "attributeSchema",
  "promptTemplate",
  "openingScene",
  "characters",
  "locations",
  "items",
  "quests",
  "events",
  "storyGraph",
];

export async function updateWorldConfigPartial(
  id: string,
  creatorId: string,
  patch: Record<string, unknown>
) {
  const world = await getWorld(id);
  const merged = { ...world.config, ...patch };
  await updateWorld(id, creatorId, { config: merged as WorldTemplateConfig });
  return getWorld(id);
}

export async function updateWorld(id: string, creatorId: string, data: Partial<WorldCreateRequest & { isPublished: boolean }>) {
  const db = getDb();
  const existing = await db.select().from(worldTemplates).where(
    and(eq(worldTemplates.id, id), eq(worldTemplates.creatorId, creatorId))
  ).limit(1);
  if (!existing[0]) throw new NotFoundError("World template");

  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (data.name !== undefined) updateData.name = data.name;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.era !== undefined) updateData.era = data.era;
  if (data.tags !== undefined) updateData.tags = data.tags;
  if (data.coverImage !== undefined) updateData.coverImage = data.coverImage;
  if (data.config !== undefined) updateData.config = data.config as WorldTemplateConfig;
  if (data.isPublished !== undefined) updateData.isPublished = data.isPublished;

  await db.update(worldTemplates).set(updateData).where(eq(worldTemplates.id, id));
  return getWorld(id);
}

export async function deleteWorld(id: string, creatorId: string) {
  const db = getDb();
  const existing = await db.select().from(worldTemplates).where(
    and(eq(worldTemplates.id, id), eq(worldTemplates.creatorId, creatorId))
  ).limit(1);
  if (!existing[0]) throw new NotFoundError("World template");

  await db.delete(worldTemplates).where(eq(worldTemplates.id, id));
}
