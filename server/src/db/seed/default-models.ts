import type { ModelRouteConfig, ModelStage } from "@character/shared";

export const defaultModelRoutes: ModelRouteConfig[] = [
  {
    stage: "narrative" as ModelStage,
    provider: "deepseek",
    modelId: "deepseek-v4-pro",
    temperature: 0.8,
    maxTokens: 4096,
    apiKeyEnv: "DEEPSEEK_API_KEY",
    isActive: true,
  },
  {
    stage: "options" as ModelStage,
    provider: "deepseek",
    modelId: "deepseek-v4-flash",
    temperature: 0.7,
    maxTokens: 1024,
    apiKeyEnv: "DEEPSEEK_API_KEY",
    isActive: true,
  },
  {
    stage: "state_extraction" as ModelStage,
    provider: "deepseek",
    modelId: "deepseek-v4-flash",
    temperature: 0.1,
    maxTokens: 1024,
    apiKeyEnv: "DEEPSEEK_API_KEY",
    isActive: true,
  },
  {
    stage: "summary" as ModelStage,
    provider: "deepseek",
    modelId: "deepseek-v4-flash",
    temperature: 0.3,
    maxTokens: 2048,
    apiKeyEnv: "DEEPSEEK_API_KEY",
    isActive: true,
  },
  {
    stage: "free_input" as ModelStage,
    provider: "deepseek",
    modelId: "deepseek-v4-pro",
    temperature: 0.7,
    maxTokens: 2048,
    apiKeyEnv: "DEEPSEEK_API_KEY",
    isActive: true,
  },
];
