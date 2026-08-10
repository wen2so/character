import { refNames } from "../../utils/entity-refs.js";

Component({
  properties: {
    options: { type: Array, value: [], observer: "recompute" },
    value: { type: Array, value: [], observer: "recompute" },
    placeholder: { type: String, value: "选择…" },
    single: { type: Boolean, value: false }, // 单选模式（如 NPC 初始地点）
  },

  data: {
    chips: [] as any[], // { id, name, missing }
    showList: false,
    selectedIds: [] as string[],
  },

  methods: {
    recompute() {
      const options = (this.data.options || []) as any[];
      const values = (this.data.value || []) as string[];
      const chips = refNames(values, options).map((name, i) => ({
        id: values[i],
        name,
        missing: !options.some((o: any) => o.id === values[i]),
      }));
      this.setData({ chips, selectedIds: values });
    },

    onToggleList() {
      this.setData({ showList: !this.data.showList });
    },

    onPick(e: WechatMiniprogram.TouchEvent) {
      const { id } = e.currentTarget.dataset;
      let selected = this.data.selectedIds.slice();
      if (this.data.single) {
        selected = [id];
        this.setData({ showList: false });
      } else {
        const idx = selected.indexOf(id);
        if (idx >= 0) selected.splice(idx, 1);
        else selected.push(id);
      }
      this.emit(selected);
    },

    onRemoveChip(e: WechatMiniprogram.TouchEvent) {
      const { id } = e.currentTarget.dataset;
      const selected = this.data.selectedIds.filter((x) => x !== id);
      this.emit(selected);
    },

    emit(selected: string[]) {
      this.setData({ selectedIds: selected });
      this.recompute();
      this.triggerEvent("change", { value: selected });
    },
  },
});
