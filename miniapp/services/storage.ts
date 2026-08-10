const app = getApp<IAppOption>();

export function getServerUrl(): string {
  return app.globalData.serverUrl;
}

export function setServerUrl(url: string): void {
  app.globalData.serverUrl = url;
  wx.setStorageSync("serverUrl", url);
}

export function getStorage(key: string): any {
  return wx.getStorageSync(key);
}

export function setStorage(key: string, value: any): void {
  wx.setStorageSync(key, value);
}
