# 两阶段：先装依赖（利用 layer 缓存），再打包代码
FROM node:22-alpine AS deps
# Corepack 下载 pnpm 本体不读 .npmrc，需显式指定国内源（npmmirror 会 404 带尾斜杠的 URL，故不带 /）
# COREPACK_ENABLE_DOWNLOAD_PROMPT=0：构建后运行用户非 root，corepack 缓存不命中会触发下载，禁用交互式确认防非 TTY 挂起
ENV COREPACK_NPM_REGISTRY=https://registry.npmmirror.com \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/
COPY server/package.json server/
RUN pnpm install --frozen-lockfile

FROM node:22-alpine AS prod
ENV COREPACK_NPM_REGISTRY=https://registry.npmmirror.com \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && addgroup -S app && adduser -S app -G app
WORKDIR /app
# 注意：不要设 NODE_ENV=production —— pnpm 会跳过 devDeps 剪掉 tsx，
# 而本项目用 tsx 直跑源码（tsconfig 是 noEmit，无构建产物）

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY packages/ packages/
COPY server/ server/

# 再跑一次 install 保持依赖树一致（node_modules 已就位，很快）；同时避免误拷 .env 真实密钥
RUN rm -f server/.env && pnpm install --frozen-lockfile

USER app
WORKDIR /app/server
EXPOSE 5500

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5500/api/health || exit 1

CMD ["pnpm", "run", "start"]
