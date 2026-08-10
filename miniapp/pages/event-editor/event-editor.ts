import { api } from "../../services/api.js";
import { patchWorldConfig } from "../../services/world-config.js";
import { enablePageGuard, disablePageGuard, confirmDiscard } from "../../services/unsaved-guard.js";
import { loadConditionSources } from "../../utils/condition-tree.js";
import { resolveRefs } from "../../utils/entity-refs.js";

const EVENT_TYPES = ["random", "triggered", "scheduled"];
const EVENT_LABELS = ["随机", "条件触发", "定时"];

function emptyEvent() {
  return {
    id: "evt_" + Date.now(),
    name: "",
    type: "random",
    triggerCondition: {} as any,
    locations: [] as string[],
    narrative: "",
    choices: [] as any[],
    repeatable: false,
    cooldownTurns: 0,
  };
}

Page({
  data: {
    worldId: "",
    events: [] as any[],
    filteredEvents: [] as any[],
    keyword: "",
    editing: null as any,
    showForm: false,
    saving: false,
    eventTypes: EVENT_TYPES,
    eventLabels: EVENT_LABELS,
    typeIndex: 0,
    locations: [] as string[],
    triggerCondition: null as any,
    choices: [] as any[],
    conditionSources: null as any,
    locationOptions: [] as any[],
    dirty: false,
  },

  onLoad(query: Record<string, string>) {
    this.setData({ worldId: query.worldId || "" });
    enablePageGuard("当前事件有未保存的修改，返回将丢失！");
    this.loadEvents();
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

  async loadEvents() {
    try {
      const [events, conditionSources] = await Promise.all([
        api<any[]>(`/api/v1/worlds/${this.data.worldId}/events`),
        loadConditionSources(this.data.worldId),
      ]);
      // 旧数据归一化：locations 中手打的名字 → ID
      const normalized = events.map((ev) => ({
        ...ev,
        locations: resolveRefs(ev.locations, conditionSources.locations),
      }));
      this.setData({ events: normalized, conditionSources, locationOptions: conditionSources.locations });
      this.applyFilter();
    } catch (err: any) {
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  applyFilter() {
    const kw = this.data.keyword.trim().toLowerCase();
    const filteredEvents = kw
      ? this.data.events
          .map((ev, idx) => ({ ...ev, __srcIndex: idx }))
          .filter((ev) =>
            (ev.name || "").toLowerCase().includes(kw) ||
            (ev.narrative || "").toLowerCase().includes(kw)
          )
      : this.data.events.map((ev, idx) => ({ ...ev, __srcIndex: idx }));
    this.setData({ filteredEvents });
  },

  onKeywordInput(e: WechatMiniprogram.Input) {
    this.setData({ keyword: e.detail.value });
    this.applyFilter();
  },

  onDuplicate(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    const src = this.data.events[i];
    const copy = { ...JSON.parse(JSON.stringify(src)), id: `evt_${Date.now()}`, name: `${src.name || "未命名"}（副本）` };
    this.openForm(copy);
  },

  onAdd() {
    this.openForm(emptyEvent());
  },

  onEdit(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    this.openForm(JSON.parse(JSON.stringify(this.data.events[i])));
  },

  openForm(event: any) {
    this.setData({
      editing: event,
      typeIndex: Math.max(0, EVENT_TYPES.indexOf(event.type || "random")),
      locations: (event.locations || []).slice(),
      triggerCondition: event.triggerCondition ? JSON.parse(JSON.stringify(event.triggerCondition)) : null,
      choices: this.toChoiceRows(event.choices || []),
      showForm: true,
      dirty: false,
    });
  },

  // ---- choices 行列表 ----

  toChoiceRows(choices: any[]): any[] {
    return (choices || []).map((c: any) => ({
      uid: `ch_${Math.random().toString(36).slice(2)}`,
      id: c.id || "",
      text: c.text || "",
      condition: c.condition ? JSON.parse(JSON.stringify(c.condition)) : null,
      outcomes: (c.outcomes || []).map((o: any) => ({
        uid: `oc_${Math.random().toString(36).slice(2)}`,
        narrative: o.narrative || "",
        stateChanges: Object.entries(o.stateChanges || {}).map(([k, v]) => ({ uid: `sc_${Math.random().toString(36).slice(2)}`, attr: k, value: String(v) })),
        flagChanges: Object.entries(o.flagChanges || {}).map(([k, v]) => ({ uid: `fc_${Math.random().toString(36).slice(2)}`, flag: k, value: v === true ? "true" : String(v) })),
      })),
    }));
  },

  onChoiceInput(e: WechatMiniprogram.Input) {
    const { uid, field } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) => (c.uid === uid ? { ...c, [field]: e.detail.value } : c));
    this.setData({ choices });
    this.markDirty();
  },

  onChoiceConditionChange(e: WechatMiniprogram.CustomEvent) {
    const { uid } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) => (c.uid === uid ? { ...c, condition: e.detail.value } : c));
    this.setData({ choices });
    this.markDirty();
  },

  onAddChoice() {
    this.setData({ choices: [...this.data.choices, { uid: `ch_${Date.now()}`, id: `c_${Date.now()}`, text: "", condition: null, outcomes: [] }] });
    this.markDirty();
  },

  onRemoveChoice(e: WechatMiniprogram.TouchEvent) {
    const { uid } = e.currentTarget.dataset;
    this.setData({ choices: this.data.choices.filter((c) => c.uid !== uid) });
    this.markDirty();
  },

  onOutcomeInput(e: WechatMiniprogram.Input) {
    const { uid, cuid, field } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) =>
      c.uid === cuid
        ? { ...c, outcomes: c.outcomes.map((o: any) => (o.uid === uid ? { ...o, [field]: e.detail.value } : o)) }
        : c
    );
    this.setData({ choices });
    this.markDirty();
  },

  onAddOutcome(e: WechatMiniprogram.TouchEvent) {
    const { cuid } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) =>
      c.uid === cuid
        ? { ...c, outcomes: [...c.outcomes, { uid: `oc_${Date.now()}`, narrative: "", stateChanges: [], flagChanges: [] }] }
        : c
    );
    this.setData({ choices });
    this.markDirty();
  },

  onRemoveOutcome(e: WechatMiniprogram.TouchEvent) {
    const { uid, cuid } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) =>
      c.uid === cuid ? { ...c, outcomes: c.outcomes.filter((o: any) => o.uid !== uid) } : c
    );
    this.setData({ choices });
    this.markDirty();
  },

  onStateChangeInput(e: WechatMiniprogram.Input) {
    const { uid, ocuid, cuid, field } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) =>
      c.uid === cuid
        ? { ...c, outcomes: c.outcomes.map((o: any) =>
            o.uid === ocuid
              ? { ...o, stateChanges: o.stateChanges.map((s: any) => (s.uid === uid ? { ...s, [field]: e.detail.value } : s)) }
              : o
          ) }
        : c
    );
    this.setData({ choices });
    this.markDirty();
  },

  onFlagChangeInput(e: WechatMiniprogram.Input) {
    const { uid, ocuid, cuid, field } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) =>
      c.uid === cuid
        ? { ...c, outcomes: c.outcomes.map((o: any) =>
            o.uid === ocuid
              ? { ...o, flagChanges: o.flagChanges.map((f: any) => (f.uid === uid ? { ...f, [field]: e.detail.value } : f)) }
              : o
          ) }
        : c
    );
    this.setData({ choices });
    this.markDirty();
  },

  onFlagChangeVal(e: WechatMiniprogram.PickerChange) {
    const { uid, ocuid, cuid } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) =>
      c.uid === cuid
        ? { ...c, outcomes: c.outcomes.map((o: any) =>
            o.uid === ocuid
              ? { ...o, flagChanges: o.flagChanges.map((f: any) =>
                  f.uid === uid ? { ...f, value: Number(e.detail.value) === 0 ? "true" : "false" } : f
                ) }
              : o
          ) }
        : c
    );
    this.setData({ choices });
    this.markDirty();
  },

  onAddStateChange(e: WechatMiniprogram.TouchEvent) {
    const { ocuid, cuid } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) =>
      c.uid === cuid
        ? { ...c, outcomes: c.outcomes.map((o: any) =>
            o.uid === ocuid ? { ...o, stateChanges: [...o.stateChanges, { uid: `sc_${Date.now()}`, attr: "", value: "0" }] } : o
          ) }
        : c
    );
    this.setData({ choices });
    this.markDirty();
  },

  onAddFlagChange(e: WechatMiniprogram.TouchEvent) {
    const { ocuid, cuid } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) =>
      c.uid === cuid
        ? { ...c, outcomes: c.outcomes.map((o: any) =>
            o.uid === ocuid ? { ...o, flagChanges: [...o.flagChanges, { uid: `fc_${Date.now()}`, flag: "", value: "true" }] } : o
          ) }
        : c
    );
    this.setData({ choices });
    this.markDirty();
  },

  onRemoveStateChange(e: WechatMiniprogram.TouchEvent) {
    const { uid, ocuid, cuid } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) =>
      c.uid === cuid
        ? { ...c, outcomes: c.outcomes.map((o: any) =>
            o.uid === ocuid ? { ...o, stateChanges: o.stateChanges.filter((s: any) => s.uid !== uid) } : o
          ) }
        : c
    );
    this.setData({ choices });
    this.markDirty();
  },

  onRemoveFlagChange(e: WechatMiniprogram.TouchEvent) {
    const { uid, ocuid, cuid } = e.currentTarget.dataset;
    const choices = this.data.choices.map((c) =>
      c.uid === cuid
        ? { ...c, outcomes: c.outcomes.map((o: any) =>
            o.uid === ocuid ? { ...o, flagChanges: o.flagChanges.filter((f: any) => f.uid !== uid) } : o
          ) }
        : c
    );
    this.setData({ choices });
    this.markDirty();
  },

  onTriggerConditionChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ triggerCondition: e.detail.value });
    this.markDirty();
  },

  onLocationsChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ locations: e.detail.value });
    this.markDirty();
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const { field } = e.currentTarget.dataset;
    this.setData({ [field]: e.detail.value } as any);
    this.markDirty();
  },

  onTypeChange(e: WechatMiniprogram.PickerChange) {
    const typeIndex = Number(e.detail.value);
    this.setData({ editing: { ...this.data.editing, type: EVENT_TYPES[typeIndex] }, typeIndex });
    this.markDirty();
  },

  onRepeatableChange(e: WechatMiniprogram.SwitchChange) {
    this.setData({ editing: { ...this.data.editing, repeatable: e.detail.value } });
    this.markDirty();
  },

  onCancel() {
    confirmDiscard(this.data.dirty, () => {
      this.setData({ showForm: false, editing: null, dirty: false });
    });
  },

  async onSave() {
    const event = this.data.editing;
    if (!event.name.trim()) {
      wx.showToast({ title: "请填写名称", icon: "none" });
      return;
    }

    const choices = this.data.choices.map((c: any) => {
      const ch: any = {
        id: c.id || `c_${Date.now()}`,
        text: c.text,
        outcomes: c.outcomes.map((o: any) => ({
          narrative: o.narrative,
          stateChanges: Object.fromEntries(o.stateChanges.filter((s: any) => s.attr.trim()).map((s: any) => [s.attr.trim(), Number(s.value) || 0])),
          flagChanges: Object.fromEntries(o.flagChanges.filter((f: any) => f.flag.trim()).map((f: any) => [f.flag.trim(), f.value === "true"])),
        })),
      };
      if (c.condition) ch.condition = c.condition;
      return ch;
    });

    const updated = {
      ...event,
      name: event.name.trim(),
      triggerCondition: this.data.triggerCondition || {},
      locations: this.data.locations,
      choices,
      cooldownTurns: Number(event.cooldownTurns) || 0,
    };

    this.setData({ saving: true });
    try {
      const events = [...this.data.events];
      const idx = events.findIndex((ev: any) => ev.id === updated.id);
      if (idx >= 0) events[idx] = updated;
      else events.push(updated);

      await patchWorldConfig(this.data.worldId, { events });
      this.setData({ events, showForm: false, editing: null, saving: false, dirty: false });
      this.applyFilter();
      wx.showToast({ title: "事件已保存", icon: "success" });
    } catch (err: any) {
      this.setData({ saving: false });
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  onDelete(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex, name } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    wx.showModal({
      title: "删除事件",
      content: `确定删除「${name}」吗？`,
      confirmColor: "#b0342a",
      success: async (res) => {
        if (!res.confirm) return;
        try {
          const events = this.data.events.slice();
          events.splice(i, 1);
          await patchWorldConfig(this.data.worldId, { events });
          this.setData({ events });
          this.applyFilter();
          wx.showToast({ title: "已删除", icon: "success" });
        } catch (err: any) {
          wx.showToast({ title: err.message, icon: "none" });
        }
      },
    });
  },
});
