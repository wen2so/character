import type { WorldTemplateConfig, RuntimeState } from "@character/shared";

export interface PromptAssemblyParams {
  template: WorldTemplateConfig["promptTemplate"];
  runtimeState: RuntimeState;
  instruction: string; // what the AI should generate now
  worldConfig?: WorldTemplateConfig; // 用于查 NPC 人物设定等扩展信息
}

/**
 * Assembles the full system prompt by combining modular template sections
 * with the current runtime context. Does NOT dump the entire world — only
 * the context relevant to the current moment.
 */
export function buildSystemPrompt(params: PromptAssemblyParams): string {
  const { template, runtimeState, instruction } = params;
  const { player, currentLocation, npcs } = runtimeState;
  const charDefs = (params.worldConfig?.characters ?? []) as any[];
  const locDef = (params.worldConfig?.locations ?? []).find((l: any) => l.id === currentLocation);

  // --- Current location context ---
  const dynamicLocDef = (runtimeState.dynamicLocations ?? {})[currentLocation];
  const locationSection = [
    `[当前场景]`,
    `位置: ${locDef?.name ?? dynamicLocDef?.name ?? currentLocation}`,
  ];
  const locDesc = locDef?.description ?? dynamicLocDef?.description;
  if (locDesc) locationSection.push(`场景描述: ${locDesc}`);
  const locAtmo = locDef?.atmosphere ?? dynamicLocDef?.atmosphere;
  if (locAtmo) locationSection.push(`氛围: ${locAtmo}`);

  // --- NPCs near the player (在场唯一事实来源 presentNpcs，缺省回退按位置匹配) ---
  const presentIds = runtimeState.presentNpcs?.length
    ? runtimeState.presentNpcs
    : Object.values(npcs).filter(n => n.currentLocation === currentLocation).map(n => n.id);
  const nearbyNpcs = presentIds
    .map(id => npcs[id])
    .filter((n: any): n is NonNullable<typeof n> => !!n);

  if (nearbyNpcs.length > 0) {
    const lines = nearbyNpcs.map(n => {
      const def = charDefs.find((c: any) => c.id === n.id);
      const persona = def?.persona ?? {};
      const behavior = def?.behavior ?? {};
      const secretText =
        n.relationship.affection >= 60
          ? (persona.secrets?.[0] ? `秘密: ${persona.secrets[0]}` : "")
          : "（有不愿言说的秘密）";
      const parts = [
        `- ${n.name}（好感${n.relationship.affection}/信任${n.relationship.trust}/敌意${n.relationship.hostility}）`,
        persona.personality ? `性格: ${persona.personality}` : "",
        behavior.speakingStyle ? `说话风格: ${behavior.speakingStyle}` : "",
        behavior.tabooTopics?.length ? `禁忌话题: ${behavior.tabooTopics.join("、")}` : "",
        n.currentGoal ? `当前目标: ${n.currentGoal}` : "",
        n.status && n.status !== "alive" ? `状态: ${n.status}` : "",
        secretText,
      ];
      return parts.filter(Boolean).join("；");
    });
    locationSection.push(`在场人物:\n${lines.join("\n")}`);
  }

  // --- Known locations (dynamic + connected, for consistent scene transitions) ---
  const knownLocLines: string[] = [];
  for (const dyn of Object.values(runtimeState.dynamicLocations ?? {})) {
    if (dyn.id !== currentLocation) knownLocLines.push(`- ${dyn.name}: ${dyn.description}`);
  }
  for (const connId of locDef?.connectedLocations ?? []) {
    const conn = (params.worldConfig?.locations ?? []).find((l: any) => l.id === connId);
    if (conn && conn.id !== currentLocation) knownLocLines.push(`- ${conn.name}（模板地点）`);
  }
  if (knownLocLines.length > 0) {
    locationSection.push(`[已探索地点]（叙事中转移到这些地点时，location_change 的 value 直接写它们的地名）\n${knownLocLines.join("\n")}`);
  }

  // --- Player status ---
  locationSection.push(
    `[你的状态]`,
    `姓名: ${player.name}`,
    `修为: ${player.powerLevel}`,
    ...Object.entries(player.attributes)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `  ${k}: ${v}`),
  );

  // --- Active quests ---
  const activeQuests = Object.entries(runtimeState.activeQuests);
  const questSection = activeQuests.length > 0
    ? [`\n[活跃任务]`, ...activeQuests.map(([, q]) => `- ${q.questId}（当前阶段: ${q.currentStage}）`)]
    : [];

  // --- Recent memory ---
  const memorySection = runtimeState.recentMemory.length > 0
    ? [`\n[近期记忆]`, ...runtimeState.recentMemory.slice(-5).map(m => `- [回合${m.turn}] ${m.summary}`)]
    : [];

  // --- Inventory ---
  const invSection = runtimeState.inventory.length > 0
    ? [`\n[持有物品]`, ...runtimeState.inventory.map(i => `- ${i}`)]
    : [];

  // --- Assemble ---
  return [
    template.rolePrompt,
    template.worldPrompt,
    ...locationSection,
    ...questSection,
    ...memorySection,
    ...invSection,
    template.stylePrompt,
    template.safetyPrompt,
    `\n---\n${instruction}`,
  ].join("\n\n");
}

/**
 * Builds a message list for the chat context (for memory-constrained sessions,
 * include only the last N turns + recentMemory summaries).
 */
export function buildContextMessages(
  recentHistory: { role: "player" | "narrator"; content: string; turn: number }[],
  recentMemory: string,
  maxTurns: number = 20,
): { role: "user" | "assistant"; content: string }[] {
  const recent = recentHistory.slice(-maxTurns);
  const messages: { role: "user" | "assistant"; content: string }[] = [];

  if (recentMemory) {
    messages.push({
      role: "user",
      content: `[之前的剧情摘要]\n${recentMemory}`,
    });
  }

  for (const entry of recent) {
    messages.push({
      role: entry.role === "player" ? "user" : "assistant",
      content: entry.content,
    });
  }

  return messages;
}

/**
 * Builds the prompt for state extraction (structured output).
 */
export function buildExtractionPrompt(
  stateExtractionTemplate: string,
  narrative: string,
): string {
  return [
    stateExtractionTemplate,
    `\n---\n需要提取状态的叙事文本:\n${narrative}`,
  ].join("\n\n");
}

/**
 * Builds the prompt for generating options.
 */
export function buildOptionsPrompt(
  optionsTemplate: string,
  narrative: string,
  runtimeState: RuntimeState,
): string {
  return [
    optionsTemplate,
    `\n[当前状态]`,
    `修为: ${runtimeState.player.powerLevel}`,
    `位置: ${runtimeState.currentLocation}`,
    `\n---\n最新剧情:\n${narrative}`,
  ].join("\n\n");
}
