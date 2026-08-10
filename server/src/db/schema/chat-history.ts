import { pgTable, uuid, integer, text, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { worldInstances } from "./world-instances.js";

export const chatHistory = pgTable("chat_history", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  instanceId: uuid("instance_id").references(() => worldInstances.id, { onDelete: "cascade" }).notNull(),
  turn: integer("turn").notNull(),
  role: text("role", { enum: ["system", "player", "narrator", "npc"] }).notNull(),
  speakerName: text("speaker_name"),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
