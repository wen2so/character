import { pgTable, uuid, text, integer, timestamp, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users.js";
import { worldTemplates } from "./world-templates.js";

export const worldInstances = pgTable("world_instances", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  templateId: uuid("template_id").references(() => worldTemplates.id, { onDelete: "cascade" }).notNull(),
  templateVersion: integer("template_version").notNull(),
  pcName: text("pc_name").notNull(),
  pcGender: text("pc_gender"),
  pcBackground: text("pc_background"),
  status: text("status", { enum: ["active", "completed", "abandoned"] }).notNull().default("active"),
  chapterReached: text("chapter_reached"),
  endingReached: text("ending_reached"),
  totalTurns: integer("total_turns").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
