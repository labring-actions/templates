# 在 Sealos 上部署和托管 CrawlSEO

CrawlSEO 是一款开源、可自托管的 SEO 与 AI 可见性监控平台，整合 Google Search Console 数据、AI Overviews 点击统计、技术站点爬虫（结构化数据、社交标签与 `llms.txt`）、Core Web Vitals 及只读 MCP 服务。本 Sealos 模板部署 CrawlSEO `0.4.0`（Web 与 Worker 独立部署），并配套托管的 KubeBlocks PostgreSQL `16.4.0` 数据库。

![CrawlSEO 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/crawlseo/website-screenshot.webp)

## 关于 CrawlSEO 托管

CrawlSEO 基于 Next.js、Prisma 迁移、NextAuth.js v5（Google OAuth）与 PostgreSQL 任务队列运行，所有 Search Console 数据、关键词与爬虫历史均保存在你自己的数据库中。

本模板遵循上游 `docker-compose.yml` 架构：

- **Web Deployment（`${{ defaults.app_name }}`）**：通过 `node node_modules/prisma/build/index.js migrate deploy` 自动执行迁移并启动 `node server.js`（监听端口 `3000`），设置 `WORKER_MODE=off`、`AUTH_TRUST_HOST=true`，并将 `NEXTAUTH_URL` 绑定到公网 HTTPS 域名。
- **Worker Deployment（`${{ defaults.app_name }}-worker`）**：使用同一镜像执行 `node worker.cjs`（`WORKER_MODE=worker`），前置 `wait-for-migrations` 初始化容器等待 `_prisma_migrations` 表就绪。
- **KubeBlocks PostgreSQL（`${{ defaults.app_name }}-pg`）**：托管 `postgresql-16.4.0` 数据库，由幂等 `pg-init` Job 创建 `crawlseo` 数据库。

由于 CrawlSEO 在启动时强校验 `GOOGLE_CLIENT_ID` 与 `GOOGLE_CLIENT_SECRET`，两者作为必填模板输入参数暴露；`NEXTAUTH_SECRET` 通过 `${{ random(64) }}` 自动生成，用于签名会话并加密存储令牌。

## 常见使用场景

- **Google Search Console 分析**：跟踪点击、展示、查询词、CTR 与排名变化，并结合 AI 可见性指标分析。
- **技术站点审计**：由独立后台 Worker 爬取页面，检测死链、结构化数据、Open Graph 标签与 `llms.txt`。
- **Core Web Vitals 与告警**：定期检测页面性能，按需同步 Bing / DataForSEO 数据并发送 Webhook 或 SMTP 告警。
- **MCP 集成**：使用控制台生成的只读访问密钥将 Claude Code、Cursor 等 MCP 客户端接入 `/mcp`。

## CrawlSEO 托管依赖

### 部署依赖

- [CrawlSEO 官方网站](https://crawlseo.cloud/)
- [CrawlSEO GitHub 仓库](https://github.com/crawlseo/crawlseo)
- [CrawlSEO Docker Compose 参考](https://github.com/crawlseo/crawlseo/blob/v0.4.0/docker-compose.yml)
- [Google Cloud Console OAuth 凭据](https://console.cloud.google.com/)

## 实现细节

**架构组件：**

- **App Deployment（`${{ defaults.app_name }}`）**：单副本 CrawlSEO `0.4.0` Web 服务（端口 `3000`），探测 `GET /api/health`，前置 `wait-for-pg`。
- **Worker Deployment（`${{ defaults.app_name }}-worker`）**：单副本后台任务进程（`node worker.cjs`，`WORKER_MODE=worker`），前置 `wait-for-migrations`。
- **KubeBlocks PostgreSQL 集群（`${{ defaults.app_name }}-pg`）**：托管 `postgresql-16.4.0` 单副本数据库，由 KubeBlocks 自动管理最小权限 Pod RBAC，并使用 `openebs-backup` 上的 `1Gi` `ReadWriteOnce` 数据卷。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：使用 `postgres:16.4-alpine` 幂等创建 `crawlseo` 数据库。
- **Service 与 Ingress（`${{ defaults.app_name }}`）**：`ClusterIP` 端口 `80` -> `3000`，自动托管 TLS 证书的 HTTPS Ingress，请求体上限 `32m`，超时 `300s`。
- **App CR（`${{ defaults.app_name }}`）**：在 Sealos 工作台注册指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 的应用卡片。

**配置：**

- **镜像**：`ghcr.io/crawlseo/crawlseo:0.4.0@sha256:85ac3ba4eff5deeeb9df8eb0cd09353926ff29dfbafe0b2f8dd17e2d36ea42af`（支持 `amd64` 与 `arm64`，压缩体积约 145 MB）与辅助镜像 `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`（`IfNotPresent`）。
- **必填输入**：`google_client_id` 与 `google_client_secret`（Google OAuth 2.0 凭据，所需 scopes：`openid`、`email`、`profile`、`https://www.googleapis.com/auth/webmasters.readonly`）。
- **自动生成密钥**：`nextauth_secret`（`${{ random(64) }}`）用于签名会话并加密令牌，升级期间请保持稳定。
- **数据库连接**：`PG_HOST`、`PG_PORT`、`PG_USER` 与 `PG_PASSWORD` 均引自 `${{ defaults.app_name }}-pg-conn-credential`，拼装 `DATABASE_URL=postgresql://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/crawlseo`。
- **健康探针**：`app` 探测 `GET /api/health`（执行 PostgreSQL `SELECT 1` 后返回 `{"status":"ok",...}`）。
- **持久化**：PostgreSQL `data`（`1Gi` `ReadWriteOnce`，Prisma 迁移后共 24 张表）。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| CrawlSEO app（`${{ defaults.app_name }}`） | 100m | 1 | 25Mi | 256Mi | 无 |
| CrawlSEO worker（`${{ defaults.app_name }}-worker`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 初始化容器（`wait-for-pg`、`wait-for-migrations`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 数据库初始化 Job（`${{ defaults.app_name }}-pg-init`） | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL（`${{ defaults.app_name }}-pg`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |

Sealos 线上实测（2026-12-23）：初始 `1 CPU / 512Mi`（`app`）占用 `77.8MiB` 内存、冷启动节流 `35/100`；`500m / 256Mi`（`worker`）占用 `26.1MiB`、节流 `8/25`。收紧至 `1 CPU / 256Mi`（`app`）与 `500m / 128Mi`（`worker`）后，`app` 稳定在 `61.0MiB`（冷启动节流 `36/111`，累计 `3.27s`，`oom=0`，后续 54 个周期仅新增 `2` 次节流 / `0.33s`），`worker` 稳定在 `21.0MiB`（节流 `4/54`，`0.20s`，`oom=0`），`GET /api/health` 返回 `200` 且重启次数为 `0`。

## 为什么在 Sealos 上部署 CrawlSEO？

- **一键部署 Web + Worker**：同时创建前端服务、后台爬虫 Worker、KubeBlocks PostgreSQL `16.4.0`、初始化 Job、HTTPS Ingress 与应用卡片。
- **极低常驻开销**：`256Mi` app 与 `128Mi` worker 上限显著节省资源，并将爬虫任务与界面隔离。
- **数据完全自主掌控**：关键词、抓取报告与加密 Google 令牌全部存储在自有 PostgreSQL 数据库中。
- **自动 HTTPS**：托管 TLS 证书开箱满足 Google OAuth 回调域名的 HTTPS 要求。
- **按需弹性计费**：仅在执行大规模站点抓取时按需上调 Worker 资源。
- **Kubernetes 可观测性**：在隔离命名空间内直接查看 Prisma 迁移、Worker 日志与数据库状态。
- **Canvas 可视化运维**：按需在控制台补充 Bing、DataForSEO、PageSpeed 或 SMTP 等可选环境变量。
- **Sealos AI 对话**：排障时直接让内置助手检查 OAuth 回调地址、Worker 状态与数据库连接。

## 部署指南

1. 打开 [CrawlSEO 模板页面](https://sealos.io/products/app-store/crawlseo)，点击 **Deploy Now**（立即部署），填写 `google_client_id` 与 `google_client_secret`（可在 [Google Cloud Console](https://console.cloud.google.com/) 创建 OAuth 2.0 Client ID 并启用 Search Console API）。镜像拉取、PostgreSQL 启动、Prisma 迁移与 Worker 就绪通常在 2-3 分钟内完成。
2. 在 Sealos Canvas 中复制生成的公网域名，并将其 `https://<app-host>.<Sealos domain>/api/auth/callback/google` 添加到 Google OAuth 客户端的 **已授权重定向 URI**。
3. 点击 **CrawlSEO** 应用卡片，确认 `/login` 页面正常渲染。

## 首次登录与 OAuth 配置

- **访问入口**：`https://<app-host>.<Sealos domain>`（根路径以 `HTTP 307` 跳转至 `/login`）。
- **凭据来源**：仅支持 Google OAuth 2.0 登录（无本地账号密码或默认凭据）。部署时填入 `google_client_id` 与 `google_client_secret`，回调地址为 `https://<app-host>.<Sealos domain>/api/auth/callback/google`。
- **首登步骤**：
  1. 确认 `https://<app-host>.<Sealos domain>/api/auth/callback/google` 已加入 Google Cloud Console（可通过 `GET /api/auth/providers` 核对）。
  2. 打开 `https://<app-host>.<Sealos domain>/login` 并点击 **Continue with Google**。
  3. 授予只读 Search Console 权限后即可进入控制台添加站点。
- **预期未鉴权响应**：`GET /` 返回 `HTTP 307` 至 `/login`；`GET /api/health` 返回 `HTTP 200 {"status":"ok",...}`；`GET /api/auth/providers` 返回 `HTTP 200`；`GET /api/sites` 返回 `HTTP 401`；缺失路径返回 `HTTP 404`。本次线上验收使用占位 OAuth 凭据完成了启动、迁移、`/login` 渲染与鉴权拦截校验，实际 OAuth 授权登录需用户填入个人 Google 凭据。

## 扩缩容

常规使用保持 **PostgreSQL** 与 **app** 为 `1` 副本；如需并发抓取数千页面，可在 Sealos Canvas 中上调 `worker` 内存（`256Mi`-`512Mi`）或 CPU。若抓取历史数据超过 `1Gi`，可在线扩容 PostgreSQL `data` PVC。

## 故障排查

### 容器启动报 `Missing Google OAuth credentials`

- **现象**：Pod 启动即退出并报错 `Error: Missing Google OAuth credentials`。
- **处理**：请在 Sealos Canvas 中检查 `crawlseo` 与 `crawlseo-worker` 两个 Deployment 的 `GOOGLE_CLIENT_ID` 和 `GOOGLE_CLIENT_SECRET` 均已填写非空值。

### Google OAuth 提示 `redirect_uri_mismatch`

- **现象**：点击 **Continue with Google** 后在 Google 授权页报错。
- **处理**：访问 `GET https://<app-host>.<Sealos domain>/api/auth/providers`，将返回的 `callbackUrl`（`https://<app-host>.<Sealos domain>/api/auth/callback/google`）原样添加到 Google Cloud Console。

### 官方支持

- [CrawlSEO GitHub Issues](https://github.com/crawlseo/crawlseo/issues)
- [CrawlSEO README](https://github.com/crawlseo/crawlseo/blob/v0.4.0/README.md)

## 许可证

CrawlSEO 基于 [MIT 许可证](https://github.com/crawlseo/crawlseo/blob/v0.4.0/LICENSE) 开源发布。
