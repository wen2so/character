import { eq, and } from "drizzle-orm";
import { getDb } from "../../config/database.js";
import { saves } from "../../db/schema/saves.js";
import { worldInstances } from "../../db/schema/world-instances.js";
import type { RuntimeState } from "@character/shared";
import { NotFoundError } from "../../utils/errors.js";

/**
 * Creates a new manual or auto save.
 */
export async function createSave(
  instanceId: string,
  slot: number,
  snapshot: RuntimeState,
  label?: string,
  thumbnail?: string,
) {
  const db = getDb();

  // Upsert: keep the same save id across turns so clients can keep referencing it.
  const chapterAtSave = snapshot.currentChapter;
  const turnNumber = snapshot.turn;
  const labelValue = label ?? `存档 - 回合${turnNumber}`;
  const thumbnailValue = thumbnail ?? snapshot.recentMemory?.slice(-1)?.[0]?.summary?.slice(0, 100) ?? "";

  const rows = await db.insert(saves).values({
    instanceId,
    slot,
    label: labelValue,
    thumbnail: thumbnailValue,
    snapshot,
    turnNumber,
    chapterAtSave,
  }).onConflictDoUpdate({
    target: [saves.instanceId, saves.slot],
    set: {
      label: labelValue,
      thumbnail: thumbnailValue,
      snapshot,
      turnNumber,
      chapterAtSave,
      createdAt: new Date(),
    },
  }).returning();

  return rows[0]!;
}

/**
 * Loads a specific save.
 */
export async function loadSave(instanceId: string, saveId: string): Promise<RuntimeState> {
  const db = getDb();
  const rows = await db.select().from(saves).where(
    and(eq(saves.id, saveId), eq(saves.instanceId, instanceId))
  ).limit(1);

  const row = rows[0];
  if (!row) throw new NotFoundError("Save");
  return row.snapshot as RuntimeState;
}

/**
 * Lists all saves for an instance.
 */
export async function listSaves(instanceId: string) {
  const db = getDb();
  const rows = await db.select({
    id: saves.id,
    instanceId: saves.instanceId,
    slot: saves.slot,
    label: saves.label,
    thumbnail: saves.thumbnail,
    turnNumber: saves.turnNumber,
    chapterAtSave: saves.chapterAtSave,
    createdAt: saves.createdAt,
  }).from(saves).where(eq(saves.instanceId, instanceId)).orderBy(saves.slot);

  return rows;
}

/**
 * Deletes a save.
 */
export async function deleteSave(instanceId: string, saveId: string) {
  const db = getDb();
  await db.delete(saves).where(
    and(eq(saves.id, saveId), eq(saves.instanceId, instanceId))
  );
}

/**
 * Updates the world instance metadata (chapter, turns, etc.)
 */
export async function updateInstance(
  instanceId: string,
  data: {
    chapterReached?: string;
    endingReached?: string;
    totalTurns?: number;
    status?: "active" | "completed" | "abandoned";
  },
) {
  const db = getDb();
  await db.update(worldInstances)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(worldInstances.id, instanceId));
}
