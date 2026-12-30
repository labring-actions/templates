# 在 Sealos 上部署和托管 AgentDesk

AgentDesk 是一个自托管 AI 客服平台，把在线会话、知识库检索、工单流程、人工转接和兼容 OpenAI 的 AI 运行时整合在一起。本 Sealos 模板将摘要固定的官方 AgentDesk v1.6.3 镜像、Qdrant v1.17.1 向量数据库 sidecar、共享持久化卷、公网 HTTPS 入口以及可选的 KubeBlocks MySQL 8.0 数据库部署到集群中。

![AgentDesk 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/agent-desk/website-screenshot.webp)

## 关于 AgentDesk 托管

AgentDesk 为希望以 AI 优先接待并保留人工接管能力的团队提供私有客服操作栈。Go 后端与 Next.js 前端提供管理后台、客户会话、人工客服工作台、支持文档与 FAQ 的知识库、快捷回复、工单跟踪、分类标签、客户、公司、人工客服、客服组、排班、接入渠道、权限、AI 模型、Workflow、Skill、MCP 工具和审计视图。由于生成的配置设置 `language: zh-CN`，界面默认显示中文标签。

本 Sealos 模板运行一个 StatefulSet，其中包含 AgentDesk 应用容器和 Qdrant 向量数据库 sidecar。单个 1Gi ReadWriteOnce 卷同时挂载到两个容器的 `/app/data` 与 `/qdrant/storage`，让 SQLite 数据、上传文件、生成配置、Qdrant 集合与快照共用同一持久化声明。默认数据库模式使用 SQLite。将布尔输入 `enable_mysql` 设为 `true` 后，模板会添加单副本 KubeBlocks MySQL 8.0.30 Cluster、`wait-for-mysql` init 容器，并通过 KubeBlocks 凭据 Secret 连接数据库。

全新部署无需外部 AI 凭据即可使用核心后台、认证、知识库管理、快捷回复和 MCP 工具发现。兼容 OpenAI 的 LLM、嵌入和重排提供方属于外部服务，需要在 **AI模型** 中配置后，才能使用生成的 AI 回复或向量检索。Pod 需要出站 HTTPS 访问你启用的模型提供方或外部渠道服务。

## 常见使用场景

- **网站与 SaaS 客户支持**：把 AI 优先响应、人工接管、会话历史与工单跟进集中在一个自托管入口之后。
- **知识库客服中心**：组织文档与 FAQ、维护检索设置，并通过内置 MCP 系统端点提供支持知识。
- **小型团队共享收件箱**：在一个工作区中管理客户、公司、人工客服、客服组、排班、标签和会话分配。
- **企业内部服务台**：使用工单状态、进度记录、角色权限和审计页面跟踪内部请求。
- **私有 AI 运维测试**：配置兼容 OpenAI 的提供方、Workflow、Skill 和工具，同时把应用数据保留在 Sealos 持久存储上。

## AgentDesk 托管依赖

模板包含完整应用运行时：一个含 AgentDesk 主容器与 Qdrant sidecar 的 StatefulSet、一个保存启动脚本的 ConfigMap、一个 ClusterIP Service、一个根路径 TLS Ingress、一个 Sealos App 入口，以及两个容器共享的 1Gi ReadWriteOnce 卷。启用 `enable_mysql` 时，模板还会创建一个使用 1Gi 数据声明的 `ac-mysql-8.0.30-1` MySQL Cluster 和条件生成的 `wait-for-mysql` init 容器。模板不包含 Redis、消息代理或对象存储桶。

需要生成 AI 回复、嵌入、重排或运行 Workflow 时，请单独提供模型提供方凭据。上游文档涵盖兼容 OpenAI 的端点、模型限制和嵌入配置。WhatsApp、Telegram 或企业消息等可选外部渠道需要各自凭据和可访问的 API。AgentDesk Pod 需要出站 HTTPS 连接这些提供方。

### 部署依赖

- [AgentDesk 官方网站](https://agent-desk.huabei.pro/) - 英文产品概览、架构摘要与文档导航
- [AgentDesk 文档](https://agent-desk.huabei.pro/docs/) - 配置、部署、集成与运维指南
- [Docker Compose 快速开始](https://agent-desk.huabei.pro/docs/getting-started/docker-compose.html) - 包含 AgentDesk、MySQL 和 Qdrant 的官方 Compose 拓扑
- [模型提供方配置](https://agent-desk.huabei.pro/docs/config/model-provider.html) - 兼容 OpenAI 的 LLM、嵌入与重排设置
- [Web 挂件集成](https://agent-desk.huabei.pro/docs/integration/web-widget.html) - 客户会话嵌入与 SDK 用法
- [AgentDesk GitHub 仓库](https://github.com/huabeitech/agent-desk) - 源码、发布版本、Issue 与项目文档
- [AgentDesk v1.6.3 README](https://github.com/huabeitech/agent-desk/blob/v1.6.3/README.md) - 默认管理员凭据、功能、使用场景与快速开始
- [官方 Docker Compose 文件](https://github.com/huabeitech/agent-desk/blob/v1.6.3/docker-compose.yml) - 官方服务拓扑、端口与卷
- [示例配置文件](https://github.com/huabeitech/agent-desk/blob/v1.6.3/config/config.example.yaml) - 数据库、认证、存储、Qdrant 与 MCP 配置参考
- [Docker Hub 镜像](https://hub.docker.com/r/mlogclub/agent-desk) - 已发布的 `mlogclub/agent-desk` 镜像与标签
- [AgentDesk GitHub Issues](https://github.com/huabeitech/agent-desk/issues) - 上游缺陷报告与支持
- [Sealos 文档](https://sealos.io/docs) - Kubernetes、持久存储、网络、Canvas 与资源管理指南

## 实现细节

**架构组件：**

- **AgentDesk StatefulSet（`${{ defaults.app_name }}`）**：单副本，设置 `revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`，Launchpad 最小与最大副本注解固定为 `1`。Pod 关闭 ServiceAccount 令牌挂载，使用非 root UID/GID `1000:1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`，启用 `RuntimeDefault` seccomp，移除全部 Linux capabilities，并挂载共享持久化卷和启动 ConfigMap。
- **AgentDesk 主容器（`${{ defaults.app_name }}`）**：使用摘要固定的官方 v1.6.3 镜像运行在端口 `8083`。短命令执行 `/opt/agent-desk/entrypoint.sh`，该脚本准备运行时配置，然后 `exec` 启动 `/app/agent-desk -config /app/data/config.yaml`。它提供管理后台、客户与客服 API、`/api/health`、MCP 端点和本地持久化存储。
- **Qdrant sidecar（`${{ defaults.app_name }}-qdrant`）**：运行摘要固定的官方 Qdrant v1.17.1 镜像，与 AgentDesk v1.6.3 使用的 Go 客户端 `v1.17.1` 兼容版本保持一致。它监听 `127.0.0.1:6333` 的 HTTP 与 `127.0.0.1:6334` 的 gRPC，关闭遥测，将集合存储在 `/qdrant/storage/qdrant`、快照存储在 `/qdrant/storage/qdrant-snapshots`，并提供 `/readyz` 与 `/healthz` 探针。
- **`wait-for-mysql` init 容器**：仅在 `enable_mysql` 为 `true` 时创建。它使用摘要固定的 `mysql:8.4.2` 客户端镜像，最多等待 KubeBlocks MySQL 端点 300 秒，然后以幂等方式执行 `CREATE DATABASE IF NOT EXISTS agent_desk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`，再启动应用。
- **配置 ConfigMap（`${{ defaults.app_name }}`）**：保存 `vn-optvn-agentvn-deskvn-entrypointvn-sh` shell 脚本，并通过 `${{ defaults.app_name }}-cm` 卷以只读方式挂载到 `/opt/agent-desk/entrypoint.sh`。脚本创建 `/app/data/storage`、最多等待本机 Qdrant `/readyz` 240 秒，按选定数据库模式和模板默认值渲染 `/app/data/config.yaml`，然后启动 AgentDesk。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service，将端口 `80/tcp` 转发到主容器的 `http` 端口（`8083/tcp`），同时暴露内部使用的 `qdrant-http`（`6333/tcp`）和 `qdrant-grpc`（`6334/tcp`）。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app_host>.<Sealos 域名>` 并启用 TLS，将 HTTP 重定向到 HTTPS，把 `/` 路由到应用 Service，允许最大 `32m` 的请求体，设置 64k 客户端与代理缓冲区以及扩大的请求头缓冲区，使用 HTTP 后端代理，配置 300 秒读写超时，并缓存常见脚本、样式与图片资源 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：一个 `app.sealos.io/v1` 链接，用于从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **持久化应用卷（`vn-appvn-data`）**：一个使用 `openebs-backup` 的 1Gi ReadWriteOnce PVC，在 AgentDesk 容器中挂载到 `/app/data`，在 Qdrant 容器中挂载到 `/qdrant/storage`。它持久化 `/app/data/app.db` 的 SQLite 数据、`/app/data/config.yaml` 的生成配置、`/app/data/storage` 下的上传文件、`/qdrant/storage/qdrant` 下的 Qdrant 集合，以及 `/qdrant/storage/qdrant-snapshots` 下的快照。
- **可选 KubeBlocks MySQL Cluster（`${{ defaults.app_name }}-mysql`）**：仅在 `enable_mysql` 为 `true` 时创建，包含一个使用 `apecloud-mysql` 与版本 `ac-mysql-8.0.30-1` 的 `mysql` 组件，启用 `monitor: true`、`switchPolicy: Noop`、单副本，并在 `openebs-backup` 上使用 1Gi ReadWriteOnce 数据声明。KubeBlocks 会自动管理最小权限的数据库 Pod RBAC（绑定 `kubeblocks-cluster-pod-role` 的 `kb-<cluster>`）并在删除集群时自动清理，同时创建数据库 Service 与 init 容器和应用使用的 `${{ defaults.app_name }}-mysql-conn-credential` Secret。

**配置：**

- **镜像**：AgentDesk 使用 `docker.io/mlogclub/agent-desk:v1.6.3@sha256:40c753cfc3461482374bc0c81b03552b6d6c6e14754cc5b7d047f64c58722286`，Qdrant 使用 `docker.io/qdrant/qdrant:v1.17.1@sha256:94728574965d17c6485dd361aa3c0818b325b9016dac5ea6afec7b4b2700865f`，可选 MySQL 客户端 init 容器使用 `docker.io/library/mysql:8.4.2@sha256:ac80b6e09e5b12b4f9d5cd4f6425e43464247aa4ba4f6169da5daf59e5877f7d`。
- **生成的默认值**：`app_name` 与 `app_host` 遵循 `agent-desk-<random>` 模式；`customer_session_secret` 使用 `${{ random(64) }}`，并写入客户会话配置。
- **模板输入**：`enable_mysql` 是默认值为 `false` 的布尔输入。关闭时，entrypoint 使用 `file:/app/data/app.db?_busy_timeout=5000` 生成 SQLite 配置；开启时，使用 KubeBlocks Secret 中的 host、port、username 和 password 生成连接 `agent_desk` 数据库的 MySQL DSN。
- **数据库连接**：MySQL 分支通过 `secretKeyRef` 将 `DB_HOST`、`DB_PORT`、`DB_USER` 和 `DB_PASSWORD` 映射自 `${{ defaults.app_name }}-mysql-conn-credential`，并设置 `AGENT_DESK_DB_TYPE=mysql`；SQLite 分支设置 `AGENT_DESK_DB_TYPE=sqlite`。entrypoint 在每次启动时重写 `/app/data/config.yaml`，已持久化的数据库记录和上传文件继续保留在卷中。
- **公开与内部 URL**：公网入口为 `https://<app_host>.<Sealos 域名>`，由 `app_host` 与 Sealos 域名生成并写入 App 入口。应用监听 `8083/tcp`，Service 在内部暴露端口 `80`，Qdrant 只通过 `127.0.0.1` 连接，根路径 Ingress 终止 TLS 并转发 HTTP 流量。
- **认证**：`config.yaml` 生成 `auth.passwordLoginEnabled: true`、`tokenTTLHours: 12`、`maxFailedAttempts: 5` 与 `credentialLockMinute: 15`。首次迁移创建管理员账号 `admin` 与密码 `ChangeMe123!`，并在密码修改前输出启动警告。模板未配置 SMTP 提供方，AgentDesk 也没有首个用户注册流程。
- **运行时设置**：`TZ=Asia/Shanghai`、`language: zh-CN`、60 秒窗口的限流、`maxUploadSizeMB: 20`、本地存储根目录 `/app/data/storage`、启用 MCP 并将 `system` 指向 `http://127.0.0.1:8083/api/mcp`，OIDC 与企微集成默认关闭。
- **Qdrant 配置**：`QDRANT__STORAGE__STORAGE_PATH=/qdrant/storage/qdrant`、`QDRANT__STORAGE__SNAPSHOTS_PATH=/qdrant/storage/qdrant-snapshots`、`QDRANT_INIT_FILE_PATH=/qdrant/storage/.qdrant-initialized` 与 `QDRANT__TELEMETRY_DISABLED=true`。Qdrant v1.17.1 与应用 Go 客户端版本一致，消除了较新服务端版本产生的兼容性警告。
- **健康探针**：AgentDesk 的 startup、readiness 与 liveness 探针调用端口 `8083` 上的 `GET /api/health`，周期分别为 5 秒、10 秒和 30 秒，失败阈值为 60、6、3。Qdrant 的 startup 与 readiness 探针调用端口 `6333` 上的 `GET /readyz`，liveness 调用 `GET /healthz`。
- **安全上下文**：Pod 使用非 root UID/GID `1000:1000` 与 `fsGroup: 1000` 运行，启用 `fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`automountServiceAccountToken: false`，禁用权限提升，并移除全部 Linux capabilities。主容器、Qdrant sidecar 和可选 MySQL init 容器均使用受限安全上下文。
- **API 与健康基线**：线上验证确认 `GET /api/health` 返回 HTTP `200` 且 `data.status=ok`，不存在的 API 路径返回 HTTP `404` JSON，根路径 SPA fallback 为浏览器路由返回后台 HTML shell。匿名调用受保护后台 API 时，返回包含 `success:false` 与本地化未登录消息的 JSON 信封。
- **持久化与重启行为**：线上验证创建快捷回复和知识库后替换 Pod，确认相同记录仍然可见。修改管理员密码后，旧默认密码返回 `errorCode: 3003`，退出并使用新密码重新登录成功；新凭据在 Pod 替换后同样保留。
- **MySQL 分支行为**：启用 `enable_mysql=true` 时，KubeBlocks MySQL 进入 `Running`，凭据 Secret 提供 `host`、`port`、`username` 与 `password`，`wait-for-mysql` 创建 `agent_desk`，AgentDesk 以 `DB: mysql` 启动。数据库中包含 `t_user`、`t_quick_reply`、`t_knowledge_base` 等应用表，登录、快捷回复创建、知识库创建与 Pod 替换后的持久化均通过 MySQL 8.0.30 验证。
- **内置扩展能力**：MCP 页面加载位于 `http://127.0.0.1:8083/api/mcp` 的内部 `system` 服务，点击 **列出工具** 后可发现 `server_time` 与 `service_info`。Skill、Workflow 和外部工具可在后台管理，实时 AI 回复需要配置模型提供方。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| AgentDesk 主容器 | 100m | 1 | 12Mi | 128Mi | `/app/data` 使用 1Gi |
| Qdrant sidecar 容器 | 50m | 500m | 12Mi | 128Mi | 共享 `/qdrant/storage` 的 1Gi 卷 |
| `wait-for-mysql` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks MySQL 8.0.30 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi 数据声明 |

2026-12-16 的 Sealos 线上验证覆盖了 SQLite 与 KubeBlocks MySQL 两个分支。较低档位 `500m` AgentDesk 与 `200m` Qdrant CPU 限制在冷启动阶段超过 10% CFS 节流线，AgentDesk 记录 `5/15`（`33.3%`）个节流周期，Qdrant 记录 `5/9`（`55.6%`）个节流周期。最终 `1` 核与 `500m` CPU 限制配合 `128Mi` 内存限制通过全新部署和浏览器验证。冷启动、已认证操作以及 60 秒稳定窗口累计节流分别为 AgentDesk `1/242`（`0.41%`）、Qdrant `1/96`（`1.04%`），内存分别接近 `20.8Mi` 与 `15.0Mi`，代表性 API 操作突发的 CPU 消耗约占 AgentDesk 限制的 `7.2%`，重启与 OOM 均为 `0`。KubeBlocks Cluster 进入 `Running` 后，`wait-for-mysql` init 容器在一秒内完成，替换 Pod 随后进入 `2/2 Running`。

## 为什么在 Sealos 上部署 AgentDesk？

- **一键部署完整客服栈**：通过一个模板创建 StatefulSet、Qdrant sidecar、启动 ConfigMap、Service、TLS Ingress、App 入口、共享持久化卷和可选 KubeBlocks MySQL Cluster。
- **托管公网 HTTPS**：获得用于管理后台、客服 API 和客户入口的 Sealos 主机名和证书。
- **持久化自托管状态**：在 Kubernetes 持久存储上保留 SQLite 数据、上传文件、生成配置、Qdrant 集合、快照以及可选 MySQL 记录。
- **Kubernetes 原生运维**：在 Sealos Canvas 中检查 StatefulSet、Pod、PVC、Service、Ingress、ConfigMap 和可选 KubeBlocks Cluster。
- **按需使用资源**：从经过验证的应用请求 `100m / 12Mi` 与限制 `1 / 128Mi` 开始，并通过资源卡调整 CPU、内存和存储。
- **Canvas 与 AI 对话**：在 Sealos 工作区中查看负载健康、日志、资源消耗与存储用量，并使用 AI 对话获取运维指导。
- **安全导向默认配置**：以非 root 运行，移除 capabilities，启用 seccomp，关闭 ServiceAccount 令牌挂载，启用密码认证，终止 TLS，并使用摘要固定的应用镜像。
- **内置扩展能力**：在一个界面中管理知识库、快捷回复、工单、人工客服、渠道、Skill、Workflow 和 MCP 工具，并集成外部模型提供方。

## 部署指南

1. 打开 [AgentDesk 模板](https://sealos.io/products/app-store/agent-desk)并点击 **Deploy Now**（立即部署）。
2. 保留自动生成的 `app_name` 与 `app_host`，或填写有效替代值。保持 `enable_mysql` 关闭以使用持久化卷上的 SQLite，或开启它以创建独立的 KubeBlocks MySQL 8.0 数据库。提交部署。
3. 典型部署在 2-3 分钟内完成。首次镜像拉取可能更久；部署后打开 Canvas 监控 StatefulSet、Pod、PVC、Service、Ingress 和容器日志。
4. 等待 Pod 显示 `2/2 Running`、`vn-appvn-data` PVC 显示 `Bound`，并确认重启次数保持为 0。启用 MySQL 时，同时确认 KubeBlocks Cluster 为 `Running` 且 `wait-for-mysql` 为 `Completed`。
5. 打开 `https://<app-host>.<Sealos 域名>/dashboard/login`，使用预置管理员用户名 `admin` 与密码 `ChangeMe123!` 登录。
6. 立即在右上角管理员菜单中选择 **修改密码**（英文界面为 **Change Password**），然后退出并使用新密码重新登录。
7. 打开 **总览**、**快捷回复** 和 **知识库**（英文界面为 **Overview**、**Quick Replies**、**Knowledge Base**），创建测试快捷回复和知识库，确认写入与列表渲染正常。
8. 打开 **MCP tools**，确认 `system` 服务地址为 `http://127.0.0.1:8083/api/mcp`，点击 **列出工具**（英文界面为 **List tools**），确认出现 `server_time` 与 `service_info`。
9. 如需启用 AI 回复、RAG 嵌入或重排，打开 **AI模型**（英文界面为 **AI Models**），添加兼容 OpenAI 的提供方，填写 base URL、API Key 和模型名称，并保存为启用状态。连接外部消息服务时，在 **接入渠道**（英文界面为 **Channels**）中配置渠道。
10. 启用 `enable_mysql` 时，确认 AgentDesk 日志显示 `DB: mysql`，并确认 `agent_desk` 数据库包含应用表。依赖部署用于生产客服前，请在 Canvas 中检查容器日志、资源卡和 PVC 用量。

## 登录与首次访问

管理员公网入口为 `https://<app-host>.<Sealos 域名>/dashboard/login`。首次启动时，AgentDesk 执行迁移、创建内置管理员账户并输出 `initialized bootstrap admin user` 日志。预置凭据来自所选的 v1.6.3 发布版本：

- 用户名：`admin`
- 默认密码：`ChangeMe123!`

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>/dashboard/login`。
2. 输入 `admin` 与 `ChangeMe123!`，点击 **登录**（英文界面为 **Login**），浏览器进入 `/dashboard/` 管理后台。
3. 打开右上角管理员菜单，选择 **修改密码**（英文界面为 **Change Password**），设置强密码。
4. 退出并使用新密码重新登录。线上验证确认修改后旧默认密码返回 `errorCode: 3003`，新密码登录成功，且在 Pod 替换后继续生效。
5. 确认 **总览**、**快捷回复**、**知识库** 与 **MCP tools** 正常加载。创建快捷回复和知识库可以同时验证数据库与持久化卷写入路径。
6. 使用 AI 回复、嵌入、重排或检索工作流前，在 **AI模型** 中配置模型提供方。
7. 使用管理员菜单检查用户、角色、权限和审计页面。登录页提供 **忘记密码？** 链接，而本模板未配置 SMTP 提供方，AgentDesk 也没有内置自助重置流程。修改凭据后请备份持久化卷；恢复时需要还原已保存的数据，或通过数据库访问重建管理员状态。

AgentDesk 按 `maxFailedAttempts: 5` 与 `credentialLockMinute: 15` 策略记录失败登录。账号锁定后请等待锁定窗口结束，或使用已认证会话继续操作后再重试。

## 使用 AgentDesk

- **总览与会话**：查看今日新增会话、当前处理中、待分配会话、在线客服、AI 接待占比与会话指标。打开 **会话**（英文界面为 **Conversations**）检查访客会话、消息、分配、转接和关闭流程。
- **知识库**：创建文档或 FAQ 知识库，配置 top-K、分数阈值、重排数量、分块策略与回答模式，并管理目录、文档、FAQ、检索日志和索引重建。
- **快捷回复与工单**：维护分组快捷回复用于客服响应，并使用 **工单**（英文界面为 **Tickets**）跟踪与会话关联的后续任务、状态、标签和进度记录。
- **人工客服、客户与组织**：在客服配置与客户管理页面管理人工客服档案、客服组、排班、客户、公司、标签和分配。
- **AI 配置与扩展能力**：在 **AI模型** 中注册兼容 OpenAI 的 LLM、嵌入和重排模型，在 AI 区域管理 Agent、Workflow、Skill、MCP 服务、流程运行与 Agent 审计记录。
- **MCP 诊断**：模板启用位于 `http://127.0.0.1:8083/api/mcp` 的 `system` MCP 服务。线上验证在 MCP 页面列出了 `server_time` 与 `service_info`。
- **渠道与外部集成**：使用自有提供方凭据配置受支持的消息渠道。线上验证打开了渠道与客服聊天页面并确认界面渲染；实际外部消息投递取决于已配置的渠道凭据和网络可达性。
- **API 与健康诊断**：`GET /api/health` 返回 HTTP `200` 且 `data.status=ok`，不存在的 API 路径返回 HTTP `404` JSON。受保护后台 API 需要 `/api/auth/login` 返回的有效 Bearer 令牌；匿名调用返回 HTTP `200`、`success:false` 与本地化未登录消息。
- **备份与数据库检查**：在停止工作负载后备份 `/app/data`，或使用 SQLite 备份工具处理 `/app/data/app.db`。启用 MySQL 时，使用原生 MySQL dump 工具备份 KubeBlocks MySQL 数据声明，并确认 `t_user`、`t_quick_reply` 和 `t_knowledge_base` 继续存在。

## 扩缩容

请将 AgentDesk StatefulSet 保持为单个副本。模板把 Launchpad 最小与最大副本注解固定为 `1`，把同一个 ReadWriteOnce 卷挂载到应用容器和 Qdrant 容器，并在同一声明上保存 SQLite 数据与 Qdrant 集合。多个副本会争用该声明并拆分向量与应用状态。启用 MySQL 会把关系型数据迁移到托管集群，而本地 Qdrant sidecar 与 ReadWriteOnce 卷继续决定应用保持单副本拓扑。

通过 StatefulSet 资源卡进行纵向扩容。经过验证的起始配置为 AgentDesk 请求 `100m / 12Mi`、限制 `1 / 128Mi`，Qdrant 请求 `50m / 12Mi`、限制 `500m / 128Mi`。较低档位 `500m` AgentDesk 与 `200m` Qdrant 在冷启动阶段超过 10% CFS 节流线，因此请为 AgentDesk 保留至少 `1` 核 CPU、为 Qdrant 保留 `500m` CPU。启用 MySQL 时单独调整 init 容器，其验证配置为请求 `50m / 12Mi`、限制 `500m / 128Mi`。每次调整资源后执行全新滚动发布，并验证冷启动、登录、快捷回复与知识库操作、日志、OOM 事件以及至少 60 秒的 CFS 节流情况。

随着上传文件、嵌入数据、Qdrant 集合、快照与 SQLite 历史增长，请扩展 1Gi 的 `vn-appvn-data` 声明。使用支持卷扩容的存储类，或停止 StatefulSet、创建更大的替代声明、恢复 `/app/data` 与 `/qdrant/storage` 数据后重新启动工作负载。启用 MySQL 时，为关系型数据增长扩展单独的 1Gi KubeBlocks 数据声明。调整容量或切换数据库模式前请备份持久数据。

## 故障排查

### 管理员登录失败、默认密码被拒绝，或账号被锁定

确认 Pod 已就绪，且首次迁移已创建默认管理员：

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -E 'bootstrap admin|ERROR|WARN'
curl -s -o /dev/null -w '%{http_code}\n' 'https://<app-host>.<Sealos domain>/api/health'
```

仅对全新实例使用 `admin` 与 `ChangeMe123!`。修改密码后，旧默认密码返回 `errorCode: 3003`，说明凭据已替换。连续失败会触发配置的 `5` 次尝试锁定策略，持续 `15` 分钟。若新密码丢失，请恢复之前的持久卷状态、使用原卷快照重新部署，或通过数据库访问重置管理员凭据后重启 Pod。登录页的 **忘记密码？** 链接在本模板中没有可用的邮件提供方。

### Pod 保持 `Pending` 或 `0/2`、Qdrant 未就绪，或启动脚本退出

AgentDesk 在启动主进程前等待 Qdrant `/readyz`。请检查两个容器、PVC 与 Qdrant 日志：

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl get pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
kubectl logs -n <namespace> <app-pod> -c <app-name>-qdrant --tail=200
```

确认 `vn-appvn-data` 声明为 `Bound`，Qdrant sidecar 监听 `6333` 与 `6334`，且 `/qdrant/storage` 对 UID `1000` 可写。如果日志出现 `Qdrant did not become ready`，请先解决 Qdrant 启动错误、存储容量或探针失败。主容器会在 Qdrant 响应后启动，Qdrant v1.17.1 启动时不会出现客户端版本兼容性警告。

### `wait-for-mysql` 失败，或 MySQL 分支无法连接

启用 `enable_mysql=true` 时，请检查 KubeBlocks Cluster、凭据 Secret、MySQL Pod 与 init 容器：

```bash
kubectl get cluster.apps.kubeblocks.io,secret,pod -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c wait-for-mysql --tail=200
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
```

KubeBlocks Cluster 必须以版本 `ac-mysql-8.0.30-1` 进入 `Running`，`<app-name>-mysql-conn-credential` Secret 需要提供 `host`、`port`、`username` 和 `password`。init 容器最多等待 300 秒，然后创建 `agent_desk` 数据库。如果请求了 MySQL 而 AgentDesk 以 `DB: sqlite` 启动，请确认输入求值为 `true`，且 StatefulSet 包含 MySQL init 容器与 `AGENT_DESK_DB_TYPE=mysql`。将现有 SQLite 部署切换为 MySQL 会创建全新的 `agent_desk` 数据库；更改输入前请先完成显式数据迁移。

### AI 回复或知识库检索失败

模板不包含模型凭据。打开 **AI模型**（英文界面为 **AI Models**），添加已启用的兼容 OpenAI 提供方，配置有效 base URL、API Key、LLM 模型和嵌入模型，然后确认 Pod 可经 HTTPS 访问提供方：

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'model|embedding|qdrant|timeout|error'
kubectl exec -n <namespace> <app-pod> -c <app-name> -- wget -qO- 'http://127.0.0.1:6333/readyz'
```

管理后台、快捷回复与知识库记录无需 AI 提供方即可使用。生成回复、嵌入、重排和 Workflow 模型节点需要已配置的模型凭据。如果后台正常但检索失败，请确认 Qdrant 就绪、知识库索引已构建，且嵌入模型与提供方的可用模型一致。

### 出现 CPU 节流、OOMKilled，或冷启动缓慢

经过验证的基线为 AgentDesk `1` 核 CPU 与 `128Mi` 内存，Qdrant `500m` CPU 与 `128Mi` 内存。`500m` AgentDesk 与 `200m` Qdrant 档位在冷启动期间记录超过 10% CFS 节流。检查当前用量与终止原因：

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name>-qdrant -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

增加大文件上传、嵌入任务或更多流量时，请通过 StatefulSet 资源卡提高 CPU 或内存，然后执行全新滚动发布并重新验证登录、代表性写操作、日志与 60 秒稳定性检查。

### 受保护 API 返回 HTTP `200` 且 `success:false`，或界面会话过期

AgentDesk 把认证与 API 错误放在 JSON 信封中，因此受保护后台 API 可能返回 HTTP `200`，而响应体包含 `success:false` 与 `未登录或登录已过期` 等消息。请在 `/dashboard/login` 重新登录，确认浏览器源与公网 HTTPS URL 一致，并在直接 API 调用中检查 `Authorization: Bearer <token>` 请求头有效。不存在的路由返回 HTTP `404`，`/api/health` 返回 HTTP `200` 与 `data.status=ok`。SPA 可加载而 API 调用失败时，请在 Canvas 中检查应用日志：

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E '401|403|3001|3003|error'
```

### 持久化数据、SQLite 备份或升级失败

确认共享卷为 `Bound` 并检查持久化路径：

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /app/data /app/data/storage
kubectl exec -n <namespace> <app-pod> -c <app-name>-qdrant -- ls -la /qdrant/storage/qdrant
```

复制完整持久化卷前请停止 StatefulSet，或使用 SQLite `.backup` 为 `/app/data/app.db` 创建一致副本。备份时请同时包含 `/app/data/config.yaml` 与上传文件。使用 MySQL 时，请通过原生 MySQL 工具导出 `agent_desk` 数据库，并在升级前确认 KubeBlocks 数据声明健康。由于应用挂载 ReadWriteOnce 声明并使用本地 Qdrant 存储，请在启动替代 Pod 前把数据恢复到新卷。

### 获取帮助

- [AgentDesk Docker Compose 快速开始](https://agent-desk.huabei.pro/docs/getting-started/docker-compose.html)
- [AgentDesk 模型提供方配置](https://agent-desk.huabei.pro/docs/config/model-provider.html)
- [AgentDesk Web 挂件集成](https://agent-desk.huabei.pro/docs/integration/web-widget.html)
- [AgentDesk GitHub Issues](https://github.com/huabeitech/agent-desk/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

AgentDesk 采用 [Apache License 2.0](https://github.com/huabeitech/agent-desk/blob/v1.6.3/LICENSE) 发布。复制、修改或再分发应用前，请阅读上游许可证与第三方声明。
