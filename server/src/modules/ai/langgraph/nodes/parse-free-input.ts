import type { GameGraphStateType } from "../state.js";
import { resolveModel } from "../../model-router.js";
import { generateText } from "ai";
import { z } from "zod";
import type { PlayerActionIntent } from "@character/shared";

const IntentSchema = z.object({
  speech: z.string().optional(),
  action: z.string().optional(),
  target: z.string().optional(),
  unclear: z.boolean().optional(),
});

/**
 * parse_free_input — AI node. Splits a free-text input into what the player
 * SAID vs what the player DID, plus the NPC the input is directed at.
 * Runs only for free_text inputs; other input types pass through untouched.
 */
export async function parseFreeInput(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const { inputType, playerInput, worldConfig, runtimeState } = state;

  if (inputType !== "free_text" || !playerInput.trim()) {
    return { parsedIntent: null };
  }

  const intent: PlayerActionIntent = {
    speech: "",
    action: "",
    targetNpcId: null,
    unclear: false,
  };

  try {
    const model = await resolveModel("free_input");

    const prompt = [
      `把玩家在修仙游戏中的自由输入拆分为意图。输入可能同时包含话语和行动，也可能只有其一。`,
      ``,
      `在场人物：${(runtimeState.presentNpcs ?? [])
        .map((id: string) => {
          const n = runtimeState.npcs[id];
          return n ? `${n.name}(${id})` : id;
        })
        .join("、") || "（无）"}`,
      ``,
      `规则：`,
      `1. speech = 玩家说的话——对话、命令、请求、嘲讽等。是"说出口的话"，不含动作描写。`,
      `2. action = 玩家做的行动——身体行为：攻击、逃跑、躲藏、偷窃、给东西、扑过去救人、挡在面前等。是"实际做的事"，不含对话内容。`,
      `3. target = 玩家的话语或行动指向谁——必须完全等于在场人物 id（或"你"指代在场唯一之人时用该人 id）。指向不明确或未指向任何在场人物时为 null。`,
      `4. 没有话语输出空字符串，没有行动输出空字符串。行动不要改写为话语，反之亦然。`,
      `5. 只有一句话且分不清是说还是做时，倾向 speech；完全无法理解时 unclear=true。`,
      ``,
      `只输出JSON：{ "speech": "...", "action": "...", "target": "npc_id或null", "unclear": false }`,
      `\n---\n玩家输入: ${playerInput}`,
    ].join("\n");

    const { text } = await generateText({
      model,
      system: "你是一个精确的JSON输出机器。只输出被要求的结构化数据。",
      prompt,
      temperature: 0.1,
      maxOutputTokens: 512,
    } as any);

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const result = IntentSchema.safeParse(parsed);
      if (result.success) {
        intent.speech = (result.data.speech ?? "").trim();
        intent.action = (result.data.action ?? "").trim();
        intent.targetNpcId = result.data.target && result.data.target !== "null" ? result.data.target : null;
        intent.unclear = result.data.unclear === true;
      }
    }
  } catch (err) {
    console.warn("parse_free_input failed, treating whole input as speech:", err);
    intent.speech = playerInput;
  }

  return { parsedIntent: intent };
}
