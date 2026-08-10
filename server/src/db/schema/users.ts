import { pgTable, uuid, varchar, text, boolean, integer, doublePrecision, timestamp, uniqueIndex, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { UserPreferences } from "./types.js";

export const users = pgTable("users", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  openid: varchar("openid", { length: 64 }).notNull().unique(),
  nickname: text("nickname"),
  avatarUrl: text("avatar_url"),
  isCreator: boolean("is_creator").notNull().default(false),
  preferences: jsonb("preferences").$type<UserPreferences>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
