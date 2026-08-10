const app = getApp<IAppOption>();
import { api } from "../../services/api.js";
import { login, isLoggedIn } from "../../services/auth.js";

interface WorldDetail {
  id: string;
  name: string;
  description: string;
  era: string;
  tags: string[];
  isPreset: boolean;
  isPublished: boolean;
  creatorName?: string;
  updatedAt: string;
  config: any;
}

Page({
  data: {
    myWorlds: [] as WorldDetail[],
    plazaWorlds: [] as WorldDetail[],
    loading: true,
    error: "",
    duplicating: false,
  },

  async onLoad() {
    if (!isLoggedIn()) {
      try {
        await login();
      } catch (err: any) {
        this.setData({ error: err.message || "登录失败，请检查网络" });
        this.setData({ loading: false });
        return;
      }
    }
    await this.loadAll();
  },

  async loadAll() {
    this.setData({ loading: true, error: "" });
    try {
      const [mine, plaza] = await Promise.all([
        api<WorldDetail[]>("/api/v1/worlds/mine"),
        api<WorldDetail[]>("/api/v1/worlds"),
      ]);
      this.setData({ myWorlds: mine, plazaWorlds: plaza, loading: false });
    } catch (err: any) {
      this.setData({ error: err.message, loading: false });
    }
  },

  onPullDownRefresh() {
    this.loadAll().finally(() => wx.stopPullDownRefresh());
  },

  onCreateWorld() {
    wx.navigateTo({ url: "/pages/world-editor/world-editor" });
  },

  onEditWorld(e: WechatMiniprogram.TouchEvent) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/world-editor/world-editor?worldId=${id}` });
  },

  async onTogglePublish(e: WechatMiniprogram.TouchEvent) {
    const { id, published } = e.currentTarget.dataset;
    try {
      await api(`/api/v1/worlds/${id}`, {
        method: "PUT",
        data: { isPublished: !published },
      });
      const myWorlds = this.data.myWorlds.map((w) =>
        w.id === id ? { ...w, isPublished: !published } : w
      );
      this.setData({ myWorlds });
      wx.showToast({ title: published ? "已下架" : "已发布", icon: "success" });
    } catch (err: any) {
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  onDeleteWorld(e: WechatMiniprogram.TouchEvent) {
    const { id, name } = e.currentTarget.dataset;
    wx.showModal({
      title: "删除世界",
      content: `将永久删除「${name}」及其全部内容，正在游玩该世界的玩家存档也会被删除。确定吗？`,
      confirmText: "删除",
      confirmColor: "#b0342a",
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await api(`/api/v1/worlds/${id}`, { method: "DELETE" });
          this.setData({ myWorlds: this.data.myWorlds.filter((w) => w.id !== id) });
          wx.showToast({ title: "已删除", icon: "success" });
        } catch (err: any) {
          wx.showToast({ title: err.message, icon: "none" });
        }
      },
    });
  },

  async onDuplicate(e: WechatMiniprogram.TouchEvent) {
    const { id } = e.currentTarget.dataset;
    if (this.data.duplicating) return;
    this.setData({ duplicating: true });
    try {
      await api(`/api/v1/worlds/${id}/duplicate`, { method: "POST" });
      const mine = await api<WorldDetail[]>("/api/v1/worlds/mine");
      this.setData({ myWorlds: mine });
      wx.showToast({ title: "已复制到我的世界", icon: "success" });
    } catch (err: any) {
      wx.showToast({ title: err.message, icon: "none" });
    } finally {
      this.setData({ duplicating: false });
    }
  },

  onModelRoutes() {
    wx.navigateTo({ url: "/pages/model-routes/model-routes" });
  },
});
