# 在 Sealos 上部署和托管 Epure

Epure 是面向小型软件团队的开源错误监控平台，兼容 Sentry SDK。本 Sealos 模板运行一个 Epure 0.2.2 StatefulSet 副本、一个 KubeBlocks PostgreSQL 16.4 副本、一个 1Gi 制品卷、一个 1Gi 数据库卷，并自动生成 HTTPS 访问地址。

![Epure 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/epure/website-screenshot.webp)

## 关于托管 Epure

模板会创建 Epure StatefulSet、带专用数据库初始化 Job 的 KubeBlocks PostgreSQL 集群、两个持久卷声明、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos 应用入口。单个 Epure 二进制负责仪表盘、兼容 Sentry 的事件接入端点、持久化 Worker、发布与 Source Map 处理、告警、Webhook 以及 Cron Monitor 处理。PostgreSQL 保存问题、事件、回执、会话、工作区与配置状态，`/data/artifacts` 保存上传的发布制品。

认证使用电子邮箱、密码和安全会话 Cookie。全新安装没有预设账户或固定密码。`EPURE_REGISTRATION` 未设置时允许公开注册工作区，每个完成注册的账户都会创建一个工作区并成为其所有者。需要的工作区创建完成后，可以把 `EPURE_REGISTRATION` 设为 `false` 关闭公开注册，同时保留登录和邀请链接。

自动生成的 Ingress 提供 `EPURE_PUBLIC_URL`、CORS 和安全会话所使用的公网 HTTPS 来源。数据库位于工作区私有网络内。KubeBlocks 创建由应用和初始化 Job 共用的连接 Secret，Epure 启动时运行内嵌迁移，并为 `epure_ingest` 和 `epure_app` 数据库角色写入独立凭据。

## 常见使用场景

- **应用错误监控**：继续使用官方 Sentry SDK，把 DSN 指向 Epure，即可收集异常和可读的堆栈信息。
- **小型团队 SaaS 运维**：在一个仪表盘中分组问题、跟踪发布与回归、配置告警和 Webhook，并处理新增故障。
- **私有生产遥测**：将错误数据、Source Map、项目和账户保存在自己控制的自托管 PostgreSQL 数据库中。
- **多项目工程团队**：通过工作区、项目、成员、角色、DSN 轮换和数据库行级安全组织多个应用。
- **轻量问题处理**：使用键盘分级、突增保护、Cron Monitor 和测试夹具，无需运行大型可观测性组件栈。

## 托管 Epure 的依赖

- 能够调度一个 `500m / 128Mi` Epure 副本和一个 `500m / 512Mi` KubeBlocks PostgreSQL 副本的 Sealos 工作区。
- 位于 `openebs-backup` StorageClass 上的两个 `1Gi` ReadWriteOnce 声明：一个保存 PostgreSQL，一个保存 Epure 制品。
- 供安全浏览器会话、事件接入、CORS 和项目链接使用的公网 HTTPS 主机名。Sealos 提供 Ingress 主机名和证书。
- 供注册、项目设置、问题分级、发布上传和设置使用的现代浏览器。
- 用于发送事件的 Sentry 兼容 SDK 或直达 Envelope API 客户端。本次部署已用官方 JavaScript 测试夹具完成验证。
- 可选 OAuth、Webhook、告警邮件或公网 Source Map 集成所需的出站网络。核心注册、事件接入、问题分组和分级使用已部署服务。
- 模板在同一个 Epure 容器中提供 Web UI、接入 Worker 和定时任务循环，无需 Redis 缓存、消息代理、Kafka、ClickHouse 或对象存储桶。

### 部署依赖

- [Epure 官方网站](https://epure.sh) - 产品概览、托管服务与文档入口。
- [Epure 文档](https://epure.sh/docs) - 架构、部署、DSN 迁移、平台和自托管指南。
- [Epure GitHub 仓库](https://github.com/epure-sh/epure) - 源代码、发行版本、问题和发布说明。
- [Epure 生产 Compose 文件](https://github.com/epure-sh/epure/blob/v0.2.2/deploy/docker-compose.prod.yml) - 官方 HTTPS、PostgreSQL、角色 URL、会话和健康检查配置。
- [Epure 运行时镜像定义](https://github.com/epure-sh/epure/blob/v0.2.2/Dockerfile.runtime) - 发布镜像布局、非 root 用户、`/data/artifacts`、端口和入口命令。
- [Epure 持久化接入约定](https://github.com/epure-sh/epure/blob/v0.2.2/docs/durable-ingestion.md) - PostgreSQL 接收边界、重试行为、配额和就绪检查说明。
- [Epure 安装指南](https://epure.sh/docs/self-hosting/installation) - 上游自托管指引与支持平台。
- [Epure GitHub 问题跟踪](https://github.com/epure-sh/epure/issues) - 上游缺陷报告与支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/epure`）**：定义标题、官网和仓库、双语描述、README 链接、图标、截图、自动生成的 `app_name` 和 `app_host`。
- **数据库 RBAC（`${{ defaults.app_name }}-pg`）**：为 KubeBlocks 数据库组件创建 ServiceAccount、命名空间级 Role 和 RoleBinding。
- **KubeBlocks PostgreSQL Cluster（`${{ defaults.app_name }}-pg`）**：运行一个 PostgreSQL `16.4.0` 副本，在 `openebs-backup` 上使用一个 `1Gi` ReadWriteOnce 数据声明，并生成名为 `${{ defaults.app_name }}-pg-conn-credential` 的连接 Secret。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：使用 `postgres:16.4-alpine` 等待 PostgreSQL，创建或更新 `epure` 登录角色，在数据库不存在时创建 `epure` 数据库，并设置数据库所有者。它从 KubeBlocks 连接 Secret 读取主机、端口、用户名和密码。
- **Epure StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，使用 `revisionHistoryLimit: 1` 和固定的 Launchpad 最小、最大副本注解。`wait-for-epure-database` 初始化容器会在应用启动前确认 `epure` 角色能够查询 `epure` 数据库。
- **Epure 容器（`${{ defaults.app_name }}`）**：以 `EPURE_MODE=all` 运行 `ghcr.io/epure-sh/epure:v0.2.2`，监听 `8080/tcp`，在同一进程中提供仪表盘、Sentry 接入 API、持久化 Worker、告警任务和生命周期任务。
- **制品卷（`vn-data`）**：在 `openebs-backup` 上的 `1Gi` ReadWriteOnce 声明，标注 `path: /data` 并挂载到 `/data`；`EPURE_ARTIFACTS_DIR` 指向 `/data/artifacts`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，将流量转发到名为 `http` 的 Epure 容器端口。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：发布自动生成的主机名，配置托管 TLS、HTTPS 跳转、`32m` 请求体上限、64k 请求和代理缓冲区、300 秒读写超时，以及常见脚本、样式和图片资源的 30 天缓存。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：在 Launchpad 和 Sealos Desktop 中打开自动生成的 HTTPS 地址。
- **运行时清单**：渲染后的资源包括一个 KubeBlocks Cluster、一个初始化 Job、一个带初始化容器的应用 StatefulSet、两个数据声明、应用 Service、由数据库提供方创建的数据库 Service、一个 Ingress、一个应用入口，以及提供方创建的 Secret 和 ConfigMap。模板不创建 Redis、消息代理、对象存储桶或应用 ConfigMap。

**配置：**

- **镜像与端口**：`ghcr.io/epure-sh/epure:v0.2.2@sha256:2fb473a841fef7f57c838d311cc5719fd77ddf80e8d8f9021fecda904431251a`，版本 `0.2.2`，使用 `imagePullPolicy: IfNotPresent`。应用监听 `0.0.0.0:8080`。
- **运行时模式**：`EPURE_MODE=all`、`EPURE_BIND=0.0.0.0:8080`、`EPURE_ARTIFACTS_DIR=/data/artifacts` 和 `TZ=Asia/Shanghai`。
- **公网来源**：`EPURE_PUBLIC_URL` 与 `EPURE_CORS_ORIGINS` 均使用 `https://<app-host>.<Sealos domain>`。修改主机名时应同步更新两项值，使安全会话、API 请求和生成链接使用浏览器来源。
- **会话安全**：`EPURE_SESSION_SECURE=1` 限制仪表盘 Cookie 仅通过 HTTPS 发送。请通过自动生成的 TLS Ingress 访问，并保持公网 URL 使用 HTTPS。
- **默认密码策略**：`EPURE_ALLOW_EXAMPLE_PASSWORDS=0` 拒绝公开文档中的本地开发数据库密码。KubeBlocks 生成私有凭据，初始化 Job 和应用从同一个连接 Secret 读取该凭据。
- **数据库 URL**：应用接收所有者角色的 `DATABASE_URL`、`epure_ingest` 角色的 `EPURE_INGEST_DATABASE_URL` 和 `epure_app` 角色的 `EPURE_APP_DATABASE_URL`。启动时通过 `DATABASE_URL` 执行全部内嵌迁移并写入所给角色密码；两个受限角色支撑行级安全边界。
- **注册控制**：`EPURE_REGISTRATION` 初始未设置，与上游行为一致，允许首个工作区所有者注册。完成账户配置后将其设为 `false` 并重启 StatefulSet。公开注册会关闭，密码登录和邀请注册仍可使用。
- **持久化布局**：PostgreSQL 在其 `1Gi` KubeBlocks 声明上保存事务数据、事件、回执、问题分组、会话和工作区配置。StatefulSet 声明中的 `/data/artifacts` 保存上传的发布文件和 Source Map。
- **健康探针**：启动和就绪探针调用 `GET /health/ready`；启动探针每 5 秒执行一次，失败阈值为 `60`，就绪探针每 10 秒执行一次，阈值为 `6`。存活探针每 30 秒调用 `GET /health`，阈值为 `3`。就绪检查会验证两个受限数据库连接池，并在存在死信任务或接入延迟超过五分钟时失败。
- **Ingress 请求处理**：Ingress 接收最大 `32m` 的请求体，并使用 300 秒代理超时。Epure 还执行其文档定义的接入与发布上传限制，其中发布文件上限为 `32Mi`。
- **运行身份**：Epure Pod 以非 root UID/GID `65532` 运行，使用 `fsGroup: 65532` 和 `OnRootMismatch`，启用 `RuntimeDefault` seccomp，禁止挂载 ServiceAccount 令牌，禁止提权，并移除全部 Linux capabilities。
- **可选功能**：`EPURE_MCP_ENABLED=false` 关闭内嵌 MCP 接口。在运维者提供上游凭据之前，Google 与 GitHub OAuth 保持关闭；密码认证保持启用。
- **初始化行为**：初始化 Job 最多等待 PostgreSQL 五分钟，数据库等待容器允许首次 KubeBlocks 发布耗时较长，应用启动探针为迁移和持久化 Worker 初始化提供五分钟窗口。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Epure 应用 | 50m | 500m | 12Mi | 128Mi | 1Gi ReadWriteOnce |
| `wait-for-epure-database` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 共用 Epure 声明 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无声明 |
| KubeBlocks PostgreSQL 16.4 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |

2026-12-17 的 Sealos 线上验证覆盖了账户注册、工作区引导、项目创建、DSN 生成、返回 HTTP 202 的官方 Sentry 浏览器 Envelope 请求、Issue 展示、缺失静态资源 HTTP 404、未认证 API HTTP 401 和 `/health/ready`。`128Mi` Epure 上限以零重启完成全部流程。操作后的 84 秒采样记录到 `0.0212` 核 CPU 峰值、`25.2Mi` 内存峰值、`0/639` 个 CFS 限流周期、零 OOM Kill 和持续就绪。保留的 Epure 上限为 `500m` CPU 与 `128Mi` 内存。KubeBlocks PostgreSQL 保持提供方的 `500m / 512Mi` 起步档和 `1Gi` 声明。

## 为什么在 Sealos 上部署 Epure？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管 Epure 工作区提供计算、数据库生命周期、持久存储、公网 HTTPS 和运维能力：

- **一键部署**：通过一个模板创建 Epure、PostgreSQL、数据库初始化、持久卷声明、网络、TLS 和应用入口。
- **托管 Kubernetes 基础**：由 KubeBlocks 和 Sealos 管理数据库资源、Service、Secret、存储声明和扩缩容原语。
- **默认公网 HTTPS**：使用自动生成的主机名和证书支持安全会话与 Sentry 事件接入。
- **持久化存储**：把事务数据和发布制品保存在可跨 Pod 替换保留的 Kubernetes 声明上。
- **按量使用资源**：从经过验证的 Epure 配置起步，在事件量和保留时间增长时提高 CPU、内存或存储。
- **Canvas 与 AI 对话**：在同一 Sealos 工作区中查看 Pod、日志、事件、数据库状态、声明和就绪状态。

## 部署指南

1. 打开 [Epure 模板](https://sealos.io/products/app-store/epure) 并点击 **Deploy Now**。
2. 保留自动生成的应用名和公网主机，然后提交部署。模板会创建 Epure、PostgreSQL、初始化 Job、TLS 路由和应用入口。
3. 典型部署在 2-3 分钟内完成。首次 KubeBlocks PostgreSQL 发布在镜像层和数据卷初始化期间可能需要约四分钟；可在 Canvas 中查看 Cluster、Job、StatefulSet、Pod、Service 和持久卷声明。
4. 等待 PostgreSQL Cluster 显示 `Running`、`pg-init` Job 显示 `Completed`、Epure Pod 显示 `1/1 Running` 且重启次数为零，并确认两个 `1Gi` 声明均为 `Bound`。
5. 打开应用卡片或自动生成的 HTTPS 地址，选择账户注册操作。
6. 使用电子邮箱和至少 12 个字符的密码完成注册。注册成功后，新账户会创建并拥有一个工作区。
7. 完成项目设置，或在 **Projects** 中创建项目，选择客户端技术栈并复制项目 DSN。
8. 通过官方 Sentry SDK 发送一条测试错误，并把追踪、回放和性能分析采样率设为 `0`；也可使用项目中的发送测试事件操作。确认接入请求被接收，并且问题出现在 **Issues** 中。
9. 打开 `/health/ready`，确认 `"status":"ok"`、`"database":"ok"`、队列深度为零并且没有死信。检查 Pod 日志中没有持续报错。
10. 所需工作区创建完成后，在 Epure 容器环境中设置 `EPURE_REGISTRATION=false`，重启 StatefulSet，并确认 `/api/v1/auth/config` 返回 `registration_enabled:false`，同时邮箱登录继续可用。
11. 删除部署前检查两个持久卷声明、备份和恢复要求。移除应用后，存储声明可能仍会保留以便检查。

## 登录与首次设置

公网入口为 `https://<app-host>.<Sealos domain>/`，未登录时会进入 `/login`。模板没有预设管理员邮箱、默认用户名或固定密码。账户凭据来自注册、工作区邀请，或由运维者配置的可选 OAuth 提供方。

1. 打开 `/login` 并选择账户注册操作。
2. 输入电子邮箱和至少 12 个字符的密码。
3. Epure 会登录新账户，并创建由该账户担任 `owner` 的第一个工作区。
4. 完成引导流程，或打开 **Projects** 创建项目，并从设置向导或 **Settings → SDK connection** 复制 DSN。
5. 在应用中配置该 DSN，触发一条测试错误，打开 **Issues**，确认问题分组和事件计数。
6. 退出后使用注册邮箱和密码重新登录，确认凭据有效。

`EPURE_REGISTRATION` 未设置时，公开注册保持开启。配置好目标账户和邀请后，将其设为 `false`；此时 Epure 会拒绝新的公开工作区注册，密码登录和邀请注册继续可用。工作区所有者可在 **Team** 中管理成员与角色。

已登录用户可在账户安全设置中输入当前密码并修改密码。本版本的 Epure 自托管部署不发送密码重置邮件。请提前邀请第二位工作区所有者，避免唯一所有者失去访问权限，并为账户恢复保留经过验证的 PostgreSQL 备份。唯一所有者丢失凭据时，恢复备份是目前支持的处理路径。

## 使用 Epure

### 使用 Sentry SDK 发送错误

创建项目并复制 DSN，其中包含公钥和数字项目 ID。使用该 DSN 配置官方 Sentry SDK，并把 `tracesSampleRate`、回放采样率和 `profilesSampleRate` 设为 `0`。Epure 保存错误、问题分组、堆栈、Source Map、发布、回归、告警、Webhook 和 Cron Monitor 数据。它聚焦错误监控，追踪、回放、性能分析、通用日志和基础设施指标不在其存储负载范围内。

本次验证使用带匹配 DSN 的官方浏览器 Envelope 测试夹具。接入请求返回 HTTP 202，仪表盘随后在 Issues 页面显示 `TypeError: Cannot read property 'x' of undefined`，事件计数为 `1`。五步项目引导流程也按预期显示了自动生成的 DSN。

### 分组、分级与告警

**Issues** 对重复错误进行分组，并展示事件计数、最后出现时间、优先级、堆栈和发布上下文。**Releases** 与 Source Map 制品把错误关联到应用构建。**Alerts** 和 **Output Channels** 为新问题、回归与突增配置通知规则和目的地。**Cron Monitors** 跟踪定时任务上报。

Epure 镜像使用独立的 `epure_app` 和 `epure_ingest` 角色实现 PostgreSQL 行级安全。工作区成员、角色检查、项目 DSN 和持久化接入回执都保存在 PostgreSQL 中，因此只要原持久卷声明保持挂载，Pod 替换后账户、项目、DSN、问题和设置都会保留。

### 健康与运行检查

`GET /health/ready` 返回 HTTP 200 及 JSON，其中包含应用和数据库状态、丢失事件计数、队列深度、持久队列字节数、死信数量和接入延迟。本次线上验证返回：

```json
{"status":"ok","database":"ok","lost_event_count":0,"queue_depth":0,"durable_queue_bytes":0,"dead_letter_count":0,"ingest_lag_ms":0}
```

任一受限数据库连接池失败、存在死信任务，或最早接收的任务等待超过五分钟时，就绪端点返回 HTTP 503。该机制通过从流量中移除异常实例来保护事件持久性。`GET /health` 是轻量存活端点，返回 `{"status":"ok"}`。

Epure 容器统一处理 Web、事件接入和后台执行。启动时会执行数据库结构迁移、写入角色密码、初始化会话存储，并启动持久化 Worker 和定时任务。升级、数据库维护或异常重启后，请检查当前及前一个容器日志。

## 数据持久化与备份

两个 `1Gi` ReadWriteOnce 声明保存持久状态。KubeBlocks PostgreSQL 声明保存用户、工作区、成员、会话、项目、DSN、问题、事件正文、回执、告警、Webhook、Monitor、发布和配置。挂载到 `/data` 的 Epure `vn-data` 声明在 `/data/artifacts` 下保存上传制品，包括发布文件和 Source Map。

请同时备份 PostgreSQL 和 `/data/artifacts`，使问题记录、Source Map 和发布保持一致。使用 `pg_dump` 或卷快照等一致性 PostgreSQL 备份方法，并在备份中记录 Epure 镜像版本、数据库角色配置和 KubeBlocks 连接 Secret。Source Map 上传会引用 `/data/artifacts` 中的发布制品；只恢复一侧会导致发布调试信息不完整。

使用相同应用名替换 Pod 时会复用两个声明，保留账户、项目、DSN、问题和上传制品。新的应用名会创建新声明和空工作区。永久删除部署前，请在 Canvas 中检查并处理未使用的 StatefulSet 与 KubeBlocks 声明。

## 扩缩容

模板通过 `spec.replicas` 和 Launchpad 最小、最大副本注解把 Epure 固定为一个副本。`0.2.2` 版本支持 `EPURE_MODE=all`，ReadWriteOnce `/data` 声明保存该应用进程使用的发布制品。提高水平可用性需要多副本架构、共享制品访问和 Worker 协调；本模板可作为该设计的单副本基线。

可通过 StatefulSet 资源卡片进行纵向扩缩容。经过验证的低负载配置使用 `50m` CPU、`12Mi` 内存请求，以及 `500m` CPU、`128Mi` 内存上限。每次只调整一个资源档位，创建新的发布，并重新验证账户登录、项目访问、真实 Envelope 接入、Issues 展示、`/health/ready`、OOM 检查、CFS 限流检查和 60 秒稳定性采样。事件突发、Source Map 处理或更长保留时间增长时先提高内存；持续接入或仪表盘并发增加时提高 CPU。PostgreSQL 使用独立的 KubeBlocks 资源配置，可单独扩缩容。

两个声明初始均为 `1Gi`。在事件正文、索引、回执、Source Map 或发布文件占满剩余容量前，通过 Canvas 监控 PostgreSQL 和 `/data/artifacts` 用量，再使用对应 StorageClass 扩容。迁移到更大声明时，请完整保留每个卷的内容。

## 故障排查

### 登录成功后浏览器返回登录页

模板设置 `EPURE_SESSION_SECURE=1`，因此 Epure 使用仅限 HTTPS 的会话 Cookie。请打开自动生成的 HTTPS 主机名，确认 Ingress 提供有效证书，并核对 `EPURE_PUBLIC_URL` 与 `EPURE_CORS_ORIGINS` 是否等于浏览器来源，包含 `https://` 且不带尾部斜杠。仅通过 HTTP 探测时可以访问 `/health`，但仪表盘会话会失败。修改主机名后，应同步更新两个环境变量并重启 Pod。

### 首次部署时 Epure Pod 一直未就绪

KubeBlocks 需要先完成 PostgreSQL 置备，`pg-init` Job 要创建 `epure` 角色和数据库，Epure 还要完成数据库迁移才能就绪。本次 Sealos 验证中，首次发布约需四分钟。可检查状态和日志：

```bash
kubectl get cluster,job,statefulset,pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <epure-pod> -c wait-for-epure-database --tail=200
kubectl logs -n <namespace> <epure-pod> -c <app-name> --tail=300
```

启动后如果 `/health/ready` 返回 HTTP 503，请检查响应字段。数据库连接失败、存在死信任务或接入延迟超过五分钟都会让 Pod 退出就绪状态。请修复数据库或死信原因并检查持久化接入记录，再决定是否绕过探针。

### 公开注册已关闭或创建了错误的工作区

`EPURE_REGISTRATION=false` 会用 HTTP 403 阻止新的公开工作区注册，同时继续支持邮箱登录和邀请令牌。将该值设为 `true` 或移除，重启 StatefulSet，并通过 `GET /api/v1/auth/config` 确认 `registration_enabled`。目标所有者完成注册后，再恢复为 `false` 并验证同一端点。每次自助注册都会创建独立工作区，并把该用户设为所有者。

### 事件被拒绝或没有出现在 Issues 中

请使用目标项目中的准确 DSN。事件接入路径为 `/api/<project-id>/envelope/?sentry_key=<public-key>`，本次验证中的官方 Envelope 请求返回 HTTP 202。确认 SDK 使用当前 DSN、发送错误 Envelope，并关闭尚未支持的追踪、回放和性能分析采样。检查 `/health/ready` 中的队列深度、死信和接入延迟，再查看应用日志。缺失静态路径返回 HTTP 404，未认证项目 API 请求返回 HTTP 401。

### 容器重启或资源使用持续增长

提高一个资源档位前，先检查终止原因、内存事件、CFS 限流和实时用量：

```bash
kubectl describe pod -n <namespace> <epure-pod>
kubectl exec -n <namespace> <epure-pod> -c <app-name> -- cat /sys/fs/cgroup/memory.events
kubectl exec -n <namespace> <epure-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
```

经过验证的应用上限为 `500m` CPU 与 `128Mi` 内存，在完整核心流程和稳定性采样期间保持零 OOM Kill、零重启。流量、Source Map 大小或保留时间增长时提高内存；持续接入并发增加时提高 CPU。确认 PostgreSQL 保持独立的健康 `500m / 512Mi` 配置，并具备可用的声明容量。

### 重建后账户、项目或问题历史消失

应用标识决定生成的 Service、持久卷声明、KubeBlocks Cluster、Job、Secret 和 Ingress 名称。使用新名称创建部署会得到一套空环境。确认当前 StatefulSet 和 PostgreSQL Cluster 仍引用原声明：

```bash
kubectl get statefulset,cluster,pod,pvc -n <namespace> | grep <app-name>
```

请把 PostgreSQL 和 `/data/artifacts` 一起恢复到原应用标识对应的声明中。保持 KubeBlocks 连接 Secret 与恢复后的数据库角色一致；Epure 会在部署就绪前根据三个数据库 URL 应用角色密码并执行迁移。

### 获取帮助

- [Epure 文档](https://epure.sh/docs)
- [Epure 安装指南](https://epure.sh/docs/self-hosting/installation)
- [Epure 持久化接入约定](https://github.com/epure-sh/epure/blob/v0.2.2/docs/durable-ingestion.md)
- [Epure GitHub 问题跟踪](https://github.com/epure-sh/epure/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Epure 使用 [GNU Affero General Public License v3.0](https://github.com/epure-sh/epure/blob/v0.2.2/LICENSE) 授权。`@epure-sh/cli` 和 `@epure-sh/mcp` 客户端包使用 Apache-2.0。本 Sealos 模板遵循 templates 仓库许可证。
