const app = getApp<IAppOption>();
import { api } from "./api.js";

export async function login(): Promise<void> {
  return new Promise((resolve, reject) => {
    wx.login({
      success: async (res) => {
        if (!res.code) {
          reject(new Error(`wx.login failed: no code (${res.errMsg || ""})`));
          return;
        }

        try {
          const result = await api<{ token: string; user: { id: string; nickname: string; isCreator: boolean; avatarUrl?: string } }>(
            "/api/v1/auth/login",
            { method: "POST", data: { code: res.code }, auth: false }
          );

          app.globalData.token = result.token;
          app.globalData.userId = result.user.id;
          app.globalData.isCreator = result.user.isCreator;

          wx.setStorageSync("token", result.token);
          wx.setStorageSync("userId", result.user.id);
          wx.setStorageSync("isCreator", result.user.isCreator);

          resolve();
        } catch (err) {
          reject(err);
        }
      },
      fail: (err) => {
        reject(new Error(`wx.login failed: ${err.errMsg || JSON.stringify(err)}`));
      },
    });
  });
}

export function isLoggedIn(): boolean {
  return !!app.globalData.token;
}

export function logout(): void {
  app.globalData.token = "";
  app.globalData.userId = "";
  app.globalData.isCreator = false;
  wx.removeStorageSync("token");
  wx.removeStorageSync("userId");
  wx.removeStorageSync("isCreator");
}
