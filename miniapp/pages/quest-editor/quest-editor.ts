import { api } from "../../services/api.js";
import { patchWorldConfig } from "../../services/world-config.js";
import { enablePageGuard, disablePageGuard, confirmDiscard } from "../../services/unsaved-guard.js";
import { loadConditionSources } from "../../utils/condition-tree.js";
import { resolveRefs } from "../../utils/entity-refs.js";

const QUEST_TYPES = ["main", "side", "hidden"];
const QUEST_LABELS = ["主线", "支线", "隐藏"];

function emptyStage() {
  return { order: 0, name: "", description: "", completionCondition: {}, onComplete: "" };
}

Page({
  data: {
    worldId: "",
    quests: [] as any[],
    filteredQuests: [] as any[],
    keyword: "",
    editing: null as any,
    showForm: false,
    saving: false,
    questTypes: QUEST_TYPES,
    questLabels: QUEST_LABELS,
    typeIndex: 0,
    startCondition: null as any,
    conditionSources: null as any,
    // rewards 行列表
    rewardsAttributes: [] as any[],
    rewardsFlags: [] as any[],
    rewardsReputation: [] as any[],
    rewardsItems: [] as string[],
    itemOptions: [] as any[],
    // stage editing
    editingStage: null as any,
    stageIndex: -1,
    stageCondition: null as any,
    dirty: false,
  },

  onLoad(query: Record<string, string>) {
    this.setData({ worldId: query.worldId || "" });
    enablePageGuard("当前任务有未保存的修改，返回将丢失！");
    this.loadQuests();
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

  async loadQuests() {
    try {
      const [quests, conditionSources] = await Promise.all([
        api<any[]>(`/api/v1/worlds/${this.data.worldId}/quests`),
        loadConditionSources(this.data.worldId),
      ]);
      // 旧数据归一化：rewards.items 中手打的名字 → ID
      const normalized = quests.map((q: any) => ({
        ...q,
        rewards: q.rewards ? { ...q.rewards, items: resolveRefs(q.rewards.items, conditionSources.items) } : q.rewards,
      }));
      this.setData({ quests: normalized, conditionSources, itemOptions: conditionSources.items });
      this.applyFilter();
    } catch (err: any) {
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  applyFilter() {
    const kw = this.data.keyword.trim().toLowerCase();
    const filteredQuests = kw
      ? this.data.quests
          .map((q, i) => ({ ...q, __srcIndex: i }))
          .filter((q) =>
            (q.name || "").toLowerCase().includes(kw) ||
            (q.description || "").toLowerCase().includes(kw)
          )
      : this.data.quests.map((q, i) => ({ ...q, __srcIndex: i }));
    this.setData({ filteredQuests });
  },

  onKeywordInput(e: WechatMiniprogram.Input) {
    this.setData({ keyword: e.detail.value });
    this.applyFilter();
  },

  onDuplicate(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    const src = this.data.quests[i];
    const copy = { ...JSON.parse(JSON.stringify(src)), id: `quest_${Date.now()}`, name: `${src.name || "未命名"}（副本）` };
    this.openForm(copy);
  },

  onAdd() {
    this.openForm({
      id: "quest_" + Date.now(),
      name: "",
      description: "",
      type: "side",
      stages: [emptyStage()],
      startCondition: {},
      rewards: { attributes: {}, items: [], flags: {}, reputation: {} },
    });
  },

  onEdit(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    this.openForm(JSON.parse(JSON.stringify(this.data.quests[i])));
  },

  openForm(quest: any) {
    const rewards = quest.rewards || { attributes: {}, items: [], flags: {}, reputation: {} };
    this.setData({
      editing: quest,
      typeIndex: Math.max(0, QUEST_TYPES.indexOf(quest.type || "side")),
      startCondition: quest.startCondition ? JSON.parse(JSON.stringify(quest.startCondition)) : null,
      rewardsAttributes: Object.entries(rewards.attributes || {}).map(([k, v]) => ({ uid: `ra_${Math.random().toString(36).slice(2)}`, attr: k, value: String(v) })),
      rewardsFlags: Object.entries(rewards.flags || {}).map(([k, v]) => ({ uid: `rf_${Math.random().toString(36).slice(2)}`, flag: k, value: v === true ? "true" : String(v) })),
      rewardsReputation: Object.entries(rewards.reputation || {}).map(([k, v]) => ({ uid: `rr_${Math.random().toString(36).slice(2)}`, npc: k, value: String(v) })),
      rewardsItems: (rewards.items || []).slice(),
      showForm: true,
      dirty: false,
    });
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const { field } = e.currentTarget.dataset;
    this.setData({ [field]: e.detail.value } as any);
    this.markDirty();
  },

  onTypeChange(e: WechatMiniprogram.PickerChange) {
    const typeIndex = Number(e.detail.value);
    this.setData({ editing: { ...this.data.editing, type: QUEST_TYPES[typeIndex] }, typeIndex });
    this.markDirty();
  },

  // ---- stages ----
  onAddStage() {
    const stages = [...this.data.editing.stages, emptyStage()];
    this.setData({ editing: { ...this.data.editing, stages } });
    this.markDirty();
  },

  onEditStage(e: WechatMiniprogram.TouchEvent) {
    const { index } = e.currentTarget.dataset;
    this.setData({
      editingStage: { ...this.data.editing.stages[index] },
      stageIndex: index,
      stageCondition: this.data.editing.stages[index].completionCondition
        ? JSON.parse(JSON.stringify(this.data.editing.stages[index].completionCondition))
        : null,
    });
  },

  onStageFieldInput(e: WechatMiniprogram.Input) {
    const { field } = e.currentTarget.dataset;
    this.setData({ editingStage: { ...this.data.editingStage, [field]: e.detail.value } });
    this.markDirty();
  },

  onStageConditionChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ stageCondition: e.detail.value });
    this.markDirty();
  },

  onSaveStage() {
    const stages = this.data.editing.stages.slice();
    stages[this.data.stageIndex] = { ...this.data.editingStage, completionCondition: this.data.stageCondition || {} };
    this.setData({ editing: { ...this.data.editing, stages }, editingStage: null, stageIndex: -1 });
    this.markDirty();
  },

  onDeleteStage(e: WechatMiniprogram.TouchEvent) {
    const { index } = e.currentTarget.dataset;
    const stages = this.data.editing.stages.slice();
    stages.splice(index, 1);
    this.setData({ editing: { ...this.data.editing, stages } });
    this.markDirty();
  },

  onCancelStage() {
    this.setData({ editingStage: null, stageIndex: -1 });
  },

  // ---- rewards 行列表 ----

  onRewardsAttrInput(e: WechatMiniprogram.Input) {
    const { uid, field } = e.currentTarget.dataset;
    const rewardsAttributes = this.data.rewardsAttributes.map((r) =>
      r.uid === uid ? { ...r, [field]: e.detail.value } : r
    );
    this.setData({ rewardsAttributes });
    this.markDirty();
  },

  onRewardsFlagInput(e: WechatMiniprogram.Input) {
    const { uid, field } = e.currentTarget.dataset;
    const rewardsFlags = this.data.rewardsFlags.map((r) =>
      r.uid === uid ? { ...r, [field]: e.detail.value } : r
    );
    this.setData({ rewardsFlags });
    this.markDirty();
  },

  onRewardsFlagVal(e: WechatMiniprogram.PickerChange) {
    const { uid } = e.currentTarget.dataset;
    const rewardsFlags = this.data.rewardsFlags.map((r) =>
      r.uid === uid ? { ...r, value: Number(e.detail.value) === 0 ? "true" : "false" } : r
    );
    this.setData({ rewardsFlags });
    this.markDirty();
  },

  onRewardsRepInput(e: WechatMiniprogram.Input) {
    const { uid, field } = e.currentTarget.dataset;
    const rewardsReputation = this.data.rewardsReputation.map((r) =>
      r.uid === uid ? { ...r, [field]: e.detail.value } : r
    );
    this.setData({ rewardsReputation });
    this.markDirty();
  },

  onRewardsItemsChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ rewardsItems: e.detail.value });
    this.markDirty();
  },

  onAddRewardsAttr() {
    this.setData({ rewardsAttributes: [...this.data.rewardsAttributes, { uid: `ra_${Date.now()}`, attr: "", value: "0" }] });
    this.markDirty();
  },

  onAddRewardsFlag() {
    this.setData({ rewardsFlags: [...this.data.rewardsFlags, { uid: `rf_${Date.now()}`, flag: "", value: "true" }] });
    this.markDirty();
  },

  onAddRewardsRep() {
    this.setData({ rewardsReputation: [...this.data.rewardsReputation, { uid: `rr_${Date.now()}`, npc: "", value: "0" }] });
    this.markDirty();
  },

  onRemoveRewardsAttr(e: WechatMiniprogram.TouchEvent) {
    const { uid } = e.currentTarget.dataset;
    this.setData({ rewardsAttributes: this.data.rewardsAttributes.filter((r) => r.uid !== uid) });
    this.markDirty();
  },

  onRemoveRewardsFlag(e: WechatMiniprogram.TouchEvent) {
    const { uid } = e.currentTarget.dataset;
    this.setData({ rewardsFlags: this.data.rewardsFlags.filter((r) => r.uid !== uid) });
    this.markDirty();
  },

  onRemoveRewardsRep(e: WechatMiniprogram.TouchEvent) {
    const { uid } = e.currentTarget.dataset;
    this.setData({ rewardsReputation: this.data.rewardsReputation.filter((r) => r.uid !== uid) });
    this.markDirty();
  },

  onStartConditionChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ startCondition: e.detail.value });
    this.markDirty();
  },

  onCancel() {
    confirmDiscard(this.data.dirty, () => {
      this.setData({ showForm: false, editing: null, dirty: false });
    });
  },

  async onSave() {
    const quest = this.data.editing;
    if (!quest.name.trim()) {
      wx.showToast({ title: "请填写名称", icon: "none" });
      return;
    }

    const rewardsAttributes: Record<string, number> = {};
    this.data.rewardsAttributes.forEach((r) => {
      if (r.attr.trim()) rewardsAttributes[r.attr.trim()] = Number(r.value) || 0;
    });
    const rewardsFlags: Record<string, boolean> = {};
    this.data.rewardsFlags.forEach((r) => {
      if (r.flag.trim()) rewardsFlags[r.flag.trim()] = r.value === "true";
    });
    const rewardsReputation: Record<string, number> = {};
    this.data.rewardsReputation.forEach((r) => {
      if (r.npc.trim()) rewardsReputation[r.npc.trim()] = Number(r.value) || 0;
    });

    const stages = quest.stages.map((s: any, i: number) => ({ ...s, order: i }));
    const updated = {
      ...quest,
      name: quest.name.trim(),
      stages,
      startCondition: this.data.startCondition || {},
      rewards: {
        attributes: rewardsAttributes,
        items: this.data.rewardsItems,
        flags: rewardsFlags,
        reputation: rewardsReputation,
      },
    };

    this.setData({ saving: true });
    try {
      const quests = [...this.data.quests];
      const idx = quests.findIndex((q: any) => q.id === updated.id);
      if (idx >= 0) quests[idx] = updated;
      else quests.push(updated);

      await patchWorldConfig(this.data.worldId, { quests });
      this.setData({ quests, showForm: false, editing: null, saving: false, dirty: false });
      this.applyFilter();
      wx.showToast({ title: "任务已保存", icon: "success" });
    } catch (err: any) {
      this.setData({ saving: false });
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  onDelete(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex, name } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    wx.showModal({
      title: "删除任务",
      content: `确定删除「${name}」吗？`,
      confirmColor: "#b0342a",
      success: async (res) => {
        if (!res.confirm) return;
        try {
          const quests = this.data.quests.slice();
          quests.splice(i, 1);
          await patchWorldConfig(this.data.worldId, { quests });
          this.setData({ quests });
          this.applyFilter();
          wx.showToast({ title: "已删除", icon: "success" });
        } catch (err: any) {
          wx.showToast({ title: err.message, icon: "none" });
        }
      },
    });
  },
});
