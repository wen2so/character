import { api } from "../../services/api.js";
import { isLoggedIn, login } from "../../services/auth.js";

interface SaveItem {
  id: string;
  instanceId: string;
  slot: number;
  label?: string;
  thumbnail?: string;
  turnNumber: number;
  chapterAtSave?: string;
  createdAt: string;
}

Page({
  data: {
    saves: [] as SaveItem[],
    loading: true,
    instanceId: "",
  },

  async onLoad() {
    if (!isLoggedIn()) {
      try { await login(); } catch { /* skip */ }
    }
    const instanceId = wx.getStorageSync("continueInstanceId");
    if (instanceId) {
      this.setData({ instanceId });
      await this.loadSaves(instanceId);
    } else {
      this.setData({ loading: false });
    }
  },

  async loadSaves(instanceId: string) {
    this.setData({ loading: true });
    try {
      const saves = await api<SaveItem[]>(`/api/v1/saves/${instanceId}`);
      this.setData({ saves, loading: false });
    } catch (err: any) {
      this.setData({ loading: false });
    }
  },

  onSaveTap(e: WechatMiniprogram.TouchEvent) {
    const { saveId, instanceId } = e.currentTarget.dataset;
    wx.setStorageSync("continueSaveId", saveId);
    wx.setStorageSync("continueInstanceId", instanceId);
    wx.navigateTo({ url: `/pages/play/play?instanceId=${instanceId}&saveId=${saveId}` });
  },

  formatDate(iso: string): string {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  },
});
