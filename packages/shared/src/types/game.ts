// ============================================================
// Game / Runtime Types — 运行时游戏状态
// ============================================================

import type { Condition } from "./world.js";

// ---- Player State ----

export interface PlayerState {
  name: string;
  gender: string;
  background: string;
  attributes: Record<string, number>;
  powerLevel: string;
  status: "normal" | "injured" | "exhausted" | "cursed" | string;
}

// ---- NPC State (runtime) ----

export interface NPCState {
  id: string;
  name: string;
  relationship: {
    affection: number;  // 0-100
    trust: number;      // 0-100
    hostility: number;  // 0-100
  };
  currentLocation: string;
  currentGoal: string;
  status: "alive" | "missing" | "hostile" | "allied" | string;
  memories: string[];
  flags: Record<string, boolean | string>;
}

// ---- Quest Progress ----

export interface QuestProgress {
  questId: string;
  currentStage: number;
  startedAt: number;
  stageConditions: Record<number, boolean>;
}

// ---- Timeline ----

export interface TimelineEntry {
  turn: number;
  type: "chapter_start" | "event" | "quest_update" | "major_choice" | "character_death" | "ending";
  description: string;
  data?: Record<string, unknown>;
}

// ---- Memory (compressed) ----

export interface MemoryEntry {
  turn: number;
  summary: string;
  importance: "low" | "medium" | "high";
  tags: string[];
}

// ---- Free-input intent (AI parse → prompt assembly) ----

/** 意图解析结果：把自由输入拆成"说的话/要做的事/指向谁" */
export interface PlayerActionIntent {
  /** 玩家说的话（对话/命令/请求），无则空字符串 */
  speech?: string;
  /** 玩家要做的行动（行为动作），无则空字符串 */
  action?: string;
  /** 行动/话语指向的 NPC id（在场名单或全量 NPC 中匹配，未命中为 null） */
  targetNpcId?: string | null;
  /** 意图不明或解析失败时为 true，走"询问澄清"分支 */
  unclear?: boolean;
}

/** 上回合玩家行动的结局，供下回合 prompt 延续 */
export interface PlayerLastAction {
  turn: number;
  speech: string;
  action: string;
  outcome: "accepted" | "rejected" | "partial";
  summary: string;
}

// ---- State Change (AI → Engine) ----

export interface StateChange {
  type: "attribute_delta" | "flag_set" | "flag_delete" | "item_add" | "item_remove"
    | "quest_start" | "quest_stage" | "quest_complete" | "quest_fail"
    | "npc_move" | "npc_relationship" | "npc_memory" | "npc_status" | "npc_present" | "npc_speak"
    | "location_change" | "power_level" | "timeline_add" | "memory_add" | "status_change"
    | "player_action";
  target: string;
  value?: number | string | boolean | Record<string, unknown>;
  reason?: string;
}

// ---- Dynamic Location (LLM-created, runtime-only) ----

/** LLM 在叙事中创造的模板外新地点（location_change 引擎自动登记，仅存于运行时存档） */
export interface DynamicLocation {
  id: string;
  name: string;
  description: string;
  atmosphere: string;
}

// ---- Full Runtime State (saved in saves.snapshot) ----

export interface RuntimeState {
  version: number;
  turn: number;
  currentChapter: string;
  currentLocation: string;
  player: PlayerState;
  npcs: Record<string, NPCState>;
  inventory: string[];
  activeQuests: Record<string, QuestProgress>;
  completedQuests: string[];
  failedQuests: string[];
  storyFlags: Record<string, boolean | string | number>;
  timeline: TimelineEntry[];
  recentMemory: MemoryEntry[];
  pendingEvents: string[];
  lastNpcInteractions: Record<string, number>;
  /** 当前场景在场的 NPC id 列表——在场唯一事实来源，随剧情由 npc_present/npc_move 更新 */
  presentNpcs?: string[];
  /** LLM 在叙事中创造的模板外新地点（id → 描述），location_change 引擎自动登记 */
  dynamicLocations?: Record<string, DynamicLocation>;
  /** 上一回合展示给玩家的选项，随 snapshot 持久化，供续玩恢复与选项文本回填 */
  lastOptions?: GameOption[];
  /** 上回合玩家自由行动的结局（accepted/rejected/partial），引擎写回、下回合 prompt 读取 */
  lastPlayerAction?: PlayerLastAction;
}

// ---- Game Option (sent to client) ----

export interface GameOption {
  id: string;
  text: string;
  hint?: string;
  conditionCheck?: {
    label: string;
    pass: boolean;
  }[];
}

// ---- Triggered Event ----

export interface TriggeredEvent {
  eventId: string;
  name: string;
  narrative: string;
  choices: {
    id: string;
    text: string;
    available: boolean;
  }[];
}

// ---- Condition Result ----

export interface ConditionResult {
  condition: Condition;
  passed: boolean;
  description: string;
}

// ---- Game Context (assembled for AI) ----

export interface GameContext {
  location: {
    id: string;
    name: string;
    description: string;
    atmosphere: string;
    connectedLocations: string[];
    availableActions: string[];
  };
  npcsPresent: {
    id: string;
    name: string;
    personality: string;
    relationship: { affection: number; trust: number; hostility: number };
  }[];
  recentMemory: string;
  activeQuestsSummary: { name: string; stage: string }[];
  inventorySummary: string[];
}

// ---- SSE Event Payloads ----

export type SSEEvent =
  | { type: "start"; turnId: string }
  | { type: "narrative_delta"; text: string }
  | { type: "narrative_end" }
  | { type: "state_update"; changes: Record<string, unknown> }
  | { type: "options"; options: GameOption[] }
  | { type: "chapter_transition"; chapter: string; title?: string }
  | { type: "ending"; endingId: string; name: string; isGood: boolean }
  | { type: "event"; eventId: string; name: string; narrative: string; choices: TriggeredEvent["choices"] }
  | { type: "done" };

// ---- Game Response (final assembled payload) ----

export interface GameResponse {
  turnId: string;
  narrative: string;
  options: GameOption[];
  stateChanges: StateChange[];
  chapterTransition?: { chapter: string; title?: string };
  endingTriggered?: { endingId: string; name: string; isGood: boolean };
  triggeredEvents: TriggeredEvent[];
}
