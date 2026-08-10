# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概览

"三生执笔" — 微信小程序端的 AI 交互式叙事游戏（橙光风格 + Character.AI 混合）。一纸山河，执笔入仙，AI 为玩家写仙侠大梦；玩家通过 ABCD 选项和自由输入推进剧情（言出即法），AI 以中文高质量生成叙事，多结局、可存档，每世都值得重来；创作者可在小程序内配置世界模板和模型路由。

**核心原则：游戏引擎管规则和状态，LLM 管叙事生成。** 所有剧情判定（条件、章节、结局、属性变更）由引擎执行，LLM 只产出叙事文本和结构化状态变更建议（state_extraction 阶段低温度 + 引擎二次校验）。

## 常用命令（仓库根目录）

```bash
pnpm install                    # 安装全部 workspace 依赖
pnpm dev:server                 # 启动后端（tsx watch，http://localhost:3000）
pnpm db:migrate                 # 自动建库（若不存在）+ 建表（幂等裸 SQL，可重复执行）
pnpm db:seed                    # 导入预设世界 + 模型路由配置（幂等）
cd server && pnpm typecheck     # 服务端类型检查
```

- 没有 lint；验证方式是 typecheck + curl/脚本调 API。`server/test/` 下有手写脚本（`test-graph.ts` 直跑 LangGraph 循环、`test-e2e.mjs` 走 HTTP 全链路、`test-model.ts` 测模型路由），均需服务器运行中 + 数据库已 seed 才能执行。
- **migrate.ts 用的是裸 SQL 幂等建表**（`CREATE TABLE IF NOT EXISTS`），不在 drizzle migrations 目录；加新列必须同时改 schema 文件和 migrate.ts，并在 migrate.ts 末尾追加 `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` 语句（CREATE IF NOT EXISTS 不会给已存在的表加列）。
- 小程序在微信开发者工具中打开 `miniapp/` 目录编译。**`miniapp/project.config.json` 与 `project.private.config.json` 已 gitignore**（含真实 appid），新克隆仓库后需用微信开发者工具自动重建或从旧目录复制；tabBar 图标要求 PNG，由 lucide-static + sharp 生成（81×81），见 git 历史中 `gen-tab-icons.mjs` 的做法。

## 架构

pnpm monorepo，三个包：

- **`packages/shared`** (`@character/shared`) — 纯类型定义，零运行时成本。exports 直接指向 `./src/index.ts`，server 通过 workspace 引用源码，**无需 build**（根 package.json 里的 `build:shared` 是残留脚本，实际没有 build 配置，勿运行）。`src/types/` 下：`world.ts`（WorldTemplateConfig、Condition、NPC/地点/任务/事件定义）、`game.ts`（RuntimeState、GameOption、SSEEvent）、`models.ts`（ModelStage、ModelRouteConfig）、`api.ts`（全部 REST 请求/响应类型）。
- **`server`** (`@character/server`) — Node.js + TypeScript + Fastify v5 + PostgreSQL(Drizzle) + Vercel AI SDK + LangGraph.js。
- **`miniapp`** — 微信原生小程序（WXML + WXSS + TypeScript），原生组件（`wx.request` 封装、SSE 客户端）。

### 数据模型（三层）

1. `world_templates` — 静态世界模板，`config` JSONB 存完整 `WorldTemplateConfig`（规则、属性 schema、prompt 模板、NPC/地点/物品/任务/事件、storyGraph 章节与结局、openingScene）。**preset 世界按 `slug` 查找**（如 `"xianxia"`），`startNewGame` 支持 uuid 或 slug。
2. `world_instances` — 玩家实例（user + template 关联，章节/结局进度）。
3. `saves` — 存档，`snapshot` JSONB 存完整 `RuntimeState`（玩家属性、NPC 关系/记忆、物品、任务、storyFlags、timeline）。slot 0 = 自动存档（每个回合后 upsert），1-5 = 手动。

其他表：`users`、`npcs`、`chat_history`、`model_routes`。

### 游戏循环（LangGraph StateGraph，11 节点）

`server/src/modules/ai/langgraph/game-graph.ts` 定义图：receive_input →（自由输入时 parse_free_input）→ build_context → evaluate_conditions → build_prompt → generate_narrative → extract_state_changes → apply_state_changes → generate_options → check_triggers → finalize_response。

- **ENGINE 节点**（零 AI 调用）：`evaluate-conditions.ts`（递归评估结构化 Condition）、`apply-state-changes.ts`（校验并应用 StateChange[]，如属性范围钳制）、`check-triggers.ts`（章节切换/结局判定，用同一 evaluateCondition）、build-context、finalize-response。
- **AI 节点**：parse-free-input（自由输入意图解析：话语/行动分离）、generate-narrative（streamText + SSE 流式推送）、extract-state-changes（低温度结构化提取）、generate-options。
- **自由输入**走 receive_input 的条件边到 `parse-free-input`（LLM 解析意图），再汇回 build_context。
- SSE 通过状态里的 `sseSend` 回调推送（`sse-handler.ts`，格式 `data: {json}\n\n`，结束 `data: [DONE]`）。**微信端要求 chunked transfer**（生产反代必须 `proxy_buffering off`），客户端 `sse-client.ts` 解析。

### 模型路由（每阶段可配置）

`model_routes` 表按 stage 配置（narrative / options / state_extraction / summary / free_input），字段：provider（anthropic/openai/deepseek 或自定义 baseUrl）、model_id、temperature、max_tokens、api_key_env（从 .env 取 key）。`model-router.ts` 有 60s 路由缓存 + provider 缓存。seed 默认全走 DeepSeek。API key 缺失或为占位符（`sk-xxx`/`sk-ant-xxx`）时直接抛错。

### 认证

微信登录：code → openid → JWT（`server/src/plugins/auth.ts`，`fastify-plugin` 包裹，`app.authenticate` 装饰器在路由内调用）。**dev 模式**：当 .env 中 WECHAT_APPID/SECRET 是占位符时，直接用 code 作为 openid（任意字符串即可登录）。

### 关键约束与坑

- **ID 一律用 UUID**（`server/src/utils/id.ts` 用 uuidv4）——DB 列是 uuid 类型，nanoid 会报 `invalid input syntax for type uuid`。
- **saveId 必须跨回合稳定**：`createSave` 用 `onConflictDoUpdate`（按 instance_id+slot 唯一约束）upsert，避免 delete+insert 导致 saveId 每回合变化、前端下回合 404。
- 玩家输入必须持久化到 `chat_history`（build_context 从数据库读历史拼上下文，LLM 才能记住玩家说过的话）。
- 查询模板时不能把非 uuid 字符串对 uuid 列做 `or()` 比较（Postgres 直接报错）——按正则判断是否 uuid 再分流查询。
- `.env`（server/.env）含真实 DEEPSEEK key 与用户 appid，勿提交；`.env.example` 是占位符版本。
- 已存在的表加列：见上方 migrate 注意事项。
- **动态地点**：AI 可通过 `location_change` 的 `"新地名:一句话描述"` value 创建模板外新场景（存 `RuntimeState.dynamicLocations`）；prompt-builder 会把当前动态地点描述拼进上下文，finalize-response 回填给前端。给 LLM 的 location 指令在 `preset-worlds.ts` 的 stateExtractionPrompt 里。

### 部署（Docker + OpenResty）

生产链路：小程序 → `https://<你的域名>` → OpenResty 443 反代（`proxy_buffering off` 保 SSE）→ `127.0.0.1:5500` 容器。`server/Dockerfile` 两阶段构建，用 tsx 直跑源码（tsconfig 是 noEmit 无构建产物，**勿设 NODE_ENV=production** 否则 pnpm 剪掉 devDeps 的 tsx）；`docker-compose.yml` 分 `init`（一次性：`db:ensure` 自动建库 + migrate + seed，幂等可反复跑）与 `app` 两个服务，用 `docker compose up -d --build app` 先构建镜像再 `docker compose run --rm init` 初始化（init 与 app 共用同一镜像，变更代码后不 build 会用旧镜像）；服务挂 `1panel-network` 外部网络（`POSTGRES_HOST` 填数据库服务名）。**所有生产配置走 `env_file: server/.env`**（模板 `server/.env.example`，gitignore 已忽略，部署时 `cp server/.env.example server/.env` 后填真实密钥，代码零改动，`env.ts` 的 zod schema 校验）；OpenResty 配置在 `deploy/openresty-wen2so.conf`（未入库）。小程序默认 serverUrl 是部署域名（`miniapp/app.ts`，本地配置不入库），本地开发在「我的」页覆盖为 `http://localhost:5500`（微信开发者工具需在详情里勾选「不校验合法域名」）。

## 预设世界

`worlds/` 下有 xianxia/apocalypse/palace 三个模板目录，但**只有修仙世界（slug: xianxia）已 seed 进数据库**，其余两个 `template.json` 仍是空壳 `{config: {}}`，需要在 `server/src/db/seed/preset-worlds.ts` 中实现并 seed。
