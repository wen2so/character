const app = getApp<IAppOption>();
import { api } from "../../services/api.js";
import { login, isLoggedIn } from "../../services/auth.js";

interface WorldItem {
  id: string;
  name: string;
  description: string;
  era: string;
  tags: string[];
  coverImage?: string;
  isPreset: boolean;
  creatorName: string;
}

Page({
  data: {
    worlds: [] as WorldItem[],
    loading: true,
    error: "",
    continueInstance: null as { instanceId: string; saveId: string; worldName: string } | null,
    isCreator: false,
  },

  async onLoad() {
    this.setData({ isCreator: app.globalData.isCreator });
    await this.ensureLogin();
    await this.loadWorlds();
    this.loadContinueState();
  },

  onShow() {
    this.setData({ isCreator: app.globalData.isCreator });
    this.loadContinueState();
  },

  async ensureLogin() {
    if (!isLoggedIn()) {
      try {
        await login();
      } catch (err) {
        this.setData({ error: "登录失败，请检查网络" });
      }
    }
  },

  async loadWorlds() {
    this.setData({ loading: true, error: "" });
    try {
      const worlds = await api<WorldItem[]>("/api/v1/worlds");
      this.setData({ worlds, loading: false });
    } catch (err: any) {
      this.setData({ error: err.message, loading: false });
    }
  },

  loadContinueState() {
    const instanceId = wx.getStorageSync("continueInstanceId");
    const saveId = wx.getStorageSync("continueSaveId");
    const worldName = wx.getStorageSync("continueWorldName");
    if (instanceId && saveId) {
      this.setData({
        continueInstance: { instanceId, saveId, worldName: worldName || "继续游戏" },
      });
    }
  },

  onWorldTap(e: WechatMiniprogram.TouchEvent) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/world-detail/world-detail?worldId=${id}` });
  },

  onContinueTap() {
    const { instanceId, saveId } = this.data.continueInstance || {};
    if (instanceId && saveId) {
      wx.navigateTo({ url: `/pages/play/play?instanceId=${instanceId}&saveId=${saveId}` });
    }
  },

  onCreatorTap() {
    wx.navigateTo({ url: "/pages/creator/creator" });
  },

  onPullDownRefresh() {
    this.loadWorlds().finally(() => wx.stopPullDownRefresh());
  },
});
