import type { GameGraphStateType } from "../state.js";
import type { SSEEvent } from "@character/shared";

/**
 * finalize_response — ENGINE node. Assembles final response and emits SSE events.
 */
export async function finalizeResponse(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const {
    narrativeText, generatedOptions, stateChanges,
    chapterTransition, endingTriggered, triggeredEvents,
    sseSend, runtimeState,
  } = state;

  const events: SSEEvent[] = [];

  // 持久化本回合选项，供续玩恢复与 build_prompt 回填选项文本
  runtimeState.lastOptions = generatedOptions ?? [];

  if (stateChanges && stateChanges.length > 0) {
    // 当前地点名：模板地点或动态地点（前端 top-bar 展示名称而非 id）
    const locDef = (state.worldConfig?.locations ?? []).find((l: any) => l.id === runtimeState.currentLocation);
    const dynLoc = runtimeState.dynamicLocations?.[runtimeState.currentLocation];
    const updatePayload: SSEEvent = {
      type: "state_update",
      changes: {
        attributes: runtimeState.player.attributes,
        powerLevel: runtimeState.player.powerLevel,
        status: runtimeState.player.status,
        location: runtimeState.currentLocation,
        locationName: locDef?.name ?? dynLoc?.name,
        dynamicLocations: runtimeState.dynamicLocations ?? {},
        flags: runtimeState.storyFlags,
        inventory: runtimeState.inventory,
        // 在场名单与 NPC 状态整包下发（数据量小），供前端实时刷新"在场之人"
        presentNpcs: runtimeState.presentNpcs ?? [],
        npcs: runtimeState.npcs,
      },
    };
    events.push(updatePayload);
    sseSend?.(updatePayload);
  }

  if (generatedOptions && generatedOptions.length > 0) {
    const optsPayload: SSEEvent = { type: "options", options: generatedOptions };
    events.push(optsPayload);
    sseSend?.(optsPayload);
  }

  if (chapterTransition) {
    const chPayload: SSEEvent = { type: "chapter_transition", chapter: chapterTransition.chapter, title: chapterTransition.title };
    events.push(chPayload);
    sseSend?.(chPayload);
  }

  if (endingTriggered) {
    const endPayload: SSEEvent = { type: "ending", endingId: endingTriggered.endingId, name: endingTriggered.name, isGood: endingTriggered.isGood };
    events.push(endPayload);
    sseSend?.(endPayload);
  }

  for (const evt of triggeredEvents ?? []) {
    const evtPayload: SSEEvent = { type: "event", eventId: evt.eventId, name: evt.name, narrative: evt.narrative, choices: evt.choices };
    events.push(evtPayload);
    sseSend?.(evtPayload);
  }

  return { responsePayload: events };
}
