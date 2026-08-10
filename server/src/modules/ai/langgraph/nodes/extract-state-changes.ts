import type { GameGraphStateType } from "../state.js";
import { resolveModel } from "../../model-router.js";
import { generateText } from "ai";
import { buildExtractionPrompt } from "../../prompt-builder.js";
import type { StateChange } from "@character/shared";
import { z } from "zod";

const StateChangeSchema = z.object({
  type: z.enum([
    "attribute_delta", "flag_set", "flag_delete",
    "item_add", "item_remove",
    "quest_start", "quest_stage", "quest_complete", "quest_fail",
    "npc_move", "npc_relationship", "npc_memory", "npc_status",
    "npc_present", "npc_speak",
    "location_change", "power_level", "timeline_add", "memory_add",
    "status_change",
    "player_action",
  ]),
  target: z.string(),
  value: z.union([z.number(), z.string(), z.boolean(), z.record(z.unknown())]).optional(),
  reason: z.string().optional(),
});

const ExtractionResultSchema = z.object({
  changes: z.array(StateChangeSchema),
});

/**
 * extract_state_changes — AI node. Structured extraction of state deltas from narrative.
 */
export async function extractStateChanges(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const { narrativeText, worldConfig } = state;

  if (!narrativeText) return { stateChanges: [] };

  const extractionPrompt = buildExtractionPrompt(
    worldConfig?.promptTemplate?.stateExtractionPrompt ??
    "从叙事中提取游戏状态变更。如果没有变更，返回空数组。",
    narrativeText,
  );

  let stateChanges: StateChange[] = [];

  try {
    const model = await resolveModel("state_extraction");

    const { text } = await generateText({
      model,
      system: "你是一个精确的JSON输出机器。只输出被要求的结构化数据。",
      prompt: extractionPrompt,
      temperature: 0.1,
      maxOutputTokens: 1024,
    } as any);

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const result = ExtractionResultSchema.safeParse(parsed);
      if (result.success) {
        stateChanges = result.data.changes;
      }
    }
  } catch (err) {
    console.warn("State extraction failed (non-fatal):", err);
  }

  return { stateChanges };
}
