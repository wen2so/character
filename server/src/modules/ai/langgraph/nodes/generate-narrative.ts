import type { GameGraphStateType } from "../state.js";
import { resolveModel, getModelConfig } from "../../model-router.js";
import { streamText } from "ai";
import { buildContextMessages } from "../../prompt-builder.js";

/**
 * generate_narrative — AI node. Uses Vercel AI SDK streamText.
 */
export async function generateNarrative(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const { assembledPrompt, recentChatHistory, runtimeState, sseSend } = state;

  if (!assembledPrompt) throw new Error("No assembled prompt");

  const model = await resolveModel("narrative");
  const config = await getModelConfig("narrative");

  const messages = buildContextMessages(
    recentChatHistory,
    runtimeState.recentMemory.slice(-5).map((m: any) => m.summary).join("\n"),
    15,
  );

  // AI SDK requires at least one message. If there's no chat history
  // (first turn), inject an opening instruction message.
  if (messages.length === 0) {
    messages.push({
      role: "user",
      content: "（故事开始）请现在开始叙述剧情。",
    });
  }

  sseSend?.({ type: "start", turnId: `turn_${runtimeState.turn + 1}` });

  let fullText = "";

  try {
    const result = streamText({
      model,
      system: assembledPrompt,
      messages,
      temperature: config?.temperature ?? 0.8,
      maxOutputTokens: config?.maxTokens ?? 4096,
    } as any);

    for await (const chunk of result.textStream) {
      fullText += chunk;
      sseSend?.({ type: "narrative_delta", text: chunk });
    }

    sseSend?.({ type: "narrative_end" });
  } catch (err) {
    console.error("generate_narrative error:", err);
    sseSend?.({ type: "narrative_end" });
    throw err;
  }

  return { narrativeText: fullText };
}
