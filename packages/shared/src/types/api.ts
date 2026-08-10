// ============================================================
// API Types — 所有 REST 请求/响应类型
// ============================================================

import type { RuntimeState, GameOption, StateChange, TriggeredEvent } from "./game.js";
import type { WorldTemplateConfig } from "./world.js";

// ---- Auth ----

export interface LoginRequest {
  code: string;  // wx.login code
}

export interface LoginResponse {
  token: string;
  user: {
    id: string;
    nickname: string;
    avatarUrl?: string;
    isCreator: boolean;
  };
}

// ---- World Templates ----

export interface WorldListResponse {
  id: string;
  name: string;
  description: string;
  era: string;
  tags: string[];
  coverImage?: string;
  isPreset: boolean;
  creatorName: string;
  createdAt: string;
}

export interface WorldDetailResponse {
  id: string;
  name: string;
  description: string;
  era: string;
  tags: string[];
  coverImage?: string;
  isPreset: boolean;
  isPublished: boolean;
  version: number;
  creatorId: string;
  config: WorldTemplateConfig;
  createdAt: string;
  updatedAt: string;
}

export interface WorldCreateRequest {
  name: string;
  description: string;
  era: string;
  tags: string[];
  coverImage?: string;
  config: WorldTemplateConfig;
}

export interface WorldUpdateRequest extends Partial<WorldCreateRequest> {
  isPublished?: boolean;
}

// ---- Game ----

export interface StartGameRequest {
  templateId: string;
  pcName?: string;
  pcGender?: string;
  pcBackground?: string;
}

export interface StartGameResponse {
  instanceId: string;
  saveId: string;
  narrative: string;
  options: GameOption[];
  playerState: Record<string, unknown>;
}

export interface ActionRequest {
  instanceId: string;
  saveId: string;
  inputType: "choice" | "free_text" | "system" | "npc_talk";
  choiceId?: string;
  freeText?: string;
  /** inputType 为 npc_talk 时的目标 NPC id */
  npcId?: string;
}

// Response is SSE stream — not a single JSON response.
// The SSE event types are defined in game.ts as SSEEvent.

export interface GameStateResponse {
  instanceId: string;
  runtimeState: RuntimeState;
  /** 完整历史（叙述 + 玩家选择/输入），加载存档时恢复对话流；turn 供前端按章节起始回合插入章节头 */
  recentHistory: {
    role: "player" | "narrator";
    text: string;
    speaker?: string;
    turn: number;
  }[];
  options: GameOption[];
  quests: { id: string; name: string; stage: string }[];
  /** 当前在场 NPC id 列表，前端据此过滤"在场之人"抽屉 */
  presentNpcs: string[];
  npcs: {
    id: string;
    name: string;
    affection: number;
    trust: number;
    personality: string;
    status?: string;
    currentGoal?: string;
  }[];
  /** 章节元数据（TOC 数据源）：按模板 order 排序 */
  chapters: {
    id: string;
    order: number;
    title: string;
    description: string;
    /** 本章已开始（order <= 当前章节） */
    reached: boolean;
    /** 当前所在章节 */
    current: boolean;
    /** 本章在对话流中的起始回合（来自 timeline 的 chapter_start），-1 表示从未开始 */
    startTurn: number;
  }[];
}

// ---- Saves ----

export interface SaveListItem {
  id: string;
  instanceId: string;
  slot: number;
  label?: string;
  thumbnail?: string;
  turnNumber: number;
  chapterAtSave?: string;
  createdAt: string;
}

export interface SaveDetailResponse {
  id: string;
  instanceId: string;
  slot: number;
  snapshot: RuntimeState;
  turnNumber: number;
  chapterAtSave?: string;
}

export interface CreateSaveRequest {
  slot: number;
  label?: string;
  thumbnail?: string;
}

// ---- Admin ----

export interface ModelRouteItem {
  id: string;
  stage: string;
  provider: string;
  modelId: string;
  temperature: number;
  maxTokens: number;
  apiKeyEnv: string;
  baseUrl?: string | null;
  isActive: boolean;
}

export interface UpdateModelRouteRequest {
  provider?: string;
  modelId?: string;
  temperature?: number;
  maxTokens?: number;
  apiKeyEnv?: string;
  baseUrl?: string;
  isActive?: boolean;
}
