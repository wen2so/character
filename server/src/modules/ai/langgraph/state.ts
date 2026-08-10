import { Annotation } from "@langchain/langgraph";
import type {
  RuntimeState, GameContext, GameOption, TriggeredEvent,
  ConditionResult, StateChange, SSEEvent, PlayerActionIntent,
} from "@character/shared";

// Internal state type for the graph (not the Annotation wrapped version)
export interface GraphState {
  playerInput: string;
  inputType: "choice" | "free_text" | "system" | "npc_talk";
  npcId: string | null;
  selectedOptionId: string | null;
  runtimeState: RuntimeState;
  worldConfig: any;
  instanceId: string;
  saveId: string;
  contextSnapshot: GameContext | null;
  recentChatHistory: { role: "player" | "narrator"; content: string; turn: number }[];
  parsedIntent: PlayerActionIntent | null;
  triggeredEvents: TriggeredEvent[];
  conditionsEvaluated: ConditionResult[];
  assembledPrompt: string;
  narrativeText: string;
  stateChanges: StateChange[];
  generatedOptions: GameOption[];
  chapterTransition: { chapter: string; title?: string } | null;
  endingTriggered: { endingId: string; name: string; isGood: boolean } | null;
  responsePayload: SSEEvent[];
  sseSend: ((event: SSEEvent) => void) | null;
}

/**
 * The complete state object flowing through the LangGraph game loop.
 */
export const GameGraphState = Annotation.Root({
  // ===== Input =====
  playerInput: Annotation<string>({ default: () => "", reducer: (_, next) => next }),
  inputType: Annotation<"choice" | "free_text" | "system" | "npc_talk">({ default: () => "system", reducer: (_, next) => next }),
  npcId: Annotation<string | null>({ default: () => null, reducer: (_, next) => next }),
  selectedOptionId: Annotation<string | null>({ default: () => null, reducer: (_, next) => next }),

  // ===== Core State =====
  runtimeState: Annotation<RuntimeState>({
    default: () => ({} as RuntimeState),
    reducer: (_, next) => next,
  }),
  worldConfig: Annotation<any>({ default: () => null, reducer: (_, next) => next ?? _ }),
  instanceId: Annotation<string>({ default: () => "", reducer: (_, next) => next }),
  saveId: Annotation<string>({ default: () => "", reducer: (_, next) => next }),

  // ===== Context Building =====
  contextSnapshot: Annotation<GameContext | null>({ default: () => null, reducer: (_, next) => next }),
  recentChatHistory: Annotation<{ role: "player" | "narrator"; content: string; turn: number }[]>({
    default: () => [],
    reducer: (_, next) => next,
  }),
  // 自由输入意图解析结果（speech/action/target），由 parse_free_input 写入
  parsedIntent: Annotation<PlayerActionIntent | null>({ default: () => null, reducer: (_, next) => next }),

  // ===== Condition Evaluation =====
  triggeredEvents: Annotation<TriggeredEvent[]>({ default: () => [], reducer: (_, next) => next }),
  conditionsEvaluated: Annotation<ConditionResult[]>({ default: () => [], reducer: (_, next) => next }),

  // ===== AI Generation =====
  assembledPrompt: Annotation<string>({ default: () => "", reducer: (_, next) => next }),
  narrativeText: Annotation<string>({ default: () => "", reducer: (_, next) => next }),
  stateChanges: Annotation<StateChange[]>({ default: () => [], reducer: (_, next) => next }),
  generatedOptions: Annotation<GameOption[]>({ default: () => [], reducer: (_, next) => next }),

  // ===== Trigger Checking =====
  chapterTransition: Annotation<{ chapter: string; title?: string } | null>({ default: () => null, reducer: (_, next) => next }),
  endingTriggered: Annotation<{ endingId: string; name: string; isGood: boolean } | null>({ default: () => null, reducer: (_, next) => next }),

  // ===== Response =====
  responsePayload: Annotation<SSEEvent[]>({ default: () => [], reducer: (_, next) => next }),

  // ===== SSE Stream (side-channel) =====
  sseSend: Annotation<((event: SSEEvent) => void) | null>({ default: () => null, reducer: (_, next) => next ?? _ }),
});

export type GameGraphStateType = typeof GameGraphState.State;
