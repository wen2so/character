import { api } from "../../services/api.js";
import { patchWorldConfig, toArray, joinArray } from "../../services/world-config.js";
import { enablePageGuard, disablePageGuard, confirmDiscard } from "../../services/unsaved-guard.js";
import { loadConditionSources } from "../../utils/condition-tree.js";
import { resolveRefs } from "../../utils/entity-refs.js";

const GENDERS = ["male", "female", "other"];
const GENDER_LABELS = ["男", "女", "其他"];

function emptyNpc() {
  return {
    id: "",
    name: "",
    aliases: [],
    gender: "other",
    age: "",
    appearance: "",
    persona: {
      personality: "",
      values: [],
      fears: [],
      goals: [],
      secrets: [],
      quirks: [],
    },
    behavior: {
      speakingStyle: "",
      tabooTopics: [],
      decisionRules: [],
      emotionalTriggers: {},
    },
    memory: { enabled: true, capacity: 20 },
    initialRelationships: [],
    startingLocation: "",
    portrait: "",
  };
}

Page({
  data: {
    worldId: "",
    npcs: [] as any[],
    filteredNpcs: [] as any[],
    keyword: "",
    editingNpc: null as any,
    showForm: false,
    saving: false,
    genders: GENDERS,
    genderLabels: GENDER_LABELS,
    // derived text fields
    goalsText: "",
    secretsText: "",
    valuesText: "",
    fearsText: "",
    quirksText: "",
    tabooTopicsText: "",
    decisionRulesText: "",
    aliasesText: "",
    emotionalTriggers: [] as any[],
    relationships: [] as any[],
    npcOptions: [] as any[],
    targetOptions: [] as any[],
    targetNames: [] as string[],
    locationOptions: [] as any[],
    startingLocation: [] as string[],
    dirty: false,
  },

  onLoad(query: Record<string, string>) {
    this.setData({ worldId: query.worldId || "" });
    enablePageGuard("当前 NPC 有未保存的修改，返回将丢失！");
    this.loadNpcs();
  },

  onUnload() {
    disablePageGuard();
  },

  markDirty() {
    this.setData({ dirty: true });
  },

  clearDirty() {
    this.setData({ dirty: false });
  },

  async loadNpcs() {
    try {
      const [npcs, conditionSources] = await Promise.all([
        api<any[]>(`/api/v1/worlds/${this.data.worldId}/npcs`),
        loadConditionSources(this.data.worldId),
      ]);
      const npcOptions = npcs.map((n) => ({ id: n.id, name: n.name || n.id }));
      // 引擎硬约束：targetId === "player" 表示与玩家本人的关系
      const targetOptions = [{ id: "player", name: "（玩家本人）" }, ...npcOptions];
      // 旧数据归一化：startingLocation 手打的名字 → ID
      const normalized = npcs.map((n) => ({
        ...n,
        startingLocation: resolveRefs(n.startingLocation ? [n.startingLocation] : [], conditionSources.locations)[0] || "",
      }));
      this.setData({ npcs: normalized, npcOptions, targetOptions, targetNames: targetOptions.map((t) => t.name), locationOptions: conditionSources.locations });
      this.applyFilter();
    } catch (err: any) {
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  applyFilter() {
    const kw = this.data.keyword.trim().toLowerCase();
    const filteredNpcs = kw
      ? this.data.npcs
          .map((n, i) => ({ ...n, __srcIndex: i }))
          .filter((n) =>
            (n.name || "").toLowerCase().includes(kw) ||
            (n.persona?.personality || "").toLowerCase().includes(kw)
          )
      : this.data.npcs.map((n, i) => ({ ...n, __srcIndex: i }));
    this.setData({ filteredNpcs });
  },

  onKeywordInput(e: WechatMiniprogram.Input) {
    this.setData({ keyword: e.detail.value });
    this.applyFilter();
  },

  onEditNpc(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    this.openForm({ ...emptyNpc(), ...JSON.parse(JSON.stringify(this.data.npcs[i])) });
  },

  onDuplicateNpc(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    const src = this.data.npcs[i];
    const copy = { ...JSON.parse(JSON.stringify(src)), id: `npc_${Date.now()}`, name: `${src.name || "未命名"}（副本）` };
    this.openForm(copy);
  },

  onAddNpc() {
    const npc = emptyNpc();
    npc.id = `npc_${Date.now()}`;
    this.openForm(npc);
  },

  openForm(npc: any) {
    this.setData({
      editingNpc: npc,
      goalsText: joinArray(npc.persona?.goals),
      secretsText: joinArray(npc.persona?.secrets),
      valuesText: joinArray(npc.persona?.values),
      fearsText: joinArray(npc.persona?.fears),
      quirksText: joinArray(npc.persona?.quirks),
      tabooTopicsText: joinArray(npc.behavior?.tabooTopics),
      decisionRulesText: joinArray(npc.behavior?.decisionRules),
      aliasesText: joinArray(npc.aliases),
      emotionalTriggers: Object.entries(npc.behavior?.emotionalTriggers || {}).map(([k, v]) => ({ uid: `et_${Math.random().toString(36).slice(2)}`, key: k, value: String(v) })),
      relationships: (npc.initialRelationships || []).map((r: any) => {
        const idx = Math.max(0, this.data.targetOptions.findIndex((t: any) => t.id === r.targetId));
        return {
          uid: `rel_${Math.random().toString(36).slice(2)}`,
          targetId: r.targetId || "",
          relIndex: idx,
          affection: String(r.affection ?? 0),
          trust: String(r.trust ?? 0),
          hostility: String(r.hostility ?? 0),
          description: r.description || "",
        };
      }),
      startingLocation: npc.startingLocation ? [npc.startingLocation] : [],
      showForm: true,
      dirty: false,
    });
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const { field } = e.currentTarget.dataset;
    this.setData({ [field]: e.detail.value } as any);
    this.markDirty();
  },

  onGenderChange(e: WechatMiniprogram.PickerChange) {
    const gender = GENDERS[Number(e.detail.value)];
    this.setData({ editingNpc: { ...this.data.editingNpc, gender } });
    this.markDirty();
  },

  onMemoryToggle(e: WechatMiniprogram.SwitchChange) {
    this.setData({ editingNpc: { ...this.data.editingNpc, memory: { ...this.data.editingNpc.memory, enabled: e.detail.value } } });
    this.markDirty();
  },

  onCapacityInput(e: WechatMiniprogram.Input) {
    const capacity = parseInt(e.detail.value, 10) || 20;
    this.setData({ editingNpc: { ...this.data.editingNpc, memory: { ...this.data.editingNpc.memory, capacity } } });
    this.markDirty();
  },

  onStartingLocationChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ startingLocation: e.detail.value });
    this.markDirty();
  },

  // ---- emotionalTriggers 行列表 ----

  onTriggerInput(e: WechatMiniprogram.Input) {
    const { uid, field } = e.currentTarget.dataset;
    const emotionalTriggers = this.data.emotionalTriggers.map((r) =>
      r.uid === uid ? { ...r, [field]: e.detail.value } : r
    );
    this.setData({ emotionalTriggers });
    this.markDirty();
  },

  onAddTrigger() {
    this.setData({ emotionalTriggers: [...this.data.emotionalTriggers, { uid: `et_${Date.now()}`, key: "", value: "" }] });
    this.markDirty();
  },

  onRemoveTrigger(e: WechatMiniprogram.TouchEvent) {
    const { uid } = e.currentTarget.dataset;
    this.setData({ emotionalTriggers: this.data.emotionalTriggers.filter((r) => r.uid !== uid) });
    this.markDirty();
  },

  // ---- initialRelationships 行列表 ----

  onRelInput(e: WechatMiniprogram.Input) {
    const { uid, field } = e.currentTarget.dataset;
    const relationships = this.data.relationships.map((r) =>
      r.uid === uid ? { ...r, [field]: e.detail.value } : r
    );
    this.setData({ relationships });
    this.markDirty();
  },

  onRelTargetPick(e: WechatMiniprogram.PickerChange) {
    const { uid } = e.currentTarget.dataset;
    const idx = Number(e.detail.value);
    const targetId = this.data.targetOptions[idx].id;
    const relationships = this.data.relationships.map((r) =>
      r.uid === uid ? { ...r, targetId, relIndex: idx } : r
    );
    this.setData({ relationships });
    this.markDirty();
  },

  onAddRel() {
    this.setData({ relationships: [...this.data.relationships, { uid: `rel_${Date.now()}`, targetId: "", relIndex: 0, affection: "0", trust: "0", hostility: "0", description: "" }] });
    this.markDirty();
  },

  onRemoveRel(e: WechatMiniprogram.TouchEvent) {
    const { uid } = e.currentTarget.dataset;
    this.setData({ relationships: this.data.relationships.filter((r) => r.uid !== uid) });
    this.markDirty();
  },

  onCancel() {
    confirmDiscard(this.data.dirty, () => {
      this.setData({ showForm: false, editingNpc: null, dirty: false });
    });
  },

  async onSaveNpc() {
    const npc = this.data.editingNpc;
    if (!npc.name.trim()) {
      wx.showToast({ title: "请填写名称", icon: "none" });
      return;
    }

    const emotionalTriggers: Record<string, string> = {};
    this.data.emotionalTriggers.forEach((r) => {
      if (r.key.trim()) emotionalTriggers[r.key.trim()] = r.value;
    });
    const initialRelationships = this.data.relationships
      .filter((r) => r.targetId)
      .map((r) => ({
        targetId: r.targetId,
        affection: Number(r.affection) || 0,
        trust: Number(r.trust) || 0,
        hostility: Number(r.hostility) || 0,
        description: r.description,
      }));

    const updated = {
      ...npc,
      name: npc.name.trim(),
      startingLocation: this.data.startingLocation[0] || "",
      aliases: toArray(this.data.aliasesText),
      persona: {
        ...npc.persona,
        personality: this.data.editingNpc.persona.personality,
        goals: toArray(this.data.goalsText),
        secrets: toArray(this.data.secretsText),
        values: toArray(this.data.valuesText),
        fears: toArray(this.data.fearsText),
        quirks: toArray(this.data.quirksText),
      },
      behavior: {
        ...npc.behavior,
        speakingStyle: this.data.editingNpc.behavior.speakingStyle,
        tabooTopics: toArray(this.data.tabooTopicsText),
        decisionRules: toArray(this.data.decisionRulesText),
        emotionalTriggers,
      },
      initialRelationships,
    };

    this.setData({ saving: true });
    try {
      const npcs = [...this.data.npcs];
      const idx = npcs.findIndex((n: any) => n.id === updated.id);
      if (idx >= 0) npcs[idx] = updated;
      else npcs.push(updated);

      await patchWorldConfig(this.data.worldId, { characters: npcs });
      this.setData({ npcs, showForm: false, editingNpc: null, saving: false, dirty: false });
      this.applyFilter();
      wx.showToast({ title: "NPC 已保存", icon: "success" });
    } catch (err: any) {
      this.setData({ saving: false });
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  onDeleteNpc(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex, name } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    wx.showModal({
      title: "删除 NPC",
      content: `确定删除「${name}」吗？`,
      confirmColor: "#b0342a",
      success: async (res) => {
        if (!res.confirm) return;
        try {
          const npcs = this.data.npcs.slice();
          npcs.splice(i, 1);
          await patchWorldConfig(this.data.worldId, { characters: npcs });
          this.setData({ npcs });
          this.applyFilter();
          wx.showToast({ title: "已删除", icon: "success" });
        } catch (err: any) {
          wx.showToast({ title: err.message, icon: "none" });
        }
      },
    });
  },
});
