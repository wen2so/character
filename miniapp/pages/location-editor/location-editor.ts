import { api } from "../../services/api.js";
import { patchWorldConfig, toArray, joinArray } from "../../services/world-config.js";
import { enablePageGuard, disablePageGuard, confirmDiscard } from "../../services/unsaved-guard.js";
import { loadConditionSources } from "../../utils/condition-tree.js";
import { resolveRefs } from "../../utils/entity-refs.js";

Page({
  data: {
    worldId: "",
    locations: [] as any[],
    filteredLocations: [] as any[],
    keyword: "",
    editing: null as any,
    showForm: false,
    saving: false,
    // derived text fields
    connected: [] as string[],
    npcsPresent: [] as string[],
    actionsText: "",
    events: [] as string[],
    revealCondition: null as any,
    conditionSources: null as any,
    npcOptions: [] as any[],
    locationOptions: [] as any[],
    eventOptions: [] as any[],
    dirty: false,
  },

  onLoad(query: Record<string, string>) {
    this.setData({ worldId: query.worldId || "" });
    enablePageGuard("当前地点有未保存的修改，返回将丢失！");
    this.loadLocations();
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

  async loadLocations() {
    try {
      const [locations, conditionSources, events] = await Promise.all([
        api<any[]>(`/api/v1/worlds/${this.data.worldId}/locations`),
        loadConditionSources(this.data.worldId),
        api<any[]>(`/api/v1/worlds/${this.data.worldId}/events`),
      ]);
      const eventOptions = events.map((ev) => ({ id: ev.id, name: ev.name || ev.id }));
      // 加载期归一化：旧数据中手打的名字匹配到实体后转成 ID（下次保存落库）
      const normalized = locations.map((loc) => ({
        ...loc,
        connectedLocations: resolveRefs(loc.connectedLocations, conditionSources.locations),
        npcsPresent: resolveRefs(loc.npcsPresent, conditionSources.npcs),
        events: resolveRefs(loc.events, eventOptions),
      }));
      this.setData({
        locations: normalized,
        conditionSources,
        npcOptions: conditionSources.npcs,
        locationOptions: conditionSources.locations,
        eventOptions,
      });
      this.applyFilter();
    } catch (err: any) {
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  applyFilter() {
    const kw = this.data.keyword.trim().toLowerCase();
    const filteredLocations = kw
      ? this.data.locations
          .map((l, i) => ({ ...l, __srcIndex: i }))
          .filter((l) =>
            (l.name || "").toLowerCase().includes(kw) ||
            (l.description || "").toLowerCase().includes(kw) ||
            (l.atmosphere || "").toLowerCase().includes(kw)
          )
      : this.data.locations.map((l, i) => ({ ...l, __srcIndex: i }));
    this.setData({ filteredLocations });
  },

  onKeywordInput(e: WechatMiniprogram.Input) {
    this.setData({ keyword: e.detail.value });
    this.applyFilter();
  },

  onEdit(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    this.openForm(JSON.parse(JSON.stringify(this.data.locations[i])));
  },

  onDuplicate(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    const src = this.data.locations[i];
    const copy = { ...JSON.parse(JSON.stringify(src)), id: `loc_${Date.now()}`, name: `${src.name || "未命名"}（副本）` };
    this.openForm(copy);
  },

  onAdd() {
    this.openForm({
      id: "loc_" + Date.now(),
      name: "",
      description: "",
      atmosphere: "",
      npcsPresent: [],
      connectedLocations: [],
      availableActions: [],
      events: [],
      hidden: false,
    });
  },

  openForm(loc: any) {
    this.setData({
      editing: loc,
      connected: (loc.connectedLocations || []).slice(),
      npcsPresent: (loc.npcsPresent || []).slice(),
      actionsText: joinArray(loc.availableActions),
      events: (loc.events || []).slice(),
      revealCondition: loc.revealCondition ? JSON.parse(JSON.stringify(loc.revealCondition)) : null,
      showForm: true,
      dirty: false,
    });
  },

  onConnectedChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ connected: e.detail.value });
    this.markDirty();
  },

  onNpcsChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ npcsPresent: e.detail.value });
    this.markDirty();
  },

  onEventsChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ events: e.detail.value });
    this.markDirty();
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const { field } = e.currentTarget.dataset;
    this.setData({ [field]: e.detail.value } as any);
    this.markDirty();
  },

  onHiddenToggle(e: WechatMiniprogram.SwitchChange) {
    this.setData({ editing: { ...this.data.editing, hidden: e.detail.value } });
    this.markDirty();
  },

  onConditionChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ revealCondition: e.detail.value });
    this.markDirty();
  },

  onCancel() {
    confirmDiscard(this.data.dirty, () => {
      this.setData({ showForm: false, editing: null, dirty: false });
    });
  },

  async onSave() {
    const loc = this.data.editing;
    if (!loc.name.trim()) {
      wx.showToast({ title: "请填写名称", icon: "none" });
      return;
    }

    const updated = {
      ...loc,
      name: loc.name.trim(),
      connectedLocations: this.data.connected,
      npcsPresent: this.data.npcsPresent,
      availableActions: toArray(this.data.actionsText),
      events: this.data.events,
    };
    if (this.data.revealCondition) updated.revealCondition = this.data.revealCondition;
    else delete updated.revealCondition;

    this.setData({ saving: true });
    try {
      const locs = [...this.data.locations];
      const idx = locs.findIndex((l: any) => l.id === updated.id);
      if (idx >= 0) locs[idx] = updated;
      else locs.push(updated);

      await patchWorldConfig(this.data.worldId, { locations: locs });
      this.setData({ locations: locs, showForm: false, editing: null, saving: false, dirty: false });
      this.applyFilter();
      wx.showToast({ title: "地点已保存", icon: "success" });
    } catch (err: any) {
      this.setData({ saving: false });
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  onDelete(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex, name } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    wx.showModal({
      title: "删除地点",
      content: `确定删除「${name}」吗？`,
      confirmColor: "#b0342a",
      success: async (res) => {
        if (!res.confirm) return;
        try {
          const locs = this.data.locations.slice();
          locs.splice(i, 1);
          await patchWorldConfig(this.data.worldId, { locations: locs });
          this.setData({ locations: locs });
          this.applyFilter();
          wx.showToast({ title: "已删除", icon: "success" });
        } catch (err: any) {
          wx.showToast({ title: err.message, icon: "none" });
        }
      },
    });
  },
});
