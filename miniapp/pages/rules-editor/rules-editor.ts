import { api } from "../../services/api.js";
import { patchWorldConfig, toArray, toLines, joinArray } from "../../services/world-config.js";
import { enablePageGuard, disablePageGuard } from "../../services/unsaved-guard.js";

const DEATH_RULES = ["none", "checkpoint", "permadeath"];
const TIME_RULES = ["continuous", "chapter_based", "none"];
const ATTR_TYPES = ["number", "level", "enum"];

Page({
  data: {
    worldId: "",
    config: null as any,
    loading: true,
    error: "",
    saving: false,
    success: "",
    // rules
    era: "",
    locationSystem: "",
    currency: "",
    powerName: "",
    powerLevels: "",
    powerDesc: "",
    deathRuleIndex: 0,
    timeRuleIndex: 0,
    customRules: "",
    // attributes
    attributes: [] as any[],
    showAttrForm: false,
    editingAttr: null as any,
    attrTypes: ATTR_TYPES,
    // prompts
    rolePrompt: "",
    worldPrompt: "",
    stylePrompt: "",
    safetyPrompt: "",
    stateExtractionPrompt: "",
    optionsPrompt: "",
    // opening
    narrative: "",
    firstOptions: [] as any[],
    firstOptionText: "",
    initialAttrRows: [] as any[],
    initialPowerLevelIndex: 0,
    powerLevelOptions: [] as string[],
    initialFlags: [] as any[],
    openSections: {
      rules: true,
      attrs: false,
      prompts: false,
      opening: false,
    },
    dirty: false,
  },

  async onLoad(query: Record<string, string>) {
    this.setData({ worldId: query.worldId || "" });
    enablePageGuard("规则设置有未保存的修改，返回将丢失！");
    await this.loadConfig();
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

  async loadConfig() {
    try {
      const world = await api<any>(`/api/v1/worlds/${this.data.worldId}`);
      const config = world.config || {};
      const rules = config.rules || {};
      const attributes = config.attributeSchema?.attributes || [];
      const powerLevelOptions = rules.powerSystem?.levels || [];
      const initialState = config.openingScene?.initialPlayerState || {};
      this.setData({
        config,
        loading: false,
        era: rules.era || "",
        locationSystem: rules.locationSystem || "",
        currency: rules.currency || "",
        powerName: rules.powerSystem?.name || "",
        powerLevels: joinArray(rules.powerSystem?.levels),
        powerDesc: rules.powerSystem?.description || "",
        deathRuleIndex: Math.max(0, DEATH_RULES.indexOf(rules.deathRule || "none")),
        timeRuleIndex: Math.max(0, TIME_RULES.indexOf(rules.timeRule || "none")),
        customRules: (rules.customRules || []).join("\n"),
        attributes,
        rolePrompt: config.promptTemplate?.rolePrompt || "",
        worldPrompt: config.promptTemplate?.worldPrompt || "",
        stylePrompt: config.promptTemplate?.stylePrompt || "",
        safetyPrompt: config.promptTemplate?.safetyPrompt || "",
        stateExtractionPrompt: config.promptTemplate?.stateExtractionPrompt || "",
        optionsPrompt: config.promptTemplate?.optionsPrompt || "",
        narrative: config.openingScene?.narrative || "",
        firstOptions: config.openingScene?.firstOptions || [],
        initialAttrRows: attributes.map((a: any) => ({
          uid: `ia_${Math.random().toString(36).slice(2)}`,
          attrId: a.id,
          attrName: a.name || a.id,
          value: String(initialState.attributes?.[a.id] ?? a.defaultValue ?? 0),
        })),
        initialPowerLevelIndex: Math.max(0, powerLevelOptions.indexOf(initialState.powerLevel || "")),
        powerLevelOptions,
        initialFlags: Object.entries(config.openingScene?.initialFlags || {}).map(([k, v]) => ({
          uid: `if_${Math.random().toString(36).slice(2)}`,
          key: k,
          value: v === true ? "true" : String(v),
        })),
      });
    } catch (err: any) {
      this.setData({ error: err.message, loading: false });
    }
  },

  onToggleSection(e: WechatMiniprogram.TouchEvent) {
    const { key } = e.currentTarget.dataset;
    const openSections = { ...this.data.openSections, [key]: !this.data.openSections[key] };
    this.setData({ openSections });
  },

  // ---- rules inputs ----
  onRulesInput(e: WechatMiniprogram.Input) {
    const { field } = e.currentTarget.dataset;
    this.setData({ [field]: e.detail.value } as any);
    this.markDirty();
  },

  onDeathRuleChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ deathRuleIndex: Number(e.detail.value) });
    this.markDirty();
  },

  onTimeRuleChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ timeRuleIndex: Number(e.detail.value) });
    this.markDirty();
  },

  // ---- attributes ----
  onAddAttr() {
    this.setData({
      editingAttr: {
        id: `attr_${Date.now()}`,
        name: "",
        type: "number",
        range: { min: 0, max: 100 },
        defaultValue: 0,
        description: "",
        visible: true,
        enumValuesText: "",
        typeIndex: 0,
      },
      showAttrForm: true,
    });
  },

  onEditAttr(e: WechatMiniprogram.TouchEvent) {
    const { index } = e.currentTarget.dataset;
    const attr = this.data.attributes[index];
    this.setData({
      editingAttr: {
        ...attr,
        enumValuesText: joinArray(attr.enumValues),
        typeIndex: Math.max(0, ATTR_TYPES.indexOf(attr.type)),
      },
      showAttrForm: true,
    });
  },

  onAttrInput(e: WechatMiniprogram.Input) {
    const { field } = e.currentTarget.dataset;
    const editingAttr = { ...this.data.editingAttr, [field]: e.detail.value };
    this.setData({ editingAttr });
    this.markDirty();
  },

  onAttrTypeChange(e: WechatMiniprogram.PickerChange) {
    const typeIndex = Number(e.detail.value);
    this.setData({ editingAttr: { ...this.data.editingAttr, type: ATTR_TYPES[typeIndex], typeIndex } });
    this.markDirty();
  },

  onAttrVisibleChange(e: WechatMiniprogram.SwitchChange) {
    this.setData({ editingAttr: { ...this.data.editingAttr, visible: e.detail.value } });
    this.markDirty();
  },

  onAttrRangeInput(e: WechatMiniprogram.Input) {
    const { bound } = e.currentTarget.dataset;
    const editingAttr = { ...this.data.editingAttr };
    editingAttr.range[bound] = parseInt(e.detail.value, 10) || 0;
    this.setData({ editingAttr });
    this.markDirty();
  },

  onSaveAttr() {
    const editingAttr = this.data.editingAttr;
    if (!editingAttr.name.trim()) {
      wx.showToast({ title: "请填写属性名称", icon: "none" });
      return;
    }
    const attr = {
      id: editingAttr.id,
      name: editingAttr.name.trim(),
      type: editingAttr.type,
      range: { min: editingAttr.range.min, max: editingAttr.range.max },
      defaultValue: parseInt(editingAttr.defaultValue, 10) || 0,
      description: editingAttr.description || "",
      visible: editingAttr.visible,
    } as any;
    if (editingAttr.type === "enum") {
      attr.enumValues = toArray(editingAttr.enumValuesText);
    }
    const attributes = [...this.data.attributes];
    const idx = attributes.findIndex((a: any) => a.id === attr.id);
    if (idx >= 0) attributes[idx] = attr;
    else attributes.push(attr);
    this.setData({ attributes, showAttrForm: false, editingAttr: null });
    this.markDirty();
  },

  onDeleteAttr(e: WechatMiniprogram.TouchEvent) {
    const { index } = e.currentTarget.dataset;
    const attributes = this.data.attributes.slice();
    attributes.splice(index, 1);
    this.setData({ attributes });
    this.markDirty();
  },

  onCancelAttr() {
    this.setData({ showAttrForm: false, editingAttr: null });
  },

  // ---- opening firstOptions ----
  onFirstOptionText(e: WechatMiniprogram.Input) {
    this.setData({ firstOptionText: e.detail.value });
    this.markDirty();
  },

  onAddFirstOption() {
    if (!this.data.firstOptionText.trim()) return;
    const firstOptions = [...this.data.firstOptions, { id: `opt_${Date.now()}`, text: this.data.firstOptionText.trim() }];
    this.setData({ firstOptions, firstOptionText: "" });
    this.markDirty();
  },

  onDeleteFirstOption(e: WechatMiniprogram.TouchEvent) {
    const { index } = e.currentTarget.dataset;
    const firstOptions = this.data.firstOptions.slice();
    firstOptions.splice(index, 1);
    this.setData({ firstOptions });
    this.markDirty();
  },

  // ---- opening initial state / flags ----

  onInitialAttrInput(e: WechatMiniprogram.Input) {
    const { uid } = e.currentTarget.dataset;
    const initialAttrRows = this.data.initialAttrRows.map((r) =>
      r.uid === uid ? { ...r, value: e.detail.value } : r
    );
    this.setData({ initialAttrRows });
    this.markDirty();
  },

  onInitialPowerLevelChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ initialPowerLevelIndex: Number(e.detail.value) });
    this.markDirty();
  },

  onInitialFlagInput(e: WechatMiniprogram.Input) {
    const { uid, field } = e.currentTarget.dataset;
    const initialFlags = this.data.initialFlags.map((r) =>
      r.uid === uid ? { ...r, [field]: e.detail.value } : r
    );
    this.setData({ initialFlags });
    this.markDirty();
  },

  onInitialFlagVal(e: WechatMiniprogram.PickerChange) {
    const { uid } = e.currentTarget.dataset;
    const initialFlags = this.data.initialFlags.map((r) =>
      r.uid === uid ? { ...r, value: Number(e.detail.value) === 0 ? "true" : "false" } : r
    );
    this.setData({ initialFlags });
    this.markDirty();
  },

  onAddInitialFlag() {
    this.setData({ initialFlags: [...this.data.initialFlags, { uid: `if_${Date.now()}`, key: "", value: "true" }] });
    this.markDirty();
  },

  onRemoveInitialFlag(e: WechatMiniprogram.TouchEvent) {
    const { uid } = e.currentTarget.dataset;
    this.setData({ initialFlags: this.data.initialFlags.filter((r) => r.uid !== uid) });
    this.markDirty();
  },

  async onSave() {
    this.setData({ saving: true, error: "", success: "" });

    const attributes: Record<string, number> = {};
    this.data.initialAttrRows.forEach((r) => {
      if (r.attrId) attributes[r.attrId] = Number(r.value) || 0;
    });
    const flags: Record<string, boolean> = {};
    this.data.initialFlags.forEach((r) => {
      if (r.key.trim()) flags[r.key.trim()] = r.value === "true";
    });
    const initialPlayerState = {
      attributes,
      powerLevel: this.data.powerLevelOptions[this.data.initialPowerLevelIndex] || "",
      status: "normal",
    };

    try {
      await patchWorldConfig(this.data.worldId, {
        rules: {
          era: this.data.era,
          locationSystem: this.data.locationSystem,
          currency: this.data.currency,
          powerSystem: {
            name: this.data.powerName,
            levels: toArray(this.data.powerLevels),
            description: this.data.powerDesc,
          },
          deathRule: DEATH_RULES[this.data.deathRuleIndex] as any,
          timeRule: TIME_RULES[this.data.timeRuleIndex] as any,
          customRules: toLines(this.data.customRules),
        },
        attributeSchema: { attributes: this.data.attributes },
        promptTemplate: {
          rolePrompt: this.data.rolePrompt,
          worldPrompt: this.data.worldPrompt,
          stylePrompt: this.data.stylePrompt,
          safetyPrompt: this.data.safetyPrompt,
          stateExtractionPrompt: this.data.stateExtractionPrompt,
          optionsPrompt: this.data.optionsPrompt,
        },
        openingScene: {
          narrative: this.data.narrative,
          firstOptions: this.data.firstOptions,
          initialPlayerState,
          initialFlags: flags,
        },
      });
      this.setData({ success: "保存成功！", saving: false, dirty: false });
    } catch (err: any) {
      this.setData({ error: err.message, saving: false });
    }
  },
});
