# 在 Sealos 上部署和托管 WeKnora

WeKnora 是开源知识平台，可将文档转化为带引用的回答，支持混合检索、可复用智能体与可持续维护的知识库。该 Sealos 模板以单副本 StatefulSet 运行固定版本 `v0.9.1` 应用，配套 DocReader、Redis、Web UI、条件启用的 KubeBlocks PostgreSQL 16.4 或 SQLite、条件启用的私有 Sealos 对象存储或本地持久化存储、托管 HTTPS Ingress，以及首次用户所有者初始化流程。

![WeKnora 问答界面](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/weknora/website-screenshot.webp)

## 关于 WeKnora 托管

模板部署一个应用 StatefulSet、一个 DocReader Deployment、一个 UI Deployment、一个包含 Redis 与 Sentinel 组件的 KubeBlocks Redis 7.2.7 复制集 Cluster、三个 ClusterIP Service、一个 TLS Ingress 与一个 Sealos App 入口。设置 `enable_postgresql=true` 会添加启用 pgvector 与 `pg_search` 的 KubeBlocks PostgreSQL 16.4.0 Cluster、相关 RBAC 资源、`pg-search` ConfigMap 与数据库初始化 Job；默认的 `false` 分支在 SQLite 上使用 `/data/files/weknora.db` 并启用 FTS5 索引。设置 `enable_s3_storage=true` 会创建私有 `ObjectStorageBucket`；默认的 `false` 分支将 `1Gi` ReadWriteOnce `vn-datavn-files` 卷挂载到 `/data/files`。

应用镜像内置 Go API、文档入库流水线、混合检索、SSE 流式问答与自动数据库迁移。派生 `v0.9.1` 镜像加入 `anydoc` 与 `sqlite_fts5` 构建标签以支持 SQLite 关键词索引，并改写一条 PostgreSQL 生成问题谓词以兼容 `pg_search` `0.24.3`。DocReader 通过带认证的 gRPC 端口 `50051` 解析上传文档，Redis 保存流式状态，UI 将浏览器请求代理到 `8080` 端口的应用。

2026-12-19 的 Sealos 线上验证部署并跑通了 `enable_postgresql` 与 `enable_s3_storage` 的全部四种布尔组合。每个分支都验证了首个注册用户成为工作区所有者、登录、创建嵌入/对话/重排模型与知识库、上传 Markdown、解析与摘要完成、鉴权下载 SHA-256 一致、混合检索返回文档标记，以及 SSE 问答返回带引用的回答。未认证 `GET /api/v1/models` 返回 HTTP `401`，已认证但未知的 `/api/v1/...` 路由返回 HTTP `404`，所有被测 Pod 均为 Ready，重启次数为零，OOM 次数为零。PostgreSQL 分支确认 `pgvector` 与 `pg_search` `0.24.3`；S3 分支将上传对象保存在私有桶中，匿名直连返回 HTTP `403`；SQLite 分支将数据库保存在 `/data/files/weknora.db`；本地存储分支绑定了 `1Gi` `/data/files` 卷。

## 常见使用场景

- **企业知识库与问答**：将内部文档转化为可搜索工作区，支持关键词与向量混合检索，并返回带引用的回答。
- **文档解析与摘要**：使用 DocReader 解析上传的 Markdown 及其他受支持格式，生成摘要并检查分块内容。
- **AI 智能体与自动化工作区**：在一个自托管服务器中组合知识库、智能体、自动化、技能、MCP 工具与共享空间。
- **私有 RAG 部署**：小型自包含部署可选择 SQLite 与 `1Gi` 本地卷，较大或共享负载可启用 KubeBlocks PostgreSQL 与私有 Sealos 对象存储。
- **API 与集成访问**：通过 Bearer 认证与 SSE 流式接口，以编程方式创建属于工作区的模型、知识库和 API 客户端。
- **团队知识运营**：在自管理环境中保存文档、摘要、分块与检索结果，并控制模型和存储访问权限。

## WeKnora 托管依赖

- 一个可调度已验证资源规格的 Sealos 工作区：应用请求 `50m` CPU 与 `51Mi` 内存，限制 `500m` CPU 与 `512Mi` 内存；PostgreSQL、Redis 与 Sentinel 使用相同请求和上限档位；DocReader 请求 `50m / 25Mi`，限制 `500m / 256Mi`；UI 请求 `50m / 12Mi`，限制 `500m / 128Mi`；初始化容器与 `pg-init` Job 请求 `50m / 12Mi`，限制 `500m / 128Mi`。
- 通过 `enable_postgresql` 选择数据库：默认 `false` 在 `/data/files/weknora.db` 使用 SQLite；`true` 会创建启用 `pgvector` 与 `pg_search` `0.24.3` 的 KubeBlocks PostgreSQL `16.4.0` Cluster、`openebs-backup` 上的 `1Gi` ReadWriteOnce `data` 卷，以及一次性 `pg-init` Job。
- 通过 `enable_s3_storage` 选择存储：默认 `false` 在 `/data/files` 提供 `1Gi` ReadWriteOnce `vn-datavn-files` 卷；`true` 提供私有 Sealos `ObjectStorageBucket`，且不再创建应用文件卷。
- Redis 与 Sentinel 各需要一个 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷；启用 PostgreSQL 时额外需要 PostgreSQL 的 `1Gi` 卷；SQLite 或本地存储生效时额外需要应用文件卷。
- 支持 WebSocket 与 SSE 的公网 HTTPS 主机名。Ingress 提供托管 TLS、HTTP 到 HTTPS 重定向、`32m` 请求体上限、HTTP/1.1 代理、禁用代理缓冲、300 秒读写超时与静态资源缓存。
- 每个实例使用唯一的 `app_name` 与 `app_host`。`APP_EXTERNAL_URL`、`FRONTEND_BASE_URL`、Ingress 主机与 App 链接均由生成的 HTTPS 地址推导。
- 应用 Pod 到运维方配置的模型提供方或 OpenAI 兼容端点的出站 HTTPS 访问能力。模板不包含模型 API 密钥；远程模型地址受应用的 SSRF 校验约束，必须解析到公网端点。
- 支持 JavaScript 与流式传输的现代浏览器，以及使用 Bearer Token 访问 API 的 HTTPS 客户端。
- 由运维管理的数据库、上传文件或 S3 桶对象，以及生成的 `JWT_SECRET`、`SYSTEM_AES_KEY`、`SYSTEM_SIGNING_KEY` 与 `GRPC_AUTH_TOKEN` 备份。

### 部署相关链接

- [WeKnora 官网](https://weknora.weixin.qq.com/)：产品概览、核心能力以及托管与自托管入口。
- [WeKnora 文档](https://weknora.weixin.qq.com/docs/)：安装、配置、快速开始、升级与功能指南。
- [WeKnora GitHub 仓库](https://github.com/Tencent/WeKnora)：应用源码、问题追踪与发布历史。
- [官方安装指南](https://weknora.weixin.qq.com/docs/01-getting-started/02-installation)：支持的部署拓扑、硬件要求与安装步骤。
- [官方 Docker Compose 文件](https://github.com/Tencent/WeKnora/blob/v0.9.1/docker-compose.yml)：前端、应用、DocReader、Redis 与可选服务的参考拓扑。
- [官方 Helm Chart](https://github.com/Tencent/WeKnora/tree/v0.9.1/helm)：Kubernetes 参考 Chart 与容器拓扑。
- [官方应用 Dockerfile](https://github.com/Tencent/WeKnora/blob/v0.9.1/docker/Dockerfile.app)：WeKnora API 与入库服务端构建定义。
- [官方 DocReader Dockerfile](https://github.com/Tencent/WeKnora/blob/v0.9.1/docker/Dockerfile.docreader)：文档解析服务构建定义。
- [官方 UI Dockerfile](https://github.com/Tencent/WeKnora/blob/v0.9.1/frontend/Dockerfile)：Vite 前端构建与 nginx 运行时定义。
- [派生应用镜像源码](https://github.com/yangchuansheng/weknora-app-sqlite-fts5-build)：本模板使用的 SQLite FTS5 与 PostgreSQL 兼容 `v0.9.1` 应用镜像构建记录。
- [WeKnora v0.9.1 发布页](https://github.com/Tencent/WeKnora/releases/tag/v0.9.1)：与固定镜像版本和摘要对应的发布信息。
- [WeKnora GitHub 问题](https://github.com/Tencent/WeKnora/issues)：缺陷报告、功能请求与故障支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/weknora`）**：定义 `WeKnora` 标题、官网、GitHub 仓库、双语描述、图标、截图、README 链接、`ai` 与 `tool` 分类、生成的 `app_name` 与 `app_host`、生成的密钥（`jwt_secret`、`system_aes_key`、`system_signing_key`、`grpc_auth_token`），以及布尔输入 `enable_postgresql` 与 `enable_s3_storage`。
- **条件对象存储资源**：`enable_s3_storage=true` 时，模板创建以生成应用名命名的私有 `ObjectStorageBucket`，以及设置 `storage-type: s3` 的 `<app>-storage` ConfigMap。`enable_s3_storage=false` 时，同一 ConfigMap 设置 `storage-type: local` 与 `files-dir: /data/files`。
- **条件 PostgreSQL 检索 ConfigMap（`<app>-pg-search`）**：`enable_postgresql=true` 时提供 `configure-pg-search.py` 与 `install-pg-search.sh`。回调脚本将 `pg_search` 追加到 KubeBlocks PostgreSQL 配置的 `shared_preload_libraries`，使扩展能够加载。
- **条件 PostgreSQL RBAC（`<app>-pg`）**：为 KubeBlocks PostgreSQL 控制器及其配置回调创建 ServiceAccount、Role 与 RoleBinding。
- **条件 KubeBlocks PostgreSQL Cluster（`<app>-pg`）**：以单副本运行 PostgreSQL `16.4.0`，启用首选 Pod 反亲和、内置 `pgvector`（`KB_EMBEDDED_PGVECTOR=on`）、使用 `<app>-pg-search` 脚本的 `pgsearch` 实例，以及 `openebs-backup` 上的 `1Gi` ReadWriteOnce `data` 卷。终止策略为 `Delete`。
- **条件数据库初始化 Job（`<app>-pg-init`）**：使用 `postgres:16.4-alpine` 等待 PostgreSQL，在缺失时创建 `weknora` 数据库，等待 `shared_preload_libraries` 中出现 `pg_search`，创建 `vector`、`pg_trgm` 与 `pg_search` 扩展，并验证 `pg_search` 版本为 `0.24.3`。Job 最长运行 `900` 秒，重试 `8` 次，完成后保留资源 `300` 秒。
- **Redis RBAC 与 KubeBlocks Cluster（`<app>-redis`）**：创建 ServiceAccount、Role、RoleBinding，以及 `replication` 拓扑的 KubeBlocks Redis `7.2.7` Cluster，包含一个 `redis` 副本与一个 `redis-sentinel` 副本。每个组件请求 `50m / 51Mi`，限制 `500m / 512Mi`，并在 `openebs-backup` 上声明一个 `1Gi` ReadWriteOnce `data` 卷。
- **应用 StatefulSet（`<app>-app`）**：固定运行一个副本，`serviceName` 与生成的应用 Service 一致，设置 `revisionHistoryLimit: 1` 并禁用 ServiceAccount token 挂载。Pod 以 UID/GID `1000:1000` 运行，设置 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp，禁止提权并移除全部 capabilities。
- **`wait-for-redis` 初始化容器**：使用 `redis:7.2.7-alpine`，携带 `REDISCLI_AUTH` 轮询 Redis，直到 `PING` 返回 `PONG`，最长约 `300` 秒。
- **条件 `wait-for-postgresql` 初始化容器**：使用 `postgres:16.4-alpine` 轮询 `weknora` 数据库，直到 `vector` 与 `pg_search` 两个扩展都存在，最长约 `600` 秒。仅在 `enable_postgresql=true` 时运行。
- **WeKnora 主容器（`<app>-app`）**：在端口 `8080` 运行派生镜像 `ghcr.io/yangchuansheng/weknora-app:v0.9.1-sqlite-fts5-pg@sha256:fe7106445ca3729768f974905340bea06bd790f1cb7e9ad8cfa06d96753bebae`，提供 API、入库流水线、检索、SSE 问答与数据库迁移。
- **条件本地文件卷（`vn-datavn-files`）**：当 `enable_postgresql=false` 或 `enable_s3_storage=false` 时，StatefulSet 在 `openebs-backup` 上声明一个挂载到 `/data/files` 的 `1Gi` ReadWriteOnce 卷。选择 SQLite 时保存 `weknora.db`，选择本地存储时保存上传文件；PostgreSQL 与 S3 同时启用时，StatefulSet 不渲染应用卷。
- **应用 Service（`<app>-app`）**：ClusterIP Service 暴露 `8080/tcp` 命名端口 `http`，转发到应用容器。
- **DocReader Deployment 与 Service（`<app>-docreader`）**：以单副本运行 `wechatopenai/weknora-docreader:v0.9.1@sha256:809d0201da937f8f5acc5fc8d7a3b5aec5b0eaab2ddae76b53f71dd140e08b88`，监听 gRPC 端口 `50051`，使用 `grpc_health_probe` 启动、就绪与存活探针，设置 `RuntimeDefault` seccomp、禁止提权并禁用 ServiceAccount token 挂载。ClusterIP Service 暴露端口 `50051`。
- **UI Deployment 与 Service（`<app>`）**：以单副本运行 `wechatopenai/weknora-ui:v0.9.1@sha256:f8da2f2fa71c283ed79288886ffeabc9c2cd913cba4f412003c57c6d75978b69`，监听端口 `80`，将请求代理到 `<app>-app:8080`，并使用 TCP 启动探针与 `/` HTTP 就绪/存活探针。ClusterIP Service 暴露端口 `80`。
- **根路径 Ingress（`<app>`）**：使用托管通配符证书发布 `https://<app_host>.<Sealos 域名>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体上限、64k 请求头与代理缓冲区、HTTP/1.1 代理、禁用代理缓冲、300 秒读写超时，并对 JS、CSS、GIF、JPEG 和 PNG 响应应用 30 天缓存策略。
- **Sealos App 入口（`<app_name>`）**：名为 `WeKnora` 的 `link` App 从 Launchpad、Sealos Desktop 与 Canvas 打开生成的公网 HTTPS 地址。
- **运行时清单**：一个 Template CR、一个条件私有 ObjectStorageBucket 或本地存储 ConfigMap、一组条件 PostgreSQL RBAC/Configuration/Cluster/pg-init Job、一组带 Redis 与 Sentinel 的 Redis RBAC/Cluster、一个包含初始化容器的应用 StatefulSet、一个 DocReader Deployment、一个 UI Deployment、三个 ClusterIP Service、一个 TLS Ingress 与一个 App 入口。所有持久化卷均为 `openebs-backup` 上的 `1Gi` ReadWriteOnce。

**配置：**

- **应用镜像**：`ghcr.io/yangchuansheng/weknora-app:v0.9.1-sqlite-fts5-pg@sha256:fe7106445ca3729768f974905340bea06bd790f1cb7e9ad8cfa06d96753bebae` 基于 `Tencent/WeKnora` `v0.9.1` 构建，加入 `anydoc` 与 `sqlite_fts5` 标签，并改写一条 PostgreSQL 生成问题谓词以兼容 `pg_search` `0.24.3`。启动命令为 `/app/WeKnora`；`GIN_MODE=release` 与 `LOG_LEVEL=info` 配置服务运行。
- **配套镜像**：DocReader 运行 `wechatopenai/weknora-docreader:v0.9.1@sha256:809d0201da937f8f5acc5fc8d7a3b5aec5b0eaab2ddae76b53f71dd140e08b88`；UI 运行 `wechatopenai/weknora-ui:v0.9.1@sha256:f8da2f2fa71c283ed79288886ffeabc9c2cd913cba4f412003c57c6d75978b69`。所有容器镜像使用 `imagePullPolicy: IfNotPresent`。
- **端口与公网地址**：应用监听容器端口 `8080`，UI 监听 `80`，DocReader 监听 gRPC `50051`。`APP_EXTERNAL_URL` 与 `FRONTEND_BASE_URL` 设置为 `https://<app_host>.<Sealos 域名>`，与 Ingress 主机、TLS 证书 Secret 及 App 入口保持一致。UI 接收 `APP_HOST=<app>-app`、`APP_PORT=8080`、`APP_SCHEME=http` 与 `DEFAULT_LOCALE=en-US`。
- **文档与并发设置**：应用设置 `MAX_FILE_SIZE_MB=30`、`MAX_SKILL_BUNDLE_SIZE_MB=256`、`AUTO_MIGRATE=true`、`AUTO_RECOVER_DIRTY=true`、`CONCURRENCY_POOL_SIZE=5` 与 `WEKNORA_SANDBOX_DOCKER_ENABLED=false`。应用与 DocReader 容器时区为 `Asia/Shanghai`。
- **生成的运行时密钥**：`JWT_SECRET` 使用生成的 64 字符值，`SYSTEM_AES_KEY` 为 32 字符，`SYSTEM_SIGNING_KEY` 为 48 字符，`GRPC_AUTH_TOKEN` 为 48 字符。应用与 DocReader 共享 `GRPC_AUTH_TOKEN` 用于 gRPC 认证；`JWT_SECRET` 签名登录 Token，系统密钥保护加密的应用数据。请将四项值与备份一起保存；变更 `JWT_SECRET` 会使现有会话失效。
- **PostgreSQL 模式（`enable_postgresql=true`）**：设置 `DB_DRIVER=postgres`、`RETRIEVE_DRIVER=postgres`、`DB_NAME=weknora`，并从 `<app>-pg-conn-credential` 读取 `DB_HOST`、`DB_PORT`、`DB_USER` 与 `DB_PASSWORD`。`pg-init` 创建 `weknora` 数据库以及 `vector`、`pg_trgm`、`pg_search` 扩展；`wait-for-postgresql` 在 `vector` 与 `pg_search` 存在后才允许应用启动。
- **SQLite 模式（`enable_postgresql=false`，默认）**：设置 `DB_DRIVER=sqlite`、`RETRIEVE_DRIVER=sqlite` 与 `DB_PATH=/data/files/weknora.db`。SQLite 将应用数据与 FTS5 关键词索引都保存在挂载到 `/data/files` 的 `1Gi` `vn-datavn-files` 卷中。
- **Redis 流式配置**：设置 `STREAM_MANAGER_TYPE=redis`、`REDIS_ADDR=<app>-redis-redis-redis.<namespace>.svc.cluster.local:6379`、`REDIS_DB=0` 与 `REDIS_PREFIX=stream:`。`REDIS_USERNAME` 与 `REDIS_PASSWORD` 来自生成的 `<app>-redis-redis-account-default` Secret。
- **S3 存储模式（`enable_s3_storage=true`）**：设置 `STORAGE_TYPE=s3`，从 `object-storage-key` 读取 `S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY` 与 `BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT`，从 `object-storage-key-<namespace>-<app>` 读取生成桶名。设置 `S3_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`、`S3_REGION=us-east-1`、`S3_PATH_PREFIX=weknora/`、`S3_USE_SSL=true` 与 `S3_FORCE_PATH_STYLE=true`。
- **本地存储模式（`enable_s3_storage=false`，默认）**：从 `<app>-storage` ConfigMap 设置 `STORAGE_TYPE=local` 与 `LOCAL_STORAGE_BASE_DIR=/data/files`。上传文档保存在 `vn-datavn-files` 卷；当 `enable_postgresql=true` 且 `enable_s3_storage=false` 时不含 SQLite，该卷仅保存上传文件。
- **DocReader 配置**：接收共享 `GRPC_AUTH_TOKEN`、`TZ=Asia/Shanghai`、`LOG_LEVEL=info`、`MAX_FILE_SIZE_MB=30`、`DOCREADER_IMAGE_OUTPUT_DIR=/tmp/docreader` 与 `STORAGE_TYPE=local`。应用通过 `DOCREADER_ADDR=<app>-docreader.<namespace>.svc.cluster.local:50051` 使用 `grpc` 调用。
- **健康探针**：应用启动、就绪与存活探针调用 `8080` 端口的 `GET /health`；启动探针每 `5` 秒执行，超时 `3` 秒，失败阈值 `120`；就绪探针每 `10` 秒执行，失败阈值 `3`；存活探针每 `20` 秒执行，超时 `5` 秒，失败阈值 `3`。DocReader 使用 `localhost:50051` 的 `grpc_health_probe`；UI 使用端口 `80` TCP 启动探针与 `/` HTTP 就绪/存活探针。
- **安全上下文**：应用 Pod 以非 root UID/GID `1000:1000` 运行，设置 `fsGroup: 1000`、`RuntimeDefault` seccomp、禁止提权并移除全部 capabilities。DocReader 与 UI 使用 `RuntimeDefault` seccomp、禁止提权并禁用 ServiceAccount token 挂载。`pg-init` 以 UID/GID `70:70` 运行并移除全部 capabilities；`wait-for-postgresql` 以 `70:70` 运行，`wait-for-redis` 以 UID `999`、GID `1000` 运行。
- **Ingress 与 TLS**：使用 `secretName: ${{ SEALOS_CERT_SECRET_NAME }}`、`nginx.ingress.kubernetes.io/ssl-redirect: 'true'`、`proxy-body-size: 32m`、64k 请求/客户端/代理缓冲区、HTTP/1.1 后端协议、`proxy-buffering: 'off'`、300 秒代理读写超时，以及 JS、CSS、GIF、JPEG、PNG 路径的 30 天缓存规则。
- **账号与首次启动行为**：`GET /api/v1/auth/config` 返回 `registration_mode: self_serve` 与 `complex_password_enabled: false`。模板没有预置管理员、默认密码或部署时凭据输入。首个通过 `/login` 注册的账号成为工作区所有者；后续登录在 `/login` 使用邮箱和密码。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| WeKnora 应用容器（`<app>-app`） | 50m | 500m | 51Mi | 512Mi | `enable_postgresql=false` 或 `enable_s3_storage=false` 时在 `/data/files` 使用 `1Gi` ReadWriteOnce |
| `wait-for-redis` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-postgresql` 初始化容器（条件） | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器（条件） | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL 16.4 `postgresql` 容器（条件） | 50m | 500m | 51Mi | 512Mi | `openebs-backup` 上的 `1Gi` ReadWriteOnce `data` 卷 |
| KubeBlocks Redis 7.2.7 `redis` 容器 | 50m | 500m | 51Mi | 512Mi | `openebs-backup` 上的 `1Gi` ReadWriteOnce `data` 卷 |
| KubeBlocks Redis 7.2.7 `redis-sentinel` 容器 | 50m | 500m | 51Mi | 512Mi | `openebs-backup` 上的 `1Gi` ReadWriteOnce `data` 卷 |
| DocReader 容器（`<app>-docreader`） | 50m | 500m | 25Mi | 256Mi | 无 |
| UI 容器（`<app>`） | 50m | 500m | 12Mi | 128Mi | 无 |

2026-12-19 的 Sealos 线上调优覆盖了全部四种数据库与存储分支。一个 `57.6` 秒、`23` 次采样的 PostgreSQL 加本地存储窗口记录到 CPU 峰值：应用 `0.0271` 核、DocReader `0.0508` 核、PostgreSQL `0.0342` 核、Redis `0.0135` 核、Sentinel `0.0175` 核、UI `0.0116` 核；内存峰值为应用 `198.89Mi`、DocReader `144.48Mi`、PostgreSQL `461.49Mi`、Redis `58.08Mi`、Sentinel `6.44Mi`、UI `35.26Mi`。所有采样容器持续 Ready，重启次数为零，OOM 次数为零；CFS 节流仅出现在 PostgreSQL 的 `1/304`（`0.33%`）与 DocReader 的 `4/281`（`1.42%`），其余容器节流周期为零。

## 为什么在 Sealos 上部署 WeKnora？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，为自托管知识平台提供计算、存储、网络与托管数据库能力：

- **一键部署**：在 [Sealos](https://sealos.io) 上通过一个模板创建应用 StatefulSet、DocReader、UI、Redis、条件 PostgreSQL 或 SQLite、条件私有对象存储或本地卷、TLS Ingress 与 App 入口。
- **托管 Kubernetes 基础**：在 Canvas 中查看 StatefulSet、Deployment、KubeBlocks Cluster、Job、PVC、Service、Ingress、事件与日志，由 Kubernetes 负责协调工作负载与重启。
- **灵活数据库拓扑**：可先在 `1Gi` 卷上使用 SQLite，也可通过一个布尔输入启用带 `pgvector` 与 `pg_search` 的 KubeBlocks PostgreSQL 16.4。
- **灵活文档存储**：文件可保存在 `1Gi` 本地卷，也可切换到禁止匿名访问的私有 Sealos 对象存储桶。
- **自动公网 HTTPS 与流式传输**：获得托管 TLS 主机名，支持 HTTP/1.1 代理、禁用代理缓冲，并为 SSE 问答与 API 流设置 300 秒超时。
- **按量付费资源**：从实测请求档位起步，在资源卡片中监控 CPU、内存与存储，并随文档量和并发增长纵向扩容。
- **Canvas、AI 对话与资源卡片**：在一个控制台中运维 WeKnora、查看资源压力和日志，并交互式调整 CPU、内存或存储。

## 部署指南

1. 打开 [WeKnora 模板](https://sealos.io/products/app-store/weknora) 并点击 **Deploy Now（立即部署）**。
2. 选择 `enable_postgresql`：保留默认 `false` 在 `/data/files/weknora.db` 使用 SQLite，或设为 `true` 使用带 `pgvector` 与 `pg_search` 的 KubeBlocks PostgreSQL 16.4。选择 `enable_s3_storage`：保留默认 `false` 使用 `1Gi` 本地 `/data/files` 卷，或设为 `true` 使用私有 Sealos 对象存储桶。确认生成的应用名与公网主机后提交部署。
3. 镜像可用时，典型部署会在 2-3 分钟内完成。在 Canvas 中查看应用 StatefulSet、DocReader 与 UI Deployment、Redis Cluster、条件 PostgreSQL Cluster 与 `pg-init` Job、Service、Ingress、App，以及所选 PVC 或 ObjectStorageBucket。
4. 等待应用 Pod 显示 `1/1 Running` 且重启次数为零，DocReader 与 UI Pod Ready，Redis Cluster 显示 `Running`，条件 PostgreSQL Cluster 显示 `Running`。启用 PostgreSQL 时确认 `pg-init` Job 完成且 `1Gi` PostgreSQL PVC 为 `Bound`；SQLite 或本地存储生效时确认 `vn-datavn-files` 为 `Bound`。
5. 打开生成的 HTTPS 地址或点击 `WeKnora` 应用卡片。全新实例打开 `/login`，点击 **Create Account**，输入用户名（2-20 字符）、邮箱、密码（8-32 字符，至少包含一个字母和一个数字）与确认密码，然后点击 **Register**。
6. 登录界面提示注册成功后，使用同一邮箱与密码登录。首个账号成为工作区所有者；模板没有默认凭据。
7. 创建或配置指向可达模型端点或提供方的嵌入模型与对话模型（可选配置重排模型）。创建绑定嵌入与对话模型的知识库，上传文档并等待解析与摘要状态显示 **Completed**、启用状态显示 **Enabled**。
8. 打开 **New Chat**，通过知识库选择器附加知识库，在 **Quick Answer** 中提问，确认回答显示 **Search complete · Referenced document(s)** 并包含引用。验证鉴权下载上传文档的 SHA-256 与源文件一致。
9. 检查健康与 API 行为：`GET /health` 返回 `{"status":"ok"}`，`GET /api/v1/auth/config` 返回 `registration_mode: self_serve`，未认证 `GET /api/v1/models` 返回 HTTP `401`，未知 `/api/v1/...` 路由返回 HTTP `404`。检查 Pod 日志是否存在持续错误、OOM 事件或重启。
10. 备份数据库、本地文件或 S3 桶对象，以及生成的 `JWT_SECRET`、`SYSTEM_AES_KEY`、`SYSTEM_SIGNING_KEY` 与 `GRPC_AUTH_TOKEN`，并在生产使用前删除临时测试知识库、文档、模型与会话。

## 登录与首次所有者初始化

公网入口为 `https://<app_host>.<Sealos 域名>/`。WeKnora 没有预置管理员、演示账号、默认密码或部署时凭据输入。首位完成注册的访客创建工作区所有者；后续用户在 `/login` 使用邮箱和密码登录。

1. 打开生成的 HTTPS 地址。登录页显示 **Login**、邮箱输入框、密码输入框，以及包含 **Create Account** 的 **New to WeKnora?** 区域。
2. 点击 **Create Account** 并填写注册表单：**Username**（2-20 字符）、**Email**、**Password** 与 **Confirm Password**。密码长度需为 8-32 字符，且至少包含一个字母和一个数字；默认关闭复杂字符策略与 2FA（`complex_password_enabled: false`）。
3. 点击 **Register**。`POST /api/v1/auth/register` 返回 HTTP `201` 与 `success: true`；界面提示 **Registration successful. Please sign in** 并返回登录表单。
4. 使用注册邮箱与密码登录。`POST /api/v1/auth/login` 返回 Token 与 `role: owner` 的成员关系，确认首个账号拥有该工作区。
5. 模板未配置邮件发送或自助密码重置流程，登录页也没有找回密码入口。请妥善保存所有者密码，并将生成的 `JWT_SECRET` 与数据库备份一起留存；运维方可通过恢复数据库备份或在数据库层重置账号恢复访问。
6. 生成的 `JWT_SECRET` 用于签名登录 Token。使用不同 `JWT_SECRET` 恢复数据库会使现有会话失效；变更 `SYSTEM_AES_KEY` 或 `SYSTEM_SIGNING_KEY` 会影响加密的应用数据。

## 使用 WeKnora

### 模型与知识库

模板不内置模型 API 密钥。创建知识库或提问前需先配置嵌入模型与对话模型；重排模型为可选项。远程端点通过 `base_url`、API 密钥与提供方元数据配置。线上验证中，远程嵌入、对话与重排模型指向公网 HTTPS Mock 端点，并完成模型创建、列表、索引、混合检索与问答。远程模型地址应使用公网 HTTPS 端点：应用的 SSRF 防护会拒绝空主机名以及集群内部或私有地址。

在左侧导航打开 **Knowledge Base** 创建知识库，选择嵌入与对话模型、文档类型并上传文件。线上验证上传了 Markdown 文档，等待 `parse_status: completed`、`summary_status: completed` 与 `enable_status: enabled`，随后列出 1 个已解析文本分块，并鉴权下载原始文件且 SHA-256 一致。

### 引用、混合检索与 SSE 问答

附加知识库后，**Quick Answer** 会流式返回带检索结果的回答。线上验证收到 **Search complete**、**Referenced 1 document(s)** 以及包含文档标记的回答，SSE `references` 事件携带知识 ID、分块内容、匹配类型与分数。

混合检索也可直接通过 API 调用：

```bash
BASE=https://<app-host>.<Sealos 域名>
TOKEN=<access-token-from-login>
KB_ID=<knowledge-base-id>

curl -fsS -X POST "$BASE/api/v1/knowledge-bases/$KB_ID/hybrid-search" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query_text":"<search text>","match_count":5,"vector_threshold":0,"keyword_threshold":0}'
```

响应返回匹配分块，包含 `knowledge_id`、`content`、`score` 与匹配元数据。线上验证在 PostgreSQL 与 SQLite 两个分支中都能检索到上传 Markdown 的标记。

### 健康与 API 检查

使用公网健康端点与认证接口进行运维检查：

```bash
BASE=https://<app-host>.<Sealos 域名>

curl -fsS "$BASE/health"
curl -fsS "$BASE/api/v1/auth/config"
curl -i "$BASE/api/v1/models"
curl -i -H "Authorization: Bearer <token>" "$BASE/api/v1/system/info"
curl -i -H "Authorization: Bearer <token>" "$BASE/api/v1/not-a-real-route"
```

`/health` 返回 `{"status":"ok"}`。`/api/v1/auth/config` 返回 `{"complex_password_enabled":false,"registration_mode":"self_serve","success":true}`。未认证 `GET /api/v1/models` 返回 HTTP `401` 与 `{"error":"Unauthorized: missing authentication"}`；已认证但未知的 `/api/v1/...` 路由返回 HTTP `404`。已认证 `GET /api/v1/system/info` 报告 `version: "0.9.1"`，在 PostgreSQL 分支中 `vector_store_engine` 与 `keyword_index_engine` 均为 `"postgres"`。

### 存储与持久化

应用状态、知识库、用户、工作区、会话与已索引分块保存在所选数据库中：

- **PostgreSQL（`enable_postgresql=true`）**：KubeBlocks PostgreSQL 16.4.0 将数据保存在 `openebs-backup` 上的 `1Gi` ReadWriteOnce `data` 卷。Cluster 终止策略为 `Delete`，删除 Cluster 会同时删除数据库存储。`pg-init` 创建 `weknora` 数据库及 `vector`、`pg_trgm`、`pg_search` `0.24.3`。
- **SQLite（`enable_postgresql=false`，默认）**：`/data/files/weknora.db` 保存在挂载到 `/data/files` 的 `1Gi` `vn-datavn-files` 卷中，派生镜像启用 FTS5 关键词索引。

上传文件使用 `enable_s3_storage` 选择的存储后端：

- **本地卷（`enable_s3_storage=false`，默认）**：上传文档保存在同一 `1Gi` `vn-datavn-files` 卷的 `/data/files` 下。线上验证确认 SQLite 模式下 `/data/files/weknora.db` 可读写，上传的 Markdown 下载后与源文件 SHA-256 完全一致。
- **私有对象存储（`enable_s3_storage=true`）**：上传对象以 `weknora/` 前缀写入私有 `ObjectStorageBucket`，使用 `object-storage-key` 中的端点与密钥，以及 `object-storage-key-<namespace>-<app>` 中的桶名。此模式下模板不创建应用文件 PVC。线上验证在 SQLite + S3 模式上传了 `280` 字节 Markdown 对象、在 PostgreSQL + S3 模式上传了 `268` 字节对象，经应用获取到完全一致的内容，并确认匿名直连返回 HTTP `403`。

Redis 在 `1Gi` `data` 卷上持久化流状态，Sentinel 在独立 `1Gi` `data` 卷上持久化其状态。模板不包含定时备份 Job。请将数据库卷、本地文件卷或 S3 桶对象、Redis 卷以及四项生成密钥作为一个恢复集合备份。请把 `JWT_SECRET`、`SYSTEM_AES_KEY`、`SYSTEM_SIGNING_KEY` 与 `GRPC_AUTH_TOKEN` 和数据库、文件一起保存；删除 PVC 不可恢复。

## 扩缩容

模板将应用 StatefulSet、DocReader Deployment、UI Deployment、KubeBlocks PostgreSQL Cluster 以及两个 Redis Cluster 组件都固定为单副本。该单副本拓扑是线上已验证配置，不包含 PostgreSQL HA 备库、只读副本、Redis 副本横向扩展、水平 Pod 自动扩缩容或副本自动扩缩容。

可通过 Canvas 资源卡片或 Kubernetes 资源命令进行纵向扩容。已验证基线为：应用、PostgreSQL、Redis 与 Sentinel 请求 `50m / 51Mi`、限制 `500m / 512Mi`；DocReader 请求 `50m / 25Mi`、限制 `500m / 256Mi`；UI、`wait-for-redis`、`wait-for-postgresql` 与 `pg-init` 请求 `50m / 12Mi`、限制 `500m / 128Mi`。任何调整后都应重新执行全新部署、首次用户登录、文档上传解析、混合检索、SSE 问答、未认证 `401` 检查以及 60 秒稳定性观察，并监控 CPU 节流、内存工作集、OOM 事件、重启与日志。文档量或并发查询增加时，应同步提高 PostgreSQL 与应用内存，因为线上 PostgreSQL 采样工作集已达到 `461.49Mi`，接近 `512Mi` 上限。

存储初始容量为 PostgreSQL `1Gi`、应用文件卷 `1Gi`，Redis 与 Sentinel 各 `1Gi`。若 StorageClass 支持在线扩容，可直接扩展 PVC；否则应在维护窗口迁移到更大卷。本地存储接近容量时，可清理旧文档，或设置 `enable_s3_storage=true` 将上传文档迁移到私有桶。S3 存储独立于 Pod 增长，无需应用文件卷。

如需额外横向吞吐，请使用唯一的 `app_name` 与 `app_host` 部署独立 WeKnora 实例。SQLite 与本地存储保持单副本；任何自定义多副本 PostgreSQL 或 Redis 拓扑在生产使用前都必须单独验证。

## 故障排查

### Pod 停留在 `PodInitializing` 或应用始终未 Ready

`wait-for-redis` 等待 Redis 返回 `PONG`，`wait-for-postgresql` 等待 `vector` 与 `pg_search` 扩展，`pg-init` 创建 `weknora` 数据库与扩展。请先检查 Redis 与 PostgreSQL Cluster、初始化容器、Job、PVC 与连接 Secret。

```bash
kubectl -n <namespace> get pod,cluster,job,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-app-0
kubectl -n <namespace> logs <app-name>-app-0 -c wait-for-redis --tail=100
kubectl -n <namespace> logs <app-name>-app-0 -c wait-for-postgresql --tail=100
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=100
```

确认 `<app-name>-redis` Cluster 为 `Running`，条件启用的 `<app-name>-pg` Cluster 为 `Running`，PostgreSQL `data` PVC 在 `openebs-backup` 上为 `Bound`。启用 PostgreSQL 时，请保留 `<app-name>-pg-search` ConfigMap 与 `<app-name>-pg` RBAC 资源：`pg-init` 需要 `pg_search` `0.24.3`，回调脚本必须将 `pg_search` 追加到 `shared_preload_libraries`。若 `pg-init` 失败，检查 Job 事件并确认 `vector`、`pg_trgm` 与 `pg_search` 扩展存在。

### 远程模型调用因 SSRF 检查或 HTTP 错误失败

线上验证在模型 `base_url` 为空时观察到错误 `create chat completion stream: endpoint SSRF check failed: URL has no hostname`，应用也会拒绝集群内部或私有 IP 地址。请使用完整的公网 HTTPS 基础地址（例如 `https://<public-model-host>/v1`），核对 API 密钥，并确认模型类型与角色（嵌入、对话或重排）匹配。

```bash
kubectl -n <namespace> logs statefulset/<app-name>-app -c <app-name>-app --tail=200
kubectl -n <namespace> exec <app-name>-app-0 -c <app-name>-app -- sh -lc \
  'wget -qO- --timeout=10 "$MODEL_BASE_URL/models" || true'
```

检查 Pod 的出站 HTTPS、DNS 解析与提供方模型名称。不要把 `base_url` 指向 `localhost`、Kubernetes Service 名或集群私有 IP，因为 SSRF 防护会拦截这些目标。

### 首次注册被拒绝或登录失败

确认 `GET /api/v1/auth/config` 返回 `registration_mode: self_serve`。注册表单要求用户名 2-20 字符、有效邮箱地址，以及 8-32 字符且至少包含一个字母和一个数字的密码。首个注册账号成为工作区所有者；后续访问在 `/login` 使用邮箱和密码登录。

```bash
curl -fsS https://<app-host>.<Sealos 域名>/api/v1/auth/config
kubectl -n <namespace> logs statefulset/<app-name>-app -c <app-name>-app --tail=200
```

如果全新部署的实例出现预期之外的账号，请确认打开的是本次部署生成的主机名，而非另一个 WeKnora 实例。变更 `JWT_SECRET` 会使现有 Token 失效，请与数据库备份一起保持生成值稳定。模板没有自助邮件密码重置；运维方可通过恢复数据库备份或在数据库层重置账号。

### 上传失败或文档停留在待处理状态

确认 `MAX_FILE_SIZE_MB=30` 与 Ingress `32m` 请求体上限足以容纳上传，DocReader 在 gRPC 端口 `50051` 上 Ready，且所选存储分支健康。本地模式下确认 `enable_s3_storage=false`、`vn-datavn-files` 为 `Bound`，并且 `/data/files` 可被 UID `1000` 与 `fsGroup: 1000` 写入；SQLite 模式下还需确认 `weknora.db` 位于该目录。S3 模式下确认 `enable_s3_storage=true`、`ObjectStorageBucket` Ready 且 `policy: private`，同时 `object-storage-key` 与 `object-storage-key-<namespace>-<app>` 两个 Secret 均存在。

```bash
kubectl -n <namespace> get pod,pvc | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name>-docreader --tail=200
kubectl -n <namespace> logs statefulset/<app-name>-app -c <app-name>-app --tail=200
curl -fsS -H "Authorization: Bearer <token>" https://<app-host>.<Sealos 域名>/api/v1/knowledge/<knowledge-id>
```

检查返回的 `parse_status`、`summary_status`、`enable_status` 与 `error_message`。匿名直连私有桶对象返回 HTTP `403` 属于预期行为；经鉴权应用下载应返回 HTTP `200` 且内容 SHA-256 一致。

### 出现 PostgreSQL 检索或扩展错误

PostgreSQL 模式在应用启动前需要 `pgvector` 与 `pg_search` `0.24.3`。若应用报告扩展缺失、`pg-init` 失败或数据库缺少 `pg_search`，请检查 `pg-init` Job 与 PostgreSQL 配置 ConfigMap，确认 `shared_preload_libraries` 包含 `pg_search`，随后重启或等待 KubeBlocks 协调 Cluster。

```bash
kubectl -n <namespace> get cluster,configmap,job | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=200
kubectl -n <namespace> get pod -l app.kubernetes.io/instance=<app-name>-pg
```

`pg-init` Job 会在 `weknora` 数据库中创建 `vector`、`pg_trgm` 与 `pg_search`，并验证版本为 `0.24.3`。请保留 `<app-name>-pg-search` ConfigMap 与 `<app-name>-pg` ServiceAccount/Role/RoleBinding，使回调脚本能够更新 `shared_preload_libraries`。

### 内存压力、OOM 被杀或重启

最终线上采样的内存峰值为：应用 `198.89Mi`、DocReader `144.48Mi`、PostgreSQL `461.49Mi`、Redis `58.08Mi`、Sentinel `6.44Mi`、UI `35.26Mi`。PostgreSQL 最接近 `512Mi` 上限，因为工作集包含共享缓冲区与文件缓存。检查 Pod 重启次数、终止原因与容器状态：

```bash
kubectl -n <namespace> get pod -A 2>/dev/null | grep <app-name>
kubectl -n <namespace> describe pod <pod-name> | grep -E 'OOMKilled|Restart|Last State'
kubectl -n <namespace> top pod | grep <app-name>
```

每次按 Sealos 资源阶梯提高一档内存上限，优先调整 PostgreSQL 与应用，然后重新执行索引、混合检索与问答。保持当前资源请求档位时，避免将 PostgreSQL 或应用内存上限降到已验证规格以下。

### 获取帮助

- [WeKnora 文档](https://weknora.weixin.qq.com/docs/)
- [WeKnora 安装指南](https://weknora.weixin.qq.com/docs/01-getting-started/02-installation)
- [WeKnora GitHub 问题](https://github.com/Tencent/WeKnora/issues)
- [WeKnora v0.9.1 发布页](https://github.com/Tencent/WeKnora/releases/tag/v0.9.1)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

WeKnora 基于 [MIT 许可证](https://github.com/Tencent/WeKnora/blob/v0.9.1/LICENSE) 授权，同一 LICENSE 文件与 [THIRD_PARTY_NOTICES.md](https://github.com/Tencent/WeKnora/blob/v0.9.1/THIRD_PARTY_NOTICES.md) 中列出了遵循各自许可证的第三方组件，包括 OpenCC 等 Apache-2.0 组件。[yangchuansheng/weknora-app-sqlite-fts5-build](https://github.com/yangchuansheng/weknora-app-sqlite-fts5-build) 的派生应用镜像基于 Tencent/WeKnora `v0.9.1` 源码在相同许可条款下构建。WeKnora 及其标识为腾讯商标。本 Sealos 模板遵循 templates 仓库许可证。
