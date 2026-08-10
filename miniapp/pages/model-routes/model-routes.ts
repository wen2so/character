import { api } from "../../services/api.js";

const STAGE_LABELS: Record<string, string> = {
  narrative: "剧情生成",
  options: "选项生成",
  state_extraction: "状态提取",
  summary: "记忆压缩",
  free_input: "自由输入",
};

const STAGE_ORDER = ["narrative", "options", "state_extraction", "summary", "free_input"];

const PROVIDERS = ["anthropic", "openai", "deepseek", "自定义"];

interface RouteItem {
  id: string;
  stage: string;
  provider: string;
  modelId: string;
  temperature: number;
  maxTokens: number;
  apiKeyEnv: string;
  baseUrl?: string | null;
  isActive: boolean;
}

Page({
  data: {
    routes: [] as any[],
    loading: true,
    error: "",
    showForm: false,
    editing: null as any,
    editingStage: "",
    providers: PROVIDERS,
    stageLabels: STAGE_LABELS,
    testing: false,
    testResult: "",
    testOk: false,
    saving: false,
  },

  noop() {},

  async onLoad() {
    await this.loadRoutes();
  },

  async loadRoutes() {
    this.setData({ loading: true, error: "" });
    try {
      const routes = await api<RouteItem[]>("/api/v1/admin/model-routes");
      const decorated = routes
        .slice()
        .sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage))
        .map((r) => ({ ...r, label: STAGE_LABELS[r.stage] || r.stage }));
      this.setData({ routes: decorated, loading: false });
    } catch (err: any) {
      this.setData({ error: err.message, loading: false });
    }
  },

  onEdit(e: WechatMiniprogram.TouchEvent) {
    const { index } = e.currentTarget.dataset;
    const route = this.data.routes[index];
    const providerIndex = route.provider === "自定义" ? 3 : Math.max(0, PROVIDERS.indexOf(route.provider));
    this.setData({
      editing: {
        ...route,
        temperatureText: String(route.temperature ?? 0.7),
        maxTokensText: String(route.maxTokens ?? 4096),
        providerIndex,
      },
      editingStage: route.stage,
      showForm: true,
      testResult: "",
      testOk: false,
    });
  },

  async onActiveToggle(e: WechatMiniprogram.SwitchChange) {
    const { index } = e.currentTarget.dataset;
    const route = this.data.routes[index];
    try {
      const result = await api<RouteItem>(`/api/v1/admin/model-routes/${route.stage}`, {
        method: "PUT",
        data: { isActive: e.detail.value },
      });
      const routes = this.data.routes.slice();
      routes[index] = { ...routes[index], isActive: result.isActive };
      this.setData({ routes });
    } catch (err: any) {
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const { field } = e.currentTarget.dataset;
    const editing = { ...this.data.editing, [field]: e.detail.value };
    this.setData({ editing });
  },

  onProviderChange(e: WechatMiniprogram.PickerChange) {
    const idx = Number(e.detail.value);
    const provider = PROVIDERS[idx] === "自定义" ? "自定义" : PROVIDERS[idx];
    const editing = { ...this.data.editing, provider, providerIndex: idx };
    this.setData({ editing });
  },

  onCancel() {
    this.setData({ showForm: false, editing: null });
  },

  async onSave() {
    const editing = this.data.editing;
    if (!editing || !editing.modelId.trim()) {
      wx.showToast({ title: "请填写模型 ID", icon: "none" });
      return;
    }
    this.setData({ saving: true });
    try {
      const body: Record<string, unknown> = {
        provider: editing.provider,
        modelId: editing.modelId.trim(),
        temperature: parseFloat(editing.temperatureText) || 0.7,
        maxTokens: parseInt(editing.maxTokensText, 10) || 4096,
        apiKeyEnv: editing.apiKeyEnv.trim(),
        isActive: editing.isActive,
      };
      if (editing.provider === "自定义") {
        body.baseUrl = editing.baseUrl.trim();
      }
      await api(`/api/v1/admin/model-routes/${this.data.editingStage}`, {
        method: "PUT",
        data: body,
      });
      this.setData({ showForm: false, editing: null, saving: false });
      wx.showToast({ title: "已保存", icon: "success" });
      this.loadRoutes();
    } catch (err: any) {
      this.setData({ saving: false });
      wx.showToast({ title: err.message, icon: "none" });
    }
  },

  async onTest() {
    const editing = this.data.editing;
    if (!editing) return;
    this.setData({ testing: true, testResult: "", testOk: false });
    try {
      const body: Record<string, unknown> = {
        stage: this.data.editingStage,
        provider: editing.provider,
        modelId: editing.modelId.trim(),
        temperature: parseFloat(editing.temperatureText) || 0.7,
        maxTokens: parseInt(editing.maxTokensText, 10) || 4096,
        apiKeyEnv: editing.apiKeyEnv.trim(),
      };
      if (editing.provider === "自定义") {
        body.baseUrl = editing.baseUrl.trim();
      }
      const result = await api<{ ok: boolean; message: string; reply?: string }>(
        "/api/v1/admin/model-routes/test",
        { method: "POST", data: body, timeout: 40000 }
      );
      const reply = result.reply ? `\n模型回复：${result.reply}` : "";
      this.setData({ testing: false, testOk: result.ok, testResult: result.message + reply });
    } catch (err: any) {
      this.setData({ testing: false, testOk: false, testResult: err.message });
    }
  },
});
