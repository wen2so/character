import { api } from "../../services/api.js";
import { SSEClient, type SSEMessage } from "../../services/sse-client.js";

interface GameOption {
  id: string;
  text: string;
  hint?: string;
  conditionCheck?: { label: string; pass: boolean }[];
}

interface DrawerItem {
  name: string;
  stage: string;
}

const alpha = ["A", "B", "C", "D", "E", "F", "G", "H"];

Page({
  data: {
    instanceId: "",
    saveId: "",
    // Story
    turns: [] as Array<{ type: "narrator" | "dialog" | "player" | "chapter"; text: string; speaker?: string; label?: string; chId?: string; title?: string; description?: string; turn?: number }>,
    options: [] as Array<GameOption & { badge: string }>,
    customInput: "",
    customMode: false,
    customFocused: false,
    freeInput: "",
    // State
    attributes: {} as Record<string, number>,
    powerLevel: "",
    location: { id: "", name: "", description: "" } as { id: string; name: string; description: string },
    status: "",
    // Panel data
    npcs: [] as Array<{ id: string; name: string; affection: number; trust: number; personality: string; status?: string; currentGoal?: string; avatarChar?: string }>,
    quests: [] as DrawerItem[],
    inventory: [] as string[],
    karma: 0,
    realmSteps: [] as Array<{ label: string; state: "done" | "now" | "todo" }>,
    attrBars: [] as Array<{ id: string; name: string; value: number; max: number; percent: number }>,
    showPanel: "none" as "none" | "role" | "quest" | "npc" | "toc",
    // UI
    loading: true,
    error: "",
    chapterTitle: "",
    showChapterOverlay: false,
    event: null as { name: string; narrative: string; choices: { id: string; text: string }[] } | null,
    // Misc
    isNarrating: false,
    revealing: false,
    narrationDone: false,
    turnNo: 1,
    pcName: "",
    pcBackground: "",
    scrollTarget: "",
    /** 选项折叠：默认全部展开，可一键收起 */
    showAllOptions: true,
    /** 本 tick 由程序发起滚动（scroll-into-view），避免误判为用户操作 */
    autoScrolling: false,
    /** 打字机暂停自动跟随，显示"回到底部"浮标 */
    revealPaused: false,
    /** TOC 章节列表（/state 返回，按模板 order 排序） */
    chapters: [] as Array<{ id: string; order: number; title: string; description: string; reached: boolean; current: boolean; startTurn: number }>,
    /** 章节锚点 nonce：a/b 交替，保证同章节连续点击也能触发 scroll-into-view */
    chNonce: "a" as "a" | "b",
  },

  sseClient: null as SSEClient | null,
  worldId: "",
  /** 等待 reveal 到屏幕上的叙事文本（SSE delta 或开场加载文本） */
  narrationBuffer: "",
  /** reveal 计时器 */
  revealTimer: null as ReturnType<typeof setInterval> | null,
  /** 流已结束、等 buffer 播完后的收尾标志 */
  pendingFinish: false,
  /** 叙事收尾后待应用的最后选项（章节/结局/异常时直接显示） */
  pendingOptions: null as Array<GameOption & { badge: string }> | null,

  onLoad(query: Record<string, string>) {
    this.setData({
      instanceId: query.instanceId || "",
      saveId: query.saveId || "",
    });
    this.initGame();
  },

  onUnload() {
    this.sseClient?.close();
    this.stopReveal();
  },

  // ===== 叙事 reveal（打字机效果） =====
  REVEAL_CHARS_PER_TICK: 4,
  REVEAL_TICK_MS: 48,

  /** 自动滚到底：翻转 scrollTarget 值触发 scroll-into-view（每次数值变化都会重新滚动到锚点） */
  scrollToBottom() {
    this.autoScrolling = true;
    const next = this.data.scrollTarget === "narr-end-a" ? "narr-end-b" : "narr-end-a";
    this.setData({ scrollTarget: next });
  },

  /**
   * 用户手动滚动（scroll-view bindscroll）。
   * 只有打字机在播且用户离开底部足够远时，才暂停自动跟随（否则上滑会一直被拽回）。
   */
  onScroll(e: WechatMiniprogram.ScrollViewScroll) {
    if (this.autoScrolling) {
      this.autoScrolling = false;
      return;
    }
    if (!this.data.revealing) return;
    const detail = e.detail;
    const distance = detail.scrollHeight - detail.scrollTop - detail.clientHeight;
    const nearBottom = distance < 160;
    if (!nearBottom && !this.data.revealPaused) {
      this.setData({ revealPaused: true });
    } else if (nearBottom && this.data.revealPaused) {
      this.setData({ revealPaused: false });
    }
  },

  /** 恢复自动跟随并回到底部（"回到底部"浮标 / TOC 跳转） */
  resumeAutoScroll() {
    this.setData({ revealPaused: false });
    this.scrollToBottom();
  },

  revealTick() {
    if (this.narrationBuffer.length === 0) {
      this.stopReveal();
      if (this.pendingFinish) this.finishQueue();
      return;
    }
    const chunk = this.narrationBuffer.slice(0, this.REVEAL_CHARS_PER_TICK);
    this.narrationBuffer = this.narrationBuffer.slice(chunk.length);
    const turns = this.data.turns.slice();
    const last = turns[turns.length - 1];
    if (last && last.type === "narrator") {
      turns[turns.length - 1] = { ...last, text: last.text + chunk };
    } else {
      turns.push({ type: "narrator", text: chunk });
    }
    // 追加内容；用户没离开底部时自动跟滚（scrollTarget 值翻转，保证每 tick 都触发滚动）
    const patch: Record<string, unknown> = { turns };
    if (!this.data.revealPaused) {
      const next = this.data.scrollTarget === "narr-end-a" ? "narr-end-b" : "narr-end-a";
      patch.scrollTarget = next;
    }
    this.setData(patch);
  },

  startReveal() {
    if (this.revealTimer) return;
    this.setData({ isNarrating: true, revealing: true });
    this.revealTimer = setInterval(() => this.revealTick(), this.REVEAL_TICK_MS);
  },

  stopReveal() {
    if (this.revealTimer) {
      clearInterval(this.revealTimer);
      this.revealTimer = null;
    }
  },

  /** 立即展示 buffer 中剩余全文 */
  skipReveal() {
    if (this.narrationBuffer.length > 0) {
      const rest = this.narrationBuffer;
      this.narrationBuffer = "";
      const turns = this.data.turns.slice();
      const last = turns[turns.length - 1];
      if (last && last.type === "narrator") {
        turns[turns.length - 1] = { ...last, text: last.text + rest };
      } else {
        turns.push({ type: "narrator", text: rest });
      }
      // 点击跳过 = 明确想继续读下去，恢复自动跟随并回到底部
      this.setData({ turns, revealPaused: false }, () => this.scrollToBottom());
    }
    this.stopReveal();
    if (this.pendingFinish) this.finishQueue();
  },

  /**
   * 将一段叙事并入当前回合（打字机）。
   * 流结束后（onNarrativeEnd / 开场加载完）设 pendingFinish，播完 buffer 收尾显示选项。
   */
  queueNarration(text: string) {
    this.narrationBuffer += text;
    if (!this.data.revealing) {
      // 首个叙事 delta：思考期结束，进入打字机展开（thinking 条让位给展开提示）
      this.setData({ revealing: true });
    }
    this.startReveal();
  },

  finishQueue() {
    this.stopReveal();
    this.pendingFinish = false;
    this.narrationBuffer = "";
    this.setData({
      narrationDone: true,
      revealing: false,
      // 叙事收尾必然回到底部看选项，清除暂停状态
      revealPaused: false,
    }, () => this.scrollToBottom());
    // 选项事件未到（选项生成还需 1-2 次 LLM 调用）→ 保持 thinking，等 applyOptions 收尾
    if (this.pendingOptions) {
      this.applyOptions(this.pendingOptions);
      this.pendingOptions = null;
    }
  },

  onNarrativeTap() {
    if (this.revealTimer || this.narrationBuffer.length > 0) {
      this.skipReveal();
    }
  },

  async initGame() {
    this.setData({ loading: true, error: "" });
    try {
      const state = await api<any>(`/api/v1/game/${this.data.instanceId}/state`);
      const rs = state.runtimeState ?? {};
      const player = rs.player ?? {};
      const powerLevel = player.powerLevel ?? "";

      // 历史（叙述 + 玩家选择 + 对话）一次性渲染出来，滚动到底；
      // 按章节起始回合插入章节头（TOC 跳转锚点）
      const recentHistory: Array<{ role: "player" | "narrator"; text: string; speaker?: string; turn?: number }> =
        state.recentHistory ?? [];
      const chapters: Array<{ id: string; order: number; title: string; description: string; reached: boolean; current: boolean; startTurn: number }> =
        state.chapters ?? [];
      // 已开始的章节按 startTurn 升序，逐个在首个 turn >= startTurn 的条目前插章节头
      const chapterHeads: Array<{ id: string; title: string; description: string; atTurn: number }> =
        chapters.filter(c => c.reached)
          .map(c => ({ id: c.id, title: c.title, description: c.description, atTurn: c.startTurn }))
          .filter(c => c.atTurn >= 0)
          .sort((a, b) => a.atTurn - b.atTurn);
      const histTurns: Array<{ type: "narrator" | "player" | "chapter"; text: string; label?: string; speaker?: string; chId?: string; title?: string; description?: string; turn?: number }> = [];
      for (const h of recentHistory) {
        while (chapterHeads.length > 0 && h.turn !== undefined && h.turn >= chapterHeads[0]!.atTurn) {
          const head = chapterHeads.shift()!;
          histTurns.push({ type: "chapter", text: head.title, title: head.title, description: head.description, chId: head.id, turn: head.atTurn });
        }
        histTurns.push({
          type: h.role === "player" ? "player" : "narrator",
          text: h.text,
          label: h.role === "player" ? h.text : undefined,
          speaker: h.speaker,
          turn: h.turn,
        });
      }
      // 历史条目都在章节头之前（开局无对话）时补上序章头
      while (chapterHeads.length > 0) {
        const head = chapterHeads.shift()!;
        histTurns.unshift({ type: "chapter", text: head.title, title: head.title, description: head.description, chId: head.id, turn: head.atTurn });
      }

      // 地点展示结构（id + 名称 + 描述），名称优先模板/动态地点定义，兜底不裸显示 id
      const location = this.resolveLocation(rs.currentLocation ?? "", state.templateLocations ?? [], rs.dynamicLocations ?? {});

      this.setData({
        attributes: player.attributes ?? {},
        powerLevel,
        location,
        status: player.status ?? "normal",
        pcName: player.name ?? "",
        pcBackground: player.background ?? "",
        turns: histTurns,
        options: [],
        chapters,
        // 在场之人：服务端已按 presentNpcs 过滤并带性格/状态信息，缺失时回退本地推导
        npcs: (state.npcs?.length
          ? state.npcs
          : this.buildPresentNpcs(rs.npcs ?? {}, state.presentNpcs ?? [])
        ).map((n: any) => ({ ...n, avatarChar: (n.name ?? "?").charAt(0) })),
        quests: state.quests ?? this.mapQuests(rs),
        inventory: rs.inventory ?? [],
        karma: player.attributes?.karma ?? 0,
        turnNo: rs.turn ?? 1,
        realmSteps: this.buildRealmSteps(powerLevel),
        attrBars: this.buildAttrBars(player.attributes ?? {}),
        loading: false,
      }, () => this.scrollToBottom());

      // 加载完成后直接进入可操作状态，显示上次的选项（不再用打字机重播历史）
      this.pendingOptions = null;
      this.finishQueue();
      this.applyOptions((state.options ?? []).map((o: GameOption, i: number) => ({ ...o, badge: alpha[i] ?? "?" })));
    } catch (err: any) {
      this.setData({ error: err.message, loading: false });
    }
  },

  mapNpcs(rs: any) {
    return Object.values(rs.npcs ?? {}).map((n: any) => ({
      id: n.id ?? "",
      name: n.name ?? "",
      avatarChar: (n.name ?? "?").charAt(0),
      affection: n.relationship?.affection ?? 0,
      trust: n.relationship?.trust ?? 0,
      personality: "",
    }));
  },

  /**
   * 把地点 id 解析成展示结构 { id, name, description }。
   * 名称优先模板地点名 → 动态地点名 → 兜底 id（不裸显示 id）。
   */
  resolveLocation(locId: string, templateLocations: any[], dynamicLocations: Record<string, any>) {
    const def = (templateLocations ?? []).find((l: any) => l.id === locId);
    if (def) return { id: def.id, name: def.name ?? locId, description: def.description ?? "" };
    const dyn = (dynamicLocations ?? {})[locId];
    if (dyn) return { id: dyn.id ?? locId, name: dyn.name ?? locId, description: dyn.description ?? "" };
    return { id: locId, name: locId, description: "" };
  },

  /** 按在场名单过滤 NPC 字典，构建抽屉列表 */
  buildPresentNpcs(npcMap: Record<string, any>, presentNpcs: string[]) {
    const presentIds = Array.isArray(presentNpcs) && presentNpcs.length > 0
      ? presentNpcs
      : this.fallbackPresentNpcs(npcMap);
    return presentIds
      .map((id: string) => npcMap?.[id])
      .filter((n: any) => !!n)
      .map((n: any) => ({
        id: n.id,
        name: n.name,
        avatarChar: (n.name ?? "?").charAt(0),
        affection: n.relationship?.affection ?? 0,
        trust: n.relationship?.trust ?? 0,
        personality: "",
        status: n.status,
        currentGoal: n.currentGoal,
      }));
  },

  /** 在场回退推导：无在场名单时按 NPC 位置匹配（动态地点 id 需先解析成 name） */
  fallbackPresentNpcs(npcMap: Record<string, any>) {
    const loc = this.data.location?.name ?? "";
    return Object.values(npcMap ?? {})
      .filter((n: any) => (n.currentLocation === this.data.location?.id) || (n.currentLocation === loc))
      .map((n: any) => n.id);
  },

  mapQuests(rs: any) {
    return Object.values(rs.activeQuests ?? {}).map((q: any) => ({
      name: q.questId ?? "",
      stage: `阶段 ${(q.currentStage ?? 0) + 1}`,
    }));
  },

  REALM_LEVELS: ["凡人", "练气", "筑基", "金丹", "元婴", "化神", "渡劫", "大乘"],

  buildRealmSteps(powerLevel: string) {
    const idx = this.REALM_LEVELS.indexOf(powerLevel);
    return this.REALM_LEVELS.map((label, i) => ({
      label,
      state: (i < idx ? "done" : i === idx ? "now" : "todo") as "done" | "now" | "todo",
    }));
  },

  buildAttrBars(attrs: Record<string, number>) {
    const defs: Record<string, { name: string; max: number }> = {
      intelligence: { name: "悟性", max: 100 },
      spirit_power: { name: "灵力", max: 200 },
      willpower: { name: "道心", max: 100 },
      karma: { name: "因果", max: 100 },
    };
    return Object.entries(defs)
      .filter(([id]) => attrs[id] !== undefined)
      .map(([id, def]) => {
        const value = Math.max(0, Math.min(attrs[id], def.max));
        return { id, name: def.name, value: attrs[id], max: def.max, percent: Math.round((value / def.max) * 100) };
      });
  },

  // ===== 选项与自由输入 =====
  onOptionTap(e: WechatMiniprogram.TouchEvent) {
    const { optionId } = e.currentTarget.dataset;
    if (!optionId) return;
    this.sendAction("choice", optionId);
  },

  onInputFocus() {
    this.setData({ customMode: true, customFocused: true });
  },

  onInputBlur() {
    this.setData({ customFocused: false });
  },

  onCustomInput(e: WechatMiniprogram.Input) {
    this.setData({ freeInput: e.detail.value });
  },

  onInputConfirm() {
    const text = this.data.freeInput.trim();
    if (!text) {
      wx.showToast({ title: "请输入你想做的事", icon: "none" });
      return;
    }
    this.setData({ customMode: false, freeInput: "" });
    this.sendAction("free_text", undefined, text);
  },

  onCancelCustom() {
    this.setData({ customMode: false, freeInput: "" });
  },

  // ===== 抽屉 =====
  onOpenRole() { this.setData({ showPanel: this.data.showPanel === "role" ? "none" : "role" }); },
  onOpenQuest() { this.setData({ showPanel: this.data.showPanel === "quest" ? "none" : "quest" }); },
  onOpenNpc() { this.setData({ showPanel: this.data.showPanel === "npc" ? "none" : "npc" }); },
  onOpenToc() { this.setData({ showPanel: this.data.showPanel === "toc" ? "none" : "toc" }); },
  onClosePanel() { this.setData({ showPanel: "none" }); },

  /**
   * TOC 跳转：滚动到章节头锚点（ch-<id>-<nonce>，nonce 翻转保证重复点击同一章也触发）。
   * 未到达的章节（未来剧情）不提供跳转；已到达但当前流里没有章节头（如新回合）时回到底部。
   */
  onTocTap(e: WechatMiniprogram.TouchEvent) {
    const { chId } = e.currentTarget.dataset;
    const ch = this.data.chapters.find((c: any) => c.id === chId);
    if (!ch || !ch.reached) return;
    const hasAnchor = this.data.turns.some((t: any) => t.type === "chapter" && t.chId === chId);
    if (!hasAnchor) {
      // 当前流里没有该章节头（章节刚切换）→ 关闭抽屉回到底部
      this.setData({ showPanel: "none" }, () => this.resumeAutoScroll());
      return;
    }
    // 滚动到章节头锚点（ch-<id>-<nonce>，nonce 翻转保证重复点击同一章也触发）
    const next = this.data.chNonce === "a" ? "b" : "a";
    this.setData({
      showPanel: "none",
      chNonce: next,
      scrollTarget: `ch-${chId}-${next}`,
    });
  },

  onNpcTap(e: WechatMiniprogram.TouchEvent) {
    const { npcId } = e.currentTarget.dataset;
    if (!npcId) return;
    this.setData({ showPanel: "none" });
    this.sendAction("npc_talk", undefined, undefined, npcId);
  },

  // ===== 事件弹层 =====
  onEventChoice(e: WechatMiniprogram.TouchEvent) {
    const { optionId } = e.currentTarget.dataset;
    const event = this.data.event;
    if (!event || !optionId) return;
    this.setData({ event: null });
    this.sendAction("choice", optionId);
  },

  onCloseEvent() { this.setData({ event: null }); },

  /**
   * 章节切换时把章节头插入对话流末尾（TOC 锚点），并同步 chapters 的 current/reached。
   * 若叙事正在打字机展开，紧随其后的新文本会自然排在章节头之后。
   */
  appendChapterHead(chapterId: string, title?: string) {
    const def = this.data.chapters.find((c: any) => c.id === chapterId);
    const turns = this.data.turns.slice();
    turns.push({
      type: "chapter",
      text: title ?? def?.title ?? chapterId,
      title: title ?? def?.title ?? chapterId,
      description: def?.description ?? "",
      chId: chapterId,
      turn: this.data.turnNo,
    });
    const chapters = this.data.chapters.map((c: any) => ({
      ...c,
      reached: c.reached || c.id === chapterId,
      current: c.id === chapterId,
      startTurn: c.id === chapterId ? this.data.turnNo : c.startTurn,
    }));
    this.setData({ turns, chapters });
  },

  // ===== 主行动 =====
  sendAction(inputType: "choice" | "free_text" | "system" | "npc_talk", choiceId?: string, freeText?: string, npcId?: string) {    // 在对话流里记录玩家的这次行动（Character.AI 式反馈）
    const opt = this.data.options.find(o => o.id === choiceId);
    const npcName = this.data.npcs.find(n => n.id === npcId)?.name;
    const label = opt?.text ?? (inputType === "npc_talk" ? `与 ${npcName ?? "?"} 交谈` : (freeText || ""));
    const turns = this.data.turns.slice();
    turns.push({ type: "player", text: label, label });
    this.stopReveal();
    this.pendingOptions = null;
    this.pendingFinish = false;
    this.setData({
      turns, options: [], error: "", isNarrating: true, revealing: false,
      narrationDone: false, showAllOptions: true, showPanel: "none",
      revealPaused: false,
    }, () => this.scrollToBottom());

    const callbacks = this.buildCallbacks();
    const client = new SSEClient(callbacks);
    this.sseClient = client;

    client.connect("/api/v1/game/action", {
      instanceId: this.data.instanceId,
      saveId: this.data.saveId,
      inputType,
      choiceId: choiceId || undefined,
      freeText: freeText || undefined,
      npcId: npcId || undefined,
    });
  },

  /** 流式叙事 delta——进入打字机缓冲 */
  pushNarration(text: string) {
    this.queueNarration(text);
  },

  /** 流结束——播完剩余 buffer 后收尾 */
  finishNarration() {
    this.pendingFinish = true;
    if (!this.revealTimer && this.narrationBuffer.length === 0) {
      this.finishQueue();
    }
  },

  applyOptions(options: Array<GameOption & { badge: string }>) {
    this.setData({ options, isNarrating: false, showAllOptions: true });
  },

  /** 折叠条：展开/收起全部选项 */
  onToggleOptions() {
    this.setData({ showAllOptions: !this.data.showAllOptions });
  },

  buildCallbacks() {
    return {
      onNarrativeDelta: (text: string) => {
        this.pushNarration(text);
      },
      onNarrativeEnd: () => {
        this.finishNarration();
      },
      onStateUpdate: (changes: Record<string, unknown>) => {
        const patch: Record<string, unknown> = {};
        if (changes.attributes) {
          const attrs = changes.attributes as Record<string, number>;
          patch.attributes = attrs;
          if (attrs.karma !== undefined) patch.karma = attrs.karma;
          patch.attrBars = this.buildAttrBars(attrs);
        }
        if (changes.powerLevel) {
          const pl = changes.powerLevel as string;
          patch.powerLevel = pl;
          patch.realmSteps = this.buildRealmSteps(pl);
        }
        // 地点变化 → 解析成 {id, name, description}（优先服务端 locationName，其次动态/模板定义）
        if (changes.location) {
          const locId = changes.location as string;
          const dynMap = (changes.dynamicLocations as Record<string, any>) ?? {};
          const templateLocs = (changes.templateLocations as any[]) ?? [];
          if (typeof changes.locationName === "string" && changes.locationName) {
            patch.location = {
              id: locId,
              name: changes.locationName,
              description: dynMap[locId]?.description ?? "",
            };
          } else {
            patch.location = this.resolveLocation(locId, templateLocs, dynMap);
          }
        }
        if (changes.status) patch.status = changes.status as string;
        if (changes.inventory) patch.inventory = changes.inventory as string[];
        // 在场名单/NPC 状态变化 → 刷新"在场之人"抽屉
        if (changes.npcs && (changes.presentNpcs || changes.location)) {
          patch.npcs = this.buildPresentNpcs(
            changes.npcs as Record<string, any>,
            (changes.presentNpcs as string[]) ?? [],
          );
        }
        this.setData(patch);
      },
      onOptions: (options: SSEMessage["options"]) => {
        if (!options) return;
        // 过滤掉旧版服务端可能追加的 [自由输入] 伪选项（常驻输入行已覆盖）
        const real = options.filter(o => o.id !== "custom");
        const badges = real.map((o, i) => ({ ...o, badge: alpha[i] ?? "?" }));
        // 叙事还在播 → 暂存，播完再显示
        if (this.revealTimer || this.narrationBuffer.length > 0) {
          this.pendingOptions = badges;
        } else {
          this.applyOptions(badges);
        }
      },
      onChapterTransition: (chapter: string, title?: string) => {
        this.setData({ chapterTitle: title || chapter, showChapterOverlay: true });
        setTimeout(() => {
          this.setData({ showChapterOverlay: false });
        }, 3200);
        // 章节头实时插入对话流（TOC 锚点），并同步 chapters 的 current/reached
        this.appendChapterHead(chapter, title);
        wx.setStorageSync("continueInstanceId", this.data.instanceId);
        wx.setStorageSync("continueSaveId", this.data.saveId);
      },
      onEnding: (endingId: string, name: string, isGood: boolean) => {
        wx.showModal({
          title: `结局 · ${name}`,
          content: isGood ? "恭喜！你达成了一项结局。" : "你达成了一项结局。",
          showCancel: false,
          confirmText: "返回首页",
          success: () => {
            wx.switchTab({ url: "/pages/home/home" });
          },
        });
      },
      onEvent: (eventId: string, name: string, narrative: string, choices: SSEMessage["choices"]) => {
        if (choices && choices.length > 0) {
          this.setData({ event: { name, narrative, choices: choices as any } });
        } else {
          wx.showToast({ title: name, icon: "none" });
        }
      },
      onDone: () => {
        // 保险：服务端异常路径可能没发 narrative_end
        this.finishNarration();
        wx.setStorageSync("continueInstanceId", this.data.instanceId);
        wx.setStorageSync("continueSaveId", this.data.saveId);
      },
      onError: (error: string) => {
        this.setData({ error });
        this.stopReveal();
        this.narrationBuffer = "";
        this.pendingFinish = false;
        this.pendingOptions = null;
        this.setData({ narrationDone: true, isNarrating: false, revealing: false });
      },
    };
  },
});
