# 在 Sealos 上部署和托管 Skyvern

Skyvern 是一个开源浏览器自动化平台，使用 LLM 与计算机视觉在任意网站上构建、运行和运营 AI 驱动的自动化工作流。

![Skyvern 官网概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/skyvern/website-screenshot.webp)

## 关于 Skyvern 托管

此 Sealos 模板将固定版本的 Skyvern `v1.0.58` 后端、Skyvern UI 和带认证的 nginx 代理作为三个容器部署在一个单副本 StatefulSet 中。该栈包含 `openebs-backup` 上的三个 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、一个公网 HTTPS Ingress 和一个 Sealos App 入口。默认数据库为位于 `/data/skyvern.db` 的 SQLite。设置 `enable_postgresql=true` 会添加 KubeBlocks PostgreSQL `16.4.0` Cluster、PostgreSQL RBAC、一次性 `pg-init` Job、`wait-for-postgresql` 初始化容器和一个 `1Gi` PostgreSQL 卷。设置 `enable_s3_storage=true` 会创建四个私有 Sealos `ObjectStorageBucket`，分别存储产物、截图、浏览器会话和上传文件。

公网入口使用由必填部署输入 `ui_username` 和 `ui_password` 配置的 HTTP Basic Authentication。认证后浏览器会打开 `/discover`；线上验证覆盖了 `/discover`、`/agents`、`/runs`、`/schedules` 和 `/settings`，创建了 New Agent 工作流、进入 Studio，并启动了 Studio 的 Live 浏览器。后端、UI 和 nginx 的 Pod 日志保持干净，没有持续 5xx、traceback 或配置错误。模板不包含 LLM 供应商凭据，因此在 Settings → Custom LLMs 添加 Ollama、OpenRouter 或 OpenAI-compatible 供应商前，初始界面会显示 "LLM setup required"。

2026-12-20 的线上验证覆盖了默认 SQLite 与本地存储分支、带 `pg_trgm` 与 Alembic 迁移的 KubeBlocks PostgreSQL 分支，以及包含四个私有 Bucket、认证上传、SHA-256 匹配的预签名下载和匿名直连 Bucket 拒绝（`403`）的 S3 分支。最终资源配置为：后端请求 `400m` CPU / `204Mi` 内存、上限 `4` CPU / `2048Mi` 内存；Skyvern UI 请求 `200m` / `12Mi`、上限 `2` / `128Mi`；nginx 请求 `50m` / `12Mi`、上限 `500m` / `128Mi`。一个 77 次采样、持续 165.9 秒的线上窗口记录到后端 CPU 峰值 `2.5799` 核、内存峰值 `1576.09MiB`、CFS 限流 `11/1327`（`0.83%`），以及零 OOM、零重启、零 Ready 抖动。同一窗口中 UI 和 nginx 的 CFS 限流均为零。

## 常见使用场景

- **浏览器工作流自动化**：通过 LLM 驱动的可视化浏览器操作，运行定期的门户、后台、采购、理赔与报表流程。
- **AI 辅助表单填写与数据提取**：浏览 JavaScript 较重的网站、填写多步表单、提取结构化数据并通过可视化工作流构建器下载产物。
- **自托管自动化平台**：将工作流定义、运行记录、凭据、浏览器会话、截图和产物保存在自己的 Kubernetes 与存储控制范围内。
- **运营与合规团队**：面向技术和非技术操作人员构建可重复的浏览器流程，并提供运行历史、调度、Studio 检查和 Live 浏览器可见性。
- **私有 AI 自动化评估**：针对真实网站测试 Ollama、OpenRouter 或 OpenAI-compatible 模型，同时可选择 SQLite 或托管 PostgreSQL，以及本地存储或私有 S3 对象存储。

## Skyvern 托管依赖

- 一个可调度单副本 StatefulSet 的 Sealos 工作区：后端请求 `400m` CPU / `204Mi` 内存、上限 `4` CPU / `2048Mi` 内存；Skyvern UI 请求 `200m` / `12Mi`、上限 `2` / `128Mi`；nginx 请求 `50m` / `12Mi`、上限 `500m` / `128Mi`；并在 `openebs-backup` 上使用三个 `1Gi` ReadWriteOnce 卷。
- 公网 HTTP Basic Authentication 弹窗所需的必填部署输入 `ui_username` 和 `ui_password`。两个值都必须非空，且不能包含冒号或换行符。
- 可选的 `enable_postgresql=true` 分支会添加一个单副本 KubeBlocks PostgreSQL `16.4.0` Cluster、PostgreSQL RBAC 资源、一个 `pg-init` Job、一个 `wait-for-postgresql` 初始化容器，以及 `openebs-backup` 上的第四个 `1Gi` ReadWriteOnce 卷。该分支启用 `pg_trgm` 扩展，并在 Skyvern 启动前运行 Alembic 迁移。
- 可选的 `enable_s3_storage=true` 分支会创建四个私有 Sealos `ObjectStorageBucket` 资源（`<app_name>-artifacts`、`<app_name>-screenshots`、`<app_name>-browser-sessions` 和 `<app_name>-uploads`），并将其名称与对象存储凭据注入后端。
- 一个带 TLS 终止、HTTP/1.1 WebSocket 升级支持、`32m` 请求体和 300 秒代理超时的公网 HTTPS 主机名。根 Ingress 在同一生成主机上发布 SPA、REST API、上传路由、产物路由和浏览器流式流量。
- 一个支持 JavaScript 和 WebSocket 的现代浏览器，用于访问 Skyvern UI。真实智能体执行需要 Ollama、OpenRouter 或 OpenAI-compatible 端点等外部 LLM 供应商；此模板不包含 API Key 或模型凭据。
- 针对应用卷、可选 PostgreSQL 卷和可选对象存储 Bucket 的运维备份。请将 `/data` 与 `/app/.skyvern` 放入同一恢复集，以保证数据库记录、生成的凭据、API Key 和上传文件一致。

### 部署依赖

- [Skyvern 官网](https://www.skyvern.com) — 产品概览、使用场景、平台能力与云端产品。
- [Skyvern 文档](https://www.skyvern.com/docs/) — 产品概念、工作流指南、SDK、API 与凭据文档。
- [官方自托管概览](https://www.skyvern.com/docs/developers/self-hosted/overview) — 自托管模型、组件与运维指南。
- [官方 LLM 配置指南](https://www.skyvern.com/docs/self-hosted/llm-configuration) — Ollama、OpenRouter、OpenAI 与兼容模型的供应商设置。
- [Skyvern GitHub 仓库](https://github.com/Skyvern-AI/skyvern) — 源代码、问题跟踪、示例与发布历史。
- [Skyvern v1.0.58 发布](https://github.com/Skyvern-AI/skyvern/releases/tag/v1.0.58) — 与固定后端和 UI 镜像对应的发布版本。
- [官方 Docker Compose 文件](https://github.com/Skyvern-AI/skyvern/blob/v1.0.58/docker-compose.yml) — 上游 PostgreSQL、后端、UI、浏览器与产物服务拓扑。
- [后端 Dockerfile](https://github.com/Skyvern-AI/skyvern/blob/v1.0.58/Dockerfile) — 后端镜像构建与浏览器依赖定义。
- [UI Dockerfile](https://github.com/Skyvern-AI/skyvern/blob/v1.0.58/Dockerfile.ui) — Skyvern UI 与产物服务镜像定义。
- [Skyvern 许可证](https://github.com/Skyvern-AI/skyvern/blob/v1.0.58/LICENSE) — GNU Affero 通用公共许可证 v3.0。

## 实现细节

**架构组件：**

- **Template CR（`Template/skyvern`）**：声明 `Skyvern` 标题、官网 `https://www.skyvern.com`、GitHub 仓库、双语描述、Logo、官网截图、双语 README 链接、`ai` 与 `tool` 分类、生成的 `app_name`、`app_host` 与 `session_secret` 默认值，以及 `ui_username`、`ui_password`、`enable_postgresql` 和 `enable_s3_storage` 输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个加固副本，设置 `revisionHistoryLimit: 1`、`serviceName` 与生成的应用程序名一致，并将 Launchpad 最小与最大副本注解固定为 `1`。Pod 禁用 ServiceAccount Token 自动挂载、设置 60 秒终止宽限期、使用 `RuntimeDefault` seccomp、以 Pod 身份 `0:0` 与 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch` 运行，且不添加任何 Linux 能力。
- **Skyvern 后端容器（`${{ defaults.app_name }}`）**：运行 `public.ecr.aws/skyvern/skyvern:v1.0.58@sha256:3f01ecea4113f5b7f035f0ecc48bfe30e67e75a316d898455725671d564f94de`，使用 `imagePullPolicy: IfNotPresent`。它通过 `/etc/skyvern/start/start-backend` 使用 Skyvern 入口，监听 `0.0.0.0:8000`，管理数据库，以 `chromium-headful` 模式和 CDP 流式传输运行 Playwright Chromium 浏览器工作流，并存储凭据、产物、日志、视频、HAR 文件、下载文件和浏览器会话。
- **Skyvern UI 容器（`skyvern-ui`）**：运行 `public.ecr.aws/skyvern/skyvern-ui:v1.0.58@sha256:dff379fa3fd30c832844021db208d9a35c040af717e8b9ae32e102bd87c23050`，使用 `imagePullPolicy: IfNotPresent`。它在端口 `8080` 提供工作流构建器 SPA，在端口 `9090` 提供产物服务，并在启动前等待 `/app/.skyvern/credentials.toml` 和后端 `/api/v1/heartbeat` 端点可用。
- **Nginx 容器（`nginx`）**：以非 root UID/GID `101:101` 运行 `nginxinc/nginx-unprivileged:1.31.7-alpine-slim`，监听端口 `8088`。启动时它从 `ui_username` 和 `ui_password` 生成权限为 `0600` 的 `/tmp/.htpasswd`，为浏览器和产物路由终止 HTTP Basic Authentication，将 API 路由转发到后端，并暴露无需认证的 `/healthz` 端点。
- **应用 ConfigMap（`${{ defaults.app_name }}`）**：保存 `start-backend`、`start-ui`、`start-nginx` 和 nginx `default.conf`。这些脚本在启用 SQLite 时初始化 SQLite Schema 和 Alembic 状态，等待后端就绪与共享凭据，并在容器启动时生成 Basic Auth 文件。
- **应用持久卷声明（`vn-data`、`vn-appvn-skyvern`、`vn-devvn-shm`）**：在 `openebs-backup` 上使用三个 `1Gi` ReadWriteOnce 卷，分别挂载到 `/data`、`/app/.skyvern` 和 `/dev/shm`。`/data` 在默认模式下保存 SQLite 数据库 `/data/skyvern.db`，以及产物、视频、HAR 文件、日志、临时数据、下载文件、浏览器会话和本地凭据库的运行路径。`/app/.skyvern` 保存后端与 UI 共享的 `.env` 和 `credentials.toml`。`/dev/shm` 为有头 Chromium 浏览器提供共享内存。
- **可选的 KubeBlocks PostgreSQL Cluster 与 RBAC（`${{ defaults.app_name }}-pg`）**：在 `enable_postgresql` 为 `true` 时创建。它会生成名为 `<app_name>-pg` 的 `ServiceAccount`、`Role` 和 `RoleBinding`，以及使用 `postgresql-16.4.0` 的 `apps.kubeblocks.io/v1alpha1` `Cluster`：`clusterDefinitionRef: postgresql`、一个 `postgresql` 组件副本、`disableExporter: true`、`enabledLogs: [running]`、`switchPolicy.type: Noop`、`terminationPolicy: Delete`、优先 Pod 反亲和，以及 `data` 卷声明模板。
- **可选的 PostgreSQL 数据卷（`data`）**：KubeBlocks Cluster 在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，并创建 PVC `data-<app_name>-pg-postgresql-0`，用于保存 Skyvern 工作流、组织、任务与扩展数据。
- **可选的 `pg-init` Job（`${{ defaults.app_name }}-pg-init`）**：一个加固的一次性 `batch/v1` Job，以 UID/GID `70:70` 运行 `public.ecr.aws/docker/library/postgres:16.4-alpine`。它等待 PostgreSQL 就绪最多 300 次尝试，在缺失时创建 `skyvern` 数据库，并运行 `CREATE EXTENSION IF NOT EXISTS pg_trgm`。Job 使用 `backoffLimit: 5`、`activeDeadlineSeconds: 600` 和 `ttlSecondsAfterFinished: 300`。
- **可选的 `wait-for-postgresql` 初始化容器**：仅在 `enable_postgresql` 为 `true` 时加入 StatefulSet。它轮询 `skyvern` 数据库直到 `pg_extension` 中出现 `pg_trgm`，随后退出，使后端容器可以运行 Alembic 迁移并启动。
- **可选的私有对象存储 Bucket（`${{ defaults.app_name }}-artifacts`、`${{ defaults.app_name }}-screenshots`、`${{ defaults.app_name }}-browser-sessions`、`${{ defaults.app_name }}-uploads`）**：仅在 `enable_s3_storage` 为 `true` 时创建四个 `objectstorage.sealos.io/v1` `ObjectStorageBucket`。每个 Bucket 都使用 `policy: private` 并带有应用部署管理器标签。
- **可选的本地存储标记 ConfigMap（`${{ defaults.app_name }}-local-storage`）**：仅在 `enable_s3_storage` 为 `false` 时创建。它记录 `mode: local`，后端以 `SKYVERN_STORAGE_TYPE=local` 运行，并将产物相关文件保存在 `/data` 上。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 在端口 `80` 暴露命名端口 `http`，并将其转发到 nginx 容器的端口 `8088`。
- **根 Ingress（`${{ defaults.app_name }}`）**：使用平台证书 Secret 发布 `https://<app_host>.<Sealos domain>`，强制 TLS 跳转，使用 HTTP 后端协议，允许最大 `32m` 请求体，配置 `64k` 缓冲区和 `4 128k` 大客户端请求头，关闭代理缓冲，使用 HTTP/1.1，设置 300 秒代理读写超时，并将常见静态资源缓存 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：名为 `Skyvern` 的 `link` App，使用 `displayType: normal` 和生成的 HTTPS URL，提供 Launchpad、Desktop 与 Canvas 访问入口。
- **运行时清单**：SQLite 与本地存储分支创建一个包含三个容器的 StatefulSet、两个 ConfigMap、三个 PVC、一个 Service、一个 Ingress 和一个 App 入口。`enable_postgresql=true` 会增加一个 KubeBlocks `Cluster`、三个 RBAC 资源、一个 `pg-init` Job、一个 `wait-for-postgresql` 初始化容器和一个 PostgreSQL PVC。`enable_s3_storage=true` 会用四个私有 `ObjectStorageBucket` 替代本地存储标记 ConfigMap。模板不创建 Redis、消息队列或独立的自定义 Secret 资源。

**配置：**

- **固定镜像与监听端口**：后端 `public.ecr.aws/skyvern/skyvern:v1.0.58@sha256:3f01ecea4113f5b7f035f0ecc48bfe30e67e75a316d898455725671d564f94de` 监听端口 `8000`；UI `public.ecr.aws/skyvern/skyvern-ui:v1.0.58@sha256:dff379fa3fd30c832844021db208d9a35c040af717e8b9ae32e102bd87c23050` 监听端口 `8080` 和 `9090`；nginx `nginxinc/nginx-unprivileged:1.31.7-alpine-slim` 监听端口 `8088`；PostgreSQL 辅助镜像为 `public.ecr.aws/docker/library/postgres:16.4-alpine`。Service 将端口 `80` 映射到 nginx 端口 `8088`。
- **生成名称与公网 URL**：默认值会为 `app_name` 和 `app_host` 生成 `skyvern-${{ random(8) }}`，并生成映射到 `SECRET_KEY` 的 `64` 字符 `session_secret`。`SKYVERN_BASE_URL`、Ingress 主机、App URL、UI API `VITE_API_BASE_URL`、WebSocket `VITE_WSS_BASE_URL` 与产物 `VITE_ARTIFACT_API_BASE_URL` 均使用 `https://<app_host>.<Sealos domain>`。
- **Basic Authentication 输入**：`ui_username` 为必填项，默认值 `admin`；`ui_password` 为必填项，无默认值。两个值都必须非空，且不能包含冒号或换行符。`start-nginx` 会以权限 `0600` 将它们写入 `/tmp/.htpasswd` 并启动 nginx。缺失或无效的值会阻止 nginx 启动。
- **公网路由与认证边界**：通过根 Ingress，`/` 和 `/ui-session` 带 HTTP Basic Authentication 与 WebSocket 升级支持转发到 `127.0.0.1:8080` 的 UI；`/api/v1/internal/` 带 Basic Authentication 和回环客户端请求头转发到 `127.0.0.1:8000` 的后端；`/artifact/` 和 `/artifacts/` 带 Basic Authentication 转发到 `127.0.0.1:9090` 的 UI 产物服务，并将 `/artifacts/<path>` 重写为 `/artifact/<path>`；`/api/` 和 `/v1/` 不经过 nginx Basic Authentication，直接转发到后端，由 Skyvern 自身的 `x-api-key` 与会话 Token 校验保护，并启用 WebSocket 升级、关闭缓冲和 3600 秒代理超时；`/healthz` 无需认证并返回 HTTP `200` 与响应体 `ok`。匿名访问 `/` 返回 `401`；`/api/v1/organizations/me` 无 API Key 时返回 `403`，从 `/ui-session` 获取 Token 后返回 `200`。
- **请求与代理限制**：Ingress 允许 `32m` 请求体、关闭代理缓冲、使用 HTTP/1.1、设置 300 秒代理读写超时，并以 `64k` 缓冲请求头，同时提供 `4` 个 `128k` 大请求头缓冲区。Pod 内部 nginx 设置 `client_max_body_size 100m`，公网流量受 Ingress 的 `32m` 上限约束。
- **LLM 供应商配置**：模板不包含任何 LLM 供应商 Key 或默认模型。登录后，在 Settings → Custom LLMs 配置供应商前，界面会显示 "LLM setup required"；在此处可以添加 Ollama、OpenRouter 或 OpenAI-compatible 端点。
- **数据库模式输入**：`enable_postgresql` 是默认值为 `false` 的布尔输入。为 `false` 时，`DATABASE_BACKEND=sqlite`、`DATABASE_STRING=sqlite+aiosqlite:////data/skyvern.db`。为 `true` 时，`DATABASE_BACKEND=postgresql`、`DATABASE_STRING=postgresql+psycopg://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/skyvern`，连接字段从 Secret `<app_name>-pg-conn-credential` 读取。
- **SQLite 启动行为**：`start-backend` 包装脚本设置 `SKYVERN_ENV_FILE=/app/.skyvern/.env`，在 `DATABASE_STRING` 上确保 SQLite Schema，将 Alembic 标记到当前 head，设置 `ALLOWED_SKIP_DB_MIGRATION_VERSION` 为该 head，然后执行上游 Skyvern 入口。`start-ui` 包装脚本在启动 UI 服务前等待 `/app/.skyvern/credentials.toml` 和后端 `/api/v1/heartbeat`。
- **PostgreSQL 初始化**：`enable_postgresql` 为 `true` 时，KubeBlocks Cluster 以单副本运行 `postgresql-16.4.0`。`pg-init` 创建 `skyvern` 数据库和 `pg_trgm` 扩展；`wait-for-postgresql` 阻塞应用启动直到 `pg_trgm` 可查询；随后后端运行 Alembic 迁移并将工作流数据存入 PostgreSQL。
- **对象存储模式输入**：`enable_s3_storage` 是默认值为 `false` 的布尔输入。为 `true` 时，模板创建四个私有 Bucket，设置 `SKYVERN_STORAGE_TYPE=s3`，将 Secret `object-storage-key` 中的 `accessKey`、`secretKey` 和外部端点映射到 `AWS_ACCESS_KEY_ID`、`AWS_SECRET_ACCESS_KEY`、`AWS_ENDPOINT_URL` 和 `AWS_ENDPOINT_URL_S3`，并从每个 Bucket 的对象存储 Secret 映射 `AWS_S3_BUCKET_ARTIFACTS`、`AWS_S3_BUCKET_SCREENSHOTS`、`AWS_S3_BUCKET_BROWSER_SESSIONS` 和 `AWS_S3_BUCKET_UPLOADS`。为 `false` 时，`SKYVERN_STORAGE_TYPE=local`，本地文件保留在 `/data`。
- **运行时环境**：`ENV=local`、`SKYVERN_DEV_NO_RELOAD=true`、`LOG_LEVEL=INFO`、`PORT=8000`、`SKYVERN_TELEMETRY=false`、`BROWSER_TYPE=chromium-headful`、`BROWSER_STREAMING_MODE=cdp`、`ENABLE_CODE_BLOCK=true`、`CREDENTIAL_VAULT_TYPE=skyvern`、`ENABLE_LOCAL_CREDENTIAL_VAULT=true`、`AWS_REGION=us-east-1`。UI 使用 `VITE_BROWSER_STREAMING_MODE=cdp`、`VITE_ENABLE_LOG_ARTIFACTS=false`、`VITE_ENABLE_CODE_BLOCK=true`、`SKYVERN_API_BASE_URL=http://127.0.0.1:8000/api/v1` 和 `SKYVERN_CREDENTIALS_FILE=/app/.skyvern/credentials.toml`。
- **持久化存储路径**：`vn-data` 在 `/data` 挂载 `1Gi`；`vn-appvn-skyvern` 在 `/app/.skyvern` 挂载 `1Gi`；`vn-devvn-shm` 在 `/dev/shm` 挂载 `1Gi`；三者均使用 `openebs-backup`。后端路径包括 `/data/credential_vault`、`/data/videos`、`/data/har`、`/data/log`、`/data/artifacts`、`/data/temp`、`/data/downloads`、`/data/browser_sessions`，以及 SQLite 模式的 `/data/skyvern.db`。Chromium 浏览器二进制文件位于镜像内的 `/root/.cache/ms-playwright`。
- **健康探针**：后端在端口 `8000` 调用 `GET /api/v1/heartbeat`；startup 每 5 秒执行一次、失败阈值 `120`，readiness 每 10 秒执行一次、阈值 `3`，liveness 每 30 秒执行一次、阈值 `3`，超时均为 5 秒。UI 在端口 `8080` 调用 `GET /`；startup 每 5 秒执行一次、失败阈值 `60`，readiness 每 10 秒执行一次、阈值 `3`，liveness 每 30 秒执行一次、阈值 `3`，超时为 3 秒。Nginx 在端口 `8088` 调用 `GET /healthz`；startup 每 5 秒执行一次、失败阈值 `30`，readiness 每 10 秒执行一次、阈值 `3`，liveness 每 30 秒执行一次、阈值 `3`，超时为 3 秒。
- **运行时安全**：Pod 禁用 ServiceAccount Token 自动挂载、使用 `RuntimeDefault` seccomp，并以 Pod UID/GID `0:0`、`fsGroup: 1000` 运行。后端和 UI 容器以 `0:0` 运行，设置 `allowPrivilegeEscalation: false` 并丢弃全部 Linux 能力。Nginx 以非 root `101:101` 运行，设置 `allowPrivilegeEscalation: false` 并丢弃全部能力。PostgreSQL 初始化与 Job 容器以 `70:70` 运行，设置 `allowPrivilegeEscalation: false` 并丢弃全部能力。
- **时区**：模板未设置 `TZ` 变量，因此容器时间戳使用镜像默认时区。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Skyvern 后端容器（`${{ defaults.app_name }}`） | 400m | 4 | 204Mi | 2048Mi | 在 `openebs-backup` 上通过 `vn-data`（`/data`）、`vn-appvn-skyvern`（`/app/.skyvern`）和 `vn-devvn-shm`（`/dev/shm`）各使用 `1Gi` ReadWriteOnce |
| Skyvern UI 容器（`skyvern-ui`） | 200m | 2 | 12Mi | 128Mi | 共享 `openebs-backup` 上的 `vn-data`（`/data`）和 `vn-appvn-skyvern`（`/app/.skyvern`） |
| Nginx 容器（`nginx`） | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-postgresql` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL `16.4` `postgresql` 组件 | 50m | 500m | 51Mi | 512Mi | 通过 `data` 在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce |

2026-12-20 的资源调优使用了一个 77 次采样、持续 165.9 秒的线上窗口，覆盖冷启动、登录、创建工作流、启动 Studio Live 浏览器和页面导航。后端在 `45.649` 秒时就绪，记录到 CPU 峰值 `2.5799` 核（占 `4` 核上限的 `64.5%`）、内存峰值 `1576.09MiB`、CFS 限流 `11/1327`（`0.83%`）、零 OOM 终止、零重启和零 Ready 抖动；最后 60 秒 CPU 峰值为 `0.0448` 核。UI 在 `46.208` 秒时就绪，记录到 CPU 峰值 `0.7242` 核（占 `2` 核上限的 `36.2%`）、内存峰值 `60.78MiB`、CFS 限流 `0/282`、零 OOM 终止、零重启和零 Ready 抖动；最后 60 秒 CPU 峰值为 `0.0377` 核。Nginx 在 `1.125` 秒时就绪，记录到 CPU 峰值 `0.0282` 核（占 `500m` 上限的 `5.64%`）、内存峰值 `30.92MiB`、CFS 限流 `0/202`、零 OOM 终止、零重启和零 Ready 抖动；最后 60 秒 CPU 峰值为 `0.0233` 核。更早的调优运行淘汰了后端 `2` CPU 上限（峰值 `2.0226` 核）和 `3` CPU 上限（热缓存冷启动峰值 `2.8677` 核）、UI `500m` 上限（CFS 限流 `20.43%`）和 `1` CPU 上限（峰值 `0.7006` 核），以及 nginx `200m` 上限（CFS 限流 `24.24%`）。PostgreSQL 分支使用表中辅助容器与数据库资源配置完成了 Cluster 启动、`pg-init`、`wait-for-postgresql`、Alembic 迁移和 Pod 替换持久化验证。

## 为什么在 Sealos 上部署 Skyvern？

Sealos 将 Kubernetes 计算、持久存储、私有对象存储、公网 HTTPS 网络与应用运维整合到一个平台，适合运行自托管浏览器自动化：

- **一键部署**：在 [Sealos](https://sealos.io) 上通过一个模板创建 Skyvern 后端、Skyvern UI、nginx 代理、持久卷、Service、HTTPS Ingress、App 入口，以及可选的 KubeBlocks PostgreSQL 或私有对象存储资源。
- **托管 Kubernetes 基础**：在 Canvas 中检查 Pod、初始化容器、日志、事件、PVC、Job、Service、Ingress 和可选 KubeBlocks Cluster，同时让工作负载以加固的容器安全设置运行。
- **持久化自托管存储**：将工作流数据、凭据、浏览器会话、截图、下载文件、HAR 文件、视频和日志保存在 `openebs-backup` 支持的持久卷声明上。
- **私有 S3 对象存储选项**：创建四个私有 Sealos `ObjectStorageBucket`，自动注入凭据，用于产物、截图、浏览器会话和上传文件。
- **自动公网 HTTPS 与 WebSocket 路由**：获得托管 TLS 主机名、HTTP/1.1 WebSocket 代理、`32m` 请求体、300 秒浏览器与 API 代理超时和 Basic Authentication，无需单独维护反向代理。
- **按量使用资源**：从经过验证的请求与上限开始，监控实时 CPU、内存、CFS 限流和 PVC 使用量，并随着工作负载增长在 Canvas 中调整每个容器。
- **Canvas、AI 对话框与资源卡片**：在 Sealos 桌面中可视化操作整个栈、检查拓扑与日志、交互式调整资源，并在同一工作区管理持久化与网络。
- **开源自动化栈**：运行 AGPL-3.0 许可的 Skyvern `v1.0.58`，完全掌控数据驻留、模型、凭据、备份、升级和网络策略。

## 部署指南

1. 打开 [Skyvern 模板](https://sealos.io/products/app-store/skyvern) 并点击 **Deploy Now**。
2. 输入 HTTP Basic Authentication 所需的 `ui_username`（默认 `admin`）和 `ui_password`。可选设置 `enable_postgresql=true` 以使用 KubeBlocks PostgreSQL `16.4`，或设置 `enable_s3_storage=true` 以创建四个私有对象存储 Bucket；确认生成的 `app_name` 与 `app_host` 后提交部署。
3. 镜像拉取完成且 StatefulSet 就绪后，典型部署会在 2-3 分钟内完成。打开 Canvas 检查 StatefulSet、Pod、ConfigMap、PVC、Service、Ingress、App 入口，以及可选的 PostgreSQL 或对象存储资源。
4. 等待 Skyvern Pod 显示 `3/3 Running` 且重启次数为零，所有应用 PVC 显示 `Bound`，并且可选的 `<app_name>-pg` KubeBlocks Cluster 显示 `Running`、`<app_name>-pg-init` Job 已完成。验证公网健康端点和启动日志：

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc,configmap | grep <app-name>
kubectl -n <namespace> get cluster,job,objectstoragebucket | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
curl -fsS https://<app-host>.<Sealos domain>/healthz
```

健康端点返回 HTTP `200` 与响应体 `ok`。后端日志显示 Skyvern API 服务监听端口 `8000`，UI 日志显示 Web 应用和产物服务已就绪。

5. 在浏览器中打开 `https://<app-host>.<Sealos domain>/`，在 HTTP Basic Authentication 弹窗中输入 `ui_username` 和 `ui_password`，等待 `/discover` 加载。
6. 打开 Settings → Custom LLMs 添加 Ollama、OpenRouter 或 OpenAI-compatible 模型供应商，然后进入 `/agents`，点击 **New Agent** 创建工作流、进入 Studio 并启动 Studio Live 浏览器。检查 `/runs`、`/schedules` 和 `/settings` 以确认初始工作区可用。

## 登录与首次启动

Skyvern 在公网入口使用 HTTP Basic Authentication。用户名和密码直接来自必填的 `ui_username` 与 `ui_password` 部署输入；除 `ui_username` 的默认值 `admin` 外，模板不会创建单独的 Skyvern 账户、注册流程或预置凭据。

1. **打开公网 URL**：浏览 `https://<app-host>.<Sealos domain>/`。匿名请求 `/` 会返回 HTTP `401` 并显示浏览器的 Basic Authentication 弹窗。
2. **输入部署凭据**：按部署配置填写 `ui_username` 和 `ui_password`。两个值都必须非空，且不能包含冒号或换行符。
3. **进入工作区**：认证后浏览器会跳转到 `/discover`，页面显示 "What task would you like to accomplish?"。进入 `/agents` 可看到 **My Agents**，点击 **New Agent** 进入 Studio 工作流构建器。
4. **验证 Studio Live 浏览器**：在 Studio 中确认 Live 面板可见且可以启动浏览器会话。模板配置了 `chromium-headful` 与 CDP 流式传输，并挂载 `/dev/shm` 以保证浏览器稳定运行。
5. **配置 LLM 供应商**：如果界面显示 "LLM setup required"，打开 Settings → Custom LLMs，添加 Ollama、OpenRouter 或 OpenAI-compatible 供应商及其端点、API Key 和模型名称。智能体运行需要已配置的供应商。
6. **API 与产物认证**：浏览器 UI、`/ui-session`、`/api/v1/internal/`、`/artifact/` 和 `/artifacts/` 使用 HTTP Basic Authentication。调用 `/api/` 或 `/v1/` 的受保护 API 客户端使用 Skyvern 的 `x-api-key` 请求头。Skyvern 生成的 API 凭据保存在共享应用卷上的 `/app/.skyvern/credentials.toml`。
7. **凭据恢复**：没有基于邮件的密码重置流程。要轮换或恢复公网 Basic Authentication 密码，请更新 Skyvern 部署输入中的 `ui_password` 并滚动 StatefulSet，使 nginx 容器重新生成 `/tmp/.htpasswd`；保持相同 `app_name` 与 PVC 以保留数据。

## 使用 Skyvern

### 工作流构建器与 Studio 浏览器

通过 Basic Authentication 后，`/discover` 是入口工作区。线上验证依次导航了 `/discover`、`/agents`、`/runs`、`/schedules` 和 `/settings`，创建了 New Agent 工作流、进入 Studio，并启动了 Studio Live 浏览器。Run History 与 Schedules 页面通过同一认证 UI 会话加载，Settings 页面提供 Custom LLMs 与 API Key 管理。初始导航后检查 Pod 日志，确认没有重复 5xx 或 traceback。

### 模型配置

模板部署的 Skyvern 不包含供应商凭据，因此可以在栈健康后接入自己的模型账户。初始界面提示 "LLM setup required"。在 Settings → Custom LLMs 中添加 Ollama、OpenRouter 或 OpenAI-compatible 供应商，然后从 `/agents` 或 `/discover` 运行一个小型工作流，并在 `/runs` 中检查模型响应。将供应商 Key 保存在 Skyvern 配置或你的密钥管理流程中，并保留应用卷，使配置在 Pod 替换后仍然可用。

### 产物上传与私有对象存储

当 `enable_s3_storage=true` 时，后端将产物、截图、浏览器会话和上传文件写入四个私有 Sealos Bucket。线上验证通过 `/v1/upload_file` 上传文本文件，通过预签名 URL 下载得到 HTTP `200` 且 SHA-256 一致，删除对象返回 HTTP `204`，并确认匿名直连 Bucket 返回 HTTP `403`。上传请使用受支持的文件扩展名；验证版本对 `.bin` 上传返回 HTTP `415`，这是应用的扩展名白名单限制。当 `enable_s3_storage=false` 时，相同运行数据保留在 `/data` 持久卷上，并启用 `SKYVERN_STORAGE_TYPE=local`。

### 数据库模式与持久化检查

默认 SQLite 模式将记录保存在 `/data/skyvern.db`；线上验证创建了组织与工作流、替换 Pod，并确认两者仍然可用。启用 `enable_postgresql=true` 时，`pg-init` 创建 `skyvern` 数据库和 `pg_trgm` 扩展，`wait-for-postgresql` 确认扩展可用，后端运行 Alembic 迁移。线上验证确认 KubeBlocks PostgreSQL `16.4` Cluster 达到 `Running`、`pg-init` 成功、迁移完成、工作流创建成功，并且工作流在 Pod 替换后保留。

## 存储与持久化

Skyvern 通过以下卷与 Bucket 持久化状态：

- `vn-data-<app-name>-0`：`openebs-backup` 上的 `1Gi` ReadWriteOnce，挂载到后端和 UI 容器的 `/data`。它在 SQLite 模式下保存 `/data/skyvern.db`，以及本地运行目录 `/data/artifacts`、`/data/videos`、`/data/har`、`/data/log`、`/data/temp`、`/data/downloads`、`/data/browser_sessions` 和 `/data/credential_vault`。
- `vn-appvn-skyvern-<app-name>-0`：`openebs-backup` 上的 `1Gi` ReadWriteOnce，挂载到后端和 UI 容器的 `/app/.skyvern`。它保存 UI 与 API 集成使用的生成 `.env` 和 `credentials.toml`。
- `vn-devvn-shm-<app-name>-0`：`openebs-backup` 上的 `1Gi` ReadWriteOnce，挂载到后端容器的 `/dev/shm`，用于有头 Chromium 共享内存。
- `data-<app-name>-pg-postgresql-0`：当 `enable_postgresql=true` 时，在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce，保存 Skyvern 数据库表和 `pg_trgm` 扩展。
- 四个私有 `ObjectStorageBucket` 资源（当 `enable_s3_storage=true`）：`<app-name>-artifacts`、`<app-name>-screenshots`、`<app-name>-browser-sessions` 和 `<app-name>-uploads`。

备份时请将三个应用卷声明一起处理，并在启用时纳入 PostgreSQL 卷声明与对象存储 Bucket。`/app/.skyvern` 卷声明保存 UI 与后端通信所需的生成凭据；只恢复 `/data` 可能导致 UI 与后端不同步。验证恢复时，启动整个栈、确认 Pod 就绪、通过公网 URL 认证、在 `/agents` 打开已有工作流、检查 `/runs`，并读取已存储的产物或上传文件。在缩小或迁移卷之前，通过 Skyvern 或受支持的存储工具清理未使用的工作流与产物。如果 `openebs-backup` 支持扩容，可扩大单个卷声明并验证新容量；否则停止写入、执行一致性备份，并迁移到更大的卷声明或使用唯一名称的新部署。

## 扩缩容

此模板将 Skyvern StatefulSet 固定为一个副本，Launchpad 最小与最大副本均设为 `1`。默认 SQLite 数据库和三个 ReadWriteOnce 卷声明将应用状态绑定到一个写入 Pod；Chromium 浏览器会话与 Studio Live 流式传输也将运行时状态保留在后端 Pod 内。模板不包含 HorizontalPodAutoscaler。横向扩展需要上游支持的多实例设计，包括共享 PostgreSQL、共享对象存储、外部化浏览器 Worker 和会话路由。

垂直扩容可通过 Canvas 资源卡片或 `kubectl set resources` 完成。起始配置为：后端请求 `400m` CPU / `204Mi` 内存、上限 `4` CPU / `2048Mi` 内存；UI 请求 `200m` / `12Mi`、上限 `2` / `128Mi`；nginx 请求 `50m` / `12Mi`、上限 `500m` / `128Mi`；`wait-for-postgresql` 与 `pg-init` 请求 `50m` / `12Mi`、上限 `500m` / `128Mi`；PostgreSQL 请求 `50m` / `51Mi`、上限 `500m` / `512Mi`。每次只调整一个容器的一个资源层级，然后重复冷启动、Basic Auth 登录、`/discover` 与 `/agents` 导航、New Agent 工作流创建、Studio Live 浏览器启动和 60 秒稳定采样，同时检查 OOM 事件、重启、Ready 抖动、日志和 CFS 限流。

初始存储为三个应用卷声明共 `3Gi`，启用 PostgreSQL 时另加 `1Gi`。随着产物、视频、HAR 文件、日志、浏览器会话和下载文件积累，增加 `vn-data`；随着工作流历史和组织数据增长，增加 PostgreSQL 卷声明；当 Chromium 工作负载需要更多共享内存时，增加 `vn-devvn-shm`。启用 S3 模式时，监控四个私有 Bucket 并随着上传文件与浏览器会话增长扩展其用量配额。保留 `/app/.skyvern` 的备份并为凭据与环境状态预留容量。

## 故障排查

### Basic Authentication 拒绝凭据或返回 HTTP 401

公网 UI 与产物路由使用由 `ui_username` 和 `ui_password` 生成的 Basic Authentication。匿名请求 `/` 返回 `401` 属于预期行为，未携带 API Key 调用 `/api/` 或 `/v1/` 时，Skyvern 自身的认证层会返回 `403` 或 `401`。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c nginx --tail=200
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.spec.containers[?(@.name=="nginx")].env}'
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/
curl -fsS https://<app-host>.<Sealos domain>/healthz
```

确认 `ui_username` 和 `ui_password` 不含冒号或换行符，并且存在于 nginx 容器中。如果凭据已更改，请滚动 StatefulSet，使 `start-nginx` 重新生成 `/tmp/.htpasswd`。API 客户端需要从 UI 设置或 `/app/.skyvern/credentials.toml` 获取 Skyvern API Key，并通过 `x-api-key` 发送。

### Skyvern UI 持续未就绪或显示 "Unable to verify Skyvern API key"

UI 包装脚本在启动前等待 `/app/.skyvern/credentials.toml` 和后端 `/api/v1/heartbeat` 端点。共享卷缺失、后端启动失败或 SQLite 初始化错误都会导致 UI 等待或凭据不可用。

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=300
kubectl -n <namespace> logs <app-name>-0 -c skyvern-ui --tail=200
kubectl -n <namespace> get pvc | grep <app-name>
```

确认三个应用 PVC 均为 `Bound`、后端容器 Ready，并且可以通过 `vn-appvn-skyvern` 卷声明写入 `/app/.skyvern`。如果后端在初始化 SQLite 或运行迁移时失败，请检查日志中的数据库或 Alembic 错误，再删除失败 Pod 重试启动。

### PostgreSQL 模式卡在 `wait-for-postgresql` 或 `pg-init`

当 `enable_postgresql=true` 时，StatefulSet 等待 KubeBlocks PostgreSQL Cluster 和 `skyvern` 数据库暴露 `pg_trgm`。`pg-init` 创建数据库与扩展，并在 Job 限制内重试。

```bash
kubectl -n <namespace> get cluster,pod,job,pvc | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=200
kubectl -n <namespace> logs <app-name>-0 -c wait-for-postgresql --tail=200
kubectl -n <namespace> describe cluster <app-name>-pg
```

确认 `<app-name>-pg` Cluster 显示 `Running`、`data-<app-name>-pg-postgresql-0` PVC 为 `Bound`，且 Secret `<app-name>-pg-conn-credential` 存在。如果 `pg-init` 无法连接或无法创建 `pg_trgm`，检查 PostgreSQL Pod 日志和存储容量。如果 Job 耗尽 `backoffLimit`，解决数据库问题后使用相同 `app_name` 重新部署以重建 Job。

### S3 上传或产物访问失败

当 `enable_s3_storage=true` 时，后端需要四个私有 Bucket、有效的 `object-storage-key` 凭据和可访问的外部对象存储端点。匿名直连 Bucket 返回 `403` 属于预期行为，因为访问通过应用或预签名 URL 完成认证。验证版本会以 HTTP `415` 拒绝 `.bin` 等不受支持的扩展名。

```bash
kubectl -n <namespace> get objectstoragebucket | grep <app-name>
kubectl -n <namespace> get secret | grep -E 'object-storage-key|<app-name>'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=300 | grep -i -E 's3|bucket|upload|storage'
```

确认四个 Bucket 都存在，后端设置了 `SKYVERN_STORAGE_TYPE=s3`，并且存在分别对应 `<app-name>-artifacts`、`<app-name>-screenshots`、`<app-name>-browser-sessions` 和 `<app-name>-uploads` 的四个对象存储 Secret。如果 Bucket 或 Secret 缺失，请以 `enable_s3_storage=true` 重新部署，或切换到持久卷上的本地模式。

### Studio Live 浏览器崩溃或负载下 Pod 重启

后端以 Playwright 运行有头 Chromium，并使用 `/dev/shm` 与 `chromium-headful` 浏览器类型。浏览器密集型任务可能暴露共享内存不足、CPU 限流或内存压力。

```bash
kubectl -n <namespace> top pod <app-name>-0 --containers
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --previous --tail=300
kubectl -n <namespace> logs statefulset/<app-name> -c skyvern-ui --previous --tail=200
```

检查 `vn-devvn-shm-<app-name>-0` 是否为 `Bound`，查看 OOMKilled 事件与 CFS 限流，并每次只调整一个容器的一个资源层级。验证通过的配置为后端 `4` CPU / `2048Mi`、UI `2` CPU / `128Mi`、nginx `500m` CPU / `128Mi`。每次调整后重新执行登录、工作流创建、Studio Live 浏览器启动和 60 秒稳定采样。

### 智能体运行提示需要配置 LLM

Skyvern 执行任务需要 LLM 供应商。模板有意以无供应商凭据状态启动，因此全新部署在配置模型前会显示 "LLM setup required"。

在 Settings → Custom LLMs 中配置 Ollama、OpenRouter 或 OpenAI-compatible 端点，并确认端点 URL、API Key 和模型名称。在 `/discover` 运行一个小型任务，并在 `/runs` 中检查完成情况或供应商错误。替换 Pod 时保留 `/app/.skyvern` 与 `/data`，使已保存的配置和凭据继续可用。

### 获取帮助

- [Skyvern 自托管概览](https://www.skyvern.com/docs/developers/self-hosted/overview)
- [Skyvern LLM 配置](https://www.skyvern.com/docs/self-hosted/llm-configuration)
- [Skyvern GitHub Issues](https://github.com/Skyvern-AI/skyvern/issues)
- [Skyvern API 与文档](https://www.skyvern.com/docs/)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Skyvern 使用 [GNU Affero 通用公共许可证 v3.0](https://github.com/Skyvern-AI/skyvern/blob/v1.0.58/LICENSE) 许可。此 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
