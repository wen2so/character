import { api } from "../../services/api.js";
import { patchWorldConfig } from "../../services/world-config.js";
import { enablePageGuard, disablePageGuard, confirmDiscard } from "../../services/unsaved-guard.js";
import { loadConditionSources } from "../../utils/condition-tree.js";
import { resolveRefs } from "../../utils/entity-refs.js";

const ITEM_TYPES = ["consumable", "equipment", "key_item", "currency", "misc"];
const ITEM_LABELS = ["消耗品", "装备", "关键道具", "货币", "杂物"];

function emptyItem() {
  return {
    id: "item_" + Date.now(),
    name: "",
    description: "",
    type: "consumable",
    effects: [] as any[],
    usableIn: [] as string[],
    conditionToUse: undefined,
    stackable: false,
    maxStack: 1,
  };
}

Page({
  data: {
    worldId: "",
    items: [] as any[],
    filteredItems: [] as any[],
    keyword: "",
    editing: null as any,
    showForm: false,
    saving: false,
    itemTypes: ITEM_TYPES,
    itemLabels: ITEM_LABELS,
    typeIndex: 0,
    usableIn: [] as string[],
    condition: null as any,
    effects: [] as any[],
    conditionSources: null as any,
    locationOptions: [] as any[],
    effectTypeLabels: ["属性", "旗帜", "触发事件"],
    dirty: false,
  },

  onLoad(query: Record<string, string>) {
    this.setData({ worldId: query.worldId || "" });
    enablePageGuard("当前道具有未保存的修改，返回将丢失！");
    this.loadItems();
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

  async loadItems() {
    try {
      const [items, conditionSources] = await Promise.all([
        api<any[]>(`/api/v1/worlds/${this.data.worldId}/items`),
        loadConditionSources(this.data.worldId),
      ]);
      // 旧数据归一化：usableIn 中手打的名字 → ID
      const normalized = items.map((it) => ({
        ...it,
        usableIn: resolveRefs(it.usableIn, conditionSources.locations),
      }));
      this.setData({ items: normalized, conditionSources, locationOptions: conditionSources.locations });
      this.applyFilter();
    } catch (err: any) {
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  applyFilter() {
    const kw = this.data.keyword.trim().toLowerCase();
    const filteredItems = kw
      ? this.data.items
          .map((i, idx) => ({ ...i, __srcIndex: idx }))
          .filter((i) =>
            (i.name || "").toLowerCase().includes(kw) ||
            (i.description || "").toLowerCase().includes(kw)
          )
      : this.data.items.map((i, idx) => ({ ...i, __srcIndex: idx }));
    this.setData({ filteredItems });
  },

  onKeywordInput(e: WechatMiniprogram.Input) {
    this.setData({ keyword: e.detail.value });
    this.applyFilter();
  },

  onDuplicate(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    const src = this.data.items[i];
    const copy = { ...JSON.parse(JSON.stringify(src)), id: `item_${Date.now()}`, name: `${src.name || "未命名"}（副本）` };
    this.openForm(copy);
  },

  onAdd() {
    this.openForm(emptyItem());
  },

  onEdit(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    this.openForm(JSON.parse(JSON.stringify(this.data.items[i])));
  },

  openForm(item: any) {
    const uid = () => `ef_${Math.random().toString(36).slice(2)}`;
    this.setData({
      editing: item,
      typeIndex: Math.max(0, ITEM_TYPES.indexOf(item.type || "consumable")),
      usableIn: (item.usableIn || []).slice(),
      condition: item.conditionToUse ? JSON.parse(JSON.stringify(item.conditionToUse)) : null,
      effects: (item.effects || []).map((fx: any) => ({
        uid: uid(), type: fx.type || "attribute",
        target: String(fx.target ?? ""), value: String(fx.value ?? 0),
      })),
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
    this.setData({ editing: { ...this.data.editing, type: ITEM_TYPES[typeIndex] }, typeIndex });
    this.markDirty();
  },

  onStackableChange(e: WechatMiniprogram.SwitchChange) {
    this.setData({ editing: { ...this.data.editing, stackable: e.detail.value } });
    this.markDirty();
  },

  // ---- effects 行列表 ----

  onEffectTypeChange(e: WechatMiniprogram.PickerChange) {
    const { uid } = e.currentTarget.dataset;
    const type = ["attribute", "flag", "trigger_event"][Number(e.detail.value)];
    const effects = this.data.effects.map((fx) => (fx.uid === uid ? { ...fx, type } : fx));
    this.setData({ effects });
    this.markDirty();
  },

  onEffectInput(e: WechatMiniprogram.Input) {
    const { uid, field } = e.currentTarget.dataset;
    const effects = this.data.effects.map((fx) => (fx.uid === uid ? { ...fx, [field]: e.detail.value } : fx));
    this.setData({ effects });
    this.markDirty();
  },

  onEffectFlagVal(e: WechatMiniprogram.PickerChange) {
    const { uid } = e.currentTarget.dataset;
    const effects = this.data.effects.map((fx) =>
      fx.uid === uid ? { ...fx, value: Number(e.detail.value) === 0 ? "true" : "false" } : fx
    );
    this.setData({ effects });
    this.markDirty();
  },

  onAddEffect() {
    this.setData({ effects: [...this.data.effects, { uid: `ef_${Date.now()}`, type: "attribute", target: "", value: "0" }] });
    this.markDirty();
  },

  onRemoveEffect(e: WechatMiniprogram.TouchEvent) {
    const { uid } = e.currentTarget.dataset;
    this.setData({ effects: this.data.effects.filter((fx) => fx.uid !== uid) });
    this.markDirty();
  },

  onConditionChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ condition: e.detail.value });
    this.markDirty();
  },

  onUsableInChange(e: WechatMiniprogram.CustomEvent) {
    this.setData({ usableIn: e.detail.value });
    this.markDirty();
  },

  onCancel() {
    confirmDiscard(this.data.dirty, () => {
      this.setData({ showForm: false, editing: null, dirty: false });
    });
  },

  async onSave() {
    const item = this.data.editing;
    if (!item.name.trim()) {
      wx.showToast({ title: "请填写名称", icon: "none" });
      return;
    }

    const effects = this.data.effects.map((fx) => {
      const e: any = { type: fx.type, target: fx.target.trim() };
      if (fx.type === "flag") e.value = fx.value === "true";
      else e.value = Number(fx.value) || 0;
      return e;
    }).filter((fx: any) => fx.target);

    const updated = {
      ...item,
      name: item.name.trim(),
      usableIn: this.data.usableIn,
      effects,
      maxStack: Number(item.maxStack) || 1,
    };
    if (this.data.condition) updated.conditionToUse = this.data.condition;
    else delete updated.conditionToUse;

    this.setData({ saving: true });
    try {
      const items = [...this.data.items];
      const idx = items.findIndex((i: any) => i.id === updated.id);
      if (idx >= 0) items[idx] = updated;
      else items.push(updated);

      await patchWorldConfig(this.data.worldId, { items });
      this.setData({ items, showForm: false, editing: null, saving: false, dirty: false });
      this.applyFilter();
      wx.showToast({ title: "道具已保存", icon: "success" });
    } catch (err: any) {
      this.setData({ saving: false });
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  onDelete(e: WechatMiniprogram.TouchEvent) {
    const { index, srcIndex, name } = e.currentTarget.dataset;
    const i = srcIndex != null ? Number(srcIndex) : Number(index);
    wx.showModal({
      title: "删除道具",
      content: `确定删除「${name}」吗？`,
      confirmColor: "#b0342a",
      success: async (res) => {
        if (!res.confirm) return;
        try {
          const items = this.data.items.slice();
          items.splice(i, 1);
          await patchWorldConfig(this.data.worldId, { items });
          this.setData({ items });
          this.applyFilter();
          wx.showToast({ title: "已删除", icon: "success" });
        } catch (err: any) {
          wx.showToast({ title: err.message, icon: "none" });
        }
      },
    });
  },
});
