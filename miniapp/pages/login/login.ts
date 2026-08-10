import { login, isLoggedIn } from "../../services/auth.js";

Page({
  data: {
    logging: false,
    error: "",
  },

  onLoad() {
    if (isLoggedIn()) {
      wx.switchTab({ url: "/pages/home/home" });
    }
  },

  async onLoginTap() {
    this.setData({ logging: true, error: "" });
    try {
      await login();
      wx.switchTab({ url: "/pages/home/home" });
    } catch (err: any) {
      this.setData({ error: err.message || "登录失败" });
    } finally {
      this.setData({ logging: false });
    }
  },

  onSkipTap() {
    wx.switchTab({ url: "/pages/home/home" });
  },
});
