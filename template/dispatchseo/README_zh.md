# 在 Sealos 上部署和托管 DispatchSEO

DispatchSEO 是一款开源、可自托管的 SEO 工作台，集成 Google Search Console 跟踪、关键词研究、外链手册、内容排期、内置文档与 MCP 接口。本 Sealos 模板部署 DispatchSEO（`3926fea583125148786e5f0df4cbe95847fe0dc5`），配套 PostgREST `v12.2.12`、BusyBox `crond` 定时任务（`alpine:3.21`）、内嵌迁移 SQL ConfigMap（`setup.sql`）以及 KubeBlocks PostgreSQL `16.4.0` 数据库。

![DispatchSEO 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/dispatchseo/website-screenshot.webp)

## 关于 DispatchSEO 托管

DispatchSEO 由 Next.js 16 控制台与 API 服务组成，底层通过 PostgREST 访问 PostgreSQL。本模板完整还原核心自托管栈，且不依赖外部下载迁移脚本：

- **幂等 SQL 初始化（`${{ defaults.app_name }}-pg-init`）**：将固定版本（commit `3926fea583125148786e5f0df4cbe95847fe0dc5`）的 `supabase/migrations/setup.sql`（已实测兼容 PostgreSQL `16.4.0`）直接内嵌于 ConfigMap（`${{ defaults.app_name }}-sql`），创建 `dispatchseo` 数据库、初始化 45 张表与 25 个函数，并通知 PostgREST 刷新 schema 缓存。
- **PostgREST（`${{ defaults.app_name }}-postgrest`）**：运行 `postgrest/postgrest:v12.2.12`，通过 `wait-for-schema` 初始化容器确认 `projects` 表就绪后监听内部端口 `3000`。
- **定时任务（`${{ defaults.app_name }}-cron`）**：基于 `alpine:3.21` 运行 BusyBox `crond`（挂载 `${{ defaults.app_name }}-cron` ConfigMap），使用自动生成的 `CRON_SECRET` 定时请求 `http://${{ defaults.app_name }}:80` 上的 `daily-ranks`、`hourly-gsc`、`serp-collect`、`seo-dispatch`、`jobs` 与 `autopilot` 接口。
- **遥测与鉴权**：默认关闭匿名心跳遥测（`DISPATCHSEO_TELEMETRY=off`），并通过必填参数 `dashboard_password` 保护控制台（实例启动即进入 `/login` 鉴权态，避免暴露未授权的 `/setup` 页面）。

上游可选的 `dispatchseo-builder`（约 900 MB，内置 Claude/Codex 代理执行器）默认未纳入以保持轻量化，如需自动化写作可按需接入自有代理或外部工作流。

## 常见使用场景

- **SEO 站点接入与管理**：通过 7 步引导向导（`/onboarding`）接入目标域名，配置发布目标（GitHub 仓库或 WordPress）及 Search Console 凭据。
- **定时排名与 GSC 同步**：由内置 `cron` 容器携带 `CRON_SECRET` 自动触发 `/api/cron/*` 调度任务。
- **离线文档与配置**：在运行实例内的 `/docs` 路径直接查阅完整自托管文档。
- **AI / MCP 协作**：在控制台配置 API 密钥后接入兼容的 MCP 客户端。

## DispatchSEO 托管依赖

### 部署依赖

- [DispatchSEO 官方网站](https://dispatchseo.com)
- [DispatchSEO 官方文档](https://dispatchseo.com/docs)
- [DispatchSEO GitHub 仓库](https://github.com/NeoZi12/dispatchseo)
- [DispatchSEO 自托管指南](https://github.com/NeoZi12/dispatchseo/blob/main/docs/SELF_HOSTING.md)
- [DispatchSEO Docker Compose 参考](https://github.com/NeoZi12/dispatchseo/blob/main/docker-compose.yml)

## 实现细节

**架构组件：**

- **App Deployment（`${{ defaults.app_name }}`）**：单副本 Next.js 16 独立服务，监听容器端口 `3000`，探针访问 `GET /api/health`。
- **PostgREST Deployment（`${{ defaults.app_name }}-postgrest`）**：单副本 `postgrest/postgrest:v12.2.12`，监听内部端口 `3000`，配套 `wait-for-schema` 初始化容器与内部 `ClusterIP` Service（`${{ defaults.app_name }}-postgrest`）。
- **Cron Deployment（`${{ defaults.app_name }}-cron`）**：单副本 BusyBox `crond`（`alpine:3.21`），从 `${{ defaults.app_name }}-cron` 挂载定时任务与脚本。
- **KubeBlocks PostgreSQL 集群（`${{ defaults.app_name }}-pg`）**：托管 `postgresql-16.4.0` 单副本数据库，由 KubeBlocks 自动管理最小权限 Pod RBAC，并使用 `openebs-backup` 上的 `1Gi` `ReadWriteOnce` 数据卷。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：使用 `postgres:16.4-alpine` 幂等创建 `dispatchseo` 数据库并导入 ConfigMap `${{ defaults.app_name }}-sql` 中内嵌的 `setup.sql`。
- **ConfigMap**：`${{ defaults.app_name }}-sql`（固定版 `setup.sql`，约 176 KB）与 `${{ defaults.app_name }}-cron`（`crontab`、`hit.sh`、`entrypoint.sh`）。
- **Service 与 Ingress（`${{ defaults.app_name }}`）**：`ClusterIP` 端口 `80` -> `3000`，自动托管 TLS 证书的 HTTPS Ingress，请求体上限 `32m`，超时 `300s`。
- **App CR（`${{ defaults.app_name }}`）**：在 Sealos 工作台注册指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 的应用卡片。

**配置：**

- **镜像**：`ghcr.io/neozi12/dispatchseo:3926fea583125148786e5f0df4cbe95847fe0dc5@sha256:f6e614c7845d00433f73352c04fb66d2b3ac7acd00fb906b57490de03b889201`（压缩体积约 115 MB）、`docker.io/postgrest/postgrest:v12.2.12@sha256:5f4ce744539bbba786b4e24dbbd95bdb2a956dcf568c5374995a0ff4a68f5bd2`、`docker.io/library/alpine:3.21@sha256:bc21487101ae47172509130ee1092cc273a831968d64b617776d1f69c81e42ab` 与 `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`（`IfNotPresent`）。
- **输入参数**：必填 `dashboard_password`，用于登录控制台（`/login`）。
- **自动生成密钥**：`cron_secret`（`${{ random(48) }}`）保护 `cron` 与 `app` 之间的内部定时调用。
- **数据库连接**：`PG_HOST`、`PG_PORT`、`PG_USER` 与 `PG_PASSWORD` 均引自 `${{ defaults.app_name }}-pg-conn-credential`，拼装 `PGRST_DB_URI` 供 PostgREST 使用；`app` 通过 `POSTGREST_URL=http://${{ defaults.app_name }}-postgrest:3000` 访问数据层。
- **健康探针**：`app` 探测 `GET /api/health`（PostgREST 与 `projects` 表可达时返回 `200 {"ok":true}`）；`postgrest` 使用 `tcpSocket: 3000`。
- **持久化**：PostgreSQL `data`（`1Gi` `ReadWriteOnce`，初始化 45 张表、25 个函数）。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| DispatchSEO（`${{ defaults.app_name }}`） | 200m | 2 | 51Mi | 512Mi | 无 |
| PostgREST（`${{ defaults.app_name }}-postgrest`） | 50m | 500m | 12Mi | 128Mi | 无 |
| Cron（`${{ defaults.app_name }}-cron`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 初始化容器（`wait-for-schema`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 数据库初始化 Job（`${{ defaults.app_name }}-pg-init`） | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL（`${{ defaults.app_name }}-pg`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |

Sealos 线上实测（2026-12-23）：初始 `500m / 256Mi` 在 Next.js 负载下内存达到 `254.4MiB` 并产生 `80/203`（`39.4%`、`11.49s`）CFS 节流。在 `1 CPU / 512Mi` 下 SSR 峰值达 `341.6MiB`、节流 `48/164`（`29.3%`、`6.90s`）。最终 `2 CPU / 512Mi`（请求 `200m / 51Mi`）记录 `0/40` 次节流（`0ms`）、空闲内存 `229.8MiB`，零 OOMKilled、零重启。 `cron` 容器占用 `0.9MiB` 内存且节流 `0/3`。

## 为什么在 Sealos 上部署 DispatchSEO？

- **一键部署完整栈**：同时创建 Next.js 应用、PostgREST、BusyBox cron、内嵌 SQL 初始化 Job、KubeBlocks PostgreSQL `16.4.0`、HTTPS Ingress 与应用卡片。
- **离线完成数据库初始化**：`setup.sql` 直接内嵌在 ConfigMap 中，无需运行时拉取外部原始文件。
- **默认关闭遥测且强制鉴权**：默认设置 `DISPATCHSEO_TELEMETRY=off` 并在首启即启用 `DASHBOARD_PASSWORD`。
- **精简按需计费**：默认不包含可选的 900 MB 编码代理构建器容器，显著降低常驻资源开销。
- **持久化存储**：所有 SEO 项目、配置与历史指标统一保存在 `1Gi` `ReadWriteOnce` PostgreSQL 卷上。
- **自动 HTTPS**：为控制台、`/docs` 与 MCP 接口提供托管 TLS 证书。
- **Canvas 可视化运维**：直接在控制台填写 Search Console、DataForSEO、GitHub Token 等可选密钥、重启服务或调整配额。
- **Sealos AI 对话**：排障时直接让内置助手检查 cron 日志、PostgREST 缓存加载状态与数据库健康情况。

## 部署指南

1. 打开 [DispatchSEO 模板页面](https://sealos.io/products/app-store/dispatchseo)，点击 **Deploy Now**（立即部署）。
2. 填写强密码 `dashboard_password`（必填）。镜像拉取、PostgreSQL 启动、`setup.sql` 迁移导入、PostgREST 缓存加载与应用就绪通常在 2-3 分钟内完成。
3. 打开 Sealos Canvas，确认 `${{ defaults.app_name }}-pg` 为 `Running`，且 `app`、`postgrest` 与 `cron` 三个 Deployment 均为 `1/1 Ready`。
4. 点击 **DispatchSEO** 应用卡片（或访问 `https://<app-host>.<Sealos domain>`）进入登录页面。

## 首次登录与引导向导

- **访问入口**：`https://<app-host>.<Sealos domain>`（根路径返回 `HTTP 307` 至 `/login`）。
- **凭据来源**：单密码登录，使用部署时填写的 `dashboard_password` 原值（无默认密码、无独立用户名）。
- **首登步骤**：
  1. 打开公网地址进入 `/login`。
  2. 输入 `dashboard_password` 并点击 **Enter**。
  3. 自动进入 `/onboarding` 7 步站点引导向导，填写站点名称、域名与发布目标；可通过 `/docs` 查阅内置指南、通过 `/settings` 修改配置。
- **修改密码**：在 Sealos Canvas 中更新 `dispatchseo` Deployment 的 `DASHBOARD_PASSWORD` 环境变量并重启 Pod。
- **预期未鉴权响应**：`GET /` 返回 `HTTP 307` 至 `/login`；`GET /api/health` 返回 `HTTP 200 {"ok":true}`；未携带 `Authorization: Bearer <CRON_SECRET>` 访问 `GET /api/cron/jobs` 返回 `HTTP 401`。

## 扩缩容

请保持 **PostgreSQL** 与 **Cron** 为 **1 副本**，确保定时任务每个周期只触发一次。PostgREST 与 Next.js 应用均为无状态组件，可根据并发需求在 Sealos Canvas 中调整 CPU/内存限制或扩缩 PostgREST 副本数；当历史排名数据超过 `1Gi` 时，可在线扩容 PostgreSQL `data` PVC，既有数据会完整保留。

## 故障排查

### 冷启动阶段 `GET /api/health` 返回 `503`

- **现象**：启动探针日志短暂打印 `[health] database probe failed: TypeError: fetch failed`。
- **处理**：`app` 与 `pg-init`、`postgrest` 并行启动；待 `pg-init` 导入 `setup.sql` 且 PostgREST 加载完 45 个表/视图关系后，`/api/health` 会自动恢复为 `HTTP 200 {"ok":true}`。

### `256Mi` 内存下控制台响应超时

- **现象**：Next.js 16 SSR 内存达到 `254MiB+` 并在 `500m / 256Mi` 下出现卡顿。
- **处理**：请保留本模板调优后的 `2 CPU / 512Mi`（请求 `200m / 51Mi`）资源配置。

### 官方支持

- [DispatchSEO 官方文档](https://dispatchseo.com/docs)
- [DispatchSEO GitHub Issues](https://github.com/NeoZi12/dispatchseo/issues)

## 许可证

DispatchSEO 基于 [GNU Affero General Public License v3.0（AGPL-3.0）](https://github.com/NeoZi12/dispatchseo/blob/main/LICENSE) 开源发布。
