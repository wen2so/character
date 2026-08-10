// Isolate: test resolveModel + streamText with DeepSeek directly
import { resolveModel, getModelConfig } from "../src/modules/ai/model-router.js";
import { streamText } from "ai";
import "dotenv/config";

async function main() {
  try {
    console.log("Resolving narrative model...");
    const model = await resolveModel("narrative");
    const config = await getModelConfig("narrative");
    console.log("Model config:", JSON.stringify(config));

    console.log("Streaming text...");
    const result = streamText({
      model,
      system: "你是一个测试助手。",
      prompt: "请回复：测试成功",
      temperature: config?.temperature ?? 0.8,
      maxOutputTokens: 100,
    } as any);

    let fullText = "";
    for await (const chunk of result.textStream) {
      fullText += chunk;
    }
    console.log("Streamed text:", JSON.stringify(fullText));
    if (fullText) {
      console.log("SUCCESS: narrative generation works");
    } else {
      console.log("FAIL: empty output from model");
    }
  } catch (err: any) {
    console.error("ERROR:", err.message);
    console.error("STACK:", err.stack?.split("\n").slice(0, 5).join("\n"));
  }
}

main();
