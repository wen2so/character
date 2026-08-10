Component({
  properties: {
    items: { type: Array, value: [] as string[] },
    visible: { type: Boolean, value: false },
  },
  methods: {
    onClose() {
      this.triggerEvent("close");
    },
  },
});
