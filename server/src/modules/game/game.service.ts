import { eq, and } from "drizzle-orm";
import { getDb } from "../../config/database.js";
import { worldTemplates } from "../../db/schema/world-templates.js";
import { worldInstances } from "../../db/schema/world-instances.js";
import { saves } from "../../db/schema/saves.js";
import { users } from "../../db/schema/users.js";
import type { RuntimeState, WorldTemplateConfig } from "@character/shared";
import type { StartGameRequest } from "@character/shared";
import { NotFoundError } from "../../utils/errors.js";
import { generateId } from "../../utils/id.js";

/**
 * Creates a new game instance and initial RuntimeState from a world template.
 */
export async function startNewGame(userId: string, req: StartGameRequest) {
  const db = getDb();

  // Load world template — accept uuid or stable slug (e.g. "xianxia").
  // Cannot OR-compare a non-uuid string against the uuid id column, so branch.
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.templateId);
  const templates = isUuid
    ? await db.select().from(worldTemplates).where(eq(worldTemplates.id, req.templateId as any)).limit(1)
    : await db.select().from(worldTemplates).where(eq(worldTemplates.slug, req.templateId)).limit(1);
  const template = templates[0];
  if (!template) throw new NotFoundError("World template");

  const config = template.config as WorldTemplateConfig;
  const opening = config.openingScene;

  // Create instance
  const instanceRows = await db.insert(worldInstances).values({
    userId,
    templateId: template.id,
    templateVersion: template.version,
    pcName: req.pcName ?? opening.initialPlayerState?.name ?? "无名",
    pcGender: req.pcGender ?? opening.initialPlayerState?.gender ?? "",
    pcBackground: req.pcBackground ?? opening.initialPlayerState?.background ?? "",
    status: "active",
    chapterReached: config.storyGraph?.chapters?.[0]?.id ?? "ch_prologue",
    totalTurns: 0,
  }).returning();

  const instance = instanceRows[0]!;

  // Build initial RuntimeState
  const initialRuntimeState: RuntimeState = {
    version: 1,
    turn: 0,
    currentChapter: config.storyGraph?.chapters?.[0]?.id ?? "ch_prologue",
    currentLocation: config.locations?.[0]?.id ?? "loc_start",
    player: {
      name: instance.pcName,
      gender: instance.pcGender ?? "",
      background: instance.pcBackground ?? "",
      attributes: {},
      powerLevel: config.rules?.powerSystem?.levels?.[0] ?? "凡人",
      status: "normal",
    },
    npcs: {},
    inventory: [],
    activeQuests: {},
    completedQuests: [],
    failedQuests: [],
    storyFlags: { game_started: true, ...opening.initialFlags },
    timeline: [{ turn: 0, type: "chapter_start", description: "故事开始" }],
    recentMemory: [],
    pendingEvents: [],
    lastNpcInteractions: {},
  };

  // 初始在场 NPC：起始地点的静态 npcsPresent ∪ startingLocation 指向起始地点的角色
  const startLocationId = initialRuntimeState.currentLocation;
  const presentFromLocation = config.locations?.find((l: any) => l.id === startLocationId)?.npcsPresent ?? [];
  const presentFromStart = (config.characters ?? [])
    .filter((c: any) => (c.startingLocation ?? startLocationId) === startLocationId)
    .map((c: any) => c.id);
  initialRuntimeState.presentNpcs = [...new Set([...presentFromLocation, ...presentFromStart])];

  // Apply initial player state from template
  if (opening.initialPlayerState?.attributes) {
    Object.assign(initialRuntimeState.player.attributes, opening.initialPlayerState.attributes);
  }
  if (opening.initialPlayerState?.powerLevel) {
    initialRuntimeState.player.powerLevel = opening.initialPlayerState.powerLevel;
  }

  // 开场选项随 snapshot 持久化，供 play 页加载与 build_prompt 回填选项文本
  initialRuntimeState.lastOptions = (opening.firstOptions ?? []).map(o => ({
    id: o.id,
    text: o.text,
    hint: o.hint,
  }));

  // Fill defaults for any schema attributes not set
  for (const attr of config.attributeSchema?.attributes ?? []) {
    if (!(attr.id in initialRuntimeState.player.attributes)) {
      initialRuntimeState.player.attributes[attr.id] = attr.defaultValue;
    }
  }

  // Initialize NPC states from template character definitions
  for (const char of config.characters ?? []) {
    // Skip player-character references
    initialRuntimeState.npcs[char.id] = {
      id: char.id,
      name: char.name,
      relationship: {
        affection: char.initialRelationships?.find(r => r.targetId === "player")?.affection ?? 0,
        trust: char.initialRelationships?.find(r => r.targetId === "player")?.trust ?? 0,
        hostility: char.initialRelationships?.find(r => r.targetId === "player")?.hostility ?? 0,
      },
      currentLocation: char.startingLocation ?? initialRuntimeState.currentLocation,
      currentGoal: char.persona?.goals?.[0] ?? "",
      status: "alive",
      memories: [],
      flags: {},
    };
  }

  // Create initial auto-save
  const saveRows = await db.insert(saves).values({
    instanceId: instance.id,
    slot: 0, // auto-save
    label: "自动存档 - 游戏开始",
    snapshot: initialRuntimeState,
    turnNumber: 0,
    chapterAtSave: initialRuntimeState.currentChapter,
  }).returning();

  return {
    instance,
    saveId: saveRows[0]!.id,
    runtimeState: initialRuntimeState,
    template: config,
  };
}

/**
 * 兼容旧存档：补齐新增的 presentNpcs 字段。
 * 缺失时按当前地点的模板 npcsPresent + startingLocation 匹配推导，并清理无效 id。
 * /action 与 /state 共用的唯一加载入口，补默认只做一次（下回合自动存档即自愈）。
 */
export function normalizeRuntimeState(rs: RuntimeState, worldConfig?: WorldTemplateConfig): RuntimeState {
  if (!rs || !rs.npcs) return rs;

  if (!Array.isArray(rs.presentNpcs)) {
    const locationId = rs.currentLocation;
    const npcsPresent = worldConfig?.locations?.find((l: any) => l.id === locationId)?.npcsPresent ?? [];
    const startingHere = (worldConfig?.characters ?? [])
      .filter((c: any) => (c.startingLocation ?? locationId) === locationId)
      .map((c: any) => c.id);
    // 模板无此地点配置时回退：按 npc.currentLocation 匹配
    const fallback = Object.values(rs.npcs)
      .filter((n: any) => n.currentLocation === locationId)
      .map((n: any) => n.id);
    rs.presentNpcs = [...new Set([...npcsPresent, ...startingHere, ...fallback])];
  }

  // 清理已不存在的 NPC id
  rs.presentNpcs = rs.presentNpcs.filter((id: string) => rs.npcs[id]);

  // 动态地点兼容：缺失时初始化为空表；当前地点与 NPC 位置若不在模板地点表中，
  // 回填 dynamicLocations 条目（找不到描述时留空壳条目，保证加载后的状态合法可查）。
  // name 引用自动重定向到动态地点 id，避免同一地点存在两种标识。
  if (!rs.dynamicLocations) rs.dynamicLocations = {};
  const locIds = new Set((worldConfig?.locations ?? []).map((l: any) => l.id));
  const ensureDynamic = (locId: string): string => {
    if (locIds.has(locId)) return locId;
    const byName = Object.values(rs.dynamicLocations!).find((l: any) => l.name === locId);
    if (byName) return byName.id;
    if (!rs.dynamicLocations![locId]) {
      rs.dynamicLocations![locId] = { id: locId, name: locId, description: "", atmosphere: "" };
    }
    return locId;
  };
  rs.currentLocation = ensureDynamic(rs.currentLocation);
  for (const n of Object.values(rs.npcs)) n.currentLocation = ensureDynamic(n.currentLocation);

  return rs;
}

/**
 * Loads an existing game instance + latest state from save.
 */
export async function loadGameState(instanceId: string, saveId: string) {
  const db = getDb();

  const instanceRows = await db.select().from(worldInstances).where(eq(worldInstances.id, instanceId)).limit(1);
  const instance = instanceRows[0];
  if (!instance) throw new NotFoundError("Instance");

  const saveRows = await db.select().from(saves).where(
    and(eq(saves.id, saveId), eq(saves.instanceId, instanceId))
  ).limit(1);

  const save = saveRows[0];
  if (!save) throw new NotFoundError("Save");

  // Load template
  const templates = await db.select().from(worldTemplates).where(eq(worldTemplates.id, instance.templateId)).limit(1);
  const template = templates[0];
  if (!template) throw new NotFoundError("Template (may have been deleted)");

  const worldConfig = template.config as WorldTemplateConfig;

  return {
    instance,
    runtimeState: normalizeRuntimeState(save.snapshot as RuntimeState, worldConfig),
    template: worldConfig,
  };
}
