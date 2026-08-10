import {
  normalizeTree, buildRows, nodeAtPath, parentAndIndex, changeTypeAtPath,
  addChildAtPath, removeAtPath, patchAtPath, refFieldFor, listFor, defaultNode,
  CONDITION_TYPES, CUSTOM_LABEL,
} from "../../utils/condition-tree.js";

Component({
  properties: {
    value: { type: null, value: null, observer: "onValueChange" },
    sources: { type: Object, value: null, observer: "reflatten" },
    placeholder: { type: String, value: "暂无条件（点击添加）" },
  },

  data: {
    rows: [] as any[],
    tree: null as any,
    expandedMap: {} as Record<string, boolean>,
    typeOptions: CONDITION_TYPES.map((t) => t.label),
    flagValOptions: ["true", "false", "文本值"],
    CUSTOM_LABEL,
  },

  methods: {
    onAddRoot() {
      this.commit(defaultNode("and"));
    },

    onValueChange(v: any) {
      const tree = v ? normalizeTree(JSON.parse(JSON.stringify(v))) : null;
      this.setData({ tree });
      this.reflatten();
    },

    reflatten() {
      const { tree, expandedMap } = this.data;
      const sources = this.data.sources || {};
      this.setData({ rows: buildRows(tree, sources, expandedMap) });
    },

    commit(tree: any) {
      this.setData({ tree });
      this.reflatten();
      // 清理 UI 辅助元字段（__custom），避免写入 Condition 数据
      const clean = JSON.parse(JSON.stringify(tree));
      const strip = (n: any) => {
        if (!n || typeof n !== "object") return;
        delete n.__custom;
        if (n.type === "not") strip(n.condition);
        else if (n.conditions) n.conditions.forEach(strip);
      };
      strip(clean);
      this.triggerEvent("change", { value: clean });
    },

    onTypeChange(e: WechatMiniprogram.PickerChange) {
      const { uid } = e.currentTarget.dataset;
      const newType = CONDITION_TYPES[Number(e.detail.value)].type;
      this.commit(changeTypeAtPath(this.data.tree, uid, newType));
    },

    onToggleExpand(e: WechatMiniprogram.TouchEvent) {
      const { uid } = e.currentTarget.dataset;
      const expandedMap = { ...this.data.expandedMap, [uid]: !this.data.rows.find((r) => r.uid === uid)?.expanded };
      this.setData({ expandedMap });
      this.reflatten();
    },

    onAddChild(e: WechatMiniprogram.TouchEvent) {
      const { uid, type } = e.currentTarget.dataset;
      this.commit(addChildAtPath(this.data.tree, uid, type || "attribute"));
    },

    onRemove(e: WechatMiniprogram.TouchEvent) {
      const { uid } = e.currentTarget.dataset;
      if (!uid || uid === "0") return;
      this.commit(removeAtPath(this.data.tree, uid));
    },

    // ---- leaf 字段编辑 ----

    onRefPick(e: WechatMiniprogram.PickerChange) {
      const { uid } = e.currentTarget.dataset;
      const row = this.data.rows.find((r) => r.uid === uid);
      if (!row) return;
      const list = listFor(row.type, this.data.sources || {});
      const idx = Number(e.detail.value);
      const id = idx < list.length ? list[idx].id : "";
      if (idx === list.length) {
        // 选中"自定义…"——切到自由输入模式，不动值
        this.commit(patchAtPath(this.data.tree, uid, { ...refFieldFor(row.type, ""), __custom: true }));
        return;
      }
      this.commit(patchAtPath(this.data.tree, uid, refFieldFor(row.type, id)));
    },

    onRefCustomInput(e: WechatMiniprogram.Input) {
      const { uid } = e.currentTarget.dataset;
      const row = this.data.rows.find((r) => r.uid === uid);
      if (!row) return;
      this.commit(patchAtPath(this.data.tree, uid, refFieldFor(row.type, e.detail.value)));
    },

    onOpPick(e: WechatMiniprogram.PickerChange) {
      const { uid } = e.currentTarget.dataset;
      const row = this.data.rows.find((r) => r.uid === uid);
      if (!row) return;
      this.commit(patchAtPath(this.data.tree, uid, { op: row.opOptions[Number(e.detail.value)] }));
    },

    onValueInput(e: WechatMiniprogram.Input) {
      const { uid } = e.currentTarget.dataset;
      this.commit(patchAtPath(this.data.tree, uid, { value: Number(e.detail.value) || 0 }));
    },

    onDimPick(e: WechatMiniprogram.PickerChange) {
      const { uid } = e.currentTarget.dataset;
      const row = this.data.rows.find((r) => r.uid === uid);
      if (!row) return;
      const dims = ["affection", "trust", "hostility"];
      this.commit(patchAtPath(this.data.tree, uid, { dimension: dims[Number(e.detail.value)] }));
    },

    onCountInput(e: WechatMiniprogram.Input) {
      const { uid } = e.currentTarget.dataset;
      this.commit(patchAtPath(this.data.tree, uid, { count: Number(e.detail.value) || 1 }));
    },

    onFlagIdInput(e: WechatMiniprogram.Input) {
      const { uid } = e.currentTarget.dataset;
      this.commit(patchAtPath(this.data.tree, uid, { flagId: e.detail.value }));
    },

    onFlagValPick(e: WechatMiniprogram.PickerChange) {
      const { uid } = e.currentTarget.dataset;
      const idx = Number(e.detail.value);
      this.commit(patchAtPath(this.data.tree, uid, { value: idx === 0 ? true : idx === 1 ? false : "" }));
    },

    onFlagValTextInput(e: WechatMiniprogram.Input) {
      const { uid } = e.currentTarget.dataset;
      this.commit(patchAtPath(this.data.tree, uid, { value: e.detail.value }));
    },

    onStatusPick(e: WechatMiniprogram.PickerChange) {
      const { uid } = e.currentTarget.dataset;
      const row = this.data.rows.find((r) => r.uid === uid);
      if (!row) return;
      const statuses = ["active", "completed", "failed"];
      this.commit(patchAtPath(this.data.tree, uid, { status: statuses[Number(e.detail.value)] }));
    },

    onStageInput(e: WechatMiniprogram.Input) {
      const { uid } = e.currentTarget.dataset;
      const v = e.detail.value;
      const patch: any = {};
      if (v.trim() === "") delete patch.stage;
      else patch.stage = Number(v) || 0;
      this.commit(patchAtPath(this.data.tree, uid, patch));
    },
  },
});
