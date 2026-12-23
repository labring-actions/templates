# 在 Sealos 上部署和托管 TypeType

TypeType 是一款开源、无广告、可自托管的视频平台，支持在自有服务器上统一观看 YouTube、Twitch、NicoNico 与 BiliBili，并本地保存观看历史、播放列表与订阅。本 Sealos 模板部署 TypeType `1.24.1`（Web 前端、Go 后端、媒体下载器与 Playwright Token 服务），配套托管的 KubeBlocks PostgreSQL `16.4.0`、KubeBlocks Redis `7.2.7` 与可选私有 Sealos 对象存储（`enable_s3_storage`）。

![TypeType 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/typetype/website-screenshot.webp)

## 关于 TypeType 托管

TypeType 提供无追踪的 Web 界面及配套手机 / 电视客户端，所有账户与观看数据均保存在你自己的服务器中。

本模板遵循上游 `docker-compose.yml` 架构：

- **Web 前端（`${{ defaults.app_name }}`）**：官方 nginx 代理镜像（`1.24.1`），监听 `80` 端口并通过 Kubernetes 服务 FQDN（`<svc>.${{ SEALOS_NAMESPACE }}.svc.cluster.local`）转发请求至 `server`、`token` 与 `downloader`，避免 nginx `resolve` 指令忽略 `/etc/resolv.conf` 搜索域导致 `502`。
- **API 后端（`${{ defaults.app_name }}-server`）**：Go 服务（`typetype-server-go:1.24.1`），连接 PostgreSQL（`typetype` 库）与 KubeBlocks Redis（`7.2.7` 副本集，经 `DRAGONFLY_URL` 兼容接入）。
- **下载器（`${{ defaults.app_name }}-downloader`）**：媒体下载服务（`1.24.1`），使用 PostgreSQL（`typetype_downloader` 库）持久化任务。默认 `enable_s3_storage=false` 时采用 `StatefulSet` 挂载 `1Gi` `ReadWriteOnce` PVC（`STORAGE_BACKEND=local`，`STORAGE_MIN_FREE_BYTES=104857600`，`STORAGE_MIN_FREE_PERCENT=5`）；设为 `true` 时切换为无状态 `Deployment` 并接入私有 Sealos `ObjectStorageBucket`（`STORAGE_BACKEND=s3`）。
- **Token 服务（`${{ defaults.app_name }}-token`）**：Bun + Playwright 服务（`1.24.1`），无头运行（`YOUTUBE_REMOTE_LOGIN_HEADLESS=true`），监听 `8081` 端口。
- **KubeBlocks PostgreSQL（`${{ defaults.app_name }}-pg`）与 Redis（`${{ defaults.app_name }}-redis`）**：托管 `postgresql-16.4.0`（配套幂等 `pg-init` Job 创建 `typetype` 与 `typetype_downloader`）与 `redis-7.2.7` 副本集（`redis` + `redis-sentinel`）。

内部通信密钥（`youtube_internal_token`、`youtube_session_key`、`plugin_secret_key`）由 `${{ random(48) }}` 自动生成并通过环境变量注入。

## 常见使用场景

- **无广告私人观影**：在单一界面观看 YouTube、BiliBili 与 NicoNico，摆脱广告与算法追踪。
- **多端进度同步**：将 TypeType Android、Android TV、iOS 与 Apple TV 客户端连接到你的 HTTPS 实例域名，同步历史、订阅与歌单。
- **自托管媒体下载**：默认将下载产物保存在本地 `1Gi` PVC 中，或启用 `enable_s3_storage=true` 转存至私有 Sealos S3 对象存储桶。
- **家庭或小团队共用**：首个注册账户自动成为管理员，随后可在实例设置中管理开放注册与访客模式。

## TypeType 托管依赖

### 部署依赖

- [TypeType 官方网站](https://typetype.video/)
- [TypeType GitHub 仓库](https://github.com/TypeType-Video/TypeType)
- [TypeType 自托管文档](https://typetype-video.github.io/Docs-TypeType/)
- [TypeType Docker Compose 参考](https://github.com/TypeType-Video/TypeType/blob/main/docker-compose.yml)

## 实现细节

**架构组件：**

- **Web Deployment（`${{ defaults.app_name }}`）**：单副本 nginx 代理（端口 `80`），探测 `GET /api/version/web`。
- **Server Deployment（`${{ defaults.app_name }}-server`）**：单副本 Go API 后端（端口 `8080`），探测 `GET /health`，前置 `wait-for-pg`。
- **Downloader（`${{ defaults.app_name }}-downloader`）**：`enable_s3_storage=false` 时为单副本 `StatefulSet`（挂载 `1Gi` `ReadWriteOnce` PVC 至 `/app/data`），设为 `true` 时为无状态 `Deployment`（接入私有 `ObjectStorageBucket`）；探测端口 `18093` 的 `GET /health`，前置 `wait-for-pg-dl`。
- **Token Deployment（`${{ defaults.app_name }}-token`）**：单副本无头 Playwright 服务（端口 `8081`），探测 `GET /health`。
- **KubeBlocks PostgreSQL（`${{ defaults.app_name }}-pg`）**：托管 `postgresql-16.4.0`（`openebs-backup` 上 `1Gi` `ReadWriteOnce`）。
- **KubeBlocks Redis（`${{ defaults.app_name }}-redis`）**：托管 `redis-7.2.7` 副本集（`redis` + `redis-sentinel`，各 `1Gi` `ReadWriteOnce`）。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：使用 `postgres:16.4-alpine` 幂等创建 `typetype` 与 `typetype_downloader`。
- **Service 与 Ingress**：为 4 个工作负载创建内部 ClusterIP Service，并通过单个自动托管 TLS 的 HTTPS Ingress 暴露 `/`（请求体上限 `32m`，超时 `300s`）。

**配置：**

- **镜像（支持 `amd64` / `arm64` 双架构）**：
  - `ghcr.io/typetype-video/typetype:1.24.1@sha256:6e68f0482a7b26126c527f7be7a6860ab73c3d7e663fe342c0e7cfcdb5ceefc0`
  - `ghcr.io/typetype-video/typetype-server-go:1.24.1@sha256:9263b8d99c5610f925c8c2c4d674aa4619e708a1aeb230e55be061552e7739c7`
  - `ghcr.io/typetype-video/typetype-downloader:1.24.1@sha256:2be7a97f8d16481f2e16e1b8103165315f097d270bab03b685e820cfdd6548dd`
  - `ghcr.io/typetype-video/typetype-token:1.24.1@sha256:5f2caa09bd597bba0fa5b9ddfe3ca46c9a169c350e4e171e5f1cfbcfc88b3b1d`
  - 辅助镜像：`docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`
- **可选输入**：`enable_s3_storage`（布尔值，默认 `'false'`）。设为 `'true'` 后将自动创建私有 Sealos `ObjectStorageBucket` 并切换至 S3 存储（`S3_PATH_STYLE=true`，`S3_REGION=us-east-1`）。
- **自动生成密钥**：`youtube_internal_token`、`youtube_session_key` 与 `plugin_secret_key`（`${{ random(48) }}`），升级期间请保持不变。
- **数据库与 Redis 连接**：`typetype-server` 通过 `DATABASE_URL=jdbc:postgresql://$(PG_HOST):$(PG_PORT)/typetype`（搭配 `${{ defaults.app_name }}-pg-conn-credential` 中的用户名密码）与 `DRAGONFLY_URL=redis://default:$(REDIS_PASSWORD)@$(REDIS_HOST):$(REDIS_PORT)/0` 接入托管数据库与 Redis；`typetype-downloader` 的 Redis 客户端不传密码，故仅使用 PostgreSQL（`typetype_downloader`）持久化任务。
- **上游代理 FQDN**：`TYPETYPE_SERVER_HOST`、`TYPETYPE_TOKEN_HOST` 与 `TYPETYPE_DOWNLOADER_HOST` 必须使用完整 `<service>.${{ SEALOS_NAMESPACE }}.svc.cluster.local` 域名，因为 nginx `upstream ... resolve;` 会跳过 `/etc/resolv.conf` 搜索域。
- **出站代理（可选）**：若集群无法直连 `www.youtube.com`，可在 Sealos Canvas 中同时为 `server` 与 `token` 配置 `YOUTUBE_OUTBOUND_PROXY_URL`。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Web 代理（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | 无 |
| API 后端（`${{ defaults.app_name }}-server`） | 100m | 1 | 25Mi | 256Mi | 无 |
| 下载器（`${{ defaults.app_name }}-downloader`） | 50m | 500m | 12Mi | 128Mi | `1Gi` RWO PVC（本地模式）或私有 S3 桶 |
| Token 服务（`${{ defaults.app_name }}-token`） | 100m | 1 | 51Mi | 512Mi | 无（`ephemeral-storage: 256Mi/1Gi`） |
| 初始化容器与 `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL（`${{ defaults.app_name }}-pg`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |
| Redis（`${{ defaults.app_name }}-redis`，`redis` + `sentinel`） | 50m | 500m | 51Mi | 512Mi | 各 `1Gi` ReadWriteOnce（`openebs-backup`） |

Sealos 线上实测（2026-12-23，`enable_s3_storage=false`）：`web`（`500m/128Mi`）占用 `22.9MiB`（节流 `2/83`，`0.06s`，`oom=0`）；`downloader` 从 `1 CPU / 256Mi`（`6.2MiB`，`0/17`）收紧至 `500m / 128Mi`（`6.2MiB`，`0/6`，`oom=0`）；`token`（`1 CPU / 512Mi`）占用 `219.9MiB`（冷启动节流 `23/96`，`6.36s`，`oom=0`）；`server`（`1 CPU / 256Mi`，distroless Go 二进制）在 `789ms` 内启动（`GOMEMLIMIT=64MiB`，`305/305` 路由就绪）。

## 为什么在 Sealos 上部署 TypeType？

- **全栈一键部署**：同时编排前端、Go 后端、下载器、Playwright Token 服务、KubeBlocks PostgreSQL `16.4.0`、Redis `7.2.7`、HTTPS Ingress 与可选对象存储。
- **本地与 S3 自由切换**：默认本地 `1Gi` StatefulSet PVC 开箱即用；开启 `enable_s3_storage=true` 即可接入私有 Sealos 对象存储桶。
- **轻量化默认规格**：收紧至 `128Mi` 的 Web 与下载器以及 `256Mi` 的 Go 后端有效控制常驻成本。
- **自动 HTTPS**：部署完成即可安全接入手机与电视客户端。
- **集群 DNS 预适配**：内置完整 FQDN 规避 Kubernetes 中 nginx `resolve` 的 `502 Bad Gateway` 问题。
- **按需弹性扩缩容**：仅在重度下载场景按需提升下载器规格或存储容量。
- **Canvas 可视化运维**：集中管理出站代理、日志与存储扩容。
- **Sealos AI 对话**：随时通过内置助手排查上游连通性、Redis 连接与 Pod 日志。

## 部署指南

1. 打开 [TypeType 模板页面](https://sealos.io/products/app-store/typetype)，点击 **Deploy Now**（立即部署），默认保持 `enable_s3_storage` 为 `'false'` 使用本地 PVC（如需私有 Sealos 对象存储桶则设为 `'true'`）。镜像拉取、PostgreSQL 与 Redis 启动、数据库初始化及 4 个服务就绪通常在 2-3 分钟内完成（冷节点拉取 Playwright `token` 镜像约需 4-6 分钟）。
2. 在 Sealos Canvas 中等待全部工作负载状态变为 `Running` / `1/1`。
3. 点击 **TypeType** 应用卡片（或访问 `https://<app-host>.<Sealos domain>`）进入 Web 界面。

## 首次登录与管理员设置

- **访问入口**：`https://<app-host>.<Sealos domain>/login`（点击 **Sign in** -> **Create account**，或调用 `POST /api/auth/register`）。
- **凭据来源**：无默认账号密码。TypeType 会自动将首个注册账户设为管理员（见 `internal/api/auth.go` 中 `s.Auth.HasAdmin(ctx)` 校验）。
- **首登步骤**：
  1. 打开 `https://<app-host>.<Sealos domain>`，关闭版本更新弹窗，点击 **Sign in** -> **Create account**。
  2. 使用邮箱、显示名称与强密码注册（实测 `POST /api/auth/register` 返回 `HTTP 200` 与 JWT `accessToken`）。
  3. 确认左侧导航栏出现 **Admin** 入口，并可正常访问 `/subscriptions`、`/playlists`、`/history` 与 `/settings`。
- **实测接口响应**：`GET /api/version/web`、`/api/version/server`、`/api/version/token`、`/api/version/downloader`、`/api/instance` 与 `/api/services` 均返回 `HTTP 200`（版本 `1.24.1`，内置 YouTube、BiliBili、NicoNico）。

## 扩缩容

个人或小团队场景保持 **PostgreSQL**、**Redis**、`server` 与 `token` 为 `1` 副本。如需并发多个远程登录会话，可将 `token` 内存上调至 `1Gi`；如需大量离线下载，可扩容下载器 `vn-appvn-data` PVC 或开启 `enable_s3_storage=true`。

## 故障排查

- **`/api/*` 返回 `502 Bad Gateway`**：确认 `TYPETYPE_SERVER_HOST`、`TYPETYPE_TOKEN_HOST` 与 `TYPETYPE_DOWNLOADER_HOST` 包含 `.${{ SEALOS_NAMESPACE }}.svc.cluster.local`。nginx `upstream ... resolve;` 下使用短域名会解析失败。
- **`token` 日志报 `Cannot reach www.youtube.com: ECONNRESET`**：在无法直连 YouTube 的网络环境中属预期现象。请在 Sealos Canvas 中同时为 `server` 与 `token` 设置 `YOUTUBE_OUTBOUND_PROXY_URL` 指向可用代理。
- **下载器因磁盘空间不足拒绝任务**：本地模式已将 `STORAGE_MIN_FREE_BYTES` 设为 `104857600`（100MiB）、`STORAGE_MIN_FREE_PERCENT` 设为 `5` 以适配 `1Gi` PVC；存储大文件时请扩容 PVC 或开启 `enable_s3_storage=true`。
- **应用长时间等待数据库**：确认 `${{ defaults.app_name }}-pg-init` Job 已完成并在 PostgreSQL `16.4.0` 中创建了 `typetype` 与 `typetype_downloader` 两个数据库。

### 官方支持

- [TypeType GitHub Issues](https://github.com/TypeType-Video/TypeType/issues)
- [TypeType 官方文档](https://typetype-video.github.io/Docs-TypeType/)

## 许可证

TypeType 基于 MIT 许可证开源发布，详见 [TypeType LICENSE](https://github.com/TypeType-Video/TypeType/blob/main/LICENSE)。
