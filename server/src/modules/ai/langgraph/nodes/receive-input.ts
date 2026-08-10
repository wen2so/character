import type { GameGraphStateType } from "../state.js";

/**
 * receive_input — Parses the incoming player action into the state graph.
 */
export async function receiveInput(state: GameGraphStateType): Promise<Partial<GameGraphStateType>> {
  const { playerInput, inputType } = state;

  if (!playerInput && inputType !== "system") {
    console.warn("receive_input: empty player input");
  }

  return {};
}
