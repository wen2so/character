import { pgTable, uuid, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { worldTemplates } from "./world-templates.js";
import type { CharacterDefinition } from "@character/shared";

export const npcs = pgTable("npcs", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  worldTemplateId: uuid("world_template_id").references(() => worldTemplates.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  portrait: text("portrait"),
  definition: jsonb("definition").$type<CharacterDefinition>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
