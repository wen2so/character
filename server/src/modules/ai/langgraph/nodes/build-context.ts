import type { GameGraphStateType } from "../state.js";
import type { GameContext } from "@character/shared";

/**
 * build_context — ENGINE node. Assembles context snapshot from RuntimeState.
 */
export async function buildContext(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const { runtimeState, worldConfig } = state;
  const { currentLocation, npcs } = runtimeState;

  const locationDef = worldConfig?.locations?.find((l: any) => l.id === currentLocation);

  // 在场 NPC 以运行时 presentNpcs 为准（缺省回退模板静态列表）
  const locationNpcIds: string[] = Array.isArray(runtimeState.presentNpcs)
    ? runtimeState.presentNpcs
    : (locationDef?.npcsPresent ?? []);

  const npcsPresent = locationNpcIds
    .filter((id: string) => npcs[id])
    .map((id: string) => ({
      id,
      name: npcs[id]!.name,
      personality: worldConfig?.characters?.find((c: any) => c.id === id)?.persona?.personality ?? "",
      relationship: npcs[id]!.relationship,
    }));

  const activeQuestsSummary = Object.entries(runtimeState.activeQuests).map(([qid, q]: [string, any]) => {
    const questDef = worldConfig?.quests?.find((qDef: any) => qDef.id === qid);
    return {
      name: questDef?.name ?? qid,
      stage: questDef?.stages?.find((s: any) => s.order === q.currentStage)?.name ?? `阶段${q.currentStage}`,
    };
  });

  const recentMemoryText = runtimeState.recentMemory
    .slice(-10)
    .map((m: any) => `[回合${m.turn}] ${m.summary}`)
    .join("\n");

  const contextSnapshot: GameContext = {
    location: {
      id: currentLocation,
      name: locationDef?.name ?? currentLocation,
      description: locationDef?.description ?? "",
      atmosphere: locationDef?.atmosphere ?? "",
      connectedLocations: locationDef?.connectedLocations ?? [],
      availableActions: locationDef?.availableActions ?? [],
    },
    npcsPresent,
    recentMemory: recentMemoryText,
    activeQuestsSummary,
    inventorySummary: runtimeState.inventory.map((iid: string) => {
      const item = worldConfig?.items?.find((i: any) => i.id === iid);
      return item?.name ?? iid;
    }),
  };

  return { contextSnapshot };
}
