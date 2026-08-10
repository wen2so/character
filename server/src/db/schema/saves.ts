import { pgTable, uuid, integer, text, timestamp, jsonb, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { worldInstances } from "./world-instances.js";
import type { RuntimeState } from "@character/shared";

export const saves = pgTable("saves", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  instanceId: uuid("instance_id").references(() => worldInstances.id, { onDelete: "cascade" }).notNull(),
  slot: integer("slot").notNull(),  // 0=auto, 1-5=manual
  label: text("label"),
  thumbnail: text("thumbnail"),
  snapshot: jsonb("snapshot").$type<RuntimeState>().notNull(),
  turnNumber: integer("turn_number").notNull(),
  chapterAtSave: text("chapter_at_save"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  slotPerInstance: uniqueIndex("slot_per_instance").on(table.instanceId, table.slot),
}));
