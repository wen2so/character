import type { GameGraphStateType } from "../state.js";
import { evaluateCondition } from "./evaluate-conditions.js";

/**
 * check_triggers — ENGINE node. Checks chapter transitions and ending conditions.
 */
export async function checkTriggers(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const { runtimeState, worldConfig } = state;

  let chapterTransition: { chapter: string; title?: string } | null = null;
  let endingTriggered: { endingId: string; name: string; isGood: boolean } | null = null;

  const chapters: any[] = worldConfig?.storyGraph?.chapters ?? [];
  for (const chapter of chapters) {
    if (chapter.id === runtimeState.currentChapter) continue;
    if (evaluateCondition(runtimeState, chapter.triggerCondition, worldConfig)) {
      chapterTransition = { chapter: chapter.id, title: chapter.title };
      // 写回当前章节——否则 currentChapter 永远是序章，chapter_reached 条件与
      // instance.chapterReached 永远不推进
      runtimeState.currentChapter = chapter.id;
      // 记入 timeline（TOC 每章起始回合的数据源，/state 与最终回合同步读它）
      runtimeState.timeline.push({
        turn: runtimeState.turn,
        type: "chapter_start",
        description: chapter.title ?? chapter.id,
      });
      break;
    }
  }

  const endings: any[] = worldConfig?.storyGraph?.endings ?? [];
  for (const ending of endings) {
    if (evaluateCondition(runtimeState, ending.condition, worldConfig)) {
      endingTriggered = { endingId: ending.id, name: ending.name, isGood: ending.isGood };
      break;
    }
  }

  return { chapterTransition, endingTriggered };
}
