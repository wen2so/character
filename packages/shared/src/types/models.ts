// ============================================================
// Model Router Types — 模型路由配置
// ============================================================

export type ModelStage =
  | "narrative"          // 核心剧情生成
  | "options"            // ABCD 选项生成
  | "state_extraction"   // 从叙事中提取结构化状态
  | "summary"            // 对话历史压缩
  | "free_input";        // 自由文本输入处理

export interface ModelRouteConfig {
  id?: string;
  stage: ModelStage;
  provider: string;       // "anthropic" | "openai" | "deepseek" | "custom"
  modelId: string;
  temperature: number;
  maxTokens: number;
  apiKeyEnv: string;      // 环境变量名，如 "ANTHROPIC_API_KEY"
  baseUrl?: string;       // 自定义 endpoint
  isActive: boolean;
}
