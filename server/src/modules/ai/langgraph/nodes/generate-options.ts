import type { GameGraphStateType } from "../state.js";
import { resolveModel } from "../../model-router.js";
import { generateText } from "ai";
import { buildOptionsPrompt } from "../../prompt-builder.js";
import type { GameOption } from "@character/shared";

const OptionsResultSchema = `{ "options": [{ "id": "opt1", "text": "...", "hint": "..." }] }`;

/**
 * generate_options — AI node. Generates 3-4 ABCD options.
 */
export async function generateOptions(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const { narrativeText, runtimeState, worldConfig } = state;

  if (!narrativeText) return { generatedOptions: [] };

  const optionsPrompt = buildOptionsPrompt(
    worldConfig?.promptTemplate?.optionsPrompt ??
    `根据当前剧情生成3-4个选项。输出JSON格式：${OptionsResultSchema}`,
    narrativeText,
    runtimeState,
  );

  let generatedOptions: GameOption[] = [];

  try {
    const model = await resolveModel("options");

    const { text } = await generateText({
      model,
      system: "你是一个精确的JSON输出机器。只输出被要求的结构化数据。",
      prompt: optionsPrompt,
      temperature: 0.7,
      maxOutputTokens: 1024,
    } as any);

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed.options && Array.isArray(parsed.options)) {
        generatedOptions = parsed.options.slice(0, 4).map((opt: any, i: number) => ({
          id: opt.id ?? `opt${i + 1}`,
          text: opt.text ?? `选项 ${i + 1}`,
          hint: opt.hint ?? undefined,
        }));
      }
    }
  } catch (err) {
    console.warn("Options generation failed:", err);
  }

  // Fallback + 自定义输入由前端常驻输入行提供，不再追加伪选项
  if (generatedOptions.length === 0) {
    generatedOptions = [
      { id: "opt1", text: "继续前进", hint: "推进当前剧情" },
      { id: "opt2", text: "仔细观察周围", hint: "可能发现隐藏信息" },
      { id: "opt3", text: "与在场的人交谈", hint: "了解更多信息" },
    ];
  }

  return { generatedOptions };
}
