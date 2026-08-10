import "dotenv/config";
import { getDb, closeDb } from "../../config/database.js";
import { ensureDatabase } from "../../config/ensure-db.js";
import { modelRoutes } from "../../db/schema/model-routes.js";
import { worldTemplates } from "../../db/schema/world-templates.js";
import { users } from "../../db/schema/users.js";
import { defaultModelRoutes } from "./default-models.js";
import { xianxiaWorld } from "./preset-worlds.js";
import { eq } from "drizzle-orm";

async function seed() {
  await ensureDatabase();
  const db = getDb();
  console.log("🌱 Seeding database...");

  // Create system user for preset worlds
  let systemUserId: string;
  const existingSystemUser = await db.select().from(users).where(eq(users.openid, "system")).limit(1);
  if (existingSystemUser.length > 0 && existingSystemUser[0]) {
    systemUserId = existingSystemUser[0].id;
    console.log("  System user already exists");
  } else {
    const result = await db.insert(users).values({
      openid: "system",
      nickname: "系统",
      isCreator: true,
    }).returning({ id: users.id });
    systemUserId = result[0]!.id;
    console.log("  Created system user");
  }

  // Seed model routes
  console.log("  Seeding model routes...");
  for (const route of defaultModelRoutes) {
    const existing = await db.select().from(modelRoutes).where(eq(modelRoutes.stage, route.stage)).limit(1);
    if (existing.length === 0) {
      await db.insert(modelRoutes).values(route);
      console.log(`    ✓ ${route.stage} → ${route.provider}/${route.modelId}`);
    } else {
      await db.update(modelRoutes).set({
        provider: route.provider,
        modelId: route.modelId,
        temperature: route.temperature,
        maxTokens: route.maxTokens,
        apiKeyEnv: route.apiKeyEnv,
        isActive: route.isActive,
        updatedAt: new Date(),
      }).where(eq(modelRoutes.stage, route.stage));
      console.log(`    ↻ ${route.stage} updated`);
    }
  }

  // Seed preset worlds
  console.log("  Seeding preset worlds...");
  const existingXianxia = await db.select().from(worldTemplates).where(eq(worldTemplates.name, "修仙世界")).limit(1);
  if (existingXianxia.length === 0) {
    await db.insert(worldTemplates).values({
      creatorId: systemUserId,
      slug: "xianxia",
      name: "修仙世界",
      description: "灵气充沛的修仙大陆，从凡人到飞升的完整修炼体系。正道魔道对立，秘境古墓暗藏机缘。适合喜欢角色成长、探索和宗门政治的玩家。",
      era: "上古仙侠时代",
      tags: ["修仙", "宗门", "冒险", "成长", "正魔之争"],
      isPreset: true,
      isPublished: true,
      config: xianxiaWorld,
    });
    console.log("    ✓ 修仙世界");
  } else {
    // Upsert: 回填 slug 并同步最新 config（预设世界的 prompt/群像/emoji 指令随 seed 更新）
    await db.update(worldTemplates).set({
      slug: "xianxia",
      config: xianxiaWorld,
      updatedAt: new Date(),
    }).where(eq(worldTemplates.name, "修仙世界"));
    console.log("    ↻ 修仙世界 updated (slug + config)");
  }

  console.log("✅ Seed complete!");
}

seed()
  .catch(console.error)
  .finally(() => closeDb());
