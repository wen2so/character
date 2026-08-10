Component({
  properties: {
    attributes: { type: Object, value: {} as Record<string, number> },
    powerLevel: { type: String, value: "" },
    location: { type: String, value: "" },
    status: { type: String, value: "normal" },
  },
});
