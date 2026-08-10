// ============================================================
// World Template Types — 世界模板完整定义
// ============================================================

import type { PlayerState } from "./game.js";

// ---- Conditions (结构化条件，引擎判定) ----

export type ComparisonOp = ">=" | "<=" | ">" | "<" | "==" | "!=";

export type Condition =
  | { type: "attribute"; attr: string; op: ComparisonOp; value: number }
  | { type: "relationship"; npcId: string; dimension: "affection" | "trust" | "hostility"; op: ComparisonOp; value: number }
  | { type: "has_item"; itemId: string; count?: number }
  | { type: "flag"; flagId: string; value: boolean | string }
  | { type: "quest_status"; questId: string; stage?: number; status: "active" | "completed" | "failed" }
  | { type: "location"; locationId: string }
  | { type: "chapter_reached"; chapterId: string }
  | { type: "power_level"; level: string }
  | { type: "and"; conditions: Condition[] }
  | { type: "or"; conditions: Condition[] }
  | { type: "not"; condition: Condition };

// ---- World Rules ----

export interface WorldRules {
  era: string;
  locationSystem: string;
  currency: string;
  powerSystem: {
    name: string;
    levels: string[];
    description: string;
  };
  deathRule: "none" | "checkpoint" | "permadeath";
  timeRule: "continuous" | "chapter_based" | "none";
  customRules: string[];
}

// ---- Attribute Schema ----

export interface AttributeDef {
  id: string;
  name: string;
  type: "number" | "level" | "enum";
  range: { min: number; max: number };
  enumValues?: string[];
  defaultValue: number;
  description: string;
  visible: boolean;
}

export interface AttributeSchema {
  attributes: AttributeDef[];
}

// ---- Prompt Template ----

export interface PromptTemplate {
  rolePrompt: string;
  worldPrompt: string;
  stylePrompt: string;
  safetyPrompt: string;
  stateExtractionPrompt: string;
  optionsPrompt: string;
}

// ---- Opening Scene ----

export interface OpeningScene {
  narrative: string;
  firstOptions: { id: string; text: string; hint?: string }[];
  initialPlayerState: Partial<PlayerState>;
  initialFlags: Record<string, boolean | string>;
}

// ---- Characters (NPC definitions) ----

export interface CharacterDefinition {
  id: string;
  name: string;
  aliases: string[];
  gender: "male" | "female" | "other";
  age: string;
  appearance: string;
  persona: {
    personality: string;
    values: string[];
    fears: string[];
    goals: string[];
    secrets: string[];
    quirks: string[];
  };
  behavior: {
    speakingStyle: string;
    tabooTopics: string[];
    decisionRules: string[];
    emotionalTriggers: Record<string, string>;
  };
  memory: {
    enabled: boolean;
    capacity: number;
  };
  initialRelationships: {
    targetId: string;
    affection: number;
    trust: number;
    hostility: number;
    description: string;
  }[];
  startingLocation: string;
  portrait: string;
}

// ---- Locations ----

export interface LocationDefinition {
  id: string;
  name: string;
  description: string;
  atmosphere: string;
  npcsPresent: string[];
  connectedLocations: string[];
  availableActions: string[];
  events: string[];
  hidden: boolean;
  revealCondition?: Condition;
}

// ---- Items ----

export interface ItemEffect {
  type: "attribute" | "flag" | "trigger_event";
  target: string;
  value: number | string | boolean;
}

export interface ItemDefinition {
  id: string;
  name: string;
  description: string;
  type: "consumable" | "equipment" | "key_item" | "currency" | "misc";
  effects: ItemEffect[];
  usableIn: string[];
  conditionToUse?: Condition;
  stackable: boolean;
  maxStack: number;
}

// ---- Quests ----

export interface QuestStage {
  order: number;
  name: string;
  description: string;
  completionCondition: Condition;
  onComplete: string;
}

export interface QuestDefinition {
  id: string;
  name: string;
  description: string;
  type: "main" | "side" | "hidden";
  stages: QuestStage[];
  startCondition: Condition;
  rewards: {
    attributes: Record<string, number>;
    items: string[];
    flags: Record<string, boolean>;
    reputation: Record<string, number>;
  };
}

// ---- Events ----

export interface EventChoice {
  id: string;
  text: string;
  condition?: Condition;
  outcomes: {
    narrative: string;
    stateChanges: Record<string, number>;
    flagChanges: Record<string, boolean>;
  }[];
}

export interface WorldEventDefinition {
  id: string;
  name: string;
  type: "random" | "triggered" | "scheduled";
  triggerCondition: Condition;
  locations: string[];
  narrative: string;
  choices: EventChoice[];
  repeatable: boolean;
  cooldownTurns: number;
}

// ---- Story Graph ----

export interface StoryChapter {
  id: string;
  order: number;
  title: string;
  description: string;
  triggerCondition: Condition;
  autoSave: boolean;
  keyNPCs: string[];
  keyLocations: string[];
  narrativeDirective: string;
}

export interface EndingCondition {
  id: string;
  name: string;
  description: string;
  condition: Condition;
  narrativeDirective: string;
  isGood: boolean;
}

export interface StoryGraph {
  chapters: StoryChapter[];
  endings: EndingCondition[];
}

// ---- Top-level World Config ----

export interface WorldTemplateConfig {
  rules: WorldRules;
  attributeSchema: AttributeSchema;
  promptTemplate: PromptTemplate;
  openingScene: OpeningScene;
  characters: CharacterDefinition[];
  locations: LocationDefinition[];
  items: ItemDefinition[];
  quests: QuestDefinition[];
  events: WorldEventDefinition[];
  storyGraph: StoryGraph;
}
