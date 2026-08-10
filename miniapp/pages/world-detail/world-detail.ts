const app = getApp<IAppOption>();
import { api } from "../../services/api.js";

interface CharacterInfo {
  name: string;
  gender: string;
  background: string;
}

interface WorldDetail {
  id: string;
  name: string;
  description: string;
  era: string;
  tags: string[];
  coverImage?: string;
  isPreset: boolean;
  config: {
    rules?: { powerSystem?: { name?: string; levels?: string[] } };
    characters?: Array<{ name: string; persona?: { description?: string } }>;
  };
}

Page({
  data: {
    worldId: "",
    world: null as WorldDetail | null,
    loading: true,
    error: "",
    starting: false,
    pcName: "",
    pcGender: "male",
    pcBackground: "",
    genderOptions: [
      { label: "男", value: "male" },
      { label: "女", value: "female" },
      { label: "不透露", value: "unknown" },
    ],
  },

  onLoad(query: Record<string, string>) {
    this.setData({ worldId: query.worldId || "" });
    this.loadWorld();
  },

  async loadWorld() {
    if (!this.data.worldId) {
      this.setData({ loading: false, error: "缺少世界 ID" });
      return;
    }
    try {
      const world = await api<WorldDetail>(`/api/v1/worlds/${this.data.worldId}`);
      this.setData({
        world,
        pcName: world.config.characters?.[0]?.name ? "" : "云青",
        loading: false,
      });
    } catch (err: any) {
      this.setData({ loading: false, error: err.message });
    }
  },

  onNameInput(e: WechatMiniprogram.Input) {
    this.setData({ pcName: e.detail.value });
  },

  onGenderTap(e: WechatMiniprogram.TouchEvent) {
    this.setData({ pcGender: e.currentTarget.dataset.value });
  },

  onBackgroundInput(e: WechatMiniprogram.Input) {
    this.setData({ pcBackground: e.detail.value });
  },

  async onStartTap() {
    const world = this.data.world;
    if (!world) return;
    const pcName = this.data.pcName.trim() || "云青";
    if (this.data.starting) return;

    this.setData({ starting: true, error: "" });
    try {
      const res = await api<any>("/api/v1/game/start", {
        method: "POST",
        data: {
          templateId: world.id,
          pcName,
          pcGender: this.data.pcGender,
          pcBackground: this.data.pcBackground.trim(),
        },
      });

      wx.setStorageSync("continueInstanceId", res.instanceId);
      wx.setStorageSync("continueSaveId", res.saveId);
      wx.setStorageSync("continueWorldName", world.name);

      wx.redirectTo({ url: `/pages/play/play?instanceId=${res.instanceId}&saveId=${res.saveId}` });
    } catch (err: any) {
      this.setData({ starting: false, error: err.message });
    }
  },

  onRetryTap() {
    this.setData({ loading: true, error: "" });
    this.loadWorld();
  },
});
