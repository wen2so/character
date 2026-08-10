# 三生执笔 (Character) — 架构总览

## 项目简介

基于微信小程序的 AI 驱动交互式叙事游戏（橙光风格 + Character.AI 混合架构）。「三生执笔」：一纸山河，执笔入仙，AI 为你写仙侠大梦；可自由开口（言出即法）、多结局、可存档，每世都值得重来。

**核心原则**: 游戏引擎管规则和状态，LLM 管叙事生成——边界清晰，不混用。

## 技术栈

| 层 | 技术 |
|---|------|
| 前端 | 微信原生小程序（WXML + WXSS + TypeScript） |
| 后端 | Node.js + TypeScript + Fastify v5 |
| 数据库 | PostgreSQL + Drizzle ORM |
| AI 调用 | Vercel AI SDK（统一多模型接口） |
| AI 编排 | LangGraph.js（叙事状态机） |
| 认证 | 微信 openid + JWT（dev 模式用任意 code） |
| 部署 | Docker Compose + OpenResty 反代（生产域名自备，勿入库） |

## 项目结构

```
character/
├── packages/shared/       # @character/shared — 纯类型定义（零运行时成本，无 build）
│   └── src/types/         # world.ts, game.ts, models.ts, api.ts
├── server/                # @character/server — 后端 API
│   ├── src/modules/
│   │   ├── engine/        # 游戏引擎（零 AI 调用）
│   │   ├── ai/            # AI 层（Vercel AI SDK + LangGraph + 模型路由 + SSE）
│   │   ├── game/          # 游戏流程编排 + 存档
│   │   ├── world/         # 世界模板 CRUD（含子实体引用选择器）
│   │   ├── user/          # 用户系统
│   │   └── admin/         # 模型路由管理
│   ├── src/db/            # schema + migrate.ts（幂等裸 SQL）+ seed
│   ├── src/plugins/       # auth.ts（JWT）、db.ts（Drizzle 插件）
│   └── test/              # 手写验证脚本（graph/e2e/model）
├── miniapp/               # 微信小程序
│   ├── pages/             # home, play, saves, settings, login, 各 editor
│   ├── components/        # story-text, option-panel, status-bar, npc-card 等
│   ├── services/          # api.ts, sse-client.ts, auth.ts, storage.ts
│   └── project.config.json # 本地配置（含 appid，已 gitignore）
├── worlds/                # 预设世界模板 JSON（xianxia 已实现，apocalypse/palace 空壳）
├── deploy/                # 本地部署配置（含真实域名，不入库）
└── docs/                  # 本文件 + decisions.md
```

## 游戏循环（LangGraph StateGraph，11 节点）

```
START → receive_input →（自由输入: parse_free_input）→ build_context
  → evaluate_conditions → build_prompt → generate_narrative
  → extract_state_changes → apply_state_changes → generate_options
  → check_triggers → finalize_response → END
```

- **ENGINE 节点**（零 AI 调用）：evaluate-conditions（递归评估结构化 Condition）、apply-state-changes（校验并应用 StateChange[]，属性范围钳制）、check-triggers（章节切换/结局判定）、parse-free-input（自由输入意图解析：话语/行动分离）、build-context、finalize-response。
- **AI 节点**：generate-narrative（streamText + SSE 流式推送）、extract-state-changes（低温度结构化提取）、generate-options。
- **动态地点**：AI 通过 `location_change` 的 `"新地名:一句话描述"` value 创建模板外新场景，引擎登记进 `RuntimeState.dynamicLocations`，prompt-builder 拼进上下文、finalize-response 回填前端。

## SSE 事件流

```
data: {"type":"narrative_delta","text":"..."}
data: {"type":"state_update","changes":{...}}
data: {"type":"options","options":[...]}
data: {"type":"chapter_transition","chapter":"..."}
data: {"type":"ending","endingId":"..."}
data: [DONE]
```

微信端要求 chunked transfer——生产反代必须 `proxy_buffering off`；客户端 `miniapp/services/sse-client.ts` 解析。

## 数据模型（三层）

1. `world_templates` — 静态世界模板，`config` JSONB 存完整 `WorldTemplateConfig`（规则、属性 schema、prompt 模板、NPC/地点/物品/任务/事件、storyGraph 章节与结局、openingScene）。preset 世界按 `slug` 查找（如 `"xianxia"`），`startNewGame` 支持 uuid 或 slug。
2. `world_instances` — 玩家实例（user + template 关联，章节/结局进度）。
3. `saves` — 存档，`snapshot` JSONB 存完整 `RuntimeState`（玩家属性、NPC 关系/记忆、物品、任务、storyFlags、timeline、dynamicLocations）。slot 0 = 自动存档（每回合后 upsert），1-5 = 手动。

其他表：`users`、`npcs`、`chat_history`、`model_routes`。

## 模型路由

`model_routes` 表按 stage 配置（narrative / options / state_extraction / summary / free_input），字段：provider（anthropic/openai/deepseek 或自定义 baseUrl）、model_id、temperature、max_tokens、api_key_env（从 .env 取 key）。`model-router.ts` 有 60s 路由缓存。seed 默认全走 DeepSeek；API key 缺失或为占位符（`sk-xxx`/`sk-ant-xxx`）时直接抛错。创作者可在小程序管理界面在线调整，即时生效。

## 启动方式

### 本地开发

```bash
pnpm install
cp server/.env.example server/.env   # 填 DATABASE_URL、JWT_SECRET、DEEPSEEK_API_KEY
pnpm db:migrate                      # 自动建库（若不存在）+ 建表（幂等）
pnpm db:seed                         # 导入预设世界 + 模型路由（幂等）
pnpm dev:server                      # http://localhost:3000
```

数据库无需预建：migrate/seed 前会通过 `ensureDatabase` 连 `postgres` 维护库自动创建目标库（需连接用户有 CREATEDB 权限）。

小程序用微信开发者工具打开 `miniapp/` 目录，本地开发在「我的」页把 serverUrl 改为 `http://localhost:5500` 或 `http://localhost:3000`，并勾选「不校验合法域名」。

### 生产部署（Docker + OpenResty）

```bash
cp server/.env.example server/.env   # 换真实密钥（compose env_file 直接读 server/.env）
docker compose up -d --build app     # 先构建镜像（init 与 app 共用同一镜像，变更代码后必须重建）
docker compose run --rm init                    # 一次性初始化：自动建库 + migrate + seed
```

`init` 依次执行 `db:ensure`（幂等建库）、`db:migrate`（建表）、`db:seed`（导入预设），首次部署无需手动建库；数据库需与容器同处 `1panel-network` 网络（外部网络，compose 已声明），`POSTGRES_HOST` 填数据库服务名。

生产链路：小程序 → `https://<你的域名>` → OpenResty 443 反代（`proxy_buffering off` 保 SSE）→ `127.0.0.1:5500` 容器。`server/Dockerfile` 两阶段构建，用 tsx 直跑源码（tsconfig 是 noEmit 无构建产物，勿设 `NODE_ENV=production` 否则 pnpm 剪掉 tsx）。小程序侧默认 serverUrl 在 `miniapp/app.ts` 配置（该文件含部署域名，不入库亦可，本地从「我的」页覆盖）。

## 预设世界

- **修仙世界（xianxia）** — 完整实现：3 个 NPC（各有 persona/behavior/memory/关系）、6 个地点（含隐藏解锁）、4 物品、2 任务、2 事件、3 章节 + 2 结局，已 seed 进数据库。
- apocalypse / palace — `worlds/` 下 `template.json` 仍是空壳 `{config: {}}`，待实现。
