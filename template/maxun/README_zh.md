# 在 Sealos 上部署和托管 Maxun

Maxun 是一个开源无代码网页数据平台，用于记录浏览器操作、抓取页面、爬取网站、执行搜索、监控页面变化，并通过智能提取、PostgreSQL、私有对象存储和 Playwright 浏览器运行时将网页转换为结构化数据。

![Maxun 官网首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/maxun/website-screenshot.webp)

## 关于 Maxun 托管

此 Sealos 模板部署固定版本的 Maxun `v0.1.2` 前端、后端、S3 兼容代理和 `v0.0.3` 浏览器服务，同时创建一个单副本 KubeBlocks PostgreSQL `16.4.0` Cluster 和一个私有 Sealos `ObjectStorageBucket`。模板包含三个单副本 Deployment（`frontend`、`backend` 和 `s3-proxy`）、一个单副本浏览器 StatefulSet、一个 `pg-init` Job、两个等待型 init 容器、两个 ConfigMap、四个 Service、四个 HTTPS Ingress 和一个 App 入口。PostgreSQL 在 `1Gi` ReadWriteOnce 卷上保存用户、机器人、运行记录、计划任务、API Key 与应用元数据；浏览器 StatefulSet 另外声明一个 `1Gi` 卷挂载到 `/dev/shm`。

公网入口加载 Maxun SPA，未登录访问会重定向至 `/login`。此模板不提供默认管理员或预置凭据；请访问 `/register`，使用邮箱和至少 6 位密码创建账号后登录。2026-12-20 的线上验证覆盖注册、登录、认证 API、生成 API Key、抓取与截图机器人、完整页面运行、私有截图上传与访问、仪表盘，以及从浏览器界面启动机器人运行。直接调用 API 创建的账号没有预置示例机器人，因此模板不依赖示例数据；请在界面或 SDK 中自行创建机器人。

后端通过内部 S3 兼容代理将运行输出写入私有 Sealos Bucket。只有 `/maxun-public/maxun-run-screenshots/` 下的 GET 与 HEAD 请求会对公网开放，用于返回截图；匿名访问 Bucket 本身仍保持私有，认证上传使用部署生成的对象存储凭据，不存在的公开对象返回 HTTP `404`。模板不包含 LLM 提供商密钥。AI 提取与智能体功能需要外部提供商或模型端点，文档 OCR 会在首次运行时从 GitHub 托管媒体下载 PaddleOCR 模型。

最终验证的资源档位：前端请求 `50m` CPU / `12Mi` 内存、上限 `500m` CPU / `128Mi` 内存；后端请求 `100m` / `51Mi`、上限 `1` CPU / `512Mi`；浏览器请求 `100m` / `25Mi`、上限 `1` CPU / `256Mi`；S3 代理请求 `50m` / `12Mi`、上限 `500m` / `128Mi`。在 170 次采样、228.32 秒的最终实例窗口中，四个应用容器均无 OOM、无重启、无 Ready 抖动，最后 60 秒窗口内 CFS 限流周期为 `0`。

## 常见使用场景

- **无代码网页抓取与结构化提取**：记录浏览器操作或用自然语言描述目标，将网页转换为可复用的 JSON、CSV 等结构化输出。
- **可复用的网页转 Markdown 流程**：将文档、文章和产品页面转换为 Markdown、HTML、文本、链接或截图，供 LLM 和 RAG 系统使用。
- **站点爬取与网页搜索任务**：爬取多个页面或运行基于搜索的机器人，为后续处理收集结果页与内容。
- **网站变化监控**：定时执行任务，对比多次运行输出，并在页面发生变化时触发 Webhook 或集成通知。
- **自托管数据运营与 AI 集成**：在自有 Kubernetes 命名空间内保存浏览器会话、运行历史、截图与文档提取结果，同时连接自有 LLM 提供商、SDK 或 MCP 客户端。

## Maxun 托管依赖

- 一个能够调度三个单副本 Deployment、一个单副本 StatefulSet、一个 KubeBlocks PostgreSQL `16.4.0` Cluster 以及短期辅助 Job 的 Sealos 工作区，资源请求与上限见[资源分配](#资源分配)。
- 在 `openebs-backup` 上提供两个 `1Gi` ReadWriteOnce 卷：一个 PostgreSQL `data` 卷，以及由浏览器 StatefulSet 声明的 `/dev/shm` 卷。
- 一个由平台管理的 Sealos 对象存储 Bucket，以及平台生成的 `object-storage-key` Secret 和按 Bucket 生成的 Secret。模板始终创建一个私有 Bucket，且不会直接暴露该 Bucket。
- 一个支持 TLS 和 `/socket.io` WebSocket 转发的公网 HTTPS 域名。模板在同一域名下分别路由前端、认证 API、Socket.IO 信令和只读截图访问。
- 后端与浏览器 Pod 能够出站访问目标网站，以及必要的 GitHub、模型提供商或其他 OpenAI 兼容端点。浏览器 WebSocket 与健康检查端口仅通过内部 ClusterIP Service 暴露，不发布到 Ingress。
- 至少一个外部 LLM 提供商用于 AI 提取、智能查询或智能体运行。Maxun 支持 Anthropic、OpenAI、Ollama，以及 Qianfan、OpenRouter、DeepSeek 和自定义 OpenAI 兼容端点。
- 对公开注册作出运维决策：`v0.1.2` 的 `/register` 对任何可访问该 URL 的用户开放，且没有邮箱验证。私有部署应通过网络或身份代理保护入口，并在广泛分享前审查用户。
- 对 PostgreSQL 卷和私有对象存储 Bucket 进行备份。数据库记录与存储的文档/截图需要组成一致的恢复集。

### 部署依赖

- [Maxun 官网](https://www.maxun.dev/) — 产品概览、功能列表与托管服务入口。
- [Maxun 文档](https://docs.maxun.dev/) — 机器人、API、SDK、CLI、MCP 与自托管文档。
- [官方 Docker 安装指南](https://docs.maxun.dev/installation/docker) — Docker Compose 部署、数据库、对象存储与浏览器依赖。
- [环境变量参考](https://docs.maxun.dev/installation/environment_variables) — 后端、前端、数据库、存储与提供商配置。
- [Maxun GitHub 仓库](https://github.com/getmaxun/maxun) — 源代码、发布历史、Issue 与贡献指南。
- [Maxun v0.1.2 发布](https://github.com/getmaxun/maxun/releases/tag/v0.1.2) — 与固定前后端镜像对应的版本。
- [官方 Docker Compose 文件](https://github.com/getmaxun/maxun/blob/v0.1.2/docker-compose.yml) — 上游 PostgreSQL、MinIO/Silo、后端、前端与浏览器拓扑。
- [浏览器 Dockerfile](https://github.com/getmaxun/maxun/blob/v0.1.2/browser/Dockerfile) — Playwright Chromium 与 stealth 浏览器服务镜像定义。
- [Maxun SDK 文档](https://docs.maxun.dev/category/sdk) — 通过代码创建机器人、执行运行与获取输出。
- [Maxun API 参考](https://docs.maxun.dev/category/api-reference) — REST API、认证与输出格式文档。
- [Maxun 许可证](https://github.com/getmaxun/maxun/blob/v0.1.2/LICENSE) — GNU Affero General Public License v3.0。

## 实现细节

**架构组件：**

- **Template CR（`Template/maxun`）**：声明 `Maxun` 标题、官网 `https://www.maxun.dev/`、GitHub 仓库、中英文描述、Logo、官网截图、中英文 README 链接、`ai` 与 `tool` 分类、自动生成的 `app_name` 与 `app_host` 默认值，以及四个自动生成的密钥默认值（`jwt_secret`、`encryption_key`、`session_secret`、`browser_service_token`）。模板不定义面向用户的输入，所有运行时凭据和 URL 均在部署时生成。
- **私有 ObjectStorageBucket（`${{ defaults.app_name }}`）**：申请一个 `policy: private` 的 Sealos 对象存储 Bucket。模板将其标记为应用部署管理资源，并通过平台生成的 Secret 提供访问凭据和 Bucket 名称。
- **KubeBlocks PostgreSQL Cluster 与 RBAC（`${{ defaults.app_name }}-pg`）**：创建 ServiceAccount、Role、RoleBinding 和一个 `apps.kubeblocks.io/v1alpha1` Cluster，使用 `postgresql-16.4.0`、`clusterDefinitionRef: postgresql`、一个 `postgresql` 组件副本、`disableExporter: true`、`enabledLogs: [running]`、`switchPolicy.type: Noop`、`terminationPolicy: Delete`、优先 Pod 反亲和与 SharedNode 租户策略。Cluster 通过 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷模板创建 PVC `data-<app_name>-pg-postgresql-0`。
- **PostgreSQL 初始化 Job（`${{ defaults.app_name }}-pg-init`）**：使用 `public.ecr.aws/docker/library/postgres:16.4-alpine` 作为 UID/GID `70:70` 运行的加固型一次性 `batch/v1` Job。它等待 `pg_isready` 成功、验证连接，并在数据库 `maxun` 不存在时创建该数据库。Job 设置 `backoffLimit: 5`、`activeDeadlineSeconds: 600` 与 `ttlSecondsAfterFinished: 300`。
- **应用 ConfigMap（`${{ defaults.app_name }}`）**：保存前端启动脚本。脚本将 `/app/build` 复制到 `/tmp/maxun-build`，用运行时 `BACKEND_URL` 替换构建时的 `__VITE_BACKEND_URL__` 占位符，然后以 `HOME=/tmp` 在 `5173` 端口执行 `serve -s`。
- **S3 兼容代理 ConfigMap（`${{ defaults.app_name }}-s3-proxy`）**：保存 `server.js`，这是一个使用 `minio` 客户端访问 `object-storage.objectstorage-system.svc.cluster.local:80` 的 Node.js 代理。它将 `maxun-run-screenshots/<key>`、`maxun-documents/<key>` 等逻辑 Bucket 路径映射到单个私有 Bucket，请求体超过 `64MiB` 时返回 HTTP `413`，提供 `/healthz`，对私有 Bucket/Object 操作要求包含已配置 Access Key 的 AWS4-HMAC-SHA256 Authorization 头，并且只允许对 `/maxun-public/maxun-run-screenshots/...` 执行 GET/HEAD，响应带 `Cache-Control: private, max-age=300`。
- **前端 Deployment（`${{ defaults.app_name }}`）**：以 UID/GID `1000:1000` 运行一个加固副本 `getmaxun/maxun-frontend:v0.1.2@sha256:dd1cb448dc8e0024a03e0fea03d5219d6e5de09aac980c5afbd811b742889e7a`，使用 `RuntimeDefault` seccomp，不挂载 ServiceAccount Token，并将 ConfigMap 以只读 subPath 挂载到 `/app/frontend/start.sh`。监听命名端口 `http`（`5173`）。
- **后端 Deployment（`${{ defaults.app_name }}-backend`）**：以加固容器运行一个 `getmaxun/maxun-backend:v0.1.2@sha256:14a97c16987eb99507be029d97cff3e2a62e45cd7c4c691094f8557c5f440cb6` 副本，监听 `8080`。Pod 先运行 `wait-for-postgresql` 和 `wait-for-s3-proxy` 两个 init 容器，再启动 Maxun API 服务、Graphile Worker 运行器和数据库计划任务进程。环境变量注入 PostgreSQL 连接、S3 Bucket/凭据、JWT/加密/会话密钥、浏览器服务 Token 与浏览器端点。
- **S3 代理 Deployment（`${{ defaults.app_name }}-s3-proxy`）**：使用相同的 `getmaxun/maxun-backend:v0.1.2` 镜像运行一个加固副本，命令为 `node /app/s3-proxy/server.js`，监听 `8080`。它将生成的代理脚本以只读方式从 S3 代理 ConfigMap 挂载，并通过内部 Service `<app_name>-s3-proxy` 暴露。
- **浏览器 StatefulSet（`${{ defaults.app_name }}-browser`）**：以 UID/GID `1000:1000`、`RuntimeDefault` seccomp 且不挂载 ServiceAccount Token 的方式运行一个 `getmaxun/maxun-browser:v0.0.3@sha256:35a43529c97b5b41aa49d5d18d10ee25abe7f1ae09c2170aa0ee5b22a5be0e63` 副本。它通过 `playwright-extra` 启动带 stealth 插件的 Chromium，监听 WebSocket 端口 `3001` 和健康检查端口 `3002`，并声明一个挂载到 `/dev/shm` 的 `1Gi` ReadWriteOnce 卷。
- **PostgreSQL 与对象存储辅助容器**：`wait-for-postgresql` 使用 `public.ecr.aws/docker/library/postgres:16.4-alpine` 轮询数据库 `maxun`；`wait-for-s3-proxy` 使用 Maxun 后端镜像轮询代理 `/healthz`；`pg-init` 创建 `maxun` 数据库。除 PostgreSQL 客户端以 UID/GID `70:70` 运行外，其他 init 容器均以 UID/GID `1000:1000` 非 root 运行。
- **应用 Service**：四个 ClusterIP Service 分别暴露 `<app_name>` 的 `80 -> 5173`、`<app_name>-backend` 的 `80 -> 8080`、`<app_name>-s3-proxy` 的 `80 -> 8080`，以及 `<app_name>-browser` 的 `3001 -> ws` 与 `3002 -> health`。
- **公网 Ingress**：四个 TLS Ingress 使用生成的域名与 `${{ SEALOS_CERT_SECRET_NAME }}`，强制跳转 HTTPS，允许 `32m` 请求体，并设置 300 秒代理超时。`<app_name>` 将 `/` 转发到前端；`<app_name>-backend` 将 `/auth`、`/storage`、`/record`、`/workflow`、`/robot`、`/proxy`、`/api-docs`、`/api` 与 `/webhook` 转发到后端；`<app_name>-backend-ws` 将 `/socket.io` 以 WebSocket 协议转发并设置 3600 秒超时；`<app_name>-s3-proxy` 将 `/maxun-public` 转发到内部 S3 代理。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建一个 `link` 类型、名称为 `Maxun`、`displayType: normal` 的 App，使用生成的 HTTPS URL，使模板出现在 Launchpad、Desktop 与 Canvas。
- **运行时资源清单**：一个 `Template`、一个私有 `ObjectStorageBucket`、一个带三个 RBAC 资源的 KubeBlocks `Cluster`、一个 `pg-init` Job、两个 ConfigMap、三个 Deployment、一个 StatefulSet、两个持久化卷、四个 Service、四个 Ingress 与一个 App 入口。模板不创建独立 Secret、Redis、消息队列、CronJob 或 HorizontalPodAutoscaler。

**配置：**

- **固定镜像与监听端口**：前端 `getmaxun/maxun-frontend:v0.1.2@sha256:dd1cb448dc8e0024a03e0fea03d5219d6e5de09aac980c5afbd811b742889e7a` 监听 `5173`；后端与 S3 代理 `getmaxun/maxun-backend:v0.1.2@sha256:14a97c16987eb99507be029d97cff3e2a62e45cd7c4c691094f8557c5f440cb6` 监听 `8080`；浏览器 `getmaxun/maxun-browser:v0.0.3@sha256:35a43529c97b5b41aa49d5d18d10ee25abe7f1ae09c2170aa0ee5b22a5be0e63` 监听 WebSocket `3001` 与健康检查 `3002`；PostgreSQL 辅助镜像为 `public.ecr.aws/docker/library/postgres:16.4-alpine`。
- **生成名称与公网 URL**：默认值为 `app_name` 和 `app_host` 生成 `maxun-${{ random(8) }}`。`PUBLIC_URL`、`BACKEND_URL`、`VITE_BACKEND_URL`、`VITE_PUBLIC_URL`、`MINIO_PUBLIC_URL`、四个 Ingress 主机以及 App URL 均解析为 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。
- **生成的安全值**：`jwt_secret`、`encryption_key`、`session_secret` 在 `spec.defaults` 中生成 64 位小写十六进制值；`browser_service_token` 同样自动生成并在后端与浏览器 StatefulSet 间共享，确保只有认证后端请求能获取 Playwright WebSocket 端点。模板中不存在硬编码凭据。
- **认证与注册**：Maxun 没有默认账号。访问者在 `/register` 使用邮箱和至少 6 位密码注册；后端哈希保存密码、创建用户、签发 JWT，并设置 HttpOnly `token` Cookie。`POST /auth/login` 和 `POST /auth/register` 会拒绝无效邮箱、缺失字段、过短密码和重复账号。`v0.1.2` 没有邮箱验证或自助密码重置端点。
- **API Key 认证**：登录后，`POST /auth/generate-api-key` 为账号生成一个 32 位 API Key，`GET /auth/api-key` 返回该 Key，`DELETE /auth/delete-api-key` 删除后可以重新生成。API 客户端通过 `x-api-key` 发送密钥。公网 Swagger UI 位于 `/api-docs`，实际调用需要 API Key。
- **数据库初始化**：KubeBlocks PostgreSQL `16.4.0` 运行一个副本并使用 `1Gi` 卷。`pg-init` 创建 `maxun` 数据库；后端从 KubeBlocks 管理的 Secret `<app_name>-pg-conn-credential` 读取 `DB_HOST`、`DB_PORT`、`DB_USER`、`DB_PASSWORD`，设置 `DB_NAME=maxun` 与 `DB_SSL=false`，并在启动时同步模型结构。
- **浏览器运行时**：`BROWSER_WS_HOST=<app_name>-browser`、`BROWSER_WS_PORT=3001`、`BROWSER_HEALTH_PORT=3002`、`PLAYWRIGHT_BROWSERS_PATH=/ms-playwright` 与共享的 `BROWSER_SERVICE_TOKEN` 连接后端与浏览器 StatefulSet。浏览器镜像以无头模式启动 Chromium，并传入 `--no-sandbox`、`--disable-gpu`、`--disable-dev-shm-usage`、stealth 指纹参数与 `HOME=/tmp`。
- **对象存储**：后端设置 `MINIO_ENDPOINT=<app_name>-s3-proxy`、`MINIO_PORT=80`、来源为 Secret `object-storage-key-<SERVICE_ACCOUNT>-<app_name>` 的 `S3_BUCKET`、来自 `object-storage-key` 的 `S3_ACCESS_KEY_ID` 与 `S3_SECRET_ACCESS_KEY`、兼容逻辑 Bucket `maxun`、`DOCUMENT_BUCKET_NAME=maxun-documents`，以及 `MINIO_PUBLIC_URL=https://<app_host>.<domain>/maxun-public`。代理内部访问 `object-storage.objectstorage-system.svc.cluster.local:80`。
- **公网与内部路由**：`/` 提供 SPA；`/auth`、`/api`、`/webhook`、`/storage`、`/record`、`/workflow`、`/robot`、`/proxy`、`/api-docs` 提供后端 API；`/socket.io` 承载 Socket.IO WebSocket；`/maxun-public/maxun-run-screenshots/...` 提供只读截图。浏览器 Service（`3001`/`3002`）和 S3 代理 `/healthz` 仅集群内部可达，不单独发布到 Ingress。
- **健康探针**：前端与后端使用 HTTP `GET /`，超时 3 秒。前端启动探针每 5 秒执行、失败阈值 `30`；后端每 5 秒、失败阈值 `40`；就绪探针每 10 秒执行、阈值 `3`；存活探针每 30 秒执行、阈值 `3`。S3 代理调用 `GET /healthz`；浏览器调用端口 `3002` 的 `GET /health`，启动失败阈值 `40`。PostgreSQL 由 KubeBlocks 管理探针，在线 Pod 显示 `4/4` 组件就绪。
- **启动、时区与遥测**：后端设置 `NODE_ENV=production`、`TZ=Asia/Shanghai`、`MAXUN_TELEMETRY=false`、`LOGS_PATH=/tmp`、`HOME=/tmp`、`CI=true` 与 `CONTAINER=true`。前端在容器启动时重写 Vite 后端 URL。`v0.1.2` 启动日志提示 `/app/crontab` 未找到且 OS cron 被禁用，计划任务实际由 PostgreSQL 驱动的计划任务进程执行。
- **持久化路径**：`data-<app_name>-pg-postgresql-0` 是 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷，作为 PostgreSQL 数据目录；`vn-devvn-shm-<app_name>-browser-0` 是 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷，挂载到浏览器 Pod 的 `/dev/shm`。其他应用容器保持代码与运行时文件在镜像或 `/tmp` 中。
- **运行时安全**：所有工作负载 Pod 均禁用 ServiceAccount Token 自动挂载，以非 root 运行，设置 `allowPrivilegeEscalation: false`，丢弃所有 Linux Capability，并启用 `RuntimeDefault` seccomp。前端、后端、S3 代理与浏览器使用 UID/GID `1000:1000` 与 `fsGroup: 1000`；PostgreSQL 辅助容器使用 UID/GID `70:70`。只有 KubeBlocks Cluster 会临时创建自身的 ServiceAccount、Role 与 RoleBinding。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 前端 Deployment（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 后端 Deployment（`${{ defaults.app_name }}-backend`） | 100m | 1 | 51Mi | 512Mi | 无 |
| S3 代理 Deployment（`${{ defaults.app_name }}-s3-proxy`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 浏览器 StatefulSet（`${{ defaults.app_name }}-browser`） | 100m | 1 | 25Mi | 256Mi | 在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce 卷，挂载到 `/dev/shm` |
| `wait-for-postgresql` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-s3-proxy` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL `16.4.0` `postgresql` 组件 | 50m | 500m | 51Mi | 512Mi | 通过 `data` 使用 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷 |
| Sealos `ObjectStorageBucket`（`${{ defaults.app_name }}`） | 平台管理 | 平台管理 | 平台管理 | 平台管理 | 一个用于截图与文档的私有 Bucket |

2026-12-20 的 170 次采样、228.32 秒最终实例验证覆盖冷启动、注册、登录、生成 API Key、三个机器人运行、前端资源加载、截图访问以及 75 秒稳定性循环。前端记录到 `0.0618` 核 CPU 峰值、`125.70MiB` 当前内存峰值、`13/527` 个 CFS 限流周期（`2.47%`）、最后 60 秒 `0/153`，零 OOM、零重启、零 Ready 抖动。后端在一个 `0.92` 秒间隔内记录到 `1.0475` 核 CPU 峰值、`374.77MiB` 当前内存峰值、`59/834` 个 CFS 限流周期（`7.07%`）、最后 60 秒 `0/153`，零 OOM、零重启、零 Ready 抖动。S3 代理记录到 `0.0538` 核 CPU、`28.29MiB` 内存、`2/451` 限流（`0.44%`）且零 OOM/重启；浏览器记录到 `0.6283` 核 CPU、`190.13MiB` 内存、`20/630` 限流（`3.17%`）且零 OOM/重启。独立的 65 次采样、65.67 秒 PostgreSQL 窗口记录到 `0.0686` 核 CPU、`174.62MiB` 内存、`67/1110` 限流周期（`6.04%`）、最后 60 秒 `0/183`，零 OOM 与零重启。早期调优排除了后端 `500m` CPU 上限，因为其时 CPU 峰值 `0.7015` 核、CFS 限流 `149/762`（`19.55%`）；最终 `1` CPU / `512Mi` 后端配置将总限流保持在 10% 以下，并将最后窗口降至 0。

## 为什么在 Sealos 上部署 Maxun？

Sealos 将 Kubernetes 计算、托管数据库、私有对象存储、公网 HTTPS 与可视化运维工作区整合在一起，让用户无需手工组装基础设施即可运行 Maxun：

- **一键部署**：通过 [Sealos](https://sealos.io) 上的一个模板创建 PostgreSQL Cluster、数据库初始化 Job、私有对象存储 Bucket、浏览器 StatefulSet、三个应用 Deployment、ConfigMap、Service、TLS Ingress 与 App 入口。
- **自托管持久化数据**：将用户、机器人、运行记录、计划任务、API Key 与元数据保存在 KubeBlocks PostgreSQL，将截图与文档保存在私有 Sealos 对象存储，并将浏览器共享内存卷放在 `openebs-backup`。
- **托管 Kubernetes 运维**：在 Canvas 中查看 Pod、init 容器、`pg-init`、PVC、KubeBlocks Cluster、Service、Ingress 与资源使用，工作负载直接运行在 Kubernetes 上。
- **自动 HTTPS 与 WebSocket 路由**：获得带 `/api` 路由、Socket.IO WebSocket、独立只读截图路径和请求体限制的托管 TLS 域名，无需维护独立反向代理。
- **按量付费与合理规格**：从已验证的请求和上限起步，在 Canvas 中观察 CPU、内存、CFS 限流、PostgreSQL 使用和对象存储增长，并随机器人负载纵向扩容。
- **Canvas、AI 对话框与资源卡片**：在 Sealos 桌面工作区可视化操作应用、查看日志与拓扑、调整资源卡片并跟踪部署健康状态。
- **开源控制权**：在自有基础设施上运行 AGPL-3.0 许可的 Maxun，选择自己的 LLM 提供商，并将抓取凭据与输出数据保留在自有命名空间内。

## 部署指南

1. 打开 [Maxun 模板](https://sealos.io/products/app-store/maxun) 并点击 **Deploy Now**。
2. 保留自动生成的 `app_name` 与 `app_host`（也可自定义），然后提交部署。镜像拉取、PostgreSQL 就绪、`pg-init` 创建 `maxun` 数据库、S3 Bucket 与兼容代理可用以及四个应用 Pod 就绪后，典型部署会在 2-3 分钟内完成。
3. 打开 Canvas，检查前端、后端、浏览器、S3 代理、PostgreSQL Cluster、`pg-init` Job、ConfigMap、Service、Ingress、PVC 与 App 入口。确认应用 Pod 为 `1/1 Running` 且零重启、`pg-init` 为 `1/1`、PostgreSQL 为 `4/4 Running`，并且两个 PVC 均为 `Bound`。
4. 注册前确认后端和浏览器依赖健康：

```bash
kubectl -n <namespace> get deploy,statefulset,pod,svc,ingress,pvc,job,cluster,objectstoragebucket | grep <app-name>
kubectl -n <namespace> logs deploy/<app-name>-backend --tail=120
kubectl -n <namespace> logs statefulset/<app-name>-browser --tail=80
curl -fsS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/
```

前端与后端健康检查返回 HTTP `200`；后端日志显示 `MinIO connected successfully`、`Database connected successfully`、`Database synced successfully` 与 `Server listening on port 8080`。浏览器日志显示 `Browser service is ready to accept connections!`。
5. 打开 `https://<app-host>.<Sealos 域名>/`，点击**注册**（或访问 `/register`），使用邮箱和至少 6 位密码创建账号，然后在 `/login` 登录。若为私有部署，请在分享 URL 前限制访问，因为注册流程默认开放。
6. 在 `/robots` 创建抓取、截图或提取机器人，保存后点击**运行**。打开运行页面确认状态为**成功**、显示 Markdown 内容，并可通过 `/maxun-public/maxun-run-screenshots/...` 路径访问截图。
7. 如需 API 访问，打开 **API 密钥** 页面或在已登录会话中调用 `POST /auth/generate-api-key`，复制返回的 32 位 Key，并在请求中通过 `x-api-key` 发送。如需 AI 提取，请在机器人中配置 Anthropic、OpenAI、Ollama 或其他 OpenAI 兼容提供商；模板不预置模型 Key。

## 登录与首次使用

Maxun 使用通过公开注册流程创建的邮箱/密码账号。`v0.1.2` 不包含默认管理员、预置密码或邮箱验证步骤。

1. **打开入口**：访问 `https://<app-host>.<Sealos 域名>/`，未登录浏览器会被重定向至 `/login`。
2. **创建账号**：点击**注册**，或打开 `https://<app-host>.<Sealos 域名>/register`。输入有效邮箱和至少 6 位密码并提交。后端会哈希保存密码、创建用户、签发 JWT，并设置 HttpOnly `token` Cookie。
3. **登录**：在 `/login` 输入相同邮箱和密码。登录成功后进入 `/robots` 机器人仪表盘，右上角账号菜单显示当前邮箱。
4. **创建并运行机器人**：点击**创建机器人**，选择类型，填写目标 URL 与选项，保存后点击**运行**。运行详情位于 `/runs/<robotId>/run/<runId>`。线上验证确认从界面触发的截图运行完成状态为**成功**，显示 Markdown 输出与截图，且 Pod 零重启。
5. **生成 API Key**：打开 **API 密钥** 标签页，或在登录状态调用 `POST /auth/generate-api-key`。该端点每个账号生成一个 32 位 Key；`GET /auth/api-key` 获取元数据，`DELETE /auth/delete-api-key` 删除后再生成。通过 `x-api-key` 发送，不要放入公开 URL。
6. **密码找回**：`v0.1.2` 没有自助密码重置或验证邮件流程。运维方应限制注册，并通过 PostgreSQL `maxun` 数据库或重新创建用户/实例处理账号恢复。更改 `jwt_secret` 会使现有会话 Cookie 失效，刷新页面后需要重新登录。

## 使用 Maxun

### 机器人与运行记录

2026-12-20 的线上验证在最终模板上创建并运行了三个机器人：用于 `https://example.com/` 的 `Example Scraper` 抓取机器人、带 `screenshot-visible` 的 `Example Screenshot` 抓取机器人，以及用于 `https://www.iana.org/help/example-domains`、输出 `markdown` 和 `screenshot-fullpage` 的 `QA Medium Fullpage` 抓取机器人。三次运行均以 `status: "success"` 完成并返回 Markdown 内容；浏览器界面在运行结束后显示成功。界面运行按钮会跳转到 `/runs/<robotId>/run/<runId>`，运行期间显示进行中，完成后更新为成功结果。

通过 `/robots` 可创建提取、抓取、爬取、搜索、监控与文档机器人；使用**运行**立即执行，使用计划配置进行周期任务。模板设置 `MAXUN_TELEMETRY=false` 与 `TZ=Asia/Shanghai`，日志和时间戳采用配置时区。浏览器运行时使用固定版本的 Playwright Chromium 镜像并启用 stealth，无需在 Sealos 工作区另行安装浏览器。

### API 与 SDK 访问

后端通过 `/api` 和 `/api/sdk` 提供需要认证的 REST 路由，并在 `/api-docs` 提供 Swagger UI。API Key 认证使用 `x-api-key` 请求头；会话认证使用登录后的 `token` Cookie。

线上验证确认：

- `POST /auth/register` 成功创建新账号，`POST /auth/generate-api-key` 返回 32 位 Key，登录后 `GET /auth/current-user` 返回当前账号。
- `GET /api/robots` 返回机器人列表；`POST /api/sdk/robots` 可创建机器人；`POST /api/robots/<robotId>/runs` 执行并返回运行状态与输出。
- 抓取运行返回包含 `Example Domain` 的 Markdown（验证输出为 `976` 字符）；截图运行返回 `70,211` 字节 PNG，并通过 `/maxun-public/maxun-run-screenshots/<runId>/screenshot-visible` 访问。
- 前端资源 `/assets/index-rmrN67hT.js` 与 `/assets/index-BUi81wv5.css` 返回 HTTP `200`，`/` 返回 Maxun React 壳。最终稳定性循环在 75 秒窗口内完成了 15 次前端请求。

使用 SDK 时，先生成 API Key，通过 `POST /api/sdk/robots` 创建机器人，通过 `POST /api/robots/<robotId>/runs` 触发运行，再检查 `/api/robots/<robotId>/runs/<runId>` 获取输出。完整请求模式以 `/api-docs` 为准，涵盖抓取、爬取、搜索、提取和文档机器人。

### 私有对象存储与截图访问

模板创建一个名为 `<app_name>` 的私有 `ObjectStorageBucket`，所有 S3 流量都经过内部 `s3-proxy` Deployment。后端和代理使用平台生成的 `object-storage-key` Secret 以及按 Bucket 生成的 `object-storage-key-<SEALOS_SERVICE_ACCOUNT>-<app_name>` Secret。代理将逻辑 Bucket 路径映射到单个物理私有 Bucket：`maxun-run-screenshots/<runId>/<key>` 保存截图，`maxun-documents/<key>` 保存上传文档。

仅 `/maxun-public/maxun-run-screenshots/...` 前缀通过公网 S3 代理 Ingress 暴露，且只允许 GET/HEAD。验证中匿名访问 `/maxun-public/maxun-run-screenshots/<runId>/screenshot-visible` 返回 HTTP `200`、`image/png` 和 `70,211` 字节 PNG；不存在的对象返回 HTTP `404`。其他 Bucket 操作需要内部 S3 凭据，无法匿名直接访问私有 Bucket。通过应用或私有存储 API 删除某次运行的截图或文档不会暴露其他对象。

### AI 提取、OCR 与调度

Maxun 的 AI 提取与智能体功能在机器人界面或 API 中按机器人配置。机器人创建流程支持 Anthropic、OpenAI、Ollama，以及 OpenAI、Qianfan/ERNIE、OpenRouter、DeepSeek 和自定义 Base URL 的 OpenAI 兼容预设。模板不预置提供商 Key 或本地 Ollama 服务；请使用可外部访问的端点，并将提供商凭据保存在机器人配置或自有密钥管理系统中。源码中的 Ollama 默认 URL 为 `http://localhost:11434`，在 Pod 内指向本地，模板并未附带模型服务。

文档提取使用后端引用的 PaddleOCR 模型：首次 OCR 会从 `media.githubusercontent.com` 下载 ONNX 检测/识别模型，从 `raw.githubusercontent.com` 下载字典。请允许后端 Pod 出站 HTTPS 或预置模型缓存；若下载中断，请重新运行文档任务。模型缓存位于容器临时 HOME `/tmp` 下，因此 Pod 替换后可能重新下载。

计划任务由数据库驱动的计划任务进程和 Graphile Worker 队列执行。启动日志中的 `Failed to read crontab file '/app/crontab'; cron is disabled` 描述未使用的 OS crontab 加载器，并不表示 Maxun 计划任务被禁用。请在界面检查计划，或在后端日志中查找 `DB-backed schedule worker started`。

## 存储与持久化

- **PostgreSQL（`data-<app-name>-pg-postgresql-0`）**：由 KubeBlocks PostgreSQL `16.4.0` 管理的 `openebs-backup` 上 `1Gi` ReadWriteOnce 卷，保存 Maxun 用户、密码哈希、API Key、机器人、运行记录、计划任务、代理、Webhook 与应用元数据。数据库由 `<app_name>-pg-init` 初始化；替换应用 Pod 时应保留该 PVC 与 Cluster。
- **浏览器共享内存（`vn-devvn-shm-<app-name>-browser-0`）**：`openebs-backup` 上 `1Gi` ReadWriteOnce 卷，挂载在浏览器 StatefulSet 的 `/dev/shm`，对应上游 Compose 的 `shm_size` 要求，同时提供持久化 Kubernetes 卷。固定版本 `maxun-browser:v0.0.3` 镜像同时以 `--disable-dev-shm-usage` 与 `--no-sandbox` 启动 Chromium。
- **私有对象存储（`<app_name>`）**：在单个私有 Bucket 中通过 `maxun-run-screenshots/` 保存截图输出，通过 `maxun-documents/` 保存上传文档。S3 代理只公网暴露只读截图前缀。
- **前端与后端运行时**：两个 Deployment 不挂载应用 PVC。相对于 PostgreSQL 与对象存储，它们属于无状态工作负载；Pod 替换后由固定镜像与环境变量重建。

应同时备份 PostgreSQL PVC 与私有 Bucket，并验证恢复后可以访问某次运行的 Markdown 输出与截图 URL。浏览器 `/dev/shm` 卷可以重建而不会丢失数据库记录，但如果需要保留其中的共享内存内容或希望在 Pod 重启后保留相同浏览器工作区状态，请一并备份。

## 扩缩容

模板将所有应用工作负载固定为一个副本：前端、后端与 S3 代理 Deployment 使用 `replicas: 1`，浏览器 StatefulSet 使用 `replicas: 1` 且 `serviceName` 匹配 `<app_name>-browser`，所有 Launchpad 最小/最大副本注解均为 `1`。Maxun 使用 PostgreSQL 保存元数据、使用对象存储保存二进制输出，但浏览器会话、进程内队列和单个浏览器 WebSocket 端点未针对多副本协调。模板不包含 HorizontalPodAutoscaler。

纵向扩容时，在 Canvas 资源卡片中或通过 `kubectl set resources` 一次调整一个工作负载。建议起始配置：

- 前端：请求 `50m` CPU / `12Mi` 内存，上限 `500m` CPU / `128Mi` 内存。
- 后端：请求 `100m` CPU / `51Mi` 内存，上限 `1` CPU / `512Mi` 内存。
- 浏览器：请求 `100m` CPU / `25Mi` 内存，上限 `1` CPU / `256Mi` 内存。
- S3 代理：请求 `50m` CPU / `12Mi` 内存，上限 `500m` CPU / `128Mi` 内存。
- PostgreSQL：请求 `50m` CPU / `51Mi` 内存，上限 `500m` CPU / `512Mi` 内存。
- init 容器与 `pg-init`：请求 `50m` CPU / `12Mi` 内存，上限 `500m` CPU / `128Mi` 内存。

每次只调整一个资源维度，然后重复冷启动、注册/登录、抓取运行、截图运行、中型页面运行与 60 秒稳定性采样，并检查 OOM 事件、重启、就绪抖动、日志与 CFS 限流。已验证后端 `500m` CPU 上限因 `19.55%` 限流未通过；`1` CPU 是该负载已验证的最小 CPU 上限。若浏览器负载更重，请提高浏览器 CPU/内存档位并保持足够的 `/dev/shm` 卷；若数据库历史增长，请扩展 PostgreSQL 卷。

扩容存储时，只有在 `openebs-backup` StorageClass 支持卷扩展的情况下才直接扩展 `data-<app-name>-pg-postgresql-0` 或 `vn-devvn-shm-<app-name>-browser-0`；否则应停止写入、完成一致备份，并迁移到更大卷或新实例。需要运行独立的用户和机器人集合时，请部署另一个使用不同应用名称的模板实例，而不是增加当前实例副本数。

## 故障排查

### 登录或注册不可用

请先确认公网 URL、邮箱格式与密码长度。Maxun 要求有效邮箱和至少 6 位密码；`POST /auth/register` 对已存在邮箱返回 `USER_EXISTS`，`POST /auth/login` 对错误密码返回认证错误。`v0.1.2` 不提供邮箱验证或自助重置。

```bash
kubectl -n <namespace> logs deploy/<app-name>-backend --tail=200 | grep -i -E 'login|register|jwt|database'
kubectl -n <namespace> get ingress,pod | grep <app-name>
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/
```

若页面能打开但登录失败，请检查后端 Pod 是否 Ready，以及 `<app-name>-pg-conn-credential` 是否存在并与 KubeBlocks Cluster 匹配。若已为账号生成 API Key，API 调用请使用 `x-api-key`；没有有效 Cookie 或 Key 的调用会返回 HTTP `401`。忘记密码时，运维方可通过 PostgreSQL 数据库更新或重建用户，或重新部署新账号；更改 `jwt_secret` 会使现有会话失效。

### PostgreSQL 或 `pg-init` 卡住

后端 init 容器 `wait-for-postgresql` 会等待 `maxun` 数据库就绪后再启动，`pg-init` 负责创建该数据库。请先检查 KubeBlocks Cluster、PostgreSQL Pod、Job、Secret 与 PVC：

```bash
kubectl -n <namespace> get cluster,pod,job,pvc,secret | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=200
kubectl -n <namespace> logs deploy/<app-name>-backend -c wait-for-postgresql --tail=100
kubectl -n <namespace> logs <app-name>-pg-postgresql-0 -c postgresql --tail=200
```

确认 Cluster 为 `Running`、PostgreSQL Pod 为 `4/4 Running`、`data-<app-name>-pg-postgresql-0` 为 `Bound`，并确认 `<app-name>-pg-conn-credential` 包含 `host`、`port`、`username` 与 `password`。若 `pg-init` 耗尽重试次数，请先修复数据库或存储条件，再在不更改应用名称的前提下重新部署或重建 Job。

### 对象存储上传或截图 URL 失败

S3 代理必须能访问 `object-storage.objectstorage-system.svc.cluster.local:80`，且按 Bucket 生成的 Secret 必须存在。请检查代理 Pod、`/healthz`、Bucket 资源与后端上传日志：

```bash
kubectl -n <namespace> get deploy/<app-name>-s3-proxy objectstoragebucket | grep <app-name>
kubectl -n <namespace> logs deploy/<app-name>-s3-proxy --tail=200
kubectl -n <namespace> exec deploy/<app-name>-backend -- curl -fsS http://<app-name>-s3-proxy/healthz
kubectl -n <namespace> logs deploy/<app-name>-backend --tail=300 | grep -i -E 'minio|uploading|screenshot|bucket'
```

匿名访问私有 Bucket 被拒绝属于预期行为，只有 `/maxun-public/maxun-run-screenshots/...` 可以公开读取。公开截图必须是已存在的对象并返回 HTTP `200` 与 `image/png`；对象不存在时返回 `404`。代理会对超过 `64MiB` 的请求体返回 `413`，公网 Ingress 请求体限制为 `32m`。若更换凭据后上传失败，请重启后端与代理，并检查 `object-storage-key` 和 `object-storage-key-<SERVICE_ACCOUNT>-<app-name>`。

### AI 提取、LLM 运行或文档 OCR 失败

AI 提取需要配置模型提供商。模板没有内置 LLM 服务或 API Key；请在机器人中配置 Anthropic、OpenAI、Ollama 或 OpenAI 兼容端点，并从后端 Pod 检查出站 HTTPS/DNS。空白 API Key 无法替代有效的提供商端点。

```bash
kubectl -n <namespace> logs deploy/<app-name>-backend --tail=300 | grep -i -E 'llm|openai|anthropic|ollama|provider|ocr|paddle'
kubectl -n <namespace> exec deploy/<app-name>-backend -- sh -c 'getent hosts media.githubusercontent.com raw.githubusercontent.com || true'
```

文档 OCR 首次运行时从 `media.githubusercontent.com` 下载 PaddleOCR 模型资源，并从 `raw.githubusercontent.com` 下载字典，保存到容器临时 HOME。Pod 替换后可能重新下载；请允许互联网访问或预置缓存。同时确认上传文档类型受支持（PDF、DOCX、XLSX、CSV、JPG 或 PNG）。

### Pod 重启、OOM 或负载下限流

已验证配置为：后端 `1` CPU / `512Mi`、浏览器 `1` CPU / `256Mi`、前端与 S3 代理 `500m` / `128Mi`、PostgreSQL `500m` / `512Mi`。复杂网页、并行运行或大型文档会提高 CPU 和内存占用；后端 `500m` CPU 因 `19.55%` CFS 限流在调优中被排除。

```bash
kubectl -n <namespace> top pod -l cloud.sealos.io/deploy-on-sealos=<app-name> --containers
kubectl -n <namespace> describe pod <app-name>-browser-0
kubectl -n <namespace> logs deploy/<app-name>-backend --previous --tail=300
kubectl -n <namespace> logs <app-name>-pg-postgresql-0 -c postgresql --tail=200
```

每次只调整一个资源档位，然后重复验证流程与 60 秒稳定性采样。确认 `OOMKilled`、`restartCount`、就绪抖动与 CFS 限流比例后，再调整下一档。

### 日志出现清理、指纹或 Socket 监听器告警

固定版本 `v0.1.2` 后端在运行清理期间会输出若干非致命消息：`Cannot stop: No active interpretation.`、`Error removing socket listeners: this.socket.removeAllListeners is not a function`、`Modern fingerprint injection failed ... Using existing protection.`。慢页面上也可能出现 `Script injection attempt failed: page.waitForLoadState: Timeout 5000ms exceeded`。线上验证中运行仍以 `success` 完成、截图对象成功写入，未出现持续 5xx、OOM 或重启。

```bash
kubectl -n <namespace> logs deploy/<app-name>-backend --tail=400 | grep -E 'Completed task|Execute scrape|Uploaded Binary Output|error|warn'
```

持续 HTTP 5xx、Pod 重启、运行状态失败或输出缺失才表示真实故障。排查期间不要绕过代理或移除浏览器服务 Token；应通过运行页面与后端日志将告警关联到具体运行。`/app/crontab` 缺失属于预期日志，计划任务使用数据库驱动的计划任务进程。

### 获取帮助

- [Maxun 文档](https://docs.maxun.dev/)
- [Maxun Docker 安装指南](https://docs.maxun.dev/installation/docker)
- [Maxun 环境变量](https://docs.maxun.dev/installation/environment_variables)
- [Maxun API 与 SDK 指南](https://docs.maxun.dev/category/api-reference)
- [Maxun GitHub Issue](https://github.com/getmaxun/maxun/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Maxun 采用 [GNU Affero General Public License v3.0](https://github.com/getmaxun/maxun/blob/v0.1.2/LICENSE) 许可。此 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
