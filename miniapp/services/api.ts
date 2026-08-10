const app = getApp<IAppOption>();

interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  data?: Record<string, unknown>;
  auth?: boolean;
  timeout?: number;
}

export function api<T = any>(path: string, options: ApiOptions = {}): Promise<T> {
  const { method = "GET", data, auth = true, timeout = 120000 } = options;
  const serverUrl = app.globalData.serverUrl;

  return new Promise((resolve, reject) => {
    const header: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (auth && app.globalData.token) {
      header["Authorization"] = `Bearer ${app.globalData.token}`;
    }

    wx.request({
      url: `${serverUrl}${path}`,
      method,
      header,
      data,
      timeout,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data as T);
        } else {
          reject(new Error(`API error ${res.statusCode}: ${JSON.stringify(res.data)}`));
        }
      },
      fail(err) {
        reject(new Error(`Network error: ${err.errMsg}`));
      },
    });
  });
}
