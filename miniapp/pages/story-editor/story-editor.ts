import { api } from "../../services/api.js";
import { patchWorldConfig } from "../../services/world-config.js";
import { enablePageGuard, disablePageGuard, confirmDiscard } from "../../services/unsaved-guard.js";
import { loadConditionSources } from "../../utils/condition-tree.js";
import { resolveRefs } from "../../utils/entity-refs.js";

function emptyChapter() {
  return {
    id: "chap_" + Date.now(),
    order: 0,
    title: "",
    description: "",
    triggerCondition: {} as any,
    autoSave: false,
    keyNPCs: [] as string[],
    keyLocations: [] as string[],
    narrativeDirective: "",
  };
}

function emptyEnding() {
  return {
    id: "end_" + Date.now(),
    name: "",
    description: "",
    condition: {} as any,
    narrativeDirective: "",
    isGood: false,
  };
}

Page({
  data: {
    worldId: "",
    chapters: [] as any[],
    endings: [] as any[],
    filteredChapters: [] as any[],
    filteredEndings: [] as any[],
    keyword: "",
    editing: null as any,
    editingKind: "" as "chapter" | "ending",
    showForm: false,
    saving: false,
    condition: null as any,
    keyNPCs: [] as string[],
    keyLocations: [] as string[],
    conditionSources: null as any,
    npcOptions: [] as any[],
    locationOptions: [] as any[],
    dirty: false,
  },

  onLoad(query: Record<string, string>) {
    this.setData({ worldId: query.worldId || "" });
    enablePageGuard("剧情结构有未保存的修改，返回将丢失！");
    this.loadStory();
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

  async loadStory() {
    try {
      const [story, conditionSources] = await Promise.all([
        api<any>(`/api/v1/worlds/${this.data.worldId}/story`),
        loadConditionSources(this.data.worldId),
      ]);
      const chapters = story?.chapters || [];
      const endings = story?.endings || [];
      chapters.sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
      // 旧数据归一化：keyNPCs/keyLocations 中手打的名字 → ID
      const normalized = chapters.map((c: any) => ({
        ...c,
        keyNPCs: resolveRefs(c.keyNPCs, conditionSources.npcs),
        keyLocations: resolveRefs(c.keyLocations, conditionSources.locations),
      }));
      this.setData({
        chapters: normalized,
        endings,
        conditionSources,
        npcOptions: conditionSources.npcs,
        locationOptions: conditionSources.locations,
      });
      this.applyFilter();
    } catch (err: any) {
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  applyFilter() {
    const kw = this.data.keyword.trim().toLowerCase();
    const filteredChapters = kw
      ? this.data.chapters.filter((c) =>
          (c.title || "").toLowerCase().includes(kw) ||
          (c.description || "").toLowerCase().includes(kw)
        )
      : this.data.chapters;
    const filteredEndings = kw
      ? this.data.endings.filter((e) =>
          (e.name || "").toLowerCase().includes(kw) ||
          (e.description || "").toLowerCase().includes(kw)
        )
      : this.data.endings;
    this.setData({ filteredChapters, filteredEndings });
  },

  onKeywordInput(e: WechatMiniprogram.Input) {
    this.setData({ keyword: e.detail.value });
    this.applyFilter();
  },

  onDuplicateChapter(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    const src = this.data.chapters[i];
    const copy = { ...JSON.parse(JSON.stringify(src)), id: `chap_${Date.now()}`, title: `${src.title || "未命名"}（副本）` };
    this.openForm(copy, "chapter");
  },

  onDuplicateEnding(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    const src = this.data.endings[i];
    const copy = { ...JSON.parse(JSON.stringify(src)), id: `end_${Date.now()}`, name: `${src.name || "未命名"}（副本）` };
    this.openForm(copy, "ending");
  },

  onAddChapter() {
    this.openForm(emptyChapter(), "chapter");
  },

  onAddEnding() {
    this.openForm(emptyEnding(), "ending");
  },

  onEditChapter(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    this.openForm(JSON.parse(JSON.stringify(this.data.chapters[i])), "chapter");
  },

  onEditEnding(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    this.openForm(JSON.parse(JSON.stringify(this.data.endings[i])), "ending");
  },

  openForm(item: any, kind: "chapter" | "ending") {
    this.setData({
      editing: item,
      editingKind: kind,
      condition: item.triggerCondition || item.condition
        ? JSON.parse(JSON.stringify(item.triggerCondition || item.condition))
        : null,
      keyNPCs: (item.keyNPCs || []).slice(),
      keyLocations: (item.keyLocations || []).slice(),
      showForm: true,
      dirty: false,
    });
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const { field } = e.currentTarget.dataset;
    this.setData({ [field]: e.detail.value } as any);
    this.markDirty();
  },

  onConditionChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ condition: e.detail.value });
    this.markDirty();
  },

  onKeyNpcsChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ keyNPCs: e.detail.value });
    this.markDirty();
  },

  onKeyLocationsChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ keyLocations: e.detail.value });
    this.markDirty();
  },

  // ---- 章节排序（立即保存）----

  async onMoveChapter(e: WechatMiniprogram.TouchEvent) {
    const { srcIndex, dir } = e.currentTarget.dataset;
    const chapters = [...this.data.chapters];
    const i = Number(srcIndex);
    const j = i + Number(dir);
    if (j < 0 || j >= chapters.length) return;
    const tmp = chapters[i];
    chapters[i] = chapters[j];
    chapters[j] = tmp;
    chapters.forEach((c, idx) => { c.order = idx; });
    this.setData({ chapters });
    this.applyFilter();
    try {
      await patchWorldConfig(this.data.worldId, { storyGraph: { chapters, endings: this.data.endings } });
      wx.showToast({ title: "顺序已保存", icon: "success" });
    } catch (err: any) {
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  onAutoSaveChange(e: WechatMiniprogram.SwitchChange) {
    this.setData({ editing: { ...this.data.editing, autoSave: e.detail.value } });
    this.markDirty();
  },

  onIsGoodChange(e: WechatMiniprogram.SwitchChange) {
    this.setData({ editing: { ...this.data.editing, isGood: e.detail.value } });
    this.markDirty();
  },

  onCancel() {
    confirmDiscard(this.data.dirty, () => {
      this.setData({ showForm: false, editing: null, dirty: false });
    });
  },

  async onSave() {
    const item = this.data.editing;
    const kind = this.data.editingKind;

    const updated: any = { ...item };
    if (kind === "chapter") {
      if (!item.title.trim()) {
        wx.showToast({ title: "请填写章节标题", icon: "none" });
        return;
      }
      updated.title = item.title.trim();
      updated.triggerCondition = this.data.condition || {};
      updated.keyNPCs = this.data.keyNPCs;
      updated.keyLocations = this.data.keyLocations;
    } else {
      if (!item.name.trim()) {
        wx.showToast({ title: "请填写结局名称", icon: "none" });
        return;
      }
      updated.name = item.name.trim();
      updated.condition = this.data.condition || {};
    }

    this.setData({ saving: true });
    try {
      const chapters = [...this.data.chapters];
      const endings = [...this.data.endings];
      if (kind === "chapter") {
        const idx = chapters.findIndex((c: any) => c.id === updated.id);
        if (idx >= 0) chapters[idx] = updated;
        else chapters.push(updated);
        chapters.sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
      } else {
        const idx = endings.findIndex((e: any) => e.id === updated.id);
        if (idx >= 0) endings[idx] = updated;
        else endings.push(updated);
      }

      await patchWorldConfig(this.data.worldId, { storyGraph: { chapters, endings } });
      this.setData({ chapters, endings, showForm: false, editing: null, saving: false, dirty: false });
      this.applyFilter();
      wx.showToast({ title: kind === "chapter" ? "章节已保存" : "结局已保存", icon: "success" });
    } catch (err: any) {
      this.setData({ saving: false });
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  onDeleteChapter(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex, name } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    this.confirmDelete("删除章节", name, i, "chapters", "config.storyGraph");
  },

  onDeleteEnding(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex, name } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    this.confirmDelete("删除结局", name, i, "endings", "config.storyGraph");
  },

  confirmDelete(title: string, name: string, index: number, key: "chapters" | "endings", configPath: string) {
    wx.showModal({
      title,
      content: `确定删除「${name}」吗？`,
      confirmColor: "#b0342a",
      success: async (res) => {
        if (!res.confirm) return;
        try {
          const list = this.data[key].slice();
          list.splice(index, 1);
          const chapters = key === "chapters" ? list : this.data.chapters;
          const endings = key === "endings" ? list : this.data.endings;
          await patchWorldConfig(this.data.worldId, { storyGraph: { chapters, endings } });
          this.setData({ [key]: list } as any);
          this.applyFilter();
          wx.showToast({ title: "已删除", icon: "success" });
        } catch (err: any) {
          wx.showToast({ title: err.message, icon: "none" });
        }
      },
    });
  },
});
