# 在 Sealos 上部署和托管 Doop

Doop 是一款自托管多人协作设计画布，让人与 AI 智能体在同一画布上实时编辑真实的 HTML 画框。本 Sealos 模板将固定摘要的生产镜像作为加固的单副本 StatefulSet 运行，通过两条 TLS Ingress 发布 HTTPS 与 WebSocket 路由，默认将数据保存在 `1Gi` ReadWriteOnce 卷上的 PGlite 与本地素材目录中，并提供可选的 KubeBlocks PostgreSQL 16.4 与私有 Sealos ObjectStorageBucket 布尔输入。

![Doop 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/doop/website-screenshot.webp)

## 关于 Doop 托管

Doop 是围绕可分享画布与 HTML 画框构建的开源设计工作区。画框在沙箱 iframe 中渲染真实标记，浏览器编辑器提供画框、形状、矢量路径、富文本、图层、页面、标尺、辅助线、缩放、可点击原型、评论、导出与版本历史。画布房间通过 WebSocket 端点同步在线状态、光标、编辑、评论与智能体活动，内置 MCP 服务器允许 Claude Code、Codex、Cursor、ChatGPT 或其他任意 MCP 客户端以授权账号的身份参与设计。内置 Doop Agent 可在用户于 Settings 连接自己的模型账号后执行排队任务，自托管部署将全部画布数据保留在自有基础设施中。

上游产品介绍位于 `https://doop.design`，源码仓库位于 `https://github.com/doop-design/doop`。模板镜像基于上游提交 `2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b` 构建，增加用于兼容 Sealos 对象存储的 `S3_FORCE_PATH_STYLE` 环境变量开关，并固定为 `ghcr.io/yangchuansheng/doop:2f34f91-pathstyle@sha256:2fde1e2a7fbe909b8568a1c189b23066f3929b2b2806738d3e1ee43ab287d3dd`。镜像以非 root UID/GID `1000` 在端口 `4400` 运行 Node 服务，并内置用于画框渲染的 Chromium。默认分支使用 `/app/data/pg` 的 PGlite 与 `/app/data/assets` 的本地素材；启用可选输入后，会切换为 KubeBlocks PostgreSQL 16.4 与私有 Sealos ObjectStorageBucket。

2026-12-22 的线上验证在 Sealos 命名空间 `ns-pt2kqczm` 中使用最终模板覆盖了两个分支。默认 PGlite 与本地存储分支通过 `/api/auth/sign-up/email` 完成邮箱密码注册，在 `/auth` 通过浏览器登录，首次登录展示两步引导问卷，画布编辑器通过 WebSocket 自动保存文本图层，并在页面刷新及 Pod 替换后继续保留。上传素材可从 `/app/data/assets` 下载并匹配 SHA-256 摘要，画框通过 `/i/<frame-id>.png` 渲染为 PNG，Pod 重建后 PGlite 与上传文件均保留。PostgreSQL 与 S3 分支中，KubeBlocks 集群与 `pg-init` Job 达到 Ready，私有桶拒绝匿名请求并返回 HTTP `403`，上传与画框渲染通过，画布在 Pod 替换后仍保留。未配置 SMTP 时，请求密码重置返回 HTTP `200`，并将有效期一小时的链接写入 Pod 日志。Pod 日志仅包含启动消息与预期的 `ANTHROPIC_API_KEY` 提示，最终资源规格下零重启、零 OOM Kill。

## 常见使用场景

- **人与 AI 协作设计**：邀请团队成员，并通过 MCP 连接编码智能体，让所有人实时编辑同一画布并查看光标、在线状态、画框变化与智能体活动。
- **产品界面与落地页迭代**：使用真实 HTML 画框制作页面，按页面整理成稿，连接可点击原型，并通过评论与版本历史比较方案。
- **注重隐私的自托管设计工作区**：将画布、上传文件、账号与设计记忆保存在自己的命名空间中，可使用持久卷上的 PGlite，也可接入独立 PostgreSQL 数据库与私有对象存储。
- **设计系统与组件参考库**：使用图层、组件、Token 与设计记忆，让可复用模式与风格决策同时服务人类设计师与接入的智能体。
- **团队评审与交付**：通过仅邀请访问或查看、评论、编辑链接分享画布，将选定画布发布到 Community 展示区，并导出画框或素材用于开发实现。
- **智能体评估与原型验证**：将 Claude Code、Codex、Cursor 或其他 MCP 客户端连接到私有画布，在不暴露云端工作区的前提下评估版式、原型与流式设计流程。

## Doop 托管依赖

- 位于 `linux/amd64` 节点上的 Sealos 命名空间，可容纳一个单副本 StatefulSet、一个 ClusterIP Service、两条 TLS Ingress、一个 App 入口、一个 ConfigMap 和一个 `1Gi` ReadWriteOnce PVC。已验证的默认规格为请求 `300m` CPU 与 `102Mi` 内存，限制为 `3` CPU 与 `1024Mi` 内存。
- 命名空间中的 `openebs-backup` StorageClass 或兼容替代存储类。StatefulSet 卷声明名为 `vn-appvn-data`，生成 PVC `vn-appvn-data-<app-name>-0`，挂载到 `/app/data`。
- 命名空间到可选外部模型账号、MCP 客户端、OAuth 登录提供方、Webhook 或 SMTP 的出站 HTTPS。核心编辑、本地 PGlite、本地上传与画框渲染无需任何外部 API Key。
- 当 `enable_postgresql=true` 时，需要 KubeBlocks 的 `postgresql-16.4.0` 集群定义。该分支新增单副本 PostgreSQL 集群及其 `1Gi` 卷、`pg-init` Job、`wait-for-postgresql` init 容器，以及 ServiceAccount、Role、RoleBinding 资源。
- 当 `enable_s3_storage=true` 时，需要 Sealos ObjectStorageBucket API 与私有桶。模板以 `private` 策略创建存储桶，通过生成的对象存储 Secret 注入凭据，并使用 path-style 请求访问。
- 支持 WebSocket 与 iframe 的现代浏览器，用于画布编辑器与协作会话。公网 HTTPS 访问由两条 Sealos Ingress 提供：根路径 Ingress 承载网页与 API 流量，`/ws` Ingress 承载 WebSocket 升级流量。
- 如需真实邮件验证与自助密码重置邮件，需要可选的 SMTP 凭据。未配置 SMTP 时，注册立即完成，密码重置链接写入 Pod 日志。
- 如需内置 Doop Agent，可选配置 `ANTHROPIC_API_KEY`、`OPENAI_API_KEY` 等模型服务密钥，或由用户自行连接账号。外部 MCP 智能体与编辑器无需服务端模型密钥即可使用。

### 部署依赖

- [Doop 官方网站](https://doop.design) — 产品概览、托管云服务与截图。
- [Doop GitHub 仓库](https://github.com/doop-design/doop) — 官方源代码、发布版本、Issue 与文档。
- [Doop README](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/README.md) — 功能概览、编辑器操作、智能体设置、账号、环境变量、部署与备份。
- [官方 Dockerfile](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/Dockerfile) — Bun 客户端构建、Node 26 运行时、Chromium 安装、健康检查与端口 `4400`。
- [官方 Docker Compose 文件](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/docker-compose.yml) — 包含应用、PostgreSQL 与持久数据库卷的参考部署。
- [环境变量示例](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/.env.example) — 认证、SMTP、数据库、对象存储、智能体与集成配置。
- [AGPL-3.0 许可证](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/LICENSE) — Doop 的上游许可证。
- [Doop GitHub Issues](https://github.com/doop-design/doop/issues) — 上游缺陷报告与支持。
- [Sealos 文档](https://sealos.io/docs) — App Store、Canvas、Kubernetes、网络、存储与资源操作。

## 实现细节

**架构组件：**

- **Template CR（`Template/doop`）**：声明 Doop 标题、官方网站、Git 仓库、作者 `doop-design`、双语描述与 README 链接、PNG 图标、网站截图、`ai` 与 `tool` 分类、生成的 `app_name` 与 `app_host`、生成的 `auth_secret` 与 `secrets_encryption_key`，以及可选布尔输入 `enable_postgresql` 和 `enable_s3_storage`。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`、30 秒终止宽限期和 `automountServiceAccountToken: false`。
- **应用容器（`${{ defaults.app_name }}`）**：运行固定摘要的 Doop 镜像并执行 `node server/index.ts`，监听命名端口 `http`（`4400`），提供网页编辑器、JSON API、`/mcp`、`/i/` 画框渲染、`/a/` 素材与 `/ws` WebSocket 流量，并使用内置 `/usr/bin/chromium` 生成画框截图。
- **持久卷声明模板（`vn-appvn-data`）**：在 `openebs-backup` 上请求 `1Gi` `ReadWriteOnce` 存储，挂载到 `/app/data`，生成 `vn-appvn-data-<app-name>-0`。默认分支将 PGlite 保存在 `/app/data/pg`，上传素材保存在 `/app/data/assets`。
- **可选 PostgreSQL 资源（`enable_postgresql=true`）**：创建名为 `${{ defaults.app_name }}-pg` 的 KubeBlocks `Cluster`，使用 `postgresql-16.4.0`、一个副本、`openebs-backup` 上的 `1Gi` `ReadWriteOnce` 存储、关闭 exporter、`Noop` 切换策略、优先 Pod 反亲和、专用 ServiceAccount、Role 与 RoleBinding，以及 `${{ defaults.app_name }}-pg`、`${{ defaults.app_name }}-pg-postgresql` 两个 Service。`pg-init` Job 在数据库不存在时创建 `doop` 数据库，`wait-for-postgresql` init 容器等待 `doop` 数据库可执行 `SELECT 1` 后再启动应用容器。
- **可选对象存储（`enable_s3_storage=true`）**：创建名为 `${{ defaults.app_name }}` 的私有 `ObjectStorageBucket`，并通过生成的对象存储 Secret 注入 `BUCKET`、`ACCESS_KEY_ID`、`SECRET_ACCESS_KEY`、`ENDPOINT`、`REGION` 和 `S3_FORCE_PATH_STYLE=true`。
- **存储模式 ConfigMap（`${{ defaults.app_name }}-storage-mode`）**：仅在关闭 S3 时创建，记录 `storageMode: local` 作为可见部署标记；上传文件依据空的 `BUCKET` 值写入 `/app/data/assets`。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 TCP 端口 `80`，转发到容器端口 `http`（`4400`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：使用 TLS Secret `${{ SEALOS_CERT_SECRET_NAME }}` 发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体上限、64k 请求头与代理缓冲、300 秒代理读写超时，以及对 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 和 `.png` 响应的 30 天缓存。
- **WebSocket TLS Ingress（`${{ defaults.app_name }}-ws`）**：将同一 TLS 主机上的 `/ws` 路由到 Service 端口 `80`，设置 `nginx.ingress.kubernetes.io/backend-protocol: WS`、关闭缓冲、使用 HTTP/1.1、3600 秒代理读写超时，并显式转发 `Upgrade`/`Connection` 请求头。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Doop` 的 `link` 类型 App，使用 `displayType: normal`、生成的 HTTPS 地址和模板图标。
- **运行时清单**：默认分支包含一个 StatefulSet、一个应用容器、一个 `volumeClaimTemplates` 条目、一个 PVC、一个 ClusterIP Service、两条 TLS Ingress、一个 ConfigMap 和一个 App 入口。默认分支不创建 Secret、Job、边车容器、KubeBlocks 集群、ObjectStorageBucket 或 HorizontalPodAutoscaler；启用 PostgreSQL 和 S3 后会分别增加上述资源。

**配置：**

- **镜像与来源**：`ghcr.io/yangchuansheng/doop:2f34f91-pathstyle@sha256:2fde1e2a7fbe909b8568a1c189b23066f3929b2b2806738d3e1ee43ab287d3dd`，`imagePullPolicy: IfNotPresent`。镜像基于上游提交 `2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b`，并增加供 Sealos 对象存储使用的 `S3_FORCE_PATH_STYLE` 环境变量开关，模板将其设为 `true`。镜像基于 `node:26.13.1-slim`，安装 Chromium 与字体，服务以 UID/GID `1000:1000` 运行。
- **生成名称与密钥**：`app_name` 与 `app_host` 均默认为 `doop-${{ random(8) }}`。`BETTER_AUTH_URL` 设置为 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，`BETTER_AUTH_SECRET` 为生成的 64 字符密钥，`SECRETS_ENCRYPTION_KEYS` 生成为 `k1:${{ base64(random(32)) }}`。Pod 使用非 root UID/GID `1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp、`allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]` 和 `automountServiceAccountToken: false`。`HOME=/tmp`、`XDG_CACHE_HOME=/tmp/.cache` 和 `XDG_CONFIG_HOME=/tmp/.config` 将运行缓存放在 `/app/data` 之外。
- **部署输入**：`enable_postgresql` 与 `enable_s3_storage` 是默认 `'false'` 的可选布尔输入。两者均关闭时，部署使用 `/app/data/pg` 的 PGlite 与 `/app/data/assets` 的本地上传目录。设置 `enable_postgresql=true` 会创建 KubeBlocks PostgreSQL 16.4 并将 `DATABASE_URL` 指向该集群。设置 `enable_s3_storage=true` 会创建私有桶并将 `BUCKET` 设为桶名。
- **数据库行为**：未设置 `DATABASE_URL` 时，Doop 在 `/app/data/pg` 中运行内嵌 PGlite；PGlite 仅支持单写入进程，适合本单副本 StatefulSet。启用 `enable_postgresql=true` 后，`pg-init` Job 创建 `doop` 数据库，`wait-for-postgresql` init 容器最多等待 240 秒直到 `doop` 可执行 `SELECT 1`，主容器接收 `PG_HOST`、`PG_PORT`、`PG_USER`、`PG_PASSWORD` 和 `DATABASE_URL=postgresql://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/doop`。KubeBlocks 集群使用一个副本、优先反亲和和 `1Gi` 卷。
- **本地存储行为**：`enable_s3_storage=false` 时，即使命名空间中存在全局 `object-storage-key` Secret，模板也会将 `BUCKET` 强制设为空字符串。上游 `server/storage.ts` 根据空 `BUCKET` 选择磁盘模式，将上传写入 PVC 内的 `/app/data/assets`。实测素材通过 `/a/<asset-id>.png` 下载，在 Pod 替换前后均返回原始 SHA-256 摘要。
- **S3 行为**：`enable_s3_storage=true` 时，模板创建名为 `${{ defaults.app_name }}` 的私有 `ObjectStorageBucket`，并从生成的 `object-storage-key` 与 `object-storage-key-<service-account>-<app-name>` Secret 注入 `S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY`、`BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT` 和 `S3_BUCKET`。`ENDPOINT` 为 `https://<external endpoint>`，`REGION` 为 `us-east-1`，`S3_FORCE_PATH_STYLE=true` 让 AWS SDK 使用 Sealos 对象存储端点要求的 path-style 请求。验证期间直接匿名访问桶对象返回 HTTP `403`；登录用户通过应用获取同一素材。
- **认证与账号**：Doop 需要用户账号，使用 Better Auth 邮箱密码会话。注册在 `/auth` 通过 **No account yet? Sign up** 开放；首个注册账号角色为 `user`，模板不创建默认管理员、引导密码或环境变量注入凭据。画布默认私有；所有者可通过 **Share** 按邮箱邀请已有账号，或创建查看、评论、编辑链接。由于未配置 Stripe 密钥，工作区与计费功能保持解锁免费状态。
- **邮箱验证与密码找回**：模板未设置 `SMTP_HOST`。上游仅在配置邮件发送器时启用邮箱验证，因此注册会立即登录新账号并标记 `emailVerified: false`。**Forgot password?** 调用 `/api/auth/request-password-reset`；未配置 SMTP 时，Doop 在 Pod 日志中输出 `[mail] SMTP not configured — logging instead` 及有效期一小时的链接，`/auth/reset` 页面接受该链接。若额外注入 `SMTP_HOST` 等当前主机邮件配置，验证默认会变为必需，除非同时设置 `REQUIRE_EMAIL_VERIFICATION=false`。实测请求返回 HTTP `200`，重置链接写入 Pod 日志。
- **管理员角色**：`ADMIN_EMAILS` 未设置。任何用户都不会自动成为管理员，未授予管理员角色时 `/admin` 不可用。配置 SMTP 后可设置 `ADMIN_EMAILS` 并完成邮箱验证，使账号在验证或启动时提升；未配置 SMTP 时，可按上游文档直接在数据库中更新 `user.role` 列。
- **AI 智能体与集成**：模板未配置 `ANTHROPIC_API_KEY`、`OPENAI_API_KEY` 或其他模型密钥。启动日志会提示服务端免费 Doop Agent 未开启，用户自行连接的账号与 MCP 客户端仍可工作。用户可在 Settings 连接自己的模型账号，或通过 **Connect AI** 接入外部 MCP 客户端；MCP 端点为 `/mcp`，支持 OAuth 或智能体密钥。首次画布的演示行为为脚本化，无需模型密钥即可运行。
- **运行时环境与探针**：`PORT=4400`、`NODE_ENV=production`、`CHROME_PATH=/usr/bin/chromium`、`CHROME_NO_SANDBOX=1`。启动探针在命名端口 `http` 上每 5 秒调用 `GET /healthz`，超时 5 秒，失败阈值 60（最长 300 秒）；就绪探针每 10 秒检查，超时 5 秒，阈值 6；存活探针每 30 秒检查，超时 5 秒，阈值 3。已验证响应包括 `/healthz` → `200`、匿名 `/api/canvases` → `401`、已认证 `/api/canvases` → `200`、缺失画布 → `404`、缺失画框图片 → `404`。
- **公网路由与 API**：已验证路由包括用于登录、注册与重置的 `/auth`；用于编辑器的 `/c/<canvas-id>`；用于 WebSocket 同步的 `/ws`；用于账号的 `/api/auth/sign-up/email` 与 `/api/auth/sign-in/email`；用于画布内容的 `/api/canvases`、`/api/canvases/<id>/assets`、`/api/canvases/<id>/frames` 与 `/api/frames/<id>`；用于上传素材的 `/a/<asset-id>.<ext>`；用于画框渲染的 `/i/<frame-id>.png`；以及用于 MCP 服务器的 `/mcp`。根路径 Ingress 承载网页、API 与素材流量，`-ws` Ingress 承载 `/ws`。
- **Ingress 行为**：两条 Ingress 均使用 TLS Secret `${{ SEALOS_CERT_SECRET_NAME }}` 并将 HTTP 重定向到 HTTPS。根路径 Ingress 设置 `32m` 请求体上限、64k 客户端请求体与代理缓冲、更大的请求头缓冲、300 秒代理超时，以及图片和脚本静态资源的 30 天缓存。WebSocket Ingress 关闭缓冲、使用 HTTP/1.1 与 `backend-protocol: WS`、设置 3600 秒代理读写超时，并转发 `Upgrade`、`Connection`、`Host` 与 `X-Forwarded-Proto` 请求头。`BETTER_AUTH_URL` 必须与生成的 HTTPS 来源一致，以确保 Cookie 与 OAuth 回调使用公网主机。
- **首次启动与持久化**：全新的默认 PVC 启动时会执行 PGlite 迁移、填充 126 个背景与一个演示画布，并在 `doop server http://localhost:4400`、`mcp endpoint .../mcp` 和 `websocket ws://localhost:4400/ws` 之前输出填充日志。后续 Pod 启动不再出现这些填充行。首次账号注册会自动创建 **Doop's first canvas**，并展示可跳过的两步引导问卷（角色与首个项目类型），之后可在 Settings 修改。画布编辑通过 WebSocket 自动保存，验证中 PGlite 数据与本地素材均在 Pod 替换后保留。
- **备份要求**：备份 PGlite 时需先停止 Doop 并等待进程退出，再复制 `/app/data/pg`。上游说明 PGlite 目录升级会生成 `data/pg.pg18-backup` 副本，且 `pg_resetwal` 可能丢弃近期修改。PostgreSQL 模式可使用 KubeBlocks 备份或 `pg_dump`。S3 对象独立保存在私有桶中，与 Pod 生命周期无直接关联。删除 Instance 会移除 StatefulSet，但 PVC 会保留到显式删除。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Doop StatefulSet 主容器（`${{ defaults.app_name }}`） | 300m | 3 | 102Mi | 1024Mi | `1Gi` ReadWriteOnce，挂载到 `/app/data`（`vn-appvn-data-<app-name>-0`） |
| `wait-for-postgresql` init 容器（仅 `enable_postgresql=true`） | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job（仅 `enable_postgresql=true`） | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL 16.4（`${{ defaults.app_name }}-pg`，仅 `enable_postgresql=true`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce，挂载到 `/var/lib/postgresql/data`（`data-<app-name>-pg-postgresql-0`） |

2026-12-22 的资源调优在两个分支上使用全新 Pod 滚动更新与容器 cgroup 采样。默认 PGlite 与本地存储分支在 `512Mi` 内存限制下启动即被 OOMKilled，退出码 `137`，HTTP 监听器尚未就绪；这与最终测得的 `524.71Mi` 内存峰值一致。通过的 `3` CPU / `1024Mi` 规格搭配 `300m` / `102Mi` 请求，冷启动耗时 `8.04` 秒，就绪后 `0.11` 秒公网路由可用，在 `135.85` 秒内完成 38 项 API 与画布操作，CPU 峰值 `1.3577` 核（限制的 `45.26%`），CFS 节流 `2/822` 个周期（`0.24%`），内存峰值 `524.71Mi`，零 OOM Kill、零重启、零就绪抖动。`2` CPU / `1024Mi` 实测峰值 `1.4103` 核（`70.52%`），超过 `70%` 余量要求，因此 `3` CPU 为最低通过档位。PostgreSQL 与 S3 分支在 `3` CPU / `512Mi` 下同样通过，CPU 峰值 `1.5774` 核（`52.58%`），内存峰值 `410.48Mi`，CFS 节流 `2/961` 个周期（`0.21%`），在 `135.33` 秒内完成 37 项操作；`1` CPU 峰值 `1.0203` 核、`2` CPU 峰值 `1.4217` 核，均未满足余量规则。模板统一保留 `3` CPU / `1024Mi`，让两个分支共享同一套已验证规格。init 容器、Job 与 KubeBlocks 的资源值采用在 PostgreSQL 分支成功部署中验证过的保守基线，仅主 Doop 容器需要阶梯调优。

## 为什么在 Sealos 上部署 Doop？

- **一键部署完整设计栈**：通过一份经审核的模板创建 StatefulSet、持久卷、Service、根路径与 WebSocket Ingress 及 App 卡片，自动生成 HTTPS 名称。
- **可选数据库与对象存储**：默认使用零外部依赖的 PGlite 与本地上传目录，也可通过两个布尔输入启用 KubeBlocks PostgreSQL 16.4 与私有 Sealos 桶。
- **实时协作就绪**：同时发布 HTTPS 与 WebSocket 路由，让多人协作的在线状态、实时编辑、评论与智能体活动通过同一公网主机名工作。
- **本地数据持久化**：将 PGlite 数据与上传素材保存在 `1Gi` ReadWriteOnce PVC 中，线上测试确认 Pod 替换后数据保留。
- **加固运行时**：以非 root UID/GID `1000` 运行，丢弃全部 Linux 能力，禁止提权，关闭 ServiceAccount Token，应用 `RuntimeDefault` seccomp，并内置 Chromium 完成画框渲染。
- **Kubernetes 运维**：通过 Canvas、`kubectl` 与 Sealos AI 对话检查 StatefulSet、Pod、PVC、Service、Ingress、可选 KubeBlocks 资源、存储桶、日志、事件与资源用量。
- **按量付费控制**：通过资源卡片调整 CPU、内存与存储，并在图表中观察实际用量；已验证规格附带实测余量数据。
- **开源可控**：在自有基础设施上运行 AGPL-3.0 许可应用，通过 MCP 连接偏好的 AI 智能体，并按需扩展 SMTP、SSO 或模型提供方配置。

## 部署指南

1. 打开 [Doop 模板](https://sealos.io/products/app-store/doop) 并点击 **Deploy Now**。
2. 保留或自定义自动生成的 `app_name` 与 `app_host`。默认分支保持 `enable_postgresql` 与 `enable_s3_storage` 关闭，使用 PGlite 与本地存储；也可启用任一布尔输入以部署 KubeBlocks PostgreSQL 16.4 和/或私有 Sealos ObjectStorageBucket。拉取固定镜像、执行 PGlite 迁移并通过启动探针通常需要 2-3 分钟。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`、Pod 为 `Running` 且重启次数为零、`vn-appvn-data-<app-name>-0` 为 `Bound`、Service 与两条 Ingress 均已创建，且关闭 S3 时存在 `${{ defaults.app_name }}-storage-mode` ConfigMap。启用 PostgreSQL 时，确认 `${{ defaults.app_name }}-pg` KubeBlocks 集群为 `Running` 且 `${{ defaults.app_name }}-pg-init` Job 为 `Completed`；启用 S3 时，确认私有桶已创建。
4. 检查已部署资源、公网主机与启动日志：

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc,configmap | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=100
BASE="https://<app-host>.<Sealos domain>"
```

启动日志包含 `doop server http://localhost:4400`、`mcp endpoint http://localhost:4400/mcp` 与 `websocket ws://localhost:4400/ws`。空数据卷首次启动时还会出现 `seeded 126 backgrounds` 和演示画布填充日志。检查公网健康检查与认证网关：

```bash
curl -sS -w '\nHTTP %{http_code}\n' "$BASE/healthz"
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/api/canvases"
```

健康检查应返回 HTTP `200`，匿名画布 API 应返回 `401`。
5. 在浏览器打开 App 卡片或 `$BASE/`。未登录访问会跳转到 `/auth`。点击 **No account yet? Sign up**，输入名称、邮箱和密码并提交；未配置 SMTP 时会立即登录。已有账号在同一页面登录。
6. 首次登录时，Home 会展示两步引导问卷（**What best describes you?** 与 **What are you here to make first?**）。选择答案并点击 **Continue**/完成，或点击 **Skip**；答案之后可在 Settings 修改。Home 会列出自动创建的 **Doop's first canvas** 以及其他画布；点击 **New canvas** 或打开已有画布卡片。
7. 在画布中使用左侧工具栏或快捷键（`V` 选择、`H` 抓手、`F` 画框、`R` 矩形、`O` 圆形、`P` 矢量路径、`T` 文本）编辑画框。WebSocket 保存后顶部栏显示 **Auto-saved**。使用 **Share** 邀请已有账号或创建查看、评论、编辑链接，使用 **Connect AI** 查看 MCP 连接说明。
8. 通过替换 Pod 并刷新画布验证持久化：

```bash
kubectl -n <namespace> delete pod <app-name>-0
kubectl -n <namespace> rollout status statefulset/<app-name> --timeout=120s
```

替换 Pod 就绪后，刷新画布并确认相同画框、文本编辑与上传素材仍然存在。默认分支上可检查 Pod 内的持久路径：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -lc \
  'ls -la /app/data; ls /app/data/pg | head; find /app/data/assets -maxdepth 1 -type f | head'
```

9. 如需在无 SMTP 环境测试密码找回，先退出登录，打开 `/auth`，点击 **Forgot password?**，输入账号邮箱，然后按 Pod 日志中有效期一小时的重置链接操作：

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=100 | grep -A8 'SMTP not configured'
```

10. 使用完毕后删除 Sealos Instance。若不再需要 PGlite 数据库与本地素材，请显式删除保留的 PVC；仅在不再需要数据时删除 KubeBlocks 集群与 ObjectStorageBucket：

```bash
kubectl -n <namespace> delete pvc vn-appvn-data-<app-name>-0
```

## 访问 Doop 与首次登录

公网入口为 `https://<app-host>.<Sealos domain>/`。Doop 需要用户账号；模板不提供默认用户名、密码或环境变量注入的管理员。首个账号通过 `/auth` 的开放注册创建，凭据由注册用户自行设置。

1. 打开 App 卡片或生成的 HTTPS URL。`/auth` 页面显示 **Welcome back.**、邮箱与密码输入框、**Forgot password?**、**Sign in** 和 **No account yet? Sign up**。
2. 点击 **No account yet? Sign up**，输入显示名称、邮箱和密码并提交。本模板未配置 SMTP 时会立即登录，账号标记为 `emailVerified: false`；如果运维人员额外配置 SMTP，则需先完成验证邮件再登录。
3. 首次登录时，Home 展示两步引导问卷（角色与首个项目类型）。可选择并继续，或跳过；答案保存在账号中，之后可在 Settings 修改。
4. Home 展示自动创建的 **Doop's first canvas** 卡片、用于发起新画布的提示框，以及 Workspaces、Agents、Community 和模板入口。点击 **New canvas** 或打开已有画布卡片。
5. 在画布编辑器中创建画框与元素、编辑文本、组织页面、添加评论，并通过 **Share** 邀请已有账号或生成查看、评论、编辑链接。画布默认私有，顶部栏在 WebSocket 持久化后显示 **Auto-saved**。
6. 如需连接外部 AI 智能体，点击顶部栏 **Connect AI**，或将 MCP 客户端配置为 `https://<app-host>.<Sealos domain>/mcp`；OAuth 授权在浏览器中完成，智能体以授权用户的权限工作。由于模板未配置服务端模型密钥，内置 Doop Agent 使用用户在 Settings 中连接的模型账号。
7. 如需找回密码，在 `/auth` 点击 **Forgot password?**。未配置 SMTP 时，Doop 返回 HTTP `200`，并将有效期一小时的链接写入 Pod 日志的 `[mail] SMTP not configured — logging instead` 区块；打开该 URL 即可在 `/auth/reset` 设置新密码。运维人员配置 SMTP 后，链接会通过邮件发送。
8. 管理员权限为可选且需主动配置。默认没有任何账号获得 `admin` 角色。可在定制部署中配置 SMTP 与 `ADMIN_EMAILS` 完成验证后提升，或按上游文档直接在数据库更新 `user.role`；管理员随后可使用 `/admin` 管理实例范围内的画布与账号。

线上验证确认了浏览器登录、引导弹窗、自动创建的首个画布、打开画布、输入文本图层、WebSocket 自动保存、刷新后持久化以及 Pod 替换后持久化。验证所用账号独立于任何运维数据，并随测试部署一并清理。

## 数据、备份与恢复

默认部署将全部可变应用数据保存在 PVC `vn-appvn-data-<app-name>-0` 的 `/app/data` 中：

- `/app/data/pg` 保存 PGlite 数据库，包含账号、画布、画框、页面、评论、工作区与智能体状态。
- `/app/data/assets` 保存上传的图片与文件素材，通过 `/a/<asset-id>.<ext>` 提供。
- 容器日志与 `/tmp` 缓存属于可丢弃数据；PGlite 会在优雅关闭时刷新写入，Pod 预留 30 秒终止时间。

备份 PGlite 时，先停止 Doop 并等待进程退出，再复制 `/app/data/pg` 或对 PVC 做快照。复制运行中的 PGlite 目录可能得到不一致的数据库。若升级或断电后 PGlite 无法启动，请先将 `/app/data/pg` 复制到安全位置再尝试恢复；上游提醒 `pg_resetwal` 可能丢弃近期画布编辑。PostgreSQL 模式将数据库保存在 KubeBlocks 集群的 PVC 中，可使用 KubeBlocks 备份或 `pg_dump`；S3 模式将上传对象保存在私有桶中，而素材表保存在数据库中，因此需要将数据库与存储桶一并备份。

可在运行中的 Pod 内验证默认数据布局：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -lc \
  'du -sh /app/data/pg /app/data/assets; find /app/data/assets -maxdepth 1 -type f | head'
```

删除 Instance 会移除 StatefulSet 与 Pod，但生成的 PVC 会保留到显式删除。删除 PVC 会永久移除 PGlite 数据库与本地素材；删除 KubeBlocks 集群或 ObjectStorageBucket 会永久移除对应数据库或对象存储。删除前请确认数据所属的生成 app 名称，并完成备份或快照。

## 扩缩容

本模板固定运行一个 StatefulSet 副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"` 与 `spec.replicas: 1`。默认 PGlite 数据库仅支持单写入进程，应用卷为 `ReadWriteOnce`，画布 WebSocket 房间、在线状态、撤销状态与常驻智能体任务位于服务端进程内。使用独立卷运行多个副本会拆分画布与上传数据，而让多个副本共享一个 `ReadWriteOnce` 卷需要应用没有为 PGlite 实现的协调机制。因此横向扩展与 HorizontalPodAutoscaler 不适合本模板；需要独立工作区时应创建新的 Doop 实例。

当画布数量、并发编辑人数或画框渲染负载升高时，应纵向扩容。打开 Canvas，选择 Doop StatefulSet 资源卡片，并沿 Sealos 阶梯提高 CPU 或内存。请求值应与阶梯对齐：已验证规格为 `300m` / `102Mi` 请求与 `3` CPU / `1024Mi` 限制。任何资源调整后，应等待全新 Pod 滚动更新，执行编辑器与画框渲染操作，并至少采样 60 秒：CPU 保持在限制的 `70%` 以下，CFS 节流低于 `10%`，内存低于限制且零 OOM Kill、零重启和零就绪抖动。默认分支在 `512Mi` 限制下启动失败，因为 PGlite 峰值超过 `512Mi`。可选 PostgreSQL 分支中 Doop 仍为单副本，应用容器在验证中可接受 `512Mi` 限制，但模板统一保留 `1024Mi`，让默认分支与 PostgreSQL 分支共用安全规格。如数据库负载增长，可通过 KubeBlocks 资源卡片单独调整 PostgreSQL 集群。

存储增长方面，请监控 `vn-appvn-data-<app-name>-0` 的剩余空间。PGlite 数据与本地素材共享初始 `1Gi` 卷，当画布历史或上传文件接近容量上限时，应扩展 PVC 或准备更大的卷，并通过一致性备份与恢复迁移数据。启用 `enable_s3_storage=true` 后，上传素材增长发生在私有桶中，数据库卷只保存 PGlite 或 PostgreSQL 数据；桶容量可独立于 PVC 扩展。调整卷大小、更换存储类或在 PGlite 与 PostgreSQL 之间切换前，请先备份。

## 故障排查

### Pod 启动时进入 CrashLoop 并被 OOMKilled

**症状：** StatefulSet 保持 `0/1`，Pod 在 `Running` 与 `CrashLoopBackOff` 之间切换，启动探针报告端口 `4400` 连接被拒绝，`describe pod` 显示 `Last State: Terminated`、`Reason: OOMKilled`、退出码 `137`，或日志为空。

**原因与修复：** 默认 PGlite 分支启动所需内存超过 `512Mi`，实测峰值为 `524.71Mi`。请在模板或 Canvas 资源卡片中恢复已验证的 `1024Mi` 内存限制（请求 `102Mi`），并替换 Pod。检查事件与当前限制：

```bash
kubectl -n <namespace> describe pod <app-name>-0 | tail -30
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.spec.containers[0].resources}'
kubectl -n <namespace> logs <app-name>-0 --previous --tail=100
```

### 配置 SMTP 后注册要求邮箱验证或登录失败

**症状：** 配置 `SMTP_HOST` 后，新注册显示“检查收件箱”提示，登录返回 `EMAIL_NOT_VERIFIED`，或收不到验证邮件。

**原因与修复：** 上游仅在配置 SMTP 后启用邮箱验证，且 `REQUIRE_EMAIL_VERIFICATION` 默认为 `true`。请完成验证链接，配置可用的 SMTP 主机与端口（`587`、`465`，标准端口被封时 Resend 可使用 `2587`），并检查 `EMAIL_FROM`。为便于自托管使用，可设置 `REQUIRE_EMAIL_VERIFICATION=false` 允许验证前登录；`ADMIN_EMAILS` 提升仍要求邮箱所有权验证。未配置 SMTP 时，注册保持开放，请从 Pod 日志获取验证或重置链接。

### 收不到密码重置邮件

**症状：** **Forgot password?** 提示成功，但邮箱没有收到邮件。

**原因与修复：** 本模板未配置 SMTP。上游会在 Pod 日志的 `[mail] SMTP not configured — logging instead` 下输出重置邮件内容与有效期一小时的链接。读取日志并打开 `/auth/reset` 链接：

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=200 | grep -A8 'SMTP not configured'
```

如需用户收到真实邮件，请在定制部署中配置 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASS` 与 `EMAIL_FROM`。重置链接一小时过期，每次请求都会生成新链接。

### 画布实时编辑停止同步或 WebSocket 断开

**症状：** 在线状态消失，一个浏览器显示已保存但另一个浏览器未更新，浏览器控制台报告 `/ws` WebSocket 错误，或画布反复重连。

**原因与修复：** 确认两条 Ingress 使用同一主机，且 `-ws` Ingress 仍带有 `nginx.ingress.kubernetes.io/backend-protocol: WS`、3600 秒读写超时与 HTTP/1.1 升级请求头。检查 Pod 是否 Ready、Service Endpoints 是否健康：

```bash
kubectl -n <namespace> get ingress,svc,endpoints,pod | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

确认浏览器使用与 `BETTER_AUTH_URL` 一致的生成 HTTPS 主机；主机名不匹配会破坏已认证 WebSocket 加入。不要将 StatefulSet 扩展到多个副本，因为每个 Pod 会持有独立的内存房间与独立的 PGlite 写入者。

### 素材上传失败或 `/a/` 返回 403/404

**症状：** 上传图片或打开 `/a/<asset-id>.png` 失败，画框显示图片损坏，或直接访问对象存储 URL 返回 `403`。

**原因与修复：** 启用 `enable_s3_storage=true` 时，直接匿名访问私有桶对象返回 HTTP `403` 属于预期行为；请检查部署中的 `BUCKET` 是否已设置、`object-storage-key` 与 `object-storage-key-<service-account>-<app-name>` Secret 是否存在，以及 `S3_FORCE_PATH_STYLE=true` 是否保留以适配 Sealos path-style 端点。关闭 S3 时，确认 Pod 对 `/app/data/assets` 具有写权限且 PVC 仍有空间：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -lc \
  'df -h /app/data; ls -la /app/data/assets | head'
kubectl -n <namespace> logs statefulset/<app-name> --tail=200 | grep -i -E 'storage|asset|s3|error'
```

如果启用 S3 前已有本地素材，旧对象仍留在本地 PVC 中；请重新上传或将其复制到桶中。Ingress 的 `proxy-body-size: 32m` 限制上传大小，如需更大文件请同时提高该注解与应用请求上限。

### 画框截图 `/i/<frame-id>.png` 失败或为空白

**症状：** 画框在浏览器中正常显示，但 `/i/<frame-id>.png` 返回错误、空白图片或 HTTP `500`。

**原因与修复：** 画框渲染由容器内 Chromium 完成。确认 Pod 仍运行固定镜像并设置 `CHROME_PATH=/usr/bin/chromium` 与 `CHROME_NO_SANDBOX=1`，检查内存与日志：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -lc \
  'echo "$CHROME_PATH"; echo "$CHROME_NO_SANDBOX"; ls -l "$CHROME_PATH"'
kubectl -n <namespace> logs statefulset/<app-name> --tail=200 | grep -i -E 'chrom|render|frame|screenshot'
```

较大的画框或大量并发渲染可能耗尽容器内存限制；请恢复 `1024Mi` 或通过 Canvas 提高。如果画框加载命名空间无法访问的外部资源，请将图片作为上传素材或内联数据嵌入，使截图不依赖被阻断的出站网络。

### 升级后 PGlite 启动失败或数据看似损坏

**症状：** Pod 一直未就绪，日志提示 PGlite 初始化或 PostgreSQL 版本不兼容，或更换镜像后画布缺失。

**原因与修复：** 停止 Pod 或将其缩容到零，将 `/app/data/pg` 复制到安全备份位置，并检查日志中的 `upgrade` 或 `PG_VERSION` 消息。上游会自动升级旧版 PGlite 目录并保留 `data/pg.pg18-backup` 副本；请在 `1Gi` 卷上预留足够空间容纳副本。不要在没有备份的情况下运行 `pg_resetwal`，因为它可能丢弃近期画布编辑。请恢复已知良好的 PGlite 目录，或切换到 `enable_postgresql=true` 并重新导入数据。

### Doop Agent 没有免费额度或任务一直排队

**症状：** Agents 面板提示在 Settings 连接套餐，`@mention` 卡片保持排队，或启动日志报告 `ANTHROPIC_API_KEY not set`。

**原因与修复：** 未配置服务端模型密钥时属于预期行为。用户可在 Settings 连接自己的 ChatGPT 或模型账号，也可连接 Claude Code、Codex 等外部 MCP 客户端。如需服务端提供免费额度，请在定制部署中设置 `ANTHROPIC_API_KEY` 与大于 `0` 的 `RESIDENT_TASK_LIMIT`（默认 `0`），然后重启 Pod。用户连接的 MCP 智能体无需服务端密钥，并继承授权用户的画布权限。

### 公网 URL 返回 502/503/504 或 Pod 一直 Pending

**症状：** 主机可以解析但返回网关错误，Pod 保持 `Pending`，或 PVC 未绑定。

**原因与修复：** 检查命名空间配额、节点容量、`openebs-backup`、Service Endpoints、两条 Ingress 与 TLS Secret：

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> get events --sort-by=.lastTimestamp | tail -30
kubectl -n <namespace> get svc,endpoints,ingress,pvc | grep <app-name>
```

每个实例需要 `1Gi` PVC，启用可选分支时还需要 KubeBlocks PostgreSQL 卷与存储桶。仅在确认归属后删除废弃测试声明，然后重新部署。替换 Pod 后，请留出几秒让就绪探针与 Service Endpoints 收敛后重试。

如需更多上游帮助，请查看 [Doop README](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/README.md)、[Doop Issues](https://github.com/doop-design/doop/issues) 与 [Sealos 文档](https://sealos.io/docs)。

## 许可证

Doop 采用 [GNU Affero 通用公共许可证 v3.0](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/LICENSE)。容器镜像包含 Node.js、Chromium、字体与 npm 依赖，各自遵循相应许可证。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
