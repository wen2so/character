import { pgTable, uuid, text, boolean, integer, timestamp, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users.js";
import type { WorldTemplateConfig } from "@character/shared";

export const worldTemplates = pgTable("world_templates", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  slug: text("slug"),
  creatorId: uuid("creator_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  era: text("era").notNull(),
  tags: text("tags").array().notNull().default(sql`'{}'`),
  coverImage: text("cover_image"),
  isPreset: boolean("is_preset").notNull().default(false),
  isPublished: boolean("is_published").notNull().default(false),
  version: integer("version").notNull().default(1),
  config: jsonb("config").$type<WorldTemplateConfig>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
