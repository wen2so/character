App<IAppOption>({
  globalData: {
    token: "",
    userId: "",
    isCreator: false,
    serverUrl: "https://your-domain.example.com", // 默认生产地址，替换为你的部署域名；本地开发可在「我的」页改为 http://localhost:5500
  },
  onLaunch() {
    const token = wx.getStorageSync("token");
    if (token) {
      this.globalData.token = token;
    }
    const serverUrl = wx.getStorageSync("serverUrl");
    if (serverUrl) {
      this.globalData.serverUrl = serverUrl;
    }
    this.globalData.isCreator = wx.getStorageSync("isCreator") === true;
    const userId = wx.getStorageSync("userId");
    if (userId) {
      this.globalData.userId = userId;
    }
  },
});
