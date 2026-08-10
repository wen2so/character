import type { GameGraphStateType } from "../state.js";
import { buildSystemPrompt } from "../../prompt-builder.js";

/**
 * build_prompt — ENGINE node. Assembles the modular system prompt.
 */
export async function buildPrompt(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const { runtimeState, worldConfig, inputType, playerInput, selectedOptionId, generatedOptions } = state;
  const promptTemplate = worldConfig?.promptTemplate;

  if (!promptTemplate) {
    throw new Error("World config has no promptTemplate");
  }

  let instruction: string;
  switch (inputType) {
    case "system":
      instruction = "这是故事的开始。请根据下面的开场场景生成第一段剧情叙述。叙述要引人入胜，建立世界观和氛围。";
      break;
    case "choice": {
      const options: any[] = generatedOptions ?? [];
      const option = options.find((o: any) => o.id === selectedOptionId);
      instruction = `玩家选择了: "${option?.text ?? selectedOptionId}"\n请根据这个选择继续推进剧情。`;
      break;
    }
    case "free_text": {
      const intent = state.parsedIntent ?? {};
      const speech = (intent.speech ?? playerInput ?? "").trim();
      const action = (intent.action ?? "").trim();
      const targetNpcId: string | null = intent.targetNpcId ?? null;
      const targetName = targetNpcId
        ? (state.runtimeState.npcs[targetNpcId]?.name ??
          state.worldConfig?.characters?.find((c: any) => c.id === targetNpcId)?.name ?? "")
        : "";

      // 上回合自由行动的结局（accepted/rejected/partial），保证行动有连续后果
      const lastAct = state.runtimeState.lastPlayerAction;
      const feedback = lastAct && lastAct.turn === state.runtimeState.turn - 1
        ? `上回合行动结果（必须作为当前回合剧情的既定事实延续，不得推翻或重演）:\n${lastAct.summary}`
        : "";

      const speechLine = speech ? `玩家说的话: "${speech}"` : "玩家没有开口说话。";
      const actionLine = action
        ? `玩家做出的行动: ${action}${targetName ? `（目标: ${targetName}）` : ""}`
        : "玩家没有实际动作，只有上述话语。";

      instruction = `${speechLine}
${actionLine}
${feedback ? feedback + "\n" : ""}
回应规则：
1. 【硬约束】"玩家说的话"是台词：以对话形式呈现，让 NPC 听见并回应——但不能把它转述成玩家的行动。玩家说的话不要被"执行"成已经发生的事实（威胁只是威胁，放话只是放话，除非他在同一输入里做了行动）。
2. 【硬约束】"玩家做出的行动"才是行动：用行为描写写出玩家实际做了的动作及其后果——出手、逃跑、偷东西、救人等。行动可能成功、失败或部分成功，由叙事合理决定（修为差距、在场人物反应、环境条件）。未命中的目标=行动没有明确指向，按常识处理。
3. 如果行动明显不可行（如凡人期想秒杀金丹老祖、凭空要求获得宝物/修为/逆天改命）：不要写成"已经成功"，也不要写成"这句话说了出来"——写成玩家尝试了行动，然后被现实挡住：力量不足被弹开、被拦住、引起哄笑或警惕，NPC 出言提醒，叙事就此收束，绝不凭空满足。
4. 玩家说话与行动同时存在时，两者都要出现在叙事中：话语得到回应，行动得到执行，顺序自然。
5. 行动会带来后果：NPC 好感/敌意变化、后续剧情的连锁反应。`;
      break;
    }
    case "npc_talk": {
      const targetNpc = worldConfig?.characters?.find((c: any) => c.id === state.npcId);
      const npcName = runtimeState.npcs[state.npcId ?? ""]?.name ?? targetNpc?.name ?? state.npcId ?? "";
      instruction = `玩家正与 ${npcName} 交谈。

要求：
1. 请让 ${npcName} 以他的性格与说话风格回应，叙述他的神态与动作。
2. 这是群像世界：在场其他人不会消失——他们会聆听、插话、旁观、做自己的事，或对这段对话做出反应。被忽视的在场者可以表达不满或好奇。
3. 如果 ${npcName} 不在现场，先写他如何到来，或写他缺席时的回应（旁人告知行踪等），再自然继续。`;
      break;
    }
    default:
      instruction = "根据当前状态推进剧情。";
  }

  const assembledPrompt = buildSystemPrompt({
    template: promptTemplate,
    runtimeState,
    instruction,
    worldConfig,
  });

  return { assembledPrompt };
}
