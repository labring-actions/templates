# 在 Sealos 上部署和托管 LibreWebUI

LibreWebUI 是一个自托管 AI 工作区，支持本地与云端模型、文档、工件、智能体和团队协作。本 Sealos 模板部署摘要固定的官方 LibreWebUI v0.46.3 镜像，内置 Ollama 0.40.22 服务与公网 HTTPS、持久化存储，并通过布尔输入在单副本 SQLite 工作区和由 KubeBlocks PostgreSQL、Redis、私有对象存储及外部持久化 Worker 支持的三副本团队平台之间切换。

![LibreWebUI 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/libre-webui/website-screenshot.webp)

## 关于 LibreWebUI 托管

LibreWebUI 把 Node.js 后端与端口 `3001` 上的 Web 界面整合在一起。它提供流式聊天、Ollama 与远程模型提供方、笔记、知识集合、工件、频道、工作流以及面向任务隔离执行的 Work 界面。在空数据库上创建的第一个本地账户会成为管理员，后续公开注册默认关闭，除非显式开启。

模板默认使用单副本 StatefulSet，包含 SQLite、本地加密 Blob 与向量、进程内协调、内嵌持久化 Worker，以及挂载到 `/app/backend/data` 的 1Gi ReadWriteOnce 数据卷。将布尔输入 `enable_team_platform` 设为 `true` 后，模板会改为三个应用副本与一个外部 Worker，并由 KubeBlocks PostgreSQL 16.4.0（含 pgvector）、KubeBlocks Redis 7.2.7（含 Sentinel）和私有 Sealos `ObjectStorageBucket` 支撑。

Ollama 始终作为独立的单副本 StatefulSet 部署，带有 ClusterIP Service 和挂载到 `/root/.ollama` 的 1Gi 模型卷。镜像不预装模型。只有启用远程模型提供方、外部工具或从公共 Ollama 仓库下载模型时，LibreWebUI 才需要出站 HTTPS 访问。

## 常见使用场景

- **私有 AI 聊天与工作区**：通过 Ollama 或已配置提供方聊天，整理对话，并把提示词、笔记和文档保存在受控基础设施上。
- **文档与知识检索**：上传或索引文档，使用带来源引用的搜索，并在团队模式中使用嵌入与 pgvector。
- **AI 辅助笔记与工件**：编写带修订历史的 Markdown 笔记，生成工件，并向指定用户或群组共享资源。
- **团队协作与频道**：使用多副本 Web 访问、私有对象存储、持久化后台任务，以及支持附件的公开或私有频道。
- **智能体与自动化平台**：配置模型、工具、角色、提示词、技能、定时任务，以及面向受信任用户的 Kubernetes Work 运行时。

## LibreWebUI 托管依赖

默认 solo 模式创建一个 StatefulSet、一个 ConfigMap、一个 ClusterIP Service、一个根路径 TLS Ingress、一个专用 WebSocket Ingress、一个 Sealos App 入口，以及挂载到 `/app/backend/data` 的 1Gi ReadWriteOnce 卷。团队模式增加三个应用副本、一个 Worker Deployment、使用 1Gi 数据声明的 KubeBlocks PostgreSQL 16.4.0、各使用 1Gi 声明的 KubeBlocks Redis 7.2.7（含一个 Redis 副本和一个 Sentinel 副本）、一个私有 `ObjectStorageBucket`、一个 `pg-init` Job、一个 `wait-for-postgresql` init 容器，以及命名空间范围的 Work 运行时 RBAC。两种模式都包含 Ollama StatefulSet、Service 及其独立的 1Gi 卷。

公网主机名由 `app_host` 和 Sealos 域名生成。根路径 Ingress 处理普通 HTTPS 流量，`-ws` Ingress 为聊天流、实时事件和终端会话升级 `/ws` 连接。生成的应用主机名必须与 `BASE_URL` 和 `CORS_ORIGIN` 一致。模板未配置 SMTP 提供方，因此不能发送外发邮件，也不支持通过邮件自助重置密码。

### 部署依赖

- [LibreWebUI 官方网站](https://librewebui.org) - 产品概览、功能亮点与上游链接
- [LibreWebUI 文档](https://docs.librewebui.org) - 安装、配置、认证与运维指南
- [Docker 部署指南](https://docs.librewebui.org/DOCKER) - 官方容器布局、持久化、内置与外部 Ollama，以及反向代理指导
- [Kubernetes 与 Helm 指南](https://docs.librewebui.org/KUBERNETES) - solo 与团队拓扑、PostgreSQL、Redis、S3、Worker 及 Kubernetes Work 运行时要求
- [认证与安全指南](https://docs.librewebui.org/AUTHENTICATION) - 首个用户引导、密码策略、会话、用户、角色与多因素处理
- [Work 隔离工作区指南](https://docs.librewebui.org/WORKSPACES) - Kubernetes 沙箱运行时、工作区存储、权限与智能体执行边界
- [数据可移植性指南](https://docs.librewebui.org/DATA_PORTABILITY) - 用户归档、完整性校验、限制以及完整服务器备份范围
- [官方 Docker Compose 文件](https://github.com/libre-webui/libre-webui/blob/v0.46.3/docker-compose.yml) - 参考运行时、端口、环境变量接线与 Ollama 服务
- [官方 LibreWebUI 容器镜像](https://github.com/libre-webui/libre-webui/pkgs/container/libre-webui) - 已发布的 `ghcr.io/libre-webui/libre-webui` 镜像
- [LibreWebUI GitHub 仓库](https://github.com/libre-webui/libre-webui) - 源代码、发布版本、Issue 与文档
- [LibreWebUI v0.46.3 README](https://github.com/libre-webui/libre-webui/blob/v0.46.3/README.md) - 功能概览、提供方集成与安全限制
- [LibreWebUI GitHub Issues](https://github.com/libre-webui/libre-webui/issues) - 上游缺陷报告与支持
- [Sealos 文档](https://sealos.io/docs) - Kubernetes、持久存储、网络、Canvas 与资源管理指南

## 实现细节

**架构组件：**

- **平台模式输入（`enable_team_platform`）**：默认值为 `false` 的布尔输入。`false` 渲染 solo 拓扑；`true` 渲染包含共享 PostgreSQL、Redis、S3、外部 Worker 和 Work 运行时 RBAC 的团队拓扑。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service，暴露端口 `80/tcp` 并转发到应用容器的 `http` 端口（`3001/tcp`）。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app_host>.<Sealos 域名>` 并启用 TLS 和 HTTP 到 HTTPS 重定向，将 `/` 路由到应用 Service，允许 `32m` 请求体，扩大请求头与代理缓冲区，禁用响应缓冲，使用 HTTP/1.1 代理并设置 300 秒读写超时，同时将常见脚本、样式和图片缓存 30 天。
- **WebSocket Ingress（`${{ defaults.app_name }}-ws`）**：使用同一 TLS 主机名，将 `/ws` 路由到应用 Service，设置 `backend-protocol: WS`、WebSocket 升级请求头、`32m` 请求体，以及 3600 秒读写超时，以支持长时间聊天流与 Work 终端。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：一个 `app.sealos.io/v1` 链接，用于从 Launchpad 与 Desktop 打开生成的 HTTPS 地址，并显示 LibreWebUI 名称与图标。
- **Ollama StatefulSet（`${{ defaults.app_name }}-ollama`）**：始终作为单副本部署，使用摘要固定的官方 Ollama 0.40.22 镜像、端口 `11434/tcp`（命名为 `http`）、`/api/version` startup、readiness 和 liveness 探针、关闭 ServiceAccount 令牌挂载，并通过名为 `vn-rootvn-ollama` 的 1Gi ReadWriteOnce 卷声明挂载到 `/root/.ollama`。
- **Ollama Service（`${{ defaults.app_name }}-ollama`）**：ClusterIP Service，向 Ollama Pod 暴露端口 `11434/tcp`。应用与 Worker 容器通过 `OLLAMA_BASE_URL` 访问。
- **solo ConfigMap（`${{ defaults.app_name }}-solo`）**：当 `enable_team_platform` 为 `false` 时创建。它提供 solo 平台环境：SQLite、本地 Blob、内嵌向量、本地协调、内嵌持久化 Worker、`DATA_DIR=/app/backend/data/libre-webui` 和 `PLATFORM_PREFLIGHT_TMP_DIR=/app/backend/temp/preflight`。
- **solo StatefulSet（`${{ defaults.app_name }}`）**：仅在默认 solo 模式创建，副本固定为 1（`minReplicas` 与 `maxReplicas` 均为 `1`），`serviceName` 与 StatefulSet 同名，使用单副本 `Recreate` 生命周期，并通过名为 `vn-appvn-backendvn-data` 的 1Gi ReadWriteOnce 卷声明挂载到 `/app/backend/data`。Pod 以非 root UID/GID `1001:1001`、`fsGroup: 1001`、`fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp 运行，移除全部 capabilities，并关闭 ServiceAccount 令牌挂载。
- **`init-data-dir` init 容器**：属于 solo StatefulSet。它使用摘要固定的 LibreWebUI 镜像，在持久化卷上创建 `/app/backend/data/libre-webui`，以 UID `1001` 运行，移除全部 capabilities，资源请求为 `50m / 12Mi`，限制为 `500m / 128Mi`。
- **团队应用 Deployment（`${{ defaults.app_name }}`）**：仅在 `enable_team_platform` 为 `true` 时创建，单副本通过 `minReplicas` 与 `maxReplicas` 注解固定为 `3`，使用 `strategy: Recreate`、端口 `3001/tcp`，没有本地持久化 PVC，使用 `/tmp/libre-data` 与 `/tmp/libre-preflight` 临时路径，并包含 `wait-for-postgresql` init 容器。它使用 ServiceAccount `${{ defaults.app_name }}-work` 并挂载令牌，以便 Kubernetes Work 运行时创建沙箱。
- **外部持久化 Worker Deployment（`${{ defaults.app_name }}-worker`）**：仅在团队模式创建，单副本并使用 `strategy: Recreate`。它运行同一摘要固定 LibreWebUI 镜像中的 `node backend/dist/worker.js`，使用相同的 `-work` ServiceAccount 与已挂载令牌，共享团队配置和密钥，并在 `JOB_WORKER_MODE=external` 下执行持久化聊天、频道提及、嵌入和 Work 任务。
- **`wait-for-postgresql` init 容器**：属于团队应用 Deployment。它使用 `public.ecr.aws/docker/library/postgres:16.4-alpine` 镜像，以 UID/GID `70:70` 运行，从 `${{ defaults.app_name }}-pg-conn-credential` 读取 `host`、`port`、`username` 和 `password`，轮询 `libre_webui` 数据库直至 `vector` 扩展存在，最长等待 600 秒（`300` 次、每次间隔 2 秒），然后退出以启动应用容器。
- **团队 Work 运行时 RBAC（`${{ defaults.app_name }}-work`）**：`${{ SEALOS_NAMESPACE }}` 中的条件 ServiceAccount、Role 和 RoleBinding。命名空间范围的 Role 允许对 `pods` 执行 `get`、`list`、`create`、`delete`，对 `pods/exec` 执行 `get`、`create`，对 `persistentvolumeclaims` 执行 `get`、`list`、`create`、`delete`。两个团队 Deployment 都使用该 ServiceAccount 并开启令牌挂载。Kubernetes Work 驱动依赖该授权；缺少授权时外部 Worker 会记录 `Work startup recovery could not stop ... sandbox(es)` 并反复重启。
- **私有对象存储桶（`${{ defaults.app_name }}-private`）**：仅在团队模式创建为 `objectstorage.sealos.io/v1` 的 `ObjectStorageBucket`，设置 `policy: private`。应用与 Worker 从 `object-storage-key` 和 `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}-private` 读取外部端点、访问密钥、私密密钥与生成的桶名。Blob 存储在 `libre/blobs` 前缀下。
- **KubeBlocks PostgreSQL RBAC 与 Cluster（`${{ defaults.app_name }}-pg`）**：仅在团队模式创建。其 ServiceAccount、Role 和 RoleBinding 带有 Sealos 数据库提供方标签。`apps.kubeblocks.io/v1alpha1` Cluster 使用集群定义 `postgresql`、版本 `postgresql-16.4.0`，包含一个单副本 `postgresql` 组件，设置 `switchPolicy: Noop`、优先 Pod 反亲和、禁用 exporter、启用 running 日志，带有 `KB_EMBEDDED_PGVECTOR=on` 注解，资源请求 `50m / 51Mi`、限制 `500m / 512Mi`，并在 `openebs-backup` 上使用 1Gi ReadWriteOnce `data` 声明。KubeBlocks 创建数据库 Service 及供 init 容器、Job、应用和 Worker 使用的 `${{ defaults.app_name }}-pg-conn-credential` Secret。
- **`pg-init` Job（`${{ defaults.app_name }}-pg-init`）**：仅在团队模式创建。它以 UID/GID `70:70` 运行 `postgres:16.4-alpine` 镜像，不挂载 ServiceAccount 令牌，最多等待 PostgreSQL 600 秒，在缺失时创建 `libre_webui` 数据库，并以 `ON_ERROR_STOP=1` 执行 `CREATE EXTENSION IF NOT EXISTS vector`。Job 使用 `backoffLimit: 10`、`activeDeadlineSeconds: 900` 与 `ttlSecondsAfterFinished: 300`。
- **KubeBlocks Redis RBAC 与 Cluster（`${{ defaults.app_name }}-redis`）**：仅在团队模式创建，包含 Redis 服务账户、Role 和 RoleBinding。`apps.kubeblocks.io/v1alpha1` Cluster 使用 `clusterDefinitionRef: redis`、版本 `redis-7.2.7`、`topology: replication`，包含一个单副本 `redis` 组件和一个单副本 `redis-sentinel` 组件。两个组件都在 `openebs-backup` 上使用 1Gi ReadWriteOnce `data` 声明，请求 `50m / 51Mi`，限制 `500m / 512Mi`。KubeBlocks 创建 Redis Service 及供应用和 Worker 使用的 `${{ defaults.app_name }}-redis-redis-account-default` Secret。
- **持久化存储汇总**：solo 模式把 SQLite、本地 Blob、向量、协调临时数据与密钥保存在 1Gi 的 `/app/backend/data` 声明中；团队模式把持久数据保存在 PostgreSQL、Redis 与私有 S3 桶中，应用和 Worker 容器使用临时 `/tmp`。两种模式都通过独立的 1Gi `/root/.ollama` 声明持久化 Ollama 模型文件。

**配置：**

- **镜像**：应用、Worker、`init-data-dir` 使用 `ghcr.io/libre-webui/libre-webui:0.46.3@sha256:ca8ce406d6e5b5e9675bd86bc9575cf4bee0e531eaefde1620d5d068af68eb01`；Ollama 使用 `ollama/ollama:0.40.22@sha256:d7edb5650ebf7affccf385e66c64dd65c73bb4d49b8d56f9d1250f5873ffcc06`；`pg-init` 与数据库就绪检查使用 `public.ecr.aws/docker/library/postgres:16.4-alpine`。KubeBlocks 组件分别使用 `postgresql-16.4.0` 和 `redis-7.2.7`。
- **生成的默认值**：`app_name` 与 `app_host` 使用 `libre-webui-<random>` 模式并生成八个字符。`libre_webui_jwt_secret`、`libre_webui_legacy_encryption_key` 和 `libre_webui_active_encryption_key` 各生成 64 字符小写十六进制字符串。模板把 JWT 密钥映射到 `JWT_SECRET`，把 legacy 密钥映射到 `ENCRYPTION_KEY`，并将两个密钥写入 `STORAGE_ENCRYPTION_KEYS`，同时设置 `STORAGE_ENCRYPTION_ACTIVE_KEY_ID=active`。恢复和升级时必须保留这些值；更换 JWT 密钥会使会话失效，更改或丢失加密密钥会导致已加密数据无法读取。
- **模板输入**：`enable_team_platform` 为布尔值，默认 `false`。为 `false` 时，模板设置 `LIBRE_PLATFORM_MODE=solo`、`DATABASE_BACKEND=sqlite`、`BLOB_STORE_BACKEND=local`、`VECTOR_STORE_BACKEND=embedded`、`COORDINATION_BACKEND=local`、`JOB_WORKER_MODE=embedded`；为 `true` 时设置 `LIBRE_PLATFORM_MODE=team`、`DATABASE_BACKEND=postgres`、`BLOB_STORE_BACKEND=s3`、`VECTOR_STORE_BACKEND=pgvector`、`COORDINATION_BACKEND=redis`、`JOB_WORKER_MODE=external`。在已有部署上切换该输入不会把 SQLite 数据自动迁移到 PostgreSQL 与 S3，需要显式导出或迁移数据。
- **公网与内部地址**：`CORS_ORIGIN` 和 `BASE_URL` 设为 `https://<app_host>.<Sealos 域名>`，同时设置 `WEBUI_HOST=0.0.0.0`、`PORT=3001`、`TRUST_PROXY=1`。应用 Service 暴露端口 `80`，根路径 Ingress 代理 HTTP 流量，`${{ defaults.app_name }}-ws` 以 WebSocket 升级与 3600 秒超时代理 `/ws`。`OLLAMA_BASE_URL` 指向 `http://${{ defaults.app_name }}-ollama.${{ SEALOS_NAMESPACE }}.svc.cluster.local:11434`。
- **运行时设置**：`NODE_ENV=production`、`DOCKER_ENV=true`、`TZ=Asia/Shanghai`、`JWT_EXPIRES_IN=7d`、`OLLAMA_TIMEOUT=300000`、`OLLAMA_LONG_OPERATION_TIMEOUT=900000`、`OLLAMA_MAX_CONTEXT=32768`、`VITE_API_TIMEOUT=300000`、`AGENT_CLI_MODELS_ENABLED=false`、`CODEX_OAUTH_MODELS_ENABLED=false`。
- **认证与首次启动**：`ENABLE_SIGNUP=false` 会在引导完成后关闭公开注册。空数据库仍允许通过 `/login` 创建唯一一个引导管理员，第一个本地账户获得 `admin` 角色。密码必须为 12 至 72 个 UTF-8 字节，并同时包含大写字母、小写字母和数字。模板不创建预置账户或默认密码。管理员可在 **Settings → User Management**（`/users`）管理其他账户、群组、访问策略与安全设置。
- **solo 持久化**：solo StatefulSet 将 `vn-appvn-backendvn-data` 挂载到 `/app/backend/data`，并设置 `DATA_DIR=/app/backend/data/libre-webui` 与 `PLATFORM_PREFLIGHT_TMP_DIR=/app/backend/temp/preflight`。SQLite（`data.sqlite`）、本地加密 Blob、内嵌向量与本地协调状态全部保存在该卷上。`init-data-dir` init 容器会在主容器启动前创建数据子目录。
- **团队数据库配置**：团队应用与 Worker 从 `${{ defaults.app_name }}-pg-conn-credential` 读取 PostgreSQL 连接值，并为数据库 `libre_webui` 构造 `DATABASE_URL`，在集群网络内使用 `DATABASE_SSL_MODE=disable`。同时设置 `POSTGRES_MIGRATION_MODE=apply`、`POSTGRES_POOL_MAX=10`，连接、空闲、语句和迁移锁超时分别为 `5000`、`30000`、`30000`、`60000` 毫秒。`pg-init` 会在 `wait-for-postgresql` 放行应用 Pod 前启用 pgvector。
- **团队 Redis 与 S3 配置**：Redis 使用 `REDIS_URL`，凭据来自 `${{ defaults.app_name }}-redis-redis-account-default`，主机为 `${{ defaults.app_name }}-redis-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local`，端口 `6379`，键前缀 `libre-team`，连接超时 5000ms。S3 使用 `S3_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`、从生成桶 Secret 读取的 `S3_BUCKET`、`S3_REGION=us-east-1`、`S3_FORCE_PATH_STYLE=true` 与 `S3_BLOB_PREFIX=libre/blobs`。单用户 Blob 配额为 `10737418240` 字节（10GiB），预留 TTL 为 `3600000`ms。
- **团队 Work 运行时配置**：两个团队 Deployment 都设置 `WORK_RUNTIME_BACKEND=kubernetes`、`WORK_K8S_NAMESPACE=${{ SEALOS_NAMESPACE }}`、`WORK_K8S_WORKSPACE_SIZE=1Gi`、`WORK_K8S_STORAGE_CLASS=openebs-backup`。`${{ defaults.app_name }}-work` ServiceAccount、Role 和 RoleBinding 仅提供部署命名空间中任务沙箱所需的 Pod、exec 与 PVC 权限。两个 Deployment 保持 `automountServiceAccountToken: true`，以便运行时向 Kubernetes API 认证。
- **团队临时目录与发布方式**：团队应用和 Worker 容器设置 `DATA_DIR=/tmp/libre-data` 与 `PLATFORM_PREFLIGHT_TMP_DIR=/tmp/libre-preflight`，因为持久状态位于 PostgreSQL、Redis 和 S3。两者均使用 `strategy: Recreate`，以 UID/GID `1001:1001`、`fsGroup: 1001` 运行，并移除全部 Linux capabilities。
- **Ollama 配置**：单副本运行官方 Ollama 0.40.22 镜像，监听端口 `11434`，将模型存储在挂载到 `/root/.ollama` 的 `vn-rootvn-ollama` 卷上，关闭 ServiceAccount 令牌挂载，并以 `GET /api/version` 作为 startup、readiness 和 liveness 探针。模板不预装模型。可通过 Ollama API 或在 Ollama Pod 内运行 `ollama pull` 拉取 `qwen2.5:0.5b` 等小模型，再在内置模型管理器或 API 中选择。默认 1Gi 模型卷可容纳小型量化模型；加载更大模型前请增加 CPU、内存和存储。
- **应用健康探针**：startup 和 liveness 探针调用端口 `3001` 上的 `GET /health/live`，readiness 调用 `GET /health/ready`。startup 周期 5 秒、超时 5 秒、失败阈值 `120`；readiness 延迟 5 秒，周期 10 秒、超时 5 秒、失败阈值 `6`；liveness 延迟 10 秒，周期 30 秒、超时 5 秒、失败阈值 `3`。当所需数据库、模式、存储或平台依赖不可用时，`/health/ready` 返回 HTTP 503。
- **安全上下文**：应用、Worker 与 solo init 容器以非 root UID/GID `1001:1001`、`fsGroup: 1001`、`fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault` 运行，禁用权限提升并移除全部 capabilities。solo 应用与 Ollama Pod 关闭 ServiceAccount 令牌挂载；团队应用与 Worker Pod 挂载受限的 Work ServiceAccount 令牌；`pg-init` 与 `wait-for-postgresql` 以 UID/GID `70:70` 运行。
- **备份约定**：完整的 solo 备份需要 `/app/backend/data` 卷以及 `JWT_SECRET`、`ENCRYPTION_KEY`、`STORAGE_ENCRYPTION_KEYS`；完整的团队备份需要 PostgreSQL `libre_webui`、私有 S3 桶和 `libre/blobs` 前缀、相同密钥材料以及 KubeBlocks 凭据 Secret。**Settings → Data Management** 中的用户归档是个人数据导出，不包含账户、凭据、附件、Work 状态和大量实例级状态。若需保留已下载模型，还应备份 Ollama 的 `/root/.ollama` 卷。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| solo LibreWebUI 应用容器 | 100m | 1 | 51Mi | 512Mi | `/app/backend/data` 使用 1Gi ReadWriteOnce |
| `init-data-dir` init 容器 | 50m | 500m | 12Mi | 128Mi | 共享 `/app/backend/data` 的 1Gi 卷 |
| Ollama 容器 | 200m | 2 | 204Mi | 2048Mi | `/root/.ollama` 使用 1Gi ReadWriteOnce |
| 团队 LibreWebUI 应用容器 | 100m | 1 | 51Mi | 512Mi | 无 |
| `wait-for-postgresql` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| 团队外部持久化 Worker 容器 | 50m | 500m | 51Mi | 512Mi | 无 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL 16.4.0 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi `data` 声明 |
| KubeBlocks Redis 7.2.7 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi `data` 声明 |
| KubeBlocks Redis Sentinel 7.2.7 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi `data` 声明 |

2026-12-16 的 Sealos 线上验证覆盖了两个分支并采用最终资源限制。solo 与团队实例均进入 Ready 且重启次数为 0；团队部署报告三个应用 Pod、一个 Worker、PostgreSQL、Redis 组件与 Ollama Pod 全部 Ready。60 秒采样中，solo 应用占用 `83-85Mi`，团队应用副本占用 `72-103Mi`，Worker 占用 `84-85Mi`，PostgreSQL 占用 `160Mi`，Redis 占用 `6Mi`，Redis Sentinel 占用 `3Mi`，团队实例加载模型后的 Ollama 约占 `950Mi`，solo 采样中 Ollama 占用 `486Mi`。使用 `qwen2.5:0.5b` 调优 Ollama 时观察到：`512Mi` 会 OOMKilled，`2 CPU / 1Gi` 可完成推理，`1 CPU / 1.5Gi` 单次响应约 `8.65s` 且 CFS 节流较多，`2 CPU / 1.5Gi` 单次约 `4.18s`、内存峰值约 `980Mi`；最终 `200m / 204Mi` 请求与 `2 / 2048Mi` 限制完成了一次耗时约 `3.8s` 的验证推理且零重启。最终日志扫描中唯一匹配到的是 KubeBlocks PostgreSQL 在数据库启动最初几秒的预期连接重试；最终发布后的应用、Worker、Redis、Sentinel 与 Ollama 容器未出现持续错误、异常或 OOM 循环。

## 为什么在 Sealos 上部署 LibreWebUI？

- **一键部署 AI 工作区**：通过一个模板创建应用、Ollama、公网 TLS 路由、持久化声明，以及可选的 KubeBlocks PostgreSQL、Redis 和私有 S3 平台。
- **托管公网 HTTPS**：获得用于 Web 界面与专用 WebSocket 流量的 Sealos 主机名和证书，无需自行维护外部反向代理。
- **持久化自托管状态**：solo 模式保留 SQLite 与本地 Blob，团队模式使用 PostgreSQL、Redis 和私有对象存储，Ollama 模型使用独立持久卷。
- **Kubernetes 原生运维**：在 Sealos Canvas 中检查 Deployment、StatefulSet、Pod、Service、Ingress、Job、PVC、KubeBlocks Cluster 与 ObjectStorageBucket。
- **按需使用资源**：从验证过的应用请求 `100m / 51Mi`、Worker 与数据库请求 `50m / 51Mi`、Ollama 请求 `200m / 204Mi` 开始，并通过资源卡调整 CPU、内存与存储。
- **Canvas 与 AI 对话**：在工作区查看负载健康、日志、资源用量与存储消耗，并使用 AI 对话获取运维指导。
- **安全导向默认配置**：使用摘要固定镜像、非 root 应用容器、移除 capabilities、seccomp、TLS、私有对象存储，以及仅限命名空间的 Work 沙箱 RBAC 授权。
- **可选多副本团队模式**：开启 `enable_team_platform` 后，状态迁移到带 pgvector 的共享 PostgreSQL、Redis 复制与 Sentinel、S3 Blob 和外部持久化 Worker。
- **本地与远程模型灵活性**：使用内置 Ollama 进行私有推理，仅在需要时添加远程提供方凭据与出站访问。

## 部署指南

1. 打开 [LibreWebUI 模板](https://sealos.io/products/app-store/libre-webui)并点击 **Deploy Now**（立即部署）。
2. 保持 `enable_team_platform` 关闭以使用单副本 SQLite 模式，或开启它以使用包含 KubeBlocks PostgreSQL、Redis、私有对象存储与外部 Worker 的三副本团队模式。确认生成的 `app_name` 与 `app_host`，然后提交部署。
3. 典型部署在 2-3 分钟内完成。首次镜像拉取与 KubeBlocks 数据库初始化可能更久；部署后打开 Canvas 监控工作负载、PVC、Service、Ingress、日志及可选数据库资源。
4. 确认预期资源全部 Ready 且重启次数为 0。solo 模式等待 StatefulSet Pod `1/1 Running`、`vn-appvn-backendvn-data` 声明 `Bound` 且 Ollama Pod `1/1 Running`。团队模式等待三个应用 Pod、Worker Deployment、PostgreSQL、Redis、Redis Sentinel 全部 Ready，`pg-init` 显示 `Complete`，且 `wait-for-postgresql` 成功。
5. 打开 `https://<app-host>.<Sealos 域名>/login`。在空数据库上通过首次设置流程创建第一个本地账户；它会成为管理员。密码需为 12 至 72 个 UTF-8 字节，并包含大小写字母和数字。模板没有预置用户名或默认密码。
6. 使用新管理员账户登录，然后创建笔记、频道、消息并上传测试附件，以验证数据库与存储写入。团队模式下确认频道附件可以下载，同时匿名直接访问私有桶对象会被拒绝。
7. 需要本地推理时，将小模型拉取到 Ollama：

   ```bash
   kubectl exec -n <namespace> <app-name>-ollama-0 -- ollama pull qwen2.5:0.5b
   kubectl exec -n <namespace> <app-name>-ollama-0 -- ollama list
   ```

   在 LibreWebUI 中选择已安装的 Ollama 模型并运行测试聊天。拉取更大模型需要比已验证小模型档位更多的 CPU、内存与 `/root/.ollama` 存储。
8. 检查应用和 Worker 日志是否存在启动错误、迁移失败或重复重启：

   ```bash
   kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
   kubectl logs -n <namespace> <worker-pod> -c <app-name>-worker --tail=200
   ```

9. 仅在需要时配置远程模型提供方。远程提供方需要集群具备出站 HTTPS 访问及其自身凭据；模板没有 SMTP 提供方，也未配置 OAuth 或 Turnstile。
10. 用于生产前，请保护生成的管理员凭据，确认 `https://<app-host>.<Sealos 域名>/health/ready` 返回 HTTP 200，并为数据库、应用卷或 S3 桶、Ollama 模型及全部加密与 JWT 密钥建立备份。

## 登录与首次访问

公网登录入口为 `https://<app-host>.<Sealos 域名>/login`。全新部署且数据库无用户时，允许完成一次本地账户首次设置，该账户会成为管理员。模板不提供预置用户名或默认密码。`ENABLE_SIGNUP=false` 会关闭后续公开注册，同时保留首个管理员的引导能力。

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>/login`。
2. 在首次设置表单中填写用户名和密码；密码长度必须为 12 至 72 个 UTF-8 字节，并包含大小写字母和数字。邮箱为可选项。
3. 提交表单并以新管理员身份登录。线上验证确认首个注册账户具有管理员权限，可创建笔记、频道和附件。
4. 打开 **Settings → User Management**（`/users`）创建其他账户、管理群组、检查访问策略、配置 Work 权限或重置其他用户的双因素注册。模板未配置 SMTP 提供方，因此公开注册审批通知和密码重置邮件无法送达。
5. 使用 **Settings → Sessions** 查看设备、撤销会话或执行 **Sign out other sessions**。更改 `JWT_SECRET` 会使已有会话失效。

管理员可在 **Settings → User Management → Users** 编辑账户并设置新密码。由于未配置 SMTP，不存在通过邮件的自助密码重置。如果唯一管理员被锁定，请恢复一致的数据库备份，并同时恢复原始 `JWT_SECRET` 与加密密钥；也可以按明确的数据库维护流程重置管理员记录。solo 模式的账户数据库在 `/app/backend/data`，团队模式位于 KubeBlocks PostgreSQL。

## 使用 LibreWebUI

- **聊天与模型**：使用内置 Ollama 或配置远程提供方。线上验证已向 Ollama 拉取 `qwen2.5:0.5b`，并确认 solo 与团队部署均可完成聊天推理。模板关闭了 Agent CLI 与 Codex OAuth 模型桥接；需要时可在界面中配置受支持的提供方。
- **笔记与附件**：创建 Markdown 笔记、编辑内容并附加文件。线上验证创建了团队笔记、向频道消息上传附件、通过应用下载附件，并确认下载文件 SHA-256 与上传文件一致。用户创建的笔记默认私有，除非主动共享；管理员不会自动获得其他用户私有笔记内容的访问权。
- **频道与消息**：使用公开、私有和私信频道，支持线程、表情回应、置顶与附件。线上验证创建了 `sealos-team-qa` 频道并发送带附件的消息。附件对象出现在私有 S3 桶的 `libre/blobs/` 下，直接匿名访问该对象返回 HTTP `403 AccessDenied`。
- **持久化任务**：团队模式由外部 Worker 处理频道 `@model` 回复与文档处理等持久化任务。线上验证确认持久化聊天任务经 Worker 成功完成，并确认 PostgreSQL `libre_webui` 数据库中存在 `users`、`notes`、`channels`、`channel_messages`、`channel_attachments`、`platform_blob_objects` 和 `platform_jobs` 表。
- **团队数据库与存储检查**：PostgreSQL 已启用 `vector` 扩展；线上团队实例保留了用户、笔记、频道、消息、附件元数据行、Blob 对象行和已完成任务行。Worker 日志显示 ready，并报告 `mode: team`、`database: postgres`、`blobs: s3`、`vectors: pgvector`、`coordination: redis` 与 `jobs: external`。
- **Pod 重建持久化**：在团队部署中删除应用 Pod 后，管理员会话、笔记、频道和消息数据均保留。solo 实例在应用 Pod 重建后保留了登录态、笔记、频道和附件；Ollama 则通过独立的 `/root/.ollama` 声明持久化已下载模型。团队模式的替代 Pod 重新连接 PostgreSQL、Redis 与 S3；solo 模式重新挂载 `/app/backend/data`。
- **Work 运行时**：团队模式使用受限 `-work` Role 与 `WORK_K8S_STORAGE_CLASS=openebs-backup` 配置 Kubernetes Work 运行时。Work 访问默认仅限管理员。使用智能体 Work 任务前，请确认应用与 Worker Deployment 已 Ready，在 **Settings → User Management → Access & policies** 向目标用户开放 Work 访问，并选择支持工具调用的模型。
- **健康与 API 行为**：线上检查确认就绪时 `/health/live` 与 `/health/ready` 返回 HTTP 200，不存在的 API 路径（如 `/api/sealos-qa-missing-route`）返回 HTTP 404 JSON，浏览器路由则回退到前端应用壳。`/health/ready` 不依赖可选模型提供方；如需更深入的数据库与提供方诊断，可使用管理员 bearer token 调用 `/health/deep`。
- **备份与可移植性**：使用 **Settings → Data Management** 导出个人 JSON 归档，其中包含受支持的聊天、笔记、文档与偏好设置，不包含密码、会话、提供方凭据、附件与 Work 文件。完整恢复需要备份数据库、solo 模式的 `/app/backend/data`、团队模式的私有 S3 桶、Ollama 模型以及全部加密与 JWT 密钥。仅备份数据库无法重建缺失的 S3 Blob 字节或已删除的 Work 工作区文件。

## 扩缩容

solo 模式有意固定为单个 StatefulSet 副本。SQLite、本地 Blob、内嵌向量与本地协调状态都在 ReadWriteOnce 的 `/app/backend/data` 卷上，模板也把 Launchpad 最小与最大副本都设为 `1`。不要将 solo StatefulSet 扩到多个副本。需要多副本应用时，请以 `enable_team_platform=true` 重新部署，并在需要时将现有数据迁移到 PostgreSQL 与 S3；原地切换输入不会复制 SQLite 数据。

团队模式运行三个应用副本和一个外部 Worker Deployment。应用 Pod 共享带 pgvector 的 PostgreSQL、Redis 协调与 Sentinel、私有 S3，因此可以并发提供流量。请至少保留一个 Worker 副本处理持久化聊天、频道提及、嵌入和 Work 任务。每个应用和 Worker 进程使用 `POSTGRES_POOL_MAX=10`，因此默认三个应用副本加一个 Worker 至少需要预留 `40` 个 PostgreSQL 连接并留出运维余量，再考虑提高副本数。应用与 Worker 副本通过各自的 Deployment 资源卡调整，同时确认 KubeBlocks PostgreSQL 能承载新增连接。

通过各工作负载的资源卡纵向调整 CPU 与内存。经验证的起始限制为：每个 LibreWebUI 应用容器 `1` CPU 与 `512Mi`，外部 Worker `500m` CPU 与 `512Mi`，PostgreSQL、Redis 与 Redis Sentinel `50m` CPU 与 `51Mi`，init 容器与 `pg-init` Job `500m` CPU 与 `128Mi`，Ollama `2` CPU 与 `2048Mi`。模板请求为应用 `100m / 51Mi`、Worker 与 KubeBlocks 组件 `50m / 51Mi`、init 容器与 `pg-init` `50m / 12Mi`、Ollama `200m / 204Mi`。拉取更大模型前应增加 Ollama 内存与 CPU；线上测试中 `512Mi` 在预热推理时 OOMKilled，`1` CPU / `1.5Gi` 响应偏慢且存在节流。任何资源调整后都应等待全新发布，并重新验证登录、笔记与频道写入、附件校验、健康检查、日志、OOM 状态以及至少 60 秒稳定性。

存储通过平台卷增长：solo 的 `/app/backend/data` 声明、Ollama 的 `/root/.ollama` 声明，以及 KubeBlocks PostgreSQL、Redis、Redis Sentinel 的 `data` 声明。如果存储类支持扩容，可通过该存储类扩展声明；否则停止受影响的工作负载，创建更大的替代声明，恢复数据后再启动。私有 S3 桶在 `libre/blobs` 下保存团队附件与 Blob 数据；单用户 Blob 配额为 10GiB，Sealos 桶通过对象存储资源管理，没有固定 PVC。默认 1Gi Ollama 卷适用于小模型，拉取更大模型前请先扩容。

团队升级遵循精确模式版本策略。停止新流量，等待或取消活跃持久化任务，将应用与 Worker Deployment 都缩到 0，完成经验证的 PostgreSQL 与 S3 备份，并确认旧 Pod 已终止后，再以 `POSTGRES_MIGRATION_MODE=apply` 升级。回滚时要把之前的已验证备份恢复到干净目标。solo 升级前也应备份 `/app/backend/data`。所有扩缩容与升级操作都必须保留 `JWT_SECRET`、`ENCRYPTION_KEY` 与 `STORAGE_ENCRYPTION_KEYS`。

## 故障排查

### 首次管理员注册失败，或 `/login` 不允许继续注册

在空数据库上，即使 `ENABLE_SIGNUP=false`，`/login` 仍允许一次本地管理员引导。创建账户后，公开注册会被有意关闭，新增用户须由管理员在 **Settings → User Management** 创建。检查 Pod 就绪状态、公网健康端点与应用日志：

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
curl -i 'https://<app-host>.<Sealos domain>/health/ready'
```

密码必须为 12 至 72 个 UTF-8 字节，并同时包含大写、小写字母和数字。如果唯一管理员被锁定，模板没有 SMTP 提供方以发送自助重置邮件。请恢复数据库与密钥材料的一致备份，或按明确的数据库维护流程处理。solo 模式数据库位于 `/app/backend/data`，团队模式位于 KubeBlocks PostgreSQL 的 `libre_webui`。恢复时保持 `JWT_SECRET` 与加密密钥不变。

### 团队 Worker 进入 `CrashLoopBackOff` 或记录 `Work startup recovery could not stop ... sandbox(es)`

外部 Worker 需要能够管理沙箱的 Work 运行时。本模板使用 Kubernetes 驱动及可在部署命名空间管理 Pod、exec 与 PVC 的 ServiceAccount。缺少 Role、RoleBinding 或令牌挂载时，Worker 无法停止遗留沙箱并反复重启。检查 ServiceAccount、Role、RoleBinding 与 Worker 日志：

```bash
kubectl get sa,role,rolebinding -n <namespace> | grep <app-name>-work
kubectl get role <app-name>-work -n <namespace> -o yaml
kubectl auth can-i create pods -n <namespace> --as=system:serviceaccount:<namespace>:<app-name>-work
kubectl logs -n <namespace> <worker-pod> -c <app-name>-worker --tail=200
```

确认两个团队 Deployment 都设置 `serviceAccountName: <app-name>-work`、`automountServiceAccountToken: true`、`WORK_RUNTIME_BACKEND=kubernetes`、`WORK_K8S_NAMESPACE=<namespace>`、`WORK_K8S_WORKSPACE_SIZE=1Gi` 与 `WORK_K8S_STORAGE_CLASS=openebs-backup`。Role 必须允许对 `pods` 执行 `get/list/create/delete`、对 `pods/exec` 执行 `get/create`、对 `persistentvolumeclaims` 执行 `get/list/create/delete`。应用修正后的 RBAC 或 Deployment 清单后，重启 Worker Deployment，并确认日志报告 ready 且 `jobs: external`。

### 团队应用 Pod 保持 `0/1`，或 `wait-for-postgresql` 一直等待

PostgreSQL 必须先就绪、`pg-init` 必须创建 `libre_webui`，并确保 `vector` 扩展存在，团队应用容器才会启动。检查 Cluster、凭据 Secret、Job、Pod 事件与 init 容器日志：

```bash
kubectl get cluster.apps.kubeblocks.io,secret,job,pod -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c wait-for-postgresql --tail=200
kubectl logs -n <namespace> job/<app-name>-pg-init --tail=200
kubectl describe pod -n <namespace> <app-pod>
```

确认 PostgreSQL Cluster 为 `Running`，`${{ defaults.app_name }}-pg-conn-credential` Secret 包含 `host`、`port`、`username` 与 `password`，`pg-init` Job 为 `Complete`，且 `libre_webui` 数据库具有 `vector` 扩展。如果应用或 Worker 同时报告 S3 错误，请确认私有 `ObjectStorageBucket` 存在，且 `object-storage-key` 与生成的桶 Secret 可读。缺少必需的数据库、Redis 或 S3 Secret 会触发 fail-closed，使团队 Pod 保持未就绪。

### Ollama 出现 `OOMKilled`、模型拉取失败或聊天响应缓慢

模板不预装模型。拉取小模型并检查 Ollama 状态与日志：

```bash
kubectl exec -n <namespace> <app-name>-ollama-0 -- ollama pull qwen2.5:0.5b
kubectl exec -n <namespace> <app-name>-ollama-0 -- ollama list
kubectl logs -n <namespace> <app-name>-ollama-0 --tail=200
kubectl describe pod -n <namespace> <app-name>-ollama-0
```

如果 Pod 显示 `OOMKilled`，请先提高内存限制再重试。线上调优观察到 `512Mi` 会 OOMKilled，`2 CPU / 1Gi` 可完成推理，`1 CPU / 1.5Gi` 响应缓慢且有节流，最终验证配置为请求 `200m / 204Mi`、限制 `2 / 2048Mi`。模型拉取还需要到 Ollama 仓库的出站 HTTPS 访问，以及 `/root/.ollama` 下足够空间；更大模型需要扩展 1Gi 模型声明。Ollama 仅通过端口 `11434` 的 ClusterIP Service 暴露，因此应从集群内部或通过 LibreWebUI 访问，而不是公网地址。可选模型提供方故障不会使 `/health/ready` 失败。

### 聊天流、WebSocket 终端或附件上传失败

流式响应与实时连接使用专用 `${{ defaults.app_name }}-ws` Ingress 处理 `/ws`，附件与 API 流量使用根路径 Ingress。检查两个 Ingress、Service、CORS 设置与应用日志：

```bash
kubectl get ingress,svc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300 | grep -i -E 'ws|websocket|cors|origin|413|timeout|error'
curl -i 'https://<app-host>.<Sealos domain>/health/live'
```

浏览器使用的源必须与 `CORS_ORIGIN` 和 `BASE_URL` 中的生成主机名一致。`-ws` Ingress 设置 `backend-protocol: WS`、代理升级请求头，并使用 3600 秒超时；根路径 Ingress 允许 `32m` 请求体。超过请求体限制的上传、错误主机名或过期会话都会在到达应用前失败。私有 S3 桶的直接匿名对象 URL 返回 HTTP 403 属于预期行为；附件应通过已认证的 LibreWebUI 请求下载。

### Pod 重建、重新部署或模式切换后数据丢失

检查 solo 模式的持久化声明是否为 Bound，以及团队模式的 PostgreSQL、Redis 与私有桶是否健康：

```bash
kubectl get pvc,pod -n <namespace> | grep <app-name>
kubectl get cluster.apps.kubeblocks.io,objectstoragebucket -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'data|sqlite|postgres|s3|encryption|error'
```

solo 数据保存在 `/app/backend/data`；错误删除或调整该声明、或更改挂载路径，都会导致无法访问 SQLite 与本地 Blob。团队数据保存在 PostgreSQL 与 `${{ defaults.app_name }}-private` 桶中。任何恢复都必须使用与加密数据一致的 `JWT_SECRET`、`ENCRYPTION_KEY`、`STORAGE_ENCRYPTION_KEYS` 和 active key ID。在已有部署上切换 `enable_team_platform` 不会把 SQLite 行或本地 Blob 复制到 PostgreSQL 和 S3，需要明确执行导出和迁移。**Settings → Data Management** 的用户归档不包含账户、凭据、附件与 Work 文件，应将其用于用户级可移植性，而灾难恢复需使用完整基础设施备份。

### 较新镜像启动时报数据库模式或迁移错误

LibreWebUI 使用精确模式兼容策略。升级失败或部分升级后，日志可能显示数据库模式与已部署应用不匹配。重试前请停止流量并检查数据库、Job 与 Pod 日志：

```bash
kubectl get cluster.apps.kubeblocks.io,job,pod -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300 | grep -i -E 'migration|schema|database|error'
kubectl logs -n <namespace> <worker-pod> -c <app-name>-worker --tail=300 | grep -i -E 'migration|schema|database|error'
```

团队升级时，将应用与 Worker Deployment 都缩到 0，完成经验证的 PostgreSQL 与 S3 备份，确认旧 Pod 已终止，再以 `POSTGRES_MIGRATION_MODE=apply` 部署新版本。回滚时把之前的备份恢复到干净的 PostgreSQL 与 S3 目标。solo 升级时，更换镜像前先备份 `/app/backend/data`，并保留加密与 JWT 密钥。

### 获取帮助

- [LibreWebUI 故障排查指南](https://docs.librewebui.org/TROUBLESHOOTING)
- [LibreWebUI 认证指南](https://docs.librewebui.org/AUTHENTICATION)
- [LibreWebUI Work 工作区指南](https://docs.librewebui.org/WORKSPACES)
- [LibreWebUI Docker 指南](https://docs.librewebui.org/DOCKER)
- [LibreWebUI Kubernetes 与 Helm 指南](https://docs.librewebui.org/KUBERNETES)
- [LibreWebUI GitHub Issues](https://github.com/libre-webui/libre-webui/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

LibreWebUI 采用 [Apache License 2.0](https://github.com/libre-webui/libre-webui/blob/v0.46.3/LICENSE) 发布。复制、修改或再分发应用前，请阅读上游许可证、第三方声明与提供方条款。
