import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { getEnv } from "../../config/env.js";
import type { ModelStage } from "@character/shared";

export interface TestRouteInput {
  stage: ModelStage;
  provider: string;
  modelId: string;
  temperature: number;
  maxTokens: number;
  apiKeyEnv: string;
  baseUrl?: string | null;
}

export interface TestRouteResult {
  ok: boolean;
  message: string;
  reply?: string;
}

function isPlaceholderKey(key: string | undefined): boolean {
  return !key || key === "sk-xxx" || key === "sk-ant-xxx";
}

// Builds a model provider for a single connectivity test, independent of the
// model-router cache so the test always reflects the config being tested.
function buildTestProvider(input: TestRouteInput): any {
  const env = getEnv();
  const apiKey = env[input.apiKeyEnv as keyof typeof env] as string | undefined;
  if (isPlaceholderKey(apiKey)) {
    throw new Error(`API key 未配置: ${input.apiKeyEnv}。请在 server/.env 中设置。`);
  }

  switch (input.provider) {
    case "anthropic":
      return createAnthropic({ apiKey: apiKey as string });
    case "openai":
      return createOpenAI({ apiKey: apiKey as string });
    case "deepseek":
      return createDeepSeek({ apiKey: apiKey as string });
    default:
      if (!input.baseUrl) throw new Error(`自定义 provider "${input.provider}" 需要 baseUrl`);
      return createOpenAI({ apiKey: apiKey as string, baseURL: input.baseUrl });
  }
}

export async function testRouteConnection(input: TestRouteInput): Promise<TestRouteResult> {
  try {
    const provider = buildTestProvider(input);
    const model = provider(input.modelId);

    const { text } = await generateText({
      model,
      prompt: "请回复：连接成功",
      temperature: 0,
      maxOutputTokens: 16,
      abortSignal: AbortSignal.timeout(30_000),
    });

    return { ok: true, message: "连接成功", reply: (text || "").slice(0, 100) };
  } catch (err: any) {
    return { ok: false, message: err?.message ?? String(err) };
  }
}
