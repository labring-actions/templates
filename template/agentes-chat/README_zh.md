# 在 Sealos 上部署和托管 agentes.chat

agentes.chat 是开源、可自托管的 Slack 替代方案，让团队和 AI 智能体在公共频道、话题、私信、任务、云盘、Wiki、例行任务与审批流程中协同工作。该 Sealos 模板以单副本 StatefulSet 运行固定版本 `0.1.31` 服务端，配套 KubeBlocks PostgreSQL 16.4 与 pgvector、私有 Sealos 对象存储桶或 `1Gi` 本地文件卷、公网 HTTPS Ingress，以及首次账号的所有者初始化流程。

![agentes.chat 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/agentes-chat/website-screenshot.webp)

## 关于 agentes.chat 托管

模板部署一个加固的应用 StatefulSet、一个启用 pgvector 的 KubeBlocks PostgreSQL 16.4 Cluster、数据库初始化 Job、`wait-for-postgres` 初始化容器、ClusterIP Service、TLS Ingress 和 Sealos App 入口。PostgreSQL 在 `openebs-backup` 存储类的 `1Gi` ReadWriteOnce 卷中保存用户、工作区、消息、智能体、任务、例行任务、Wiki 页面与云盘元数据。当 `enable_s3_storage=false` 时，云盘上传文件保存在挂载到 `/data/files` 的 `1Gi` ReadWriteOnce 卷中；当 `enable_s3_storage=true` 时，文件保存在独立的私有 Sealos `ObjectStorageBucket` 中。

应用镜像内置 Hono API、React Web 界面、WebSocket/SSE 实时服务端、PostgreSQL 迁移，以及用于会话签名和凭据加密的 `AGENTES_SECRET`。模板设置 `DATABASE_POOL_MAX=3`、`OUTBOX_MAX_IN_FLIGHT_CEILING=12`、`OUTBOX_MAX_IN_FLIGHT=12`、`OUTBOX_QUICK_SLOTS=4` 与 `MACHINE_HELLOS_AT_ONCE=2`，匹配已验证的 `500m / 512Mi` 资源规格。PostgreSQL 使用启动时即生效的调优参数：`shared_buffers=16MB`、`max_connections=32`、`work_mem=1MB`、`temp_buffers=1MB`、`maintenance_work_mem=8MB`、`effective_cache_size=64MB` 与 `jit=off`。

2026-12-19 的 Sealos 线上验证覆盖两种存储分支。首个注册用户成为所有者，完成四步引导，跳过可选的 Jev 配置，在 `#general` 发消息、创建频道、创建智能体、上传并下载云盘文件，退出后重新登录且数据完整保留。S3 分支将 `55` 字节上传文件写入私有存储桶；下载文件与桶内对象的 SHA-256 都与源文件 `103c7b9ae6f377324745f76b508a5af0b87efd5f86ab9db6b9c57cda817ad962` 一致，匿名对象访问返回 HTTP `403`。两个分支均达到 Ready，重启次数为零，OOM 事件为零。

## 常见使用场景

- **团队聊天与 AI 智能体协作**：在一个自托管工作区中运行公共频道、话题、私信、通知、审批和智能体预算。
- **AI 辅助研发与运维**：为智能体配置模型、MCP 连接器、技能、例行任务、任务板、记忆、Wiki 权限，以及受控的计算机或浏览器能力。
- **知识与文件协作**：在同一工作区中管理对话、项目任务、Wiki 页面、文档版本和上传文件，并保留访问控制。
- **私有团队部署**：在 Sealos 上使用托管 PostgreSQL、持久化存储、TLS 主机名和私有对象存储选项运行工作区。
- **自动化与审批流**：按计划或事件运行例行任务、将消息路由给智能体，并为敏感操作设置人工审批。
- **多客户端接入**：Web、桌面端、手机端和 API 客户端连接同一自托管服务器地址。

## agentes.chat 托管依赖

- 一个可调度已验证资源的 Sealos 工作区：应用和 PostgreSQL 容器请求 `50m` CPU 与 `51Mi` 内存，限制 `500m` CPU 与 `512Mi` 内存。
- 一个启用 pgvector 的 KubeBlocks PostgreSQL `16.4.0` Cluster，并在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce 卷。
- 通过 `enable_s3_storage` 选择文件存储：`false` 为 `/data/files` 创建 `1Gi` ReadWriteOnce 卷；`true` 为云盘上传文件创建一个私有 Sealos `ObjectStorageBucket`。
- 支持 WebSocket 与 SSE 升级的公网 HTTPS 主机名。Ingress 提供托管 TLS、HTTP 到 HTTPS 重定向、HTTP/1.1 代理、为实时流关闭缓冲，以及 300 秒读写超时。
- 每次部署使用唯一的 `app_name` 与 `app_host`。`PUBLIC_URL` 由公网主机名生成，浏览器会话需要匹配的 HTTPS 源。
- 服务端到运维方配置的 AI 提供方、MCP 连接器和其他外部服务的出站 HTTPS 访问能力。应用也支持通过运维配置接入本地或私有的兼容模型端点。
- 支持 JavaScript、WebSocket 和文件上传的现代浏览器。已验证的核心工作区无需外部 Redis、消息队列或语音服务。
- 由运维管理的 PostgreSQL 卷、上传文件与生成的 `AGENTES_SECRET` 备份。模板未配置 SMTP 或商业邮件密钥，因此基于邮件的密码重置默认关闭。

### 部署相关链接

- [agentes.chat 官网](https://agentes.chat)：产品介绍、托管服务与自托管入口。
- [agentes.chat 文档](https://agentes.chat/docs)：产品指南、功能说明与部署文档。
- [agentes.chat GitHub 仓库](https://github.com/agentes-chat/agentes-chat)：应用源码、问题追踪、讨论与发布历史。
- [官方自托管指南](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/SELF_HOSTING.md)：`v0.1.31` 的环境要求、域名、反向代理行为、注册规则、S3 设置、备份与运维说明。
- [官方 Docker Compose 文件](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/docker-compose.yml)：上游 PostgreSQL 18 + pgvector、应用、语音、向量嵌入以及可选代理/Tailscale 定义。
- [官方 Dockerfile](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/Dockerfile)：镜像构建、运行时入口、内置 Web 资源与服务端进程。
- [agentes.chat 容器镜像包](https://github.com/agentes-chat/agentes-chat/pkgs/container/agentes)：本模板使用的已发布 GHCR 镜像。
- [agentes.chat v0.1.31 发布页](https://github.com/agentes-chat/agentes-chat/releases/tag/v0.1.31)：与固定镜像摘要对应的版本。
- [agentes.chat GitHub 问题](https://github.com/agentes-chat/agentes-chat/issues)：缺陷报告、功能请求与故障支持。
- [agentes.chat 讨论区](https://github.com/agentes-chat/agentes-chat/discussions)：社区问答、部署经验与路线图讨论。

## 实现细节

**架构组件：**

- **Template CR（`Template/agentes-chat`）**：定义 `agentes.chat` 标题、官网、GitHub 仓库、双语描述、图标、官网截图、README 链接、`tool` 与 `ai` 分类、生成的 `app_name`、`app_host`、`agentes_secret`，以及布尔输入 `enable_s3_storage`。
- **条件存储资源**：`enable_s3_storage=true` 时创建以生成应用名命名的私有 `ObjectStorageBucket`；`enable_s3_storage=false` 时创建名为 `<app>-local-storage` 的 ConfigMap，设置 `storage-mode=local-filesystem` 与 `files-dir=/data/files`。
- **PostgreSQL RBAC**：为 KubeBlocks 数据库控制器创建名为 `<app>-pg` 的 ServiceAccount、Role 与 RoleBinding。
- **KubeBlocks `Configuration`（`<app>-pg-postgresql`）**：引用 `<app>-pg` Cluster，并在 Cluster 启动前设置 PostgreSQL 配置。它配置 `effective_cache_size=64MB`、`jit=false`、`maintenance_work_mem=8MB`、`max_connections=32`、`shared_buffers=16MB`、`temp_buffers=1MB` 与 `work_mem=1MB`。
- **KubeBlocks `Cluster`（`<app>-pg`）**：以单副本运行 PostgreSQL `16.4.0`，启用首选 Pod 反亲和、内置 pgvector（`KB_EMBEDDED_PGVECTOR=on`），在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce `data` 卷，终止策略为 `Delete`。控制器会创建包含数据库与管理边车的 PostgreSQL Pod。
- **数据库初始化 Job（`<app>-pg-init`）**：使用 `postgres:16.4-alpine` 等待 PostgreSQL，创建缺失的 `agentes` 数据库，启用 `vector` 扩展并校验其存在。Job 最长允许 `1800` 秒，最多重试 `10` 次，完成后保留元数据 `300` 秒。
- **应用 StatefulSet（`<app>`）**：固定运行一个副本，`serviceName` 与生成名称一致，设置 `revisionHistoryLimit: 1`、禁用 ServiceAccount token 挂载、终止宽限期 `40` 秒，并以 UID/GID `1000:1000`、`fsGroup: 1000` 与 `RuntimeDefault` seccomp 的非 root 安全上下文运行。
- **`wait-for-postgres` 初始化容器**：以 UID/GID `70:70` 运行 `postgres:16.4-alpine`，轮询 PostgreSQL，直到 `agentes` 数据库包含 `vector` 扩展，最长等待约 `600` 秒。
- **agentes.chat 主容器**：运行固定镜像 `ghcr.io/agentes-chat/agentes:0.1.31@sha256:3c61292081484cbce5900579c1b749f4c0c3511fcfc6c865d629ae122b94fde2`，使用 `imagePullPolicy: IfNotPresent`，移除全部 Linux capabilities，并在 `3000/tcp` 的命名端口 `http` 提供服务。它同时处理 Web、REST API、实时流与数据库迁移。
- **本地文件卷条件配置**：`enable_s3_storage=false` 时，StatefulSet 的 `vn-datavn-files` 声明在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce 卷，挂载到 `/data/files` 并通过 `FILES_DIR` 暴露。`enable_s3_storage=true` 时，StatefulSet 不挂载应用卷，上传文件由 `ObjectStorageBucket` 保存。
- **应用 Service（`<app>`）**：ClusterIP Service 将 `80/tcp` 命名端口 `http` 转发到容器端口 `3000/tcp`。
- **根路径 Ingress（`<app>`）**：使用托管通配符证书发布 `https://<app_host>.<Sealos 域名>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体上限、64k 请求与代理缓冲区、HTTP/1.1 后端代理、为实时流关闭代理缓冲、300 秒读写超时，并对 JS、CSS、GIF、JPEG 和 PNG 响应应用 30 天缓存规则。
- **Sealos App 入口（`<app>`）**：名为 `agentes.chat` 的 `link` App 从 Launchpad、Sealos Desktop 与 Canvas 打开生成的 HTTPS 地址。
- **运行时清单**：一个 Template CR、一个条件 ObjectStorageBucket 或 ConfigMap、一组数据库 ServiceAccount/Role/RoleBinding、一个 KubeBlocks Configuration、一个带 `1Gi` 卷的 PostgreSQL Cluster、一个 pg-init Job、一个包含初始化容器与主容器的 StatefulSet、一个可选 `1Gi` 本地文件卷、一个 ClusterIP Service、一个 TLS Ingress 与一个 App 入口。

**配置：**

- **镜像与运行端口**：`ghcr.io/agentes-chat/agentes:0.1.31@sha256:3c61292081484cbce5900579c1b749f4c0c3511fcfc6c865d629ae122b94fde2`，`imagePullPolicy: IfNotPresent`。`NODE_ENV=production`、`HOST=0.0.0.0` 与 `PORT=3000` 绑定服务进程；Service 将公网端口 `80` 映射到 `http`。
- **公网地址与 TLS**：`PUBLIC_URL=https://<app_host>.<Sealos 域名>` 与 Ingress 主机及 App 链接保持一致。Ingress 使用 `secretName: ${{ SEALOS_CERT_SECRET_NAME }}`。`PUBLIC_URL` 必须与用户打开的地址完全一致，以支持登录、链接、WebSocket 和 API 源校验。
- **生成的应用密钥**：`AGENTES_SECRET` 从 `defaults.agentes_secret` 获取自动生成的 64 字符值，用于签名会话并加密组织保存的模型、连接器、邮箱与数据库凭据。请把它与数据库备份一起保存；变更该值会使现有会话失效，并使先前保存的加密凭据无法解密。
- **PostgreSQL 连接与连接池**：主容器从 `<app>-pg-conn-credential` 读取 `PG_HOST`、`PG_PORT`、`PG_USER`、`PG_PASSWORD`，为数据库 `agentes` 组装 `DATABASE_URL`（`sslmode=disable`），并通过 `DATABASE_POOL_MAX=3` 限制连接池。
- **工作负载并发限制**：`OUTBOX_MAX_IN_FLIGHT=12`、`OUTBOX_MAX_IN_FLIGHT_CEILING=12`、`OUTBOX_QUICK_SLOTS=4` 与 `MACHINE_HELLOS_AT_ONCE=2` 将后台任务和重连计算机问候控制在已验证的数据库与内存范围内。
- **启动迁移**：`RUN_MIGRATIONS_ON_BOOT=true` 使服务端在监听前执行数据库迁移。pg-init Job 与 `wait-for-postgres` 初始化容器确保 PostgreSQL 与 pgvector 已就绪。
- **S3 存储模式**：`enable_s3_storage=true` 时创建私有对象存储桶，从 `object-storage-key` 读取密钥与端点，从 `object-storage-key-<namespace>-<app>` 读取生成桶名，并设置 `S3_REGION=us-east-1`、`S3_PATH_STYLE=true`、`S3_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)` 与 `S3_PRESIGNED_URLS=false`。文件流量由应用经公网 HTTPS 源代理传输。
- **本地存储模式**：`enable_s3_storage=false` 时从生成的 ConfigMap 设置 `FILES_DIR=/data/files`，把 `1Gi` `vn-datavn-files` 卷挂载到 `/data/files`，并将上传文件保存在 `openebs-backup` 存储类。
- **PostgreSQL 调优**：`Configuration` 资源设置 `max_connections=32`、`shared_buffers=16MB`、`work_mem=1MB`、`temp_buffers=1MB`、`maintenance_work_mem=8MB`、`effective_cache_size=64MB` 与 `jit=false`。Configuration 位于 Cluster 之前，使 PostgreSQL 冷启动时立即采用这些值。
- **健康探针**：启动探针每 `5` 秒调用 `GET /api/health`，超时 `3` 秒，失败阈值 `120`。就绪探针每 `10` 秒调用 `GET /api/health`，超时 `3` 秒，失败阈值 `3`。存活探针每 `20` 秒调用 `GET /api/health/live`，超时 `5` 秒，失败阈值 `3`。
- **安全上下文**：Pod 以非 root UID/GID `1000:1000` 运行，设置 `fsGroup: 1000`、`RuntimeDefault` seccomp、禁止提权并移除全部 capabilities。ServiceAccount token 挂载已禁用。初始化容器以 UID/GID `70:70` 运行。
- **账号模型与首次启动**：全新实例初始开放注册，并预置账号为零。首个在 `/signup` 创建的账号成为所有者。此后 `/api/instance` 返回 `signup: invite` 与 `ownerClaim: false`，后续访问在 `/login` 使用受邀账号登录。
- **邮件行为**：模板没有配置 `SMTP_URL` 或商业邮件 API 密钥。外发邮件会以未发送状态写入容器日志，邮箱验证与密码重置保持关闭。邀请链接与邀请审批需要从日志复制链接，或在自定义部署中补充邮件配置。
- **Ingress 行为**：Ingress 将请求体限制为 `32m`，禁用代理缓冲并使用 HTTP/1.1，设置 300 秒读写超时，并对静态 JS、CSS、GIF、JPEG 和 PNG 路径添加 30 天公共缓存策略。
- **遥测**：镜像默认每天发送一次匿名使用报告；运维方可在 **Settings → General** 关闭遥测，或在自定义部署中设置 `TELEMETRY=off`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| agentes.chat 主容器 | 50m | 500m | 51Mi | 512Mi | `enable_s3_storage=false` 时在 `/data/files` 使用 `1Gi`；为 `true` 时使用私有 ObjectStorageBucket |
| `wait-for-postgres` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL 16.4 `postgresql` 容器 | 50m | 500m | 51Mi | 512Mi | `openebs-backup` 上的 `1Gi` ReadWriteOnce `data` 卷 |

2026-12-19 的 Sealos 线上验证部署了两种存储分支，并覆盖引导流程、登录持久化、频道与智能体创建、云盘上传下载、健康端点、未认证 API 拒绝、S3 对象校验以及长时间冷启动稳定性窗口。最终本地存储实例持续 Ready，重启次数为零，OOM 事件为零；应用 cgroup 当前内存维持在约 `329-345 MB`，PostgreSQL Pod cgroup 维持在约 `500-520 MB`，其中包含共享缓冲区与可回收文件缓存。基线采样窗口记录应用 CPU 峰值最高 `0.1384` 核、PostgreSQL 峰值最高 `0.1353` 核，均处于已验证的 `500m` 上限以内。请求值采用 Sealos 资源阶梯：主容器与 PostgreSQL 为 `50m / 51Mi`，初始化与初始化 Job 容器为 `50m / 12Mi`。

## 为什么在 Sealos 上部署 agentes.chat？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，为私有团队工作区整合计算、存储、网络与运维能力：

- **一键部署**：在 [Sealos](https://sealos.io) 上通过一个模板创建应用 StatefulSet、KubeBlocks PostgreSQL Cluster、pgvector 初始化、TLS Ingress 与 App 入口。
- **托管 Kubernetes 基础**：在 Canvas 中检查 StatefulSet、PostgreSQL Cluster、Job、Pod、Service、Ingress、事件与日志，由 Kubernetes 负责协调与重启。
- **带 pgvector 的托管 PostgreSQL**：运行已调优的 KubeBlocks 数据库，提供持久化存储与用于搜索和智能体记忆的向量扩展。
- **灵活的云盘存储**：通过一个布尔输入选择 `1Gi` 本地持久化卷，或启用私有 Sealos 对象存储桶。
- **自动公网 HTTPS 与实时连接**：获得带托管 TLS 的主机名，支持 HTTP/1.1 流式传输、禁用代理缓冲，并为 WebSocket 与 SSE 提供 300 秒超时。
- **按量付费资源**：从已验证的请求与上限起步，在资源卡片中监控资源使用，并随团队活动纵向扩容。
- **Canvas、AI 对话与资源卡片**：在一个控制台中运维工作区、查看资源压力和日志，并交互式调整 CPU、内存或存储。

## 部署指南

1. 打开 [agentes.chat 模板](https://sealos.io/products/app-store/agentes-chat) 并点击 **Deploy Now（立即部署）**。
2. 选择 `enable_s3_storage`：保留 `false` 使用 `1Gi` 本地 `/data/files` 卷，或设为 `true` 使用私有 Sealos 对象存储桶。确认生成的应用名与公网主机后提交部署。
3. 镜像可用时，典型部署会在 2-3 分钟内完成。在 Canvas 中查看 StatefulSet、KubeBlocks PostgreSQL Cluster、`pg-init` Job、Service、Ingress、App，以及输入选择的本地 PVC 或 ObjectStorageBucket。
4. 等待应用 Pod 显示 `1/1 Running` 且重启次数为零，PostgreSQL Pod 显示 `4/4 Running`，KubeBlocks Cluster 显示 `Running`，`pg-init` Job 显示 `1/1` 完成。确认 `1Gi` PostgreSQL PVC 为 `Bound`；在 `enable_s3_storage=false` 时同时确认本地文件 PVC 为 `Bound`。
5. 打开生成的 HTTPS 地址或点击 `agentes.chat` 应用卡片。全新实例在 `/signup` 使用首个所有者邮箱、显示名称和至少 8 字符密码完成 **Create account**；模板没有默认凭据。
6. 完成四步引导：选择 **For my team**，命名工作区，选择首个智能体并继续。可选的托管智能体与 Jev 步骤可通过 **Continue without AI** 与 **Do it later** 跳过。
7. 进入工作区，打开 `#general` 发送消息，创建频道或智能体，并打开 **Drive** 上传文件。下载上传文件并与源文件比较 SHA-256。退出后在 `/login` 重新登录，确认所有者账号、消息、频道与文件保持完整。
8. 当 `enable_s3_storage=true` 时，确认 `ObjectStorageBucket` 返回生成桶名且 `policy: private`，确认容器日志中的 `platform file storage` 为 `kind: s3`，并验证匿名直接访问桶内对象返回 HTTP `403`。
9. 使用 `GET /api/health`、`GET /api/health/live` 与 `GET /api/instance` 检查服务健康。确认未认证 `GET /api/app/me` 返回 HTTP `401`，未知 `/api/...` 路由返回 HTTP `404`，并检查 Pod 日志中是否存在持续错误、OOM 事件或重启。
10. 在 **Settings → AI and usage** 配置组织模型密钥或连接器，分别备份 PostgreSQL 卷与 `AGENTES_SECRET`，并在生产使用前删除临时测试频道、智能体、消息与云盘文件。

## 登录与首次所有者初始化

公网入口为 `https://<app_host>.<Sealos 域名>/`。agentes.chat 不包含预置管理员、演示账号、默认密码或部署时凭据输入。首位完成注册的访客创建所有者账号，后续成员使用受邀账号登录。

1. 打开 `https://<app_host>.<Sealos 域名>/signup`。在首个账号创建前，`GET /api/instance` 返回 `"signup":"open"`。
2. 输入所有者邮箱并点击 **Continue**，输入显示名称并点击 **Continue**，然后创建至少 8 个字符的密码并点击 **Create account**。
3. 首个账号成为工作区所有者。创建完成后，`GET /api/instance` 返回 `"signup":"invite"` 与 `"ownerClaim":false`；后续登录使用 `/login`。
4. 完成四步引导：选择 **For my team**，输入工作区名称，选择首个智能体角色并继续。在 AI 连接界面使用 **Connect later** 与 **Continue without AI** 跳过可选的 Jev 步骤，在 Jev 界面选择 **Do it later**，随后进入工作区。
5. 如需接入 AI 提供方，打开 **Settings → AI and usage** 添加组织的模型密钥。模板初始不包含模型 API 密钥或 OAuth 提供方凭据。
6. 验证账号持久化：退出后在 `/login` 重新登录。线上验证确认退出再登录后，所有者账号、工作区、消息、频道、智能体与云盘文件仍然存在。
7. 请把生成的 `AGENTES_SECRET` 与 PostgreSQL 备份一起保存。该密钥用于签名会话并加密已保存的模型、连接器、邮箱与数据库凭据；变更后现有会话失效，先前加密的凭据将无法读取。
8. 模板未配置邮件发送，因此 **Forgot my password** 流程保持隐藏，外发邀请以未发送状态写入容器日志。可通过运维管理的数据库恢复流程恢复访问，或在恢复数据库后创建受邀账号。如需重置链接与真实邮件发送，请在自定义部署中添加 `SMTP_URL` 或邮件 API 密钥。

## 使用 agentes.chat

### 频道、私信、任务与智能体

左侧导航提供 **Home**、**Threads**、**Tasks**、**Drive**、**Team** 与 **Settings**。通过 **Channels → New channel** 创建频道，使用 `@` 提及调用智能体，发起话题、分配任务，并在 Inbox 查看审批与通知。

每个智能体包含角色、指令、所有者、模型选择、受众、预算与安全设置。在 **Settings → AI and usage** 配置组织模型，或连接外部智能体计算机以执行本地浏览器与命令操作。例行任务可按计划或事件触发；Wiki 页面、记忆、技能与 MCP 连接器扩展智能体工作范围。

### 云盘与文件存储

打开 **Drive** 上传文件、创建文档、搜索文件并查看版本。线上验证通过浏览器界面上传文本文件，读取其元数据与版本，下载字节并确认与源文件 SHA-256 完全一致。`enable_s3_storage=false` 时，文件保存在应用 PVC 的 `/data/files`；`enable_s3_storage=true` 时，文件保存在私有 Sealos 存储桶。由于 `S3_PRESIGNED_URLS=false`，已认证下载由应用经公网 HTTPS 端点流式转发。

### AI 提供方、Jev 与集成

服务初始不包含组织模型密钥。在 **Settings → AI and usage** 添加一个或多个受支持的模型提供方密钥，或配置自定义 OpenAI 兼容/Anthropic 兼容端点。路由器与用于小决策的 Jev 功能属于可选组件；未配置 Jev 时，可使用 `@mentions` 显式调用智能体。

连接器、Composio 工具包、邮箱、语音提供方、外部智能体计算机以及桌面端或手机端客户端，需要相应的凭据或配套服务。核心频道、Drive、本地存储、PostgreSQL 持久化与身份认证仅依赖模板资源即可运行。

### 健康与 API 检查

公网服务提供健康与实例元数据端点，可用于运维检查：

```bash
BASE=https://<app-host>.<Sealos domain>
curl -fsS "$BASE/api/health"
curl -fsS "$BASE/api/health/live"
curl -fsS "$BASE/api/instance"
curl -i "$BASE/api/app/me"
```

`/api/health` 返回 `status: ok`、版本 `0.1.31`、`edition: selfhost` 与数据库状态 `ok`。`/api/health/live` 检查进程存活。`/api/instance` 返回公网地址、源码地址、登录选项、注册模式与所有者声明状态。受保护的 `/api/app/...` 路由在缺少有效会话时返回 HTTP `401`；未知 API 路由返回 HTTP `404`。

## 存储与持久化

PostgreSQL 在 KubeBlocks 的 `1Gi` `data` 卷中持久化用户、会话元数据、组织、角色、频道、消息、智能体、任务、例行任务、Wiki 页面、云盘元数据、预算与审计事件。KubeBlocks Cluster 使用 `terminationPolicy: Delete`；删除 Cluster 或 Instance 前请先快照或备份数据库。

云盘上传文件使用以下两种持久化后端之一：

- **本地卷（`enable_s3_storage=false`）**：在 `openebs-backup` 上使用一个 `1Gi` ReadWriteOnce 卷挂载到 `/data/files`。Pod 以 `fsGroup: 1000` 运行，应用以 UID/GID `1000:1000` 写入文件。
- **私有对象存储（`enable_s3_storage=true`）**：使用一个私有 Sealos `ObjectStorageBucket`。模板不创建应用 PVC；上传文件仅通过已认证的应用路由访问，匿名直接访问桶对象返回 HTTP `403`。

模板不包含定时备份 Job。请把 PostgreSQL 卷、使用本地模式时的文件卷、使用 S3 模式时的桶对象，以及生成的 `AGENTES_SECRET` 作为一套恢复资产统一备份。若恢复数据库时缺少匹配的 `AGENTES_SECRET`，加密凭据将无法读取。

## 扩缩容

模板将应用 StatefulSet 与 KubeBlocks PostgreSQL Cluster 各固定为单副本。该单副本拓扑是线上验证配置，包含单个 PostgreSQL 实例，未配置 HA 备库、只读副本、副本自动扩缩器或横向 Pod 自动扩缩器。

可在 Canvas 资源卡片或通过 Kubernetes 资源命令进行纵向调整。已验证规格为应用与 PostgreSQL 请求 `50m` CPU、`51Mi` 内存，上限 `500m` CPU、`512Mi` 内存；初始化工作负载请求 `50m / 12Mi`，上限 `500m / 128Mi`。每次调整一个 Sealos 资源阶梯档位，并在新的 60 秒窗口中观察 CPU 限流、内存工作集、OOM 事件、重启次数、健康端点、数据库延迟与日志。并发提高时，可同步提高 PostgreSQL 与应用的内存和 CPU 上限，并让 `DATABASE_POOL_MAX` 与 outbox 并发设置匹配连接池规模。

PostgreSQL 存储初始为 `1Gi`，本地云盘存储初始为 `1Gi`。当存储类支持在线扩容时，可扩展 PVC；否则在维护窗口迁移到更大卷。本地文件存储接近容量时，可清理旧的云盘文件，或启用 `enable_s3_storage=true` 使用独立扩容的对象存储。S3 模式移除应用文件 PVC，使桶容量独立于 Pod 增长。

如需增加横向容量，请使用唯一的 `app_name` 与 `app_host` 部署多个独立实例。应用在已验证的单副本规格下支持多用户与并发实时连接；任何自定义多副本拓扑都应在生产使用前单独验证。

## 故障排查

### Pod 停留在 `PodInitializing` 或持续未就绪

`wait-for-postgres` 初始化容器等待 PostgreSQL 与 `vector` 扩展，`pg-init` Job 负责创建 `agentes` 数据库与扩展。请先检查 Job、KubeBlocks Cluster、PVC 与连接 Secret。

```bash
kubectl get pod,job,cluster,pvc -n <namespace> | grep <app-name>
kubectl describe pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 -c wait-for-postgres --tail=100
kubectl logs -n <namespace> job/<app-name>-pg-init
```

确认 `<app-name>-pg` 显示 `Running`，`<app-name>-pg-postgresql-0` 显示 `4/4 Running`，并且 `data` PVC 在 `openebs-backup` 上为 `Bound`。若修改过 Configuration，请保持它位于 Cluster 之前，并使用 `max_connections: '32'` 与 `jit: 'false'`；无效的 Patroni 或 KubeBlocks 参数会被拒绝或回退到默认值。

### 应用健康检查失败或实时请求断开

检查公网健康端点、容器日志、数据库状态与 Ingress 行为：

```bash
curl -i https://<app-host>.<Sealos 域名>/api/health
curl -i https://<app-host>.<Sealos 域名>/api/health/live
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=200
kubectl describe pod -n <namespace> <app-name>-0
```

数据库连接健康时，`/api/health` 返回 `"database":"ok"`。请检查迁移失败、数据库连接池耗尽、内存压力或重启。保持 `DATABASE_POOL_MAX=3` 与 PostgreSQL `max_connections=32` 匹配，并确保 Ingress 对 WebSocket 与 SSE 流禁用缓冲且保留 300 秒读写超时。

### 首个账号无法注册或出现源校验错误

`PUBLIC_URL` 必须与浏览器打开的 HTTPS 公网源完全一致。首个所有者账号创建后，`/api/instance` 返回 `signup: invite`；`/signup` 仅在首个账号创建前开放。所有者使用 `/login`，后续成员从工作区邀请。

```bash
curl -fsS https://<app-host>.<Sealos 域名>/api/instance
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=100
```

更换主机名时，可部署全新实例，或同步更新 `PUBLIC_URL`、Ingress 主机与 App 地址。修改 `AGENTES_SECRET` 会使现有会话失效，并导致已保存的模型凭据无法解密，因此请把生成值随数据库备份一起保持稳定。

### 云盘上传或下载失败

本地存储模式下，确认 `enable_s3_storage=false`、`vn-datavn-files` PVC 为 `Bound`、已挂载到 `/data/files`，并且 Pod 使用 `fsGroup: 1000` 与 UID/GID `1000:1000`。

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-name>-0 -- sh -lc 'df -h /data/files && touch /data/files/healthcheck && rm /data/files/healthcheck'
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=200
```

S3 模式下，确认 `ObjectStorageBucket` 状态就绪且 `policy: private`，`object-storage-key` 与 `object-storage-key-<namespace>-<app-name>` 两个 Secret 存在，应用日志中的 `platform file storage` 为 `kind: s3`，并且 Pod 已注入 S3 环境变量。匿名直接访问桶返回 HTTP `403`；通过已认证应用端点下载返回 HTTP `200`。

### 密码重置不可用或邀请仅出现在日志中

模板未配置 SMTP 或邮件 API 密钥。外发消息会带有未发送标记写入日志，因此邮箱验证与 **Forgot my password** 流程保持隐藏。可从日志复制邀请链接，或在自定义部署中配置 `SMTP_URL` 或兼容邮件服务以发送真实邮件并启用重置链接。

```bash
kubectl logs -n <namespace> <app-name>-0 -c <app-name> | grep -i 'email'
```

所有者账号恢复可通过数据库备份或经运维批准的账号调整完成，并请把 `AGENTES_SECRET` 与数据库一起保存。

### 智能体不回复或 AI 调用失败

新部署初始不包含模型提供方密钥，智能体在配置组织凭据后才能回复。打开 **Settings → AI and usage**，添加受支持的提供方密钥或自定义兼容端点，并在设置界面测试模型。可选的 Jev 路由与向量嵌入功能需要各自的密钥和端点。同时确认 Pod 能通过 HTTPS 访问已配置的提供方。

### 获取帮助

- [agentes.chat 文档](https://agentes.chat/docs)
- [自托管指南](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/SELF_HOSTING.md)
- [agentes.chat GitHub 问题](https://github.com/agentes-chat/agentes-chat/issues)
- [agentes.chat 讨论区](https://github.com/agentes-chat/agentes-chat/discussions)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

agentes.chat 采用 [GNU Affero General Public License v3.0 only](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/LICENSE)（`AGPL-3.0-only`）。[NOTICE](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/NOTICE) 文件包含应用商店分发许可，并要求在 About 界面保留 **Based on agentes.chat by AGENTESCHAT, LLC** 署名。`packages/setup` 下的安装 CLI 使用 MIT 许可证。agentes.chat 名称、Logo 与图标属于商标，不在 AGPL 许可范围内。AGENTESCHAT, LLC 还通过 [商业许可指南](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/COMMERCIAL.md) 提供商业授权。本 Sealos 模板遵循 templates 仓库许可证。
