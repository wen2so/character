Component({
  properties: {
    text: { type: String, value: "" },
    isStreaming: { type: Boolean, value: false },
    speed: { type: Number, value: 40 }, // ms per character
  },
  data: {
    displayText: "",
    cursor: true,
  },
  observers: {
    "text, isStreaming"(newText: string, streaming: boolean) {
      if (!streaming) {
        this.setData({ displayText: newText, cursor: false });
        return;
      }
      // Streaming mode: append chunks as they arrive
      this.setData({ displayText: newText, cursor: true });
    },
  },
});
