import type { GameGraphStateType } from "../state.js";
import type { RuntimeState, DynamicLocation } from "@character/shared";

/**
 * apply_state_changes — ENGINE node. Validates and applies StateChange[] to RuntimeState.
 */
export async function applyStateChanges(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const { runtimeState, stateChanges, worldConfig } = state;

  const updated = structuredClone(runtimeState as any) as RuntimeState;
  const attrSchema: any[] = worldConfig?.attributeSchema?.attributes ?? [];
  const levels: string[] = worldConfig?.rules?.powerSystem?.levels ?? [];
  const locDefs: any[] = worldConfig?.locations ?? [];

  if (stateChanges && stateChanges.length > 0) {
    for (const change of stateChanges) {
      applySingleChange(updated, change, attrSchema, levels, locDefs);
    }
  }

  updated.turn += 1;
  return { runtimeState: updated };
}

function applySingleChange(rs: RuntimeState, change: any, attrSchema: any[], levels: string[], locDefs: any[]): void {
  switch (change.type) {
    case "attribute_delta": {
      if (typeof change.value === "number") {
        const attr = attrSchema.find((a: any) => a.id === change.target);
        const current = rs.player.attributes[change.target] ?? 0;
        // level 型属性（如修为）按等级表索引钳制，每次最多跨越一个等级
        if (attr?.type === "level" && levels.length > 0) {
          const curIdx = levels.indexOf(String(current));
          const newIdx = levels.indexOf(String(current + change.value));
          if (curIdx === -1 || newIdx === -1) break; // 数值不在等级表中，丢弃
          const clampedIdx = Math.max(0, Math.min(levels.length - 1, curIdx + Math.sign(change.value)));
          rs.player.attributes[change.target] = clampedIdx;
        } else {
          const newVal = current + change.value;
          rs.player.attributes[change.target] = attr
            ? Math.max(attr.range.min, Math.min(attr.range.max, newVal))
            : newVal;
        }
      }
      break;
    }
    case "flag_set": {
      if (change.value !== undefined) rs.storyFlags[change.target] = change.value;
      break;
    }
    case "flag_delete": delete rs.storyFlags[change.target]; break;
    case "item_add": {
      if (!rs.inventory.includes(change.target)) rs.inventory.push(change.target);
      break;
    }
    case "item_remove": {
      const idx = rs.inventory.indexOf(change.target);
      if (idx !== -1) rs.inventory.splice(idx, 1);
      break;
    }
    case "quest_start": {
      if (!rs.activeQuests[change.target]) {
        rs.activeQuests[change.target] = { questId: change.target, currentStage: 0, startedAt: rs.turn, stageConditions: {} };
      }
      break;
    }
    case "quest_stage": {
      if (rs.activeQuests[change.target] && typeof change.value === "number") {
        rs.activeQuests[change.target]!.currentStage = change.value;
      }
      break;
    }
    case "quest_complete": {
      if (rs.activeQuests[change.target]) {
        delete rs.activeQuests[change.target];
        if (!rs.completedQuests.includes(change.target)) rs.completedQuests.push(change.target);
      }
      break;
    }
    case "quest_fail": {
      if (rs.activeQuests[change.target]) {
        delete rs.activeQuests[change.target];
        if (!rs.failedQuests.includes(change.target)) rs.failedQuests.push(change.target);
      }
      break;
    }
    case "npc_move": {
      if (rs.npcs[change.target] && typeof change.value === "string") {
        // 目标位置须为模板地点或已登记动态地点，防止 LLM 编造位置
        if (isKnownLocation(change.value, locDefs, rs)) rs.npcs[change.target]!.currentLocation = change.value;
        else console.warn(`npc_move dropped: "${change.value}" is not a known location`, change.reason ?? "");
      } else if (rs.npcs[change.target] && typeof change.value === "object" && change.value) {
        const mv = change.value as Record<string, unknown>;
        if (typeof mv.location === "string" && isKnownLocation(mv.location, locDefs, rs)) {
          rs.npcs[change.target]!.currentLocation = mv.location;
        }
        if (typeof mv.present === "boolean") setPresent(rs, change.target, mv.present);
      }
      break;
    }
    case "npc_present": {
      if (rs.npcs[change.target] && typeof change.value === "object" && change.value) {
        const pv = change.value as Record<string, unknown>;
        if (typeof pv.present === "boolean") setPresent(rs, change.target, pv.present);
      }
      break;
    }
    case "npc_speak": {
      if (rs.npcs[change.target] && typeof change.value === "string") {
        rs.npcs[change.target]!.memories.push(`[他说] ${change.value}`);
      }
      break;
    }
    case "npc_relationship": {
      if (rs.npcs[change.target] && typeof change.value === "object" && change.value) {
        const rel = change.value as Record<string, number>;
        const npc = rs.npcs[change.target]!;
        if (rel.affection !== undefined) npc.relationship.affection = clamp(npc.relationship.affection + rel.affection, 0, 100);
        if (rel.trust !== undefined) npc.relationship.trust = clamp(npc.relationship.trust + rel.trust, 0, 100);
        if (rel.hostility !== undefined) npc.relationship.hostility = clamp(npc.relationship.hostility + rel.hostility, 0, 100);
      }
      break;
    }
    case "npc_memory": {
      if (rs.npcs[change.target] && typeof change.value === "string") {
        rs.npcs[change.target]!.memories.push(change.value);
      }
      break;
    }
    case "npc_status": {
      if (rs.npcs[change.target] && typeof change.value === "string") {
        rs.npcs[change.target]!.status = change.value;
      }
      break;
    }
    case "location_change": {
      // 模板命中（id 或 name）→ 直接切换，并清除该地点的动态登记（模板地点优先）
      const templateLoc = locDefs.find((l: any) => l.id === change.value || l.name === change.value);
      if (templateLoc) {
        rs.currentLocation = templateLoc.id;
        if (rs.dynamicLocations) delete rs.dynamicLocations[templateLoc.id];
        break;
      }
      // 模板外：登记为动态新地点。只收"真名 + 描述"（"名:描述"字符串或 {name, description} 对象），
      // 只有名字/裸 id 的空壳地点丢弃，防 LLM 为移动而移动编造场景。
      const dyn = parseDynamicLocation(change.value, rs);
      if (dyn) {
        if (!rs.dynamicLocations) rs.dynamicLocations = {};
        rs.dynamicLocations[dyn.id] = dyn;
        rs.currentLocation = dyn.id;
      } else {
        console.warn(`location_change dropped: "${String(change.value)}" — not a template location and lacks a description`, change.reason ?? "");
      }
      break;
    }
    case "power_level": {
      // 引擎钳制：修为最多每回合跨越一个等级，且必须是等级表中的真实境界
      if (typeof change.value === "string" && levels.length > 0) {
        const curIdx = levels.indexOf(rs.player.powerLevel);
        const newIdx = levels.indexOf(change.value);
        if (newIdx === -1) {
          console.warn(`power_level change dropped: "${change.value}" not in level list`, change.reason ?? "");
        } else if (curIdx === -1 || newIdx - curIdx > 1) {
          console.warn(`power_level change dropped: ${rs.player.powerLevel} -> ${change.value} skips levels`, change.reason ?? "");
        } else {
          rs.player.powerLevel = change.value;
        }
      } else if (typeof change.value === "string") {
        rs.player.powerLevel = change.value;
      }
      break;
    }
    case "status_change": {
      if (typeof change.value === "string") rs.player.status = change.value;
      break;
    }
    case "timeline_add": {
      rs.timeline.push({ turn: rs.turn, type: "event", description: change.reason ?? change.target });
      break;
    }
    case "memory_add": {
      rs.recentMemory.push({ turn: rs.turn, summary: change.reason ?? "", importance: "medium", tags: [] });
      if (rs.recentMemory.length > 50) rs.recentMemory = rs.recentMemory.slice(-50);
      break;
    }
    case "player_action": {
      // 引擎记录玩家自由行动的结局，供下回合 prompt 延续（build-prompt 读取 lastPlayerAction）
      if (typeof change.value === "string" &&
          ["accepted", "rejected", "partial"].includes(change.value)) {
        const summary = typeof change.reason === "string" && change.reason.trim().length > 0
          ? change.reason
          : change.target;
        rs.lastPlayerAction = { turn: rs.turn, speech: change.target, action: "", outcome: change.value as any, summary };
      }
      break;
    }
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/** 把 NPC 加入/移出当前场景在场名单（presentNpcs 是"在场"唯一事实来源） */
function setPresent(rs: RuntimeState, npcId: string, present: boolean): void {
  if (!rs.presentNpcs) rs.presentNpcs = [];
  const idx = rs.presentNpcs.indexOf(npcId);
  if (present && idx === -1) rs.presentNpcs.push(npcId);
  if (!present && idx !== -1) rs.presentNpcs.splice(idx, 1);
}

/** 目标位置是否为模板地点（id/name）或已登记的动态地点 */
function isKnownLocation(value: string, locDefs: any[], rs: RuntimeState): boolean {
  if (locDefs.some((l: any) => l.id === value || l.name === value)) return true;
  return Object.values(rs.dynamicLocations ?? {}).some((l: any) => l.id === value || l.name === value);
}

/**
 * 从 location_change 的 value 解析动态新地点。
 * 支持 "名:描述"（中英冒号）字符串与 { name, description?, atmosphere? } 对象；
 * 无描述的裸名返回 null（空壳地点丢弃）。id 用 dyn_ 前缀 + 规范化名称。
 */
function parseDynamicLocation(value: unknown, rs: RuntimeState): DynamicLocation | null {
  let name = "";
  let description = "";
  let atmosphere = "";
  if (typeof value === "string") {
    const sep = value.indexOf(":");
    const fullName = (sep === -1 ? value : value.slice(0, sep)).trim();
    description = sep === -1 ? "" : value.slice(sep + 1).trim();
    name = fullName;
  } else if (typeof value === "object" && value) {
    const v = value as Record<string, unknown>;
    name = typeof v.name === "string" ? v.name.trim() : "";
    description = typeof v.description === "string" ? v.description.trim() : "";
    atmosphere = typeof v.atmosphere === "string" ? v.atmosphere.trim() : "";
  }
  if (!name || !description) return null;

  // 规范化成稳定 id：CJK/字母数字/下划线连字符，截断防超长
  const slug = name
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "loc";
  const baseId = `dyn_${slug}`;
  let id = baseId;
  // 与既有动态地点 id 冲突时加序号（同名重复进入同一场景 → 复用原条目）
  if (rs.dynamicLocations?.[id] && rs.dynamicLocations[id]!.name !== name) {
    let i = 2;
    while (rs.dynamicLocations?.[`${baseId}_${i}`]) i++;
    id = `${baseId}_${i}`;
  }
  return { id, name, description, atmosphere };
}
