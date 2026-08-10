import { api } from "../../services/api.js";
import { toArray } from "../../services/world-config.js";

Page({
  data: {
    mode: "create" as "create" | "edit",
    worldId: "",
    name: "",
    description: "",
    era: "",
    tags: "",
    config: null as any,
    isPublished: false,
    npcCount: 0,
    locCount: 0,
    questCount: 0,
    itemCount: 0,
    eventCount: 0,
    chapterCount: 0,
    endingCount: 0,
    saving: false,
    error: "",
    success: "",
  },

  onLoad(query: Record<string, string>) {
    if (query.worldId) {
      this.setData({ mode: "edit", worldId: query.worldId });
      this.loadWorld(query.worldId);
    }
  },

  async loadWorld(worldId: string) {
    try {
      const world = await api<any>(`/api/v1/worlds/${worldId}`);
      const config = world.config || {};
      this.setData({
        name: world.name,
        description: world.description,
        era: world.era,
        tags: (world.tags || []).join(", "),
        config,
        isPublished: world.isPublished,
        npcCount: (config.characters || []).length,
        locCount: (config.locations || []).length,
        questCount: (config.quests || []).length,
        itemCount: (config.items || []).length,
        eventCount: (config.events || []).length,
        chapterCount: (config.storyGraph?.chapters || []).length,
        endingCount: (config.storyGraph?.endings || []).length,
      });
    } catch (err: any) {
      this.setData({ error: err.message });
    }
  },

  onNameInput(e: WechatMiniprogram.Input) { this.setData({ name: e.detail.value }); },
  onDescInput(e: WechatMiniprogram.Input) { this.setData({ description: e.detail.value }); },
  onEraInput(e: WechatMiniprogram.Input) { this.setData({ era: e.detail.value }); },
  onTagsInput(e: WechatMiniprogram.Input) { this.setData({ tags: e.detail.value }); },

  async onSave() {
    if (!this.data.name.trim()) {
      this.setData({ error: "请输入世界名称" });
      return;
    }

    this.setData({ saving: true, error: "", success: "" });

    const body = {
      name: this.data.name.trim(),
      description: this.data.description.trim() || `${this.data.name} - 一个自定义世界`,
      era: this.data.era.trim() || "自定义",
      tags: toArray(this.data.tags),
      config: this.data.config || this.getDefaultConfig(),
    };

    try {
      if (this.data.mode === "create") {
        const result = await api<any>("/api/v1/worlds", { method: "POST", data: body });
        this.setData({
          mode: "edit",
          worldId: result.id,
          isPublished: false,
          success: "世界创建成功！现在可以编辑规则、NPC、地点等内容，完成后发布到广场。",
        });
      } else {
        const result = await api<any>(`/api/v1/worlds/${this.data.worldId}`, { method: "PUT", data: body });
        this.setData({ success: "保存成功！", isPublished: result.isPublished });
      }
    } catch (err: any) {
      this.setData({ error: err.message });
    } finally {
      this.setData({ saving: false });
    }
  },

  async onPublish() {
    this.setData({ saving: true, error: "", success: "" });
    try {
      await api<any>(`/api/v1/worlds/${this.data.worldId}`, {
        method: "PUT",
        data: { isPublished: true },
      });
      this.setData({ isPublished: true, success: "世界已发布！现在所有玩家都能在广场发现了。" });
      wx.showToast({ title: "发布成功", icon: "success" });
    } catch (err: any) {
      this.setData({ error: err.message });
    } finally {
      this.setData({ saving: false });
    }
  },

  async onUnpublish() {
    this.setData({ saving: true, error: "", success: "" });
    try {
      await api<any>(`/api/v1/worlds/${this.data.worldId}`, {
        method: "PUT",
        data: { isPublished: false },
      });
      this.setData({ isPublished: false, success: "已取消发布。" });
    } catch (err: any) {
      this.setData({ error: err.message });
    } finally {
      this.setData({ saving: false });
    }
  },

  onEditRules() {
    if (this.data.worldId) {
      wx.navigateTo({ url: `/pages/rules-editor/rules-editor?worldId=${this.data.worldId}` });
    }
  },

  onEditNpcs() {
    if (this.data.worldId) {
      wx.navigateTo({ url: `/pages/npc-editor/npc-editor?worldId=${this.data.worldId}` });
    }
  },

  onEditLocations() {
    if (this.data.worldId) {
      wx.navigateTo({ url: `/pages/location-editor/location-editor?worldId=${this.data.worldId}` });
    }
  },

  onEditQuests() {
    if (this.data.worldId) {
      wx.navigateTo({ url: `/pages/quest-editor/quest-editor?worldId=${this.data.worldId}` });
    }
  },

  onEditItems() {
    if (this.data.worldId) {
      wx.navigateTo({ url: `/pages/item-editor/item-editor?worldId=${this.data.worldId}` });
    }
  },

  onEditEvents() {
    if (this.data.worldId) {
      wx.navigateTo({ url: `/pages/event-editor/event-editor?worldId=${this.data.worldId}` });
    }
  },

  onEditStory() {
    if (this.data.worldId) {
      wx.navigateTo({ url: `/pages/story-editor/story-editor?worldId=${this.data.worldId}` });
    }
  },

  getDefaultConfig() {
    return {
      rules: {
        era: this.data.era || "自定义",
        locationSystem: "",
        currency: "",
        powerSystem: { name: "", levels: [], description: "" },
        deathRule: "none",
        timeRule: "none",
        customRules: [],
      },
      attributeSchema: { attributes: [] },
      promptTemplate: {
        rolePrompt: "你是一位游戏叙事大师。",
        worldPrompt: "",
        stylePrompt: "使用简洁流畅的中文叙述。允许适度使用 emoji 增强表现力，但不滥用、不打断叙事节奏。",
        safetyPrompt: "保持PG-13级别。",
        stateExtractionPrompt: "",
        optionsPrompt: "",
      },
      characters: [],
      locations: [],
      items: [],
      quests: [],
      events: [],
      storyGraph: { chapters: [], endings: [] },
      openingScene: { narrative: "", firstOptions: [], initialPlayerState: {}, initialFlags: {} },
    };
  },
});
