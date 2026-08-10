import type { FastifyInstance } from "fastify";
import type { StartGameRequest, ActionRequest } from "@character/shared";
import { startNewGame, loadGameState } from "./game.service.js";
import { createSave } from "./save.service.js";
import { createGameGraph } from "../ai/langgraph/game-graph.js";
import { createSSEStream } from "../ai/sse-handler.js";
import { getDb } from "../../config/database.js";
import type { WorldTemplateConfig } from "@character/shared";
import { chatHistory } from "../../db/schema/chat-history.js";
import { saves } from "../../db/schema/saves.js";
import { eq, and, desc } from "drizzle-orm";

export async function gameRoutes(app: FastifyInstance) {
  // Load recent chat history for context continuity
  async function loadChatHistory(instanceId: string, limit = 200) {
    const db = getDb();
    const rows = await db.select()
      .from(chatHistory)
      .where(eq(chatHistory.instanceId, instanceId))
      .orderBy(desc(chatHistory.turn))
      .limit(limit);
    // Return in chronological order
    return rows.reverse().map(r => ({
      role: r.role === "player" ? "player" as const : "narrator" as const,
      content: r.content,
      turn: r.turn,
    }));
  }

  // POST /api/v1/game/start
  app.post("/game/start", async (request, reply) => {
    await app.authenticate(request, reply);
    const body = request.body as StartGameRequest;
    if (!body.templateId) {
      return reply.status(400).send({ error: "Missing templateId" });
    }

    try {
      const { instance, saveId, runtimeState, template } = await startNewGame(request.userId!, body);
      const config = template as WorldTemplateConfig;

      // 开场叙事与选项直接来自模板（模板内容 = 引擎已校验的开场白），
      // 不走 LLM 图——否则点击进入世界要等 3 次 AI 调用（流式叙事 + 提取 + 选项）才返回。
      // LLM 从玩家第一个 action 开始介入（/game/action 的 SSE 流）。
      const openingNarrative = config.openingScene?.narrative ?? "";
      const firstOptions = (config.openingScene?.firstOptions ?? []).map(o => ({
        id: o.id,
        text: o.text,
        hint: o.hint,
      }));

      // 开场叙事持久化到 chat_history，供 play 页续玩/加载时恢复
      const db = getDb();
      await db.insert(chatHistory).values({
        instanceId: instance.id,
        turn: 0,
        role: "narrator",
        content: openingNarrative,
      });

      return reply.send({
        instanceId: instance.id,
        saveId: saveId,
        narrative: openingNarrative,
        options: firstOptions,
        playerState: {
          attributes: runtimeState.player.attributes,
          powerLevel: runtimeState.player.powerLevel,
          status: runtimeState.player.status,
        },
      });
    } catch (err: any) {
      request.log.error(err);
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  // POST /api/v1/game/action — SSE streaming
  app.post("/game/action", async (request, reply) => {
    await app.authenticate(request, reply);
    const body = request.body as ActionRequest;
    if (!body.instanceId || !body.inputType) {
      return reply.status(400).send({ error: "Missing instanceId or inputType" });
    }

    const { instance, runtimeState, template } = await loadGameState(body.instanceId, body.saveId);

    // 上一回合的选项（随 snapshot 持久化），供 build_prompt 回填选项文本
    const lastOptions: any[] = (runtimeState as any).lastOptions ?? [];
    const { send, close } = createSSEStream(reply);

    request.raw.on("close", () => close());

    try {
      // npc_talk 把目标 NPC 转成自然语言指令（不做在场性硬校验：
      // "去找远处的人"本就是自由输入语义，由 LLM 写"他不在/如何到来"的剧情）
      const playerInput =
        body.inputType === "choice"
          ? (body.choiceId ?? "")
          : body.inputType === "npc_talk"
            ? `与 ${(runtimeState as any).npcs?.[body.npcId ?? ""]?.name ?? body.npcId ?? ""} 交谈`
            : (body.freeText ?? "");

      // Persist player input so future turns can reference it.
      // choice 记录选项的可读文本（而非 opt1 之类的 id），续玩加载历史时才显示得出来
      const persistedPlayerText =
        body.inputType === "choice"
          ? (lastOptions.find((o: any) => o.id === body.choiceId)?.text ?? playerInput)
          : playerInput;

      if (persistedPlayerText) {
        const db = getDb();
        await db.insert(chatHistory).values({
          instanceId: instance.id,
          turn: runtimeState.turn,
          role: "player",
          content: persistedPlayerText,
        });
      }

      // Load chat history for context continuity
      const history = await loadChatHistory(instance.id, 30);

      const graph = createGameGraph();
      const result = await graph.invoke({
        playerInput,
        inputType: body.inputType,
        npcId: body.npcId ?? null,
        selectedOptionId: body.choiceId ?? null,
        runtimeState,
        worldConfig: template,
        instanceId: instance.id,
        saveId: body.saveId,
        contextSnapshot: null,
        recentChatHistory: history,
        triggeredEvents: [],
        conditionsEvaluated: [],
        assembledPrompt: "",
        narrativeText: "",
        stateChanges: [],
        generatedOptions: lastOptions,
        chapterTransition: null,
        endingTriggered: null,
        responsePayload: [],
        sseSend: send,
      });

      const rs = result as any;

      if (rs.narrativeText) {
        const db = getDb();
        await db.insert(chatHistory).values({
          instanceId: instance.id,
          turn: rs.runtimeState.turn,
          role: "narrator",
          speakerName: "旁白",
          content: rs.narrativeText,
        });
      }

      // 章节写回：check_triggers 已把新章节写入 runtimeState.currentChapter，
      // 这里随自动存档与 instance 记录一并持久化（SSE 事件由 finalize-response 发出）
      if (rs.chapterTransition?.chapter) {
        rs.runtimeState.currentChapter = rs.chapterTransition.chapter;
      }

      await createSave(instance.id, 0, rs.runtimeState, `自动存档`, rs.narrativeText?.slice(0, 100));
      await updateInstance(instance.id, {
        chapterReached: rs.runtimeState.currentChapter,
        totalTurns: rs.runtimeState.turn,
        status: rs.endingTriggered ? "completed" : "active",
        endingReached: rs.endingTriggered?.endingId,
      });
    } catch (err: any) {
      console.error("Game action error:", err);
      send({ type: "narrative_delta", text: `\n[发生错误: ${err.message}]` });
      send({ type: "narrative_end" } as any);
    }

    close();
    return reply;
  });

  // GET /api/v1/game/:instanceId/state
  app.get<{ Params: { instanceId: string } }>("/game/:instanceId/state", async (request, reply) => {
    await app.authenticate(request, reply);
    try {
      const db = getDb();
      const saveRows = await db.select({ id: saves.id }).from(saves)
        .where(and(eq(saves.instanceId, request.params.instanceId), eq(saves.slot, 0)))
        .limit(1);

      if (saveRows.length === 0) {
        return reply.status(404).send({ error: "No save found for this instance" });
      }

      const { runtimeState: rs, template } = await loadGameState(request.params.instanceId, saveRows[0]!.id);
      // 完整历史（叙述 + 玩家选择/输入），供 play 页加载存档时恢复；
      // turn 用于在前端按章节起始回合插入章节头
      const recentHistory = (await loadChatHistory(request.params.instanceId, 200))
        .map(h => ({ role: h.role, text: h.content, turn: h.turn }));

      // 用模板解析任务名/阶段名与 NPC 性格，供前端抽屉直接展示
      const quests = Object.values((rs as any).activeQuests ?? {}).map((q: any) => {
        const def = (template?.quests ?? []).find((qd: any) => qd.id === q.questId);
        const stageDef = def?.stages?.find((s: any) => s.order === q.currentStage);
        return { id: q.questId, name: def?.name ?? q.questId, stage: stageDef?.name ?? `阶段 ${(q.currentStage ?? 0) + 1}` };
      });
      // 在场 NPC 列表：按 presentNpcs 过滤（旧存档缺失时回退按当前位置匹配），供"在场之人"抽屉展示
      const presentIds: string[] = Array.isArray((rs as any).presentNpcs)
        ? (rs as any).presentNpcs
        : Object.values((rs as any).npcs ?? {})
            .filter((n: any) => n.currentLocation === (rs as any).currentLocation)
            .map((n: any) => n.id);
      const npcs = presentIds.map((id: string) => {
        const n = (rs as any).npcs?.[id];
        if (!n) return null;
        const def = (template?.characters ?? []).find((c: any) => c.id === id);
        return {
          id: n.id,
          name: n.name,
          affection: n.relationship?.affection ?? 0,
          trust: n.relationship?.trust ?? 0,
          personality: def?.persona?.personality?.slice(0, 60) ?? "",
          status: n.status,
          currentGoal: n.currentGoal,
        };
      }).filter((n: any) => n !== null);

      // 章节元数据（TOC 数据源）：
      // reached = 本章已开始（order <= 当前章节 order，序章始终 reached）；
      // current = 当前章节；startTurn 取自 timeline 的 chapter_start 记录
      // （description 存的是章节 title，与模板一致），序章兜底为 0，其余无记录为 -1。
      const chapterDefs = ((template?.storyGraph?.chapters ?? []) as any[]).slice().sort((a: any, b: any) => a.order - b.order);
      const currentChapterId = (rs as any).currentChapter;
      const currentOrder = chapterDefs.findIndex((c: any) => c.id === currentChapterId);
      const chapterStarts = new Map<string, number>();
      for (const t of (rs as any).timeline ?? []) {
        if (t?.type === "chapter_start") chapterStarts.set(t.description, t.turn);
      }
      const chapters = chapterDefs.map((ch: any) => {
        const reached = currentOrder < 0 || chapterDefs.indexOf(ch) <= currentOrder;
        return {
          id: ch.id,
          order: ch.order,
          title: ch.title ?? ch.id,
          description: ch.description ?? "",
          reached,
          current: ch.id === currentChapterId,
          startTurn: chapterStarts.get(ch.title ?? ch.id) ?? (reached && ch.order === 0 ? 0 : -1),
        };
      });

      return reply.send({
        instanceId: request.params.instanceId,
        runtimeState: rs,
        recentHistory,
        options: (rs as any).lastOptions ?? [],
        quests,
        presentNpcs: presentIds,
        npcs,
        chapters,
        // 模板地点清单 + 动态地点表，供前端把地点 id 解析成名称展示
        templateLocations: (template?.locations ?? []).map((l: any) => ({ id: l.id, name: l.name, description: l.description })),
      });
    } catch (err: any) {
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });
}

async function updateInstance(
  instanceId: string,
  data: { chapterReached?: string; endingReached?: string; totalTurns?: number; status?: string }
) {
  const { eq } = await import("drizzle-orm");
  const { worldInstances } = await import("../../db/schema/world-instances.js");
  const db = getDb();
  await db.update(worldInstances).set({ ...data, updatedAt: new Date() } as any).where(eq(worldInstances.id, instanceId));
}
