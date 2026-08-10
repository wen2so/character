import { StateGraph, START, END } from "@langchain/langgraph";
import { GameGraphState } from "./state.js";
import { receiveInput } from "./nodes/receive-input.js";
import { parseFreeInput } from "./nodes/parse-free-input.js";
import { buildContext } from "./nodes/build-context.js";
import { evaluateConditions } from "./nodes/evaluate-conditions.js";
import { buildPrompt } from "./nodes/build-prompt.js";
import { generateNarrative } from "./nodes/generate-narrative.js";
import { extractStateChanges } from "./nodes/extract-state-changes.js";
import { applyStateChanges } from "./nodes/apply-state-changes.js";
import { generateOptions } from "./nodes/generate-options.js";
import { checkTriggers } from "./nodes/check-triggers.js";
import { finalizeResponse } from "./nodes/finalize-response.js";

/**
 * Builds the game loop StateGraph.
 *
 * Flow:
 *   START → receive_input → (free_text: parse_free_input) → build_context
 *   → evaluate_conditions → build_prompt → generate_narrative
 *   → extract_state_changes → apply_state_changes → generate_options
 *   → check_triggers → finalize_response → END
 */
export function buildGameGraph() {
  const graph = new StateGraph(GameGraphState)
    // ---- Phase 1: Input ----
    .addNode("receive_input", receiveInput)
    .addNode("parse_free_input", parseFreeInput)
    .addNode("build_context", buildContext)

    // ---- Phase 2: Conditions (engine) ----
    .addNode("evaluate_conditions", evaluateConditions)

    // ---- Phase 3: Prompt ----
    .addNode("build_prompt", buildPrompt)

    // ---- Phase 4: AI Generation ----
    .addNode("generate_narrative", generateNarrative)
    .addNode("extract_state_changes", extractStateChanges)
    .addNode("apply_state_changes", applyStateChanges)
    .addNode("generate_options", generateOptions)

    // ---- Phase 5: Triggers (engine) ----
    .addNode("check_triggers", checkTriggers)

    // ---- Phase 6: Response ----
    .addNode("finalize_response", finalizeResponse)

    // ---- Edges ----
    .addEdge(START, "receive_input")
    .addConditionalEdges("receive_input", (state) =>
      state.inputType === "free_text" ? "parse_free_input" : "build_context")
    .addEdge("parse_free_input", "build_context")
    .addEdge("build_context", "evaluate_conditions")
    .addEdge("evaluate_conditions", "build_prompt")
    .addEdge("build_prompt", "generate_narrative")
    .addEdge("generate_narrative", "extract_state_changes")
    .addEdge("extract_state_changes", "apply_state_changes")
    .addEdge("apply_state_changes", "generate_options")
    .addEdge("generate_options", "check_triggers")
    .addEdge("check_triggers", "finalize_response")
    .addEdge("finalize_response", END);

  return graph;
}

/**
 * Returns a compiled game graph instance.
 * Use graph.invoke() with the initial state to run the full pipeline.
 */
export function createGameGraph() {
  return buildGameGraph().compile();
}
