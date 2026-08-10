interface Option {
  id: string; text: string; hint?: string;
}

Component({
  properties: {
    options: { type: Array, value: [] as Option[] },
    disabled: { type: Boolean, value: false },
  },
  methods: {
    onOptionTap(e: WechatMiniprogram.TouchEvent) {
      if (this.data.disabled) return;
      const { optionId } = e.currentTarget.dataset;
      this.triggerEvent("select", { optionId });
    },
  },
});
