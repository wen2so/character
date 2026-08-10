Component({
  properties: {
    name: { type: String, value: "" },
    personality: { type: String, value: "" },
    affection: { type: Number, value: 0 },
    trust: { type: Number, value: 0 },
    hostility: { type: Number, value: 0 },
    status: { type: String, value: "alive" },
    portrait: { type: String, value: "" },
  },
});
