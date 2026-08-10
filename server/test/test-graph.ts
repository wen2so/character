// Test the LangGraph game loop directly with a minimal world config
import "dotenv/config";
import { createGameGraph } from "../src/modules/ai/langgraph/game-graph.js";
import { getDb, closeDb } from "../src/config/database.js";
import { worldTemplates } from "../src/db/schema/world-templates.js";
import { eq } from "drizzle-orm";

async function main() {
  try {
    const db = getDb();
    const rows = await db.select().from(worldTemplates).where(eq(worldTemplates.name, "修仙世界")).limit(1);
    const template = rows[0];
    if (!template) {
      console.log("World not found");
      return;
    }
    const config = template.config as any;

    // Build a minimal RuntimeState
    const runtimeState = {
      version: 1,
      turn: 0,
      currentChapter: "ch_prologue",
      currentLocation: config.locations[0].id,
      player: {
        name: "云逸",
        gender: "male",
        background: "青山镇出身",
        attributes: { cultivation: 0, intelligence: 30, spirit_power: 10, willpower: 50, karma: 0 },
        powerLevel: "凡人",
        status: "normal",
      },
      npcs: {},
      inventory: [],
      activeQuests: {},
      completedQuests: [],
      failedQuests: [],
      storyFlags: { game_started: true },
      timeline: [],
      recentMemory: [],
      pendingEvents: [],
      lastNpcInteractions: {},
    };

    const graph = createGameGraph();
    console.log("Invoking graph (inputType=system)...");
    const result: any = await graph.invoke({
      playerInput: "",
      inputType: "system",
      selectedOptionId: null,
      runtimeState,
      worldConfig: config,
      instanceId: "test-instance",
      saveId: "test-save",
      contextSnapshot: null,
      recentChatHistory: [],
      triggeredEvents: [],
      conditionsEvaluated: [],
      assembledPrompt: "",
      narrativeText: "",
      stateChanges: [],
      generatedOptions: [],
      chapterTransition: null,
      endingTriggered: null,
      responsePayload: [],
      sseSend: null,
    });

    console.log("=== Graph result keys ===");
    console.log(Object.keys(result).join(", "));
    console.log("narrativeText length:", result.narrativeText?.length ?? "undefined");
    console.log("narrativeText preview:", result.narrativeText?.slice(0, 300));
    console.log("generatedOptions:", result.generatedOptions?.length ?? "undefined");
    if (result.generatedOptions) {
      result.generatedOptions.slice(0, 5).forEach((o: any) => console.log("  option:", o.text));
    }
    console.log("runtimeState turn:", result.runtimeState?.turn);
  } catch (err: any) {
    console.error("ERROR:", err.message);
    console.error("STACK:", err.stack?.split("\n").slice(0, 8).join("\n"));
  } finally {
    await closeDb();
  }
}

main();
