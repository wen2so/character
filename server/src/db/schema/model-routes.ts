import { pgTable, uuid, text, boolean, doublePrecision, integer, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const modelRoutes = pgTable("model_routes", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  stage: text("stage", {
    enum: ["narrative", "options", "state_extraction", "summary", "free_input"]
  }).notNull().unique(),
  provider: text("provider").notNull(),
  modelId: text("model_id").notNull(),
  temperature: doublePrecision("temperature").notNull().default(0.7),
  maxTokens: integer("max_tokens").notNull().default(4096),
  apiKeyEnv: text("api_key_env").notNull(),
  baseUrl: text("base_url"),
  isActive: boolean("is_active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
