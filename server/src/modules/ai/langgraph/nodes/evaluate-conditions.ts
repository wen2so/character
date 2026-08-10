import type { GameGraphStateType } from "../state.js";
import type { ConditionResult, TriggeredEvent, RuntimeState, Condition } from "@character/shared";

/**
 * evaluate_conditions — ENGINE node. Evaluates all structured conditions.
 */
export async function evaluateConditions(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const { runtimeState, worldConfig } = state;
  const events: any[] = worldConfig?.events ?? [];
  const triggeredEvents: TriggeredEvent[] = [];
  const conditionsEvaluated: ConditionResult[] = [];

  for (const event of events) {
    if (!event.triggerCondition) continue;

    if (event.repeatable && event.cooldownTurns > 0) {
      const lastTurn = runtimeState.lastNpcInteractions?.[`event:${event.id}`];
      if (lastTurn && (runtimeState.turn - lastTurn) < event.cooldownTurns) continue;
    }

    if (event.locations.length > 0 && !event.locations.includes(runtimeState.currentLocation)) continue;

    const passed = evaluateCondition(runtimeState, event.triggerCondition, worldConfig);
    conditionsEvaluated.push({
      condition: event.triggerCondition,
      passed,
      description: `Event "${event.name}": ${passed ? "triggered" : "not met"}`,
    });

    if (passed) {
      triggeredEvents.push({
        eventId: event.id,
        name: event.name,
        narrative: event.narrative,
        choices: event.choices.map((c: any) => ({
          id: c.id,
          text: c.text,
          available: c.condition ? evaluateCondition(runtimeState, c.condition, worldConfig) : true,
        })),
      });
    }
  }

  // Check quest stage completions
  for (const [qid, qProgress] of Object.entries(runtimeState.activeQuests)) {
    const questDef = worldConfig?.quests?.find((q: any) => q.id === qid);
    if (!questDef) continue;

    const currentStage = questDef.stages?.find((s: any) => s.order === qProgress.currentStage);
    if (currentStage?.completionCondition) {
      const stagePassed = evaluateCondition(runtimeState, currentStage.completionCondition, worldConfig);
      if (stagePassed && !qProgress.stageConditions[qProgress.currentStage]) {
        conditionsEvaluated.push({
          condition: currentStage.completionCondition,
          passed: true,
          description: `Quest "${questDef.name}" stage ${qProgress.currentStage} complete`,
        });
      }
    }
  }

  return { triggeredEvents, conditionsEvaluated };
}

export function evaluateCondition(runtimeState: RuntimeState, condition: Condition, worldConfig?: any): boolean {
  switch (condition.type) {
    case "attribute": {
      const val = runtimeState.player.attributes[condition.attr];
      if (val === undefined) return false;
      return compare(val, condition.op, condition.value);
    }
    case "relationship": {
      const npc = runtimeState.npcs[condition.npcId];
      if (!npc) return false;
      const dim = npc.relationship[condition.dimension];
      if (dim === undefined) return false;
      return compare(dim, condition.op, condition.value);
    }
    case "has_item": {
      const count = runtimeState.inventory.filter(i => i === condition.itemId).length;
      return count >= (condition.count ?? 1);
    }
    case "flag": {
      const flagVal = runtimeState.storyFlags[condition.flagId];
      // 条件为 true 时按真值语义判定（兼容旧存档中显式存的 false 值），其余严格相等
      if (condition.value === true) return Boolean(flagVal);
      return flagVal === condition.value;
    }
    case "quest_status": {
      if (condition.status === "completed") return runtimeState.completedQuests.includes(condition.questId);
      if (condition.status === "failed") return runtimeState.failedQuests.includes(condition.questId);
      if (condition.status === "active") {
        const q = runtimeState.activeQuests[condition.questId];
        if (!q) return false;
        if (condition.stage !== undefined) return q.currentStage >= condition.stage;
        return true;
      }
      return false;
    }
    case "location": return runtimeState.currentLocation === condition.locationId;
    case "chapter_reached": return runtimeState.currentChapter === condition.chapterId;
    case "power_level": {
      // 修为条件按"达到该境界即满足"的 >= 语义判定（突破后不丢失章节触发）；
      // 任一侧不在模板等级表中时回退严格相等，防止模板写错境界名误命中。
      const levels: string[] = worldConfig?.rules?.powerSystem?.levels ?? [];
      const curIdx = levels.indexOf(runtimeState.player.powerLevel);
      const condIdx = levels.indexOf(condition.level);
      if (curIdx !== -1 && condIdx !== -1) return curIdx >= condIdx;
      return runtimeState.player.powerLevel === condition.level;
    }
    case "and": return condition.conditions.every(c => evaluateCondition(runtimeState, c, worldConfig));
    case "or": return condition.conditions.some(c => evaluateCondition(runtimeState, c, worldConfig));
    case "not": return !evaluateCondition(runtimeState, condition.condition, worldConfig);
    default: return false;
  }
}

function compare(a: number, op: string, b: number): boolean {
  switch (op) {
    case ">=": return a >= b;
    case "<=": return a <= b;
    case ">": return a > b;
    case "<": return a < b;
    case "==": return a === b;
    case "!=": return a !== b;
    default: return false;
  }
}
