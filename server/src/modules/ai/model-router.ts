import { eq } from "drizzle-orm";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createDeepSeek } from "@ai-sdk/deepseek";
import type { LanguageModel } from "ai";
import { getDb } from "../../config/database.js";
import { modelRoutes } from "../../db/schema/model-routes.js";
import { getEnv } from "../../config/env.js";
import type { ModelStage, ModelRouteConfig } from "@character/shared";

const providerCache = new Map<string, any>();

let routeConfigs: Map<ModelStage, ModelRouteConfig> | null = null;
let lastFetchTime = 0;
const CACHE_TTL = 60_000;

function getProvider(name: string, apiKeyEnv: string, baseUrl?: string | null): any {
  const cacheKey = `${name}:${apiKeyEnv}:${baseUrl ?? ""}`;
  const cached = providerCache.get(cacheKey);
  if (cached) return cached;

  const env = getEnv();
  const apiKey = env[apiKeyEnv as keyof typeof env];
  if (!apiKey || apiKey === "sk-xxx" || apiKey === "sk-ant-xxx") {
    throw new Error(`API key not configured for ${apiKeyEnv}. Set it in .env`);
  }

  let provider: any;
  switch (name) {
    case "anthropic":
      provider = createAnthropic({ apiKey: apiKey as string });
      break;
    case "openai":
      provider = createOpenAI({ apiKey: apiKey as string, baseURL: baseUrl ?? undefined }).chat;
      break;
    case "deepseek":
      provider = createDeepSeek({ apiKey: apiKey as string });
      break;
    default:
      if (!baseUrl) throw new Error(`Custom provider "${name}" requires baseUrl`);
      provider = createOpenAI({ apiKey: apiKey as string, baseURL: baseUrl }).chat;
      break;
  }

  providerCache.set(cacheKey, provider);
  return provider;
}

async function fetchRouteConfigs(): Promise<Map<ModelStage, ModelRouteConfig>> {
  const now = Date.now();
  if (routeConfigs && (now - lastFetchTime) < CACHE_TTL) return routeConfigs;

  const db = getDb();
  const rows = await db.select().from(modelRoutes).where(eq(modelRoutes.isActive, true));

  routeConfigs = new Map();
  for (const row of rows) {
    routeConfigs.set(row.stage as ModelStage, {
      stage: row.stage as ModelStage,
      provider: row.provider,
      modelId: row.modelId,
      temperature: row.temperature,
      maxTokens: row.maxTokens,
      apiKeyEnv: row.apiKeyEnv,
      baseUrl: row.baseUrl ?? undefined,
      isActive: row.isActive,
    });
  }
  lastFetchTime = now;
  return routeConfigs;
}

export async function resolveModel(stage: ModelStage): Promise<any> {
  const configs = await fetchRouteConfigs();
  const config = configs.get(stage);
  if (!config) throw new Error(`No model configured for stage: ${stage}`);
  const provider = getProvider(config.provider, config.apiKeyEnv, config.baseUrl);
  return provider(config.modelId);
}

export async function getModelConfig(stage: ModelStage): Promise<ModelRouteConfig | null> {
  const configs = await fetchRouteConfigs();
  return configs.get(stage) ?? null;
}

export function clearModelCache(): void {
  providerCache.clear();
  routeConfigs = null;
  lastFetchTime = 0;
}
