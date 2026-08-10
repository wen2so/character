interface QuestSummary {
  name: string; stage: string;
}

Component({
  properties: {
    quests: { type: Array, value: [] as QuestSummary[] },
    visible: { type: Boolean, value: false },
  },
  methods: {
    onClose() {
      this.triggerEvent("close");
    },
  },
});
