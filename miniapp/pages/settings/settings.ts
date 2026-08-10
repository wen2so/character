const app = getApp<IAppOption>();
import { logout, isLoggedIn, login } from "../../services/auth.js";

Page({
  data: {
    isCreator: false,
    isLoggedIn: false,
    serverUrl: "",
  },

  onLoad() {
    this.setData({
      isCreator: app.globalData.isCreator,
      isLoggedIn: isLoggedIn(),
      serverUrl: app.globalData.serverUrl,
    });
  },

  onCreatorTap() {
    wx.navigateTo({ url: "/pages/creator/creator" });
  },

  onServerUrlInput(e: WechatMiniprogram.Input) {
    this.setData({ serverUrl: e.detail.value });
  },

  onServerUrlSave() {
    const { setServerUrl } = require("../../services/storage.js");
    setServerUrl(this.data.serverUrl);
    wx.showToast({ title: "已保存", icon: "success" });
  },

  async onLoginTap() {
    try {
      await login();
      this.setData({ isLoggedIn: true });
    } catch (err: any) {
      wx.showToast({ title: err.message || "登录失败", icon: "none" });
    }
  },

  onLogoutTap() {
    wx.showModal({
      title: "退出登录",
      content: "确定要退出吗？",
      success: (res) => {
        if (res.confirm) {
          logout();
          this.setData({ isLoggedIn: false });
        }
      },
    });
  },
});
