import { api } from "../services/api.js";

// ============================================================
// Condition 树 ↔ 扁平 UI 行的纯函数转换层（条件编辑器组件用）
// 树是唯一事实源，UI 行每次变更后全量重算，不做双向同步。
// uid 是路径键（"0"、"0.1.2"），稳定且可反推树位置。
// ============================================================

export interface CondRef {
  id: string;
  name: string;
}

export interface ConditionSources {
  attributes: CondRef[];
  npcs: CondRef[];
  locations: CondRef[];
  items: CondRef[];
  quests: CondRef[];
  chapters: CondRef[];
  powerLevels: string[];
}

export const CONDITION_TYPES = [
  { type: "attribute", label: "属性比较" },
  { type: "relationship", label: "NPC 好感/信任/敌意" },
  { type: "has_item", label: "持有道具" },
  { type: "flag", label: "剧情旗帜" },
  { type: "quest_status", label: "任务状态" },
  { type: "location", label: "位于地点" },
  { type: "chapter_reached", label: "到达章节" },
  { type: "power_level", label: "力量等级" },
];

export const ATOM_TYPES = CONDITION_TYPES.map((t) => t.type);
export const CONTAINER_TYPES = ["and", "or"];

export const OPS = [">=", "<=", ">", "<", "==", "!="];
export const DIMS = ["affection", "trust", "hostility"];
export const DIM_LABELS = ["好感", "信任", "敌意"];
export const QUEST_STATUSES = ["active", "completed", "failed"];
export const QUEST_STATUS_LABELS = ["进行中", "已完成", "已失败"];
export const CUSTOM_LABEL = "自定义…";

// ---- 默认节点 ----

export function defaultNode(type: string): any {
  if (type === "and") return { type: "and", conditions: [] };
  if (type === "or") return { type: "or", conditions: [] };
  if (type === "not") return { type: "not", condition: defaultNode("attribute") };
  switch (type) {
    case "attribute": return { type, attr: "", op: ">=", value: 0 };
    case "relationship": return { type, npcId: "", dimension: "affection", op: ">=", value: 0 };
    case "has_item": return { type, itemId: "", count: 1 };
    case "flag": return { type, flagId: "", value: true };
    case "quest_status": return { type, questId: "", status: "active" };
    case "location": return { type, locationId: "" };
    case "chapter_reached": return { type, chapterId: "" };
    case "power_level": return { type, level: "" };
  }
  return { type: "attribute", attr: "", op: ">=", value: 0 };
}

/** 轻量 shape 校验：旧数据/手写垃圾补默认字段，渲染期不抛错。 */
export function normalizeTree(node: any): any {
  if (!node || typeof node !== "object") return defaultNode("attribute");
  const type = node.type;
  if (CONTAINER_TYPES.includes(type)) {
    return { type, conditions: (node.conditions || []).map(normalizeTree) };
  }
  if (type === "not") {
    return { type: "not", condition: node.condition ? normalizeTree(node.condition) : defaultNode("attribute") };
  }
  if (!ATOM_TYPES.includes(type)) return defaultNode("attribute");
  const fresh = defaultNode(type);
  return { ...fresh, ...node };
}

// ---- 树导航 ----

export function nodeAtPath(tree: any, uid: string): any | null {
  if (!tree) return null;
  if (!uid || uid === "0") return tree;
  const parts = uid.split(".").slice(1).map(Number);
  let node: any = tree;
  for (const p of parts) {
    if (!node) return null;
    if (node.type === "not") node = node.condition;
    else node = node.conditions?.[p];
  }
  return node ?? null;
}

export function parentAndIndex(tree: any, uid: string): { parent: any; index: number } | null {
  if (!tree || !uid || uid === "0") return null;
  const parts = uid.split(".").slice(1).map(Number);
  let parent: any = tree;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (parent.type === "not") parent = parent.condition;
    else parent = parent.conditions[p];
  }
  return { parent, index: parts[parts.length - 1] };
}

export function changeTypeAtPath(tree: any, uid: string, newType: string): any {
  const fresh = defaultNode(newType);
  const { parent, index } = parentAndIndex(tree, uid) || { parent: null, index: 0 };
  if (!parent) return fresh; // 根节点换类型：调用方整体替换
  if (parent.type === "not") parent.condition = fresh;
  else parent.conditions[index] = fresh;
  return tree;
}

export function addChildAtPath(tree: any, uid: string, type = "attribute"): any {
  const node = nodeAtPath(tree, uid);
  if (!node) return tree;
  if (node.type === "not") {
    if (!node.condition) node.condition = defaultNode(type);
    return tree;
  }
  node.conditions.push(defaultNode(type));
  return tree;
}

export function removeAtPath(tree: any, uid: string): any | null {
  if (!uid || uid === "0") return null;
  const { parent, index } = parentAndIndex(tree, uid) || { parent: null, index: 0 };
  if (!parent) return tree;
  if (parent.type === "not") parent.condition = null;
  else parent.conditions.splice(index, 1);
  return tree;
}

export function patchAtPath(tree: any, uid: string, patch: Record<string, any>): any {
  const node = nodeAtPath(tree, uid);
  if (node) Object.assign(node, patch);
  return tree;
}

// ---- 引用解析 ----

function refName(list: CondRef[], id: string): string {
  const r = list.find((x) => x.id === id);
  return r ? r.name : id || "（未选择）";
}

function refPicker(list: CondRef[], value: string): { options: string[]; index: number; custom: boolean; missing: boolean } {
  const options = list.map((r) => r.name);
  const idx = list.findIndex((r) => r.id === value);
  if (idx >= 0) return { options, index: idx, custom: false, missing: false };
  options.push(CUSTOM_LABEL);
  return { options, index: options.length - 1, custom: true, missing: !!value };
}

export function refFieldFor(type: string, id: string): Record<string, string> {
  switch (type) {
    case "attribute": return { attr: id };
    case "relationship": return { npcId: id };
    case "has_item": return { itemId: id };
    case "quest_status": return { questId: id };
    case "location": return { locationId: id };
    case "chapter_reached": return { chapterId: id };
    case "power_level": return { level: id };
  }
  return {};
}

export function listFor(type: string, sources: ConditionSources): CondRef[] {
  switch (type) {
    case "attribute": return sources.attributes || [];
    case "relationship": return sources.npcs || [];
    case "has_item": return sources.items || [];
    case "quest_status": return sources.quests || [];
    case "location": return sources.locations || [];
    case "chapter_reached": return sources.chapters || [];
  }
  return [];
}

export function refLabelFor(type: string): string {
  switch (type) {
    case "attribute": return "属性";
    case "relationship": return "NPC";
    case "has_item": return "道具";
    case "quest_status": return "任务";
    case "location": return "地点";
    case "chapter_reached": return "章节";
    case "power_level": return "等级";
  }
  return "";
}

// ---- 摘要 ----

function summarize(node: any, sources: ConditionSources): string {
  switch (node.type) {
    case "and": return `满足全部条件（${(node.conditions || []).length} 项）`;
    case "or": return `满足任一条件（${(node.conditions || []).length} 项）`;
    case "not": return node.condition ? "非（反条件）" : "非（空）";
    case "attribute": return `属性「${refName(sources.attributes, node.attr)}」 ${node.op} ${node.value}`;
    case "relationship": return `NPC「${refName(sources.npcs, node.npcId)}」${DIM_LABELS[Math.max(0, DIMS.indexOf(node.dimension))]} ${node.op} ${node.value}`;
    case "has_item": return `持有「${refName(sources.items, node.itemId)}」${node.count > 1 ? ` ×${node.count}` : ""}`;
    case "flag": return `旗帜「${node.flagId || "（未填）"}」= ${node.value}`;
    case "quest_status": {
      const stage = node.stage != null ? `，阶段≥${node.stage}` : "";
      return `任务「${refName(sources.quests, node.questId)}」${QUEST_STATUS_LABELS[Math.max(0, QUEST_STATUSES.indexOf(node.status))]}${stage}`;
    }
    case "location": return `位于「${refName(sources.locations, node.locationId)}」`;
    case "chapter_reached": return `到达「${refName(sources.chapters, node.chapterId)}」`;
    case "power_level": return `等级 = 「${node.level || "（未选）"}」`;
  }
  return "";
}

// ---- 树 → 扁平行 ----

export function buildRows(tree: any, sources: ConditionSources, expandedMap: Record<string, boolean>): any[] {
  const rows: any[] = [];
  if (!tree) return rows;

  const visit = (node: any, path: number[], depth: number) => {
    const uid = "0" + (path.length ? "." + path.join(".") : "");
    const isContainer = CONTAINER_TYPES.includes(node.type);
    const isNot = node.type === "not";

    if (isContainer || isNot) {
      const expanded = expandedMap[uid] !== false; // 默认展开，显式折叠才收起
      rows.push({
        uid, depth, kind: isNot ? "not" : "container", type: node.type,
        expanded, summary: summarize(node, sources),
      });
      if (!expanded) return;
      if (isNot) {
        if (node.condition) visit(node.condition, [...path, 0], depth + 1);
      } else {
        (node.conditions || []).forEach((c: any, i: number) => visit(c, [...path, i], depth + 1));
      }
      return;
    }

    // leaf
    const row: any = {
      uid, depth, kind: "leaf", type: node.type,
      expanded: !!expandedMap[uid], summary: summarize(node, sources),
      typeIndex: Math.max(0, CONDITION_TYPES.findIndex((t) => t.type === node.type)),
      typeLabel: CONDITION_TYPES.find((t) => t.type === node.type)?.label || "属性比较",
    };
    switch (node.type) {
      case "attribute": {
        const ref = refPicker(sources.attributes, node.attr);
        row.refLabel = refLabelFor("attribute"); row.refOptions = ref.options; row.refIndex = ref.index;
        row.refCustom = ref.custom; row.refMissing = ref.missing; row.refText = node.attr;
        row.opOptions = OPS; row.opIndex = Math.max(0, OPS.indexOf(node.op));
        row.valueText = String(node.value ?? 0);
        break;
      }
      case "relationship": {
        const ref = refPicker(sources.npcs, node.npcId);
        row.refLabel = refLabelFor("relationship"); row.refOptions = ref.options; row.refIndex = ref.index;
        row.refCustom = ref.custom; row.refMissing = ref.missing; row.refText = node.npcId;
        row.dimOptions = DIM_LABELS; row.dimIndex = Math.max(0, DIMS.indexOf(node.dimension));
        row.opOptions = OPS; row.opIndex = Math.max(0, OPS.indexOf(node.op));
        row.valueText = String(node.value ?? 0);
        break;
      }
      case "has_item": {
        const ref = refPicker(sources.items, node.itemId);
        row.refLabel = refLabelFor("has_item"); row.refOptions = ref.options; row.refIndex = ref.index;
        row.refCustom = ref.custom; row.refMissing = ref.missing; row.refText = node.itemId;
        row.countText = String(node.count ?? 1);
        break;
      }
      case "flag": {
        row.flagIdText = node.flagId || "";
        const isString = typeof node.value === "string";
        row.flagValIsString = isString;
        row.flagValText = isString ? node.value : "";
        row.flagValIndex = isString ? 2 : node.value === true ? 0 : 1;
        break;
      }
      case "quest_status": {
        const ref = refPicker(sources.quests, node.questId);
        row.refLabel = refLabelFor("quest_status"); row.refOptions = ref.options; row.refIndex = ref.index;
        row.refCustom = ref.custom; row.refMissing = ref.missing; row.refText = node.questId;
        row.statusOptions = QUEST_STATUS_LABELS; row.statusIndex = Math.max(0, QUEST_STATUSES.indexOf(node.status));
        row.stageText = node.stage != null ? String(node.stage) : "";
        break;
      }
      case "location": {
        const ref = refPicker(sources.locations, node.locationId);
        row.refLabel = refLabelFor("location"); row.refOptions = ref.options; row.refIndex = ref.index;
        row.refCustom = ref.custom; row.refMissing = ref.missing; row.refText = node.locationId;
        break;
      }
      case "chapter_reached": {
        const ref = refPicker(sources.chapters, node.chapterId);
        row.refLabel = refLabelFor("chapter_reached"); row.refOptions = ref.options; row.refIndex = ref.index;
        row.refCustom = ref.custom; row.refMissing = ref.missing; row.refText = node.chapterId;
        break;
      }
      case "power_level": {
        const levels = sources.powerLevels || [];
        row.refLabel = refLabelFor("power_level");
        row.refOptions = [...levels, CUSTOM_LABEL];
        row.refIndex = levels.includes(node.level) ? levels.indexOf(node.level) : levels.length;
        row.refCustom = !levels.includes(node.level);
        row.refMissing = false;
        row.refText = node.level;
        break;
      }
    }
    rows.push(row);
  };

  visit(tree, [], 0);
  return rows;
}

// ---- sources 装载 ----

export async function loadConditionSources(worldId: string): Promise<ConditionSources> {
  const world = await api<any>(`/api/v1/worlds/${worldId}`);
  const config = world.config || {};
  const toRef = (list: any[], nameKey: string) =>
    (list || []).map((x: any) => ({ id: x.id, name: x[nameKey] || x.id }));
  return {
    attributes: toRef(config.attributeSchema?.attributes, "name"),
    npcs: toRef(config.characters, "name"),
    locations: toRef(config.locations, "name"),
    items: toRef(config.items, "name"),
    quests: toRef(config.quests, "name"),
    chapters: toRef(config.storyGraph?.chapters, "title"),
    powerLevels: config.rules?.powerSystem?.levels || [],
  };
}
