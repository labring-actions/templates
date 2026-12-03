# 在 Sealos 上部署和托管 Activepieces

Activepieces 是开源的 AI 自动化平台，可用于构建智能体工作流、MCP 工具，并连接 400 多个服务的无代码集成。本 Sealos 模板运行官方 Community 版本镜像，配套 KubeBlocks PostgreSQL、KubeBlocks Redis、可选私有 Sealos 对象存储和公网 HTTPS 界面。

![Activepieces AI 自动化平台](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/activepieces/website-screenshot.webp)

## 关于 Activepieces 托管

Activepieces 在一个应用中提供可视化工作流构建器、预构建 Piece 库、流程运行器、MCP 工具和表格工作区。团队可以用它连接 SaaS 产品、在服务之间搬运数据、运行 AI 辅助工作流，并把选定的自动化发布为 MCP 工具。

本模板以单个 StatefulSet 运行 `ghcr.io/activepieces/activepieces:0.94.0-hotfix.1`，API 与 Worker 位于同一容器。KubeBlocks PostgreSQL `16.4.0` 保存账号、项目、流程、运行记录和默认文件数据。KubeBlocks Redis `7.2.7` 通过 Redis 副本和 Sentinel 提供队列与实时协调能力。PostgreSQL 组件启用 `pgvector`，用于向量检索相关功能。

模板通过一个 HTTPS 域名发布 Web 控制台、API、Webhook 和 MCP 路由。`/usr/src/app/cache` 使用 1Gi 数据卷，在 Pod 替换后保留应用缓存。部署时可选择把文件数据和流程日志保存在 PostgreSQL，或创建私有 Sealos 对象存储桶。

## 常见使用场景

- **业务流程自动化**：在可视化流程中连接表单、邮件、CRM、电子表格、数据库和消息工具。
- **AI 智能体工具**：通过可复用 Piece 构建 MCP 工具和智能体工作流，调用受控的业务系统。
- **私有集成中心**：在自己的 Sealos 工作区内保存流程定义、凭据、执行日志和数据。
- **无代码运营**：为运营团队提供浏览器工作流构建器，定时执行同步、数据补全、通知和报表任务。
- **开发者自动化**：在可视化编排中加入代码步骤，完成数据转换、校验和自定义 API 调用。

## Activepieces 托管依赖

模板包含 Activepieces StatefulSet、PostgreSQL 与 Redis Cluster、数据库初始化 Job、Service、HTTPS Ingress、App 入口、1Gi 应用缓存卷和可选私有对象存储。初始化和工作流管理只需要现代浏览器。

应用 Pod 需要访问 `ghcr.io` 拉取镜像，并在流程调用外部服务时访问相应集成平台。默认部署不需要外部数据库或缓存。启用对象存储时，模板会创建私有 `ObjectStorageBucket`，并通过 Sealos S3 兼容端点连接应用。

### 部署依赖

- [Activepieces 官网](https://www.activepieces.com) - 产品介绍和托管平台
- [Activepieces GitHub 仓库](https://github.com/activepieces/activepieces) - 源代码、发行版和问题跟踪
- [自托管概览](https://www.activepieces.com/docs/install/overview) - 官方安装方式
- [环境变量参考](https://www.activepieces.com/docs/install/reference/environment-variables) - 数据库、Redis、存储和 Worker 配置
- [Activepieces 容器镜像](https://github.com/activepieces/activepieces/pkgs/container/activepieces) - 本模板使用的 GHCR 包
- [社区支持](https://discord.gg/activepieces) - Activepieces 社区讨论
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维

## 实现细节

**架构组件：**

- **Activepieces StatefulSet**：单副本运行 API、Worker、Web 控制台、Webhook 和 MCP 路由，容器端口为 `80`；容器使用 `AP_CONTAINER_TYPE=WORKER_AND_APP`、`AP_EXECUTION_MODE=UNSANDBOXED` 和单 Worker 并发。
- **`wait-for-postgres` 初始化容器**：等待生成的 PostgreSQL 凭据 Secret 和 `activepieces` 数据库可用，然后启动 API。
- **`pg-init` Job**：在数据库缺失时创建 `activepieces`，并在 PostgreSQL 提供 `vector` 扩展时安装该扩展。
- **PostgreSQL Cluster**：KubeBlocks PostgreSQL `16.4.0`，单服务副本，使用 1Gi `openebs-backup` 卷、自动生成凭据和 `KB_EMBEDDED_PGVECTOR=on`。
- **Redis Cluster**：KubeBlocks Redis `7.2.7` 复制拓扑，包含一个 Redis 副本和一个 Sentinel 副本，自动生成认证信息，并为每个组件提供 1Gi 持久卷。
- **可选对象存储**：当 `enable_s3_storage=true` 时，模板创建私有 `ObjectStorageBucket`、S3 配置 ConfigMap 和应用使用的连接 Secret。
- **Service 与 Ingress**：ClusterIP Service 暴露 `80` 端口；Ingress 通过 HTTPS 发布同一域名，并配置长代理超时、32Mi 请求体和静态资源缓存。
- **App 入口**：从 Sealos 桌面打开生成的 Activepieces 地址。
- **健康检查**：启动、就绪和存活探针请求 `/api/v1/health`。

**配置：**

- **镜像**：`ghcr.io/activepieces/activepieces:0.94.0-hotfix.1`
- **容器与 Service 端口**：应用端口 `80`；Service 端口 `80`
- **公网路由**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **前端地址**：`AP_FRONTEND_URL` 使用生成的公网域名构建跳转地址和 Webhook 地址
- **PostgreSQL**：数据库名为 `activepieces`；主机、端口、用户名和密码来自 `${{ defaults.app_name }}-pg-conn-credential`
- **Redis**：Standalone 客户端模式连接 `${{ defaults.app_name }}-redis-redis-redis`；密码来自 KubeBlocks 生成的 Secret
- **密钥**：模板生成 32 字符加密密钥和 64 字符 JWT Secret
- **Worker 配置**：执行模式为 `UNSANDBOXED`，Worker 并发为 `1`，流程超时 `600` 秒，Webhook 超时 `30` 秒，触发器默认轮询间隔为 5 秒
- **文件存储**：默认 `AP_FILE_STORAGE_LOCATION=DB`；设置 `enable_s3_storage=true` 后切换到 `AP_FILE_STORAGE_LOCATION=S3`，使用私有 Sealos 桶和经过 API 的文件传输
- **遥测**：关闭 Activepieces 遥测；模板目录使用官方 Activepieces Cloud 接口
- **持久化**：缓存卷为 1Gi，挂载到 `/usr/src/app/cache`；PostgreSQL 和每个 Redis 组件各自使用 1Gi 数据卷
- **运行隔离**：PostgreSQL 初始化以 UID `70` 运行；应用镜像使用上游运行用户，并获得 705 秒优雅终止时间
- **Ingress 限制**：32Mi 请求体、300 秒代理发送和读取超时，以及静态资源 30 天缓存
- **首次启动**：数据库 Job 和初始化容器准备 PostgreSQL，随后 API 与 Worker 初始化 schema 并提供 `/api/v1/health`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Activepieces StatefulSet | 200m | 2 | 204Mi | 2048Mi | 1Gi 缓存 |
| `wait-for-postgres` 初始化 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi |

最终配置通过两种存储模式的线上验证。应用限制为 `1Gi` 时，Node 堆在启动阶段耗尽；`1536Mi` 可以支撑 PostgreSQL 存储模式，对象存储模式则接近上限。`2` CPU 和 `2048Mi` 限制完成冷启动、首用户注册、手动触发流程发布和对象存储回读，Pod 重启次数为零。流程运行耗时为 `117-193 ms`，应用内存随存储模式和预热进度稳定在约 `1.1-1.5Gi`。

## 为什么在 Sealos 上部署 Activepieces？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，把部署、网络、存储和运维集中在一个界面。在 Sealos 上部署 Activepieces 可以获得：

- **一键自动化平台**：同时创建应用、PostgreSQL、Redis、Sentinel、HTTPS 路由和可选对象存储。
- **托管数据服务**：使用 KubeBlocks 提供带 pgvector 的 PostgreSQL 和带 Sentinel 的 Redis，并保留私有凭据。
- **私有文件存储**：通过一个部署选项把流程数据和日志切换到私有 Sealos 桶。
- **持久工作区**：在 Pod 替换后保留账号、项目、工作流、缓存、数据库记录和对象数据。
- **运维可视化**：从 Canvas 或 Sealos AI 对话查看 Pod、数据库集群、日志、存储和资源用量。
- **简单纵向扩容**：随工作流规模增长，调整已验证的 CPU、内存和数据库存储配置。

## 部署指南

1. 打开 [Activepieces 模板](https://sealos.io/products/app-store/activepieces) 并点击 **Deploy Now**。
2. 检查自动生成的应用名称和公网域名。保持 `enable_s3_storage` 关闭可把文件数据存入 PostgreSQL；开启后会创建私有 Sealos 对象存储桶。
3. 提交部署并等待完成，通常需要 2-3 分钟。首次部署在镜像、PostgreSQL、Redis 和 Piece 初始化期间可能耗时更长。
4. 打开 `https://<生成域名>/`，登录对话框会显示在产品欢迎页上方。
5. 点击 **Create your account**，输入姓名、邮箱和强密码，然后点击 **Register**。首个注册用户会成为平台管理员。
6. 打开 **Personal Project**，在 **Build a Flow** 下点击 **New**，选择 **Manual Trigger**，添加 **Code** 操作，测试后发布流程。
7. 点击 **Run Flow**，确认两个步骤都显示 **Succeeded**，并在结果面板看到运行耗时。
8. 打开 **Platform Admin** 查看平台用户、项目和配置；打开 **Explore** 浏览官方模板目录。

### 登录与访问

应用入口为 `/`。全新实例没有默认管理员，也没有预置账号。首个完成注册的用户会成为平台管理员，可以从 **Platform Admin** 创建项目、邀请用户、开启公开注册并查看平台设置。

注册时请使用有效邮箱和独立强密码。模板启用密码注册，首个账号注册后可以直接进入控制台。请把管理员凭据保存在密码管理器中，并在重要升级前备份 PostgreSQL 数据。

本模板未配置 SMTP 服务，默认没有密码重置邮件能力。请妥善保留管理员访问权限，通过平台用户管理功能维护账号；如果唯一管理员账号丢失，可从数据库备份恢复。

## 使用 Activepieces

Personal Project 是第一个工作区。**Automations** 标签构建流程，**Runs** 标签查看执行历史，**Connections** 标签保存可复用服务连接，**Variables** 标签提供项目级变量。

本模板的手动触发冒烟流程包含一个 Code 步骤，返回 `true`。另一个对象存储测试返回包含 30 行数据的唯一 JSON 对象。Activepieces 在 `193 ms` 内完成该次运行，并把 Flow Bundle、Webhook Payload 和压缩运行日志写入私有 Sealos 桶。日志通过 S3 API 下载并使用 zstd 解压，内容与唯一测试标记一致。

**Explore** 区域打开官方模板目录。**MCP** 页面为选定的工具和自动化创建 MCP 访问。**Platform Admin** 管理 Community 版本提供的实例级用户、项目、品牌和认证设置。

## 存储与备份

PostgreSQL 保存账号、项目、流程、运行记录和默认文件数据，1Gi 数据库卷在 Pod 替换后继续保留。Redis 保存活动队列和协调状态，其持久卷保护服务状态。

默认配置使用 `AP_FILE_STORAGE_LOCATION=DB`，把运行日志、Flow Bundle 和 Payload 文件保存在 PostgreSQL。启用 `enable_s3_storage=true` 后，模板把这些文件写入私有 Sealos `ObjectStorageBucket`，PostgreSQL 只保存元数据。文件访问继续经过应用 API，配置为 `AP_S3_USE_SIGNED_URLS=false`。

升级前可以使用 KubeBlocks 快照或 `pg_dump` 备份 PostgreSQL。启用 S3 存储时，把对象桶纳入备份计划，并保留生成的对象存储凭据。使用数据库备份时，请同时保留 Activepieces 加密密钥和 JWT Secret，它们保护存储的连接和会话。

## 扩缩容

使用一个 Activepieces 副本运行 API 与 Worker 一体化容器。模板设置 `AP_CONTAINER_TYPE=WORKER_AND_APP`、单 Worker 并发和单 StatefulSet 副本。持久缓存、Redis 队列和 Webhook 路由支持 Pod 平滑替换；水平拆分 Worker 需要单 Pod 模板之外的自定义 Worker 部署模型。

支持的扩缩容路径是纵向调整。流程历史、大型 Payload 或对象存储使用增加内存压力时，提高应用内存限制。冷启动、代码步骤或并发请求产生 CFS 节流时，提高 CPU 限制。PostgreSQL 与 Redis 的限制可以独立调整。数据增长后，从 Sealos 资源卡片扩容各自的 1Gi 卷；下载依赖或临时文件占满缓存时，扩容缓存卷。

## 故障排查

### Pod 报错 `getaddrinfo ENOTFOUND ...redis...`

应用使用了与生成的 KubeBlocks Service 不一致的 Redis 主机名。从当前模板重新部署，并删除 StatefulSet Pod，让它读取当前环境变量。确认命名空间中存在 `${{ defaults.app_name }}-redis-redis-redis`，并且 Pod 环境指向该 Service 后再重启。

### 应用因 Node 堆内存耗尽而重启

`1Gi` 内存限制会在 Activepieces 初始化应用和 Piece 目录时耗尽堆内存。把 StatefulSet 内存限制提高到至少 `2048Mi`，并保留经过验证的 `2` CPU 限制用于启动阶段。使用 `kubectl describe pod` 检查 `OOMKilled`，并从日志查看 API 进程内存。

### 启动探针访问 `/api/v1/health` 返回连接拒绝

API 尚未绑定 `80` 端口。检查 `wait-for-postgres` 初始化容器、`pg-init` Job、PostgreSQL 就绪状态、Redis 就绪状态和应用日志。schema 初始化开始前，生成的 `activepieces` 数据库必须已经存在。

### S3 模式上传文件失败

确认部署启用了 `enable_s3_storage`，`ObjectStorageBucket` 已 Ready，并且存在 `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}` Secret。应用日志应先出现 `uploading file to s3`，随后出现 `file uploaded to s3`。确认 Pod 可以访问外部对象存储端点。

### 已发布流程仍使用旧配置

重新保存或发布流程，然后从构建器启动新的运行。在 **Runs** 中确认新执行使用了预期版本。Pod 被替换后，请等待就绪探针通过，再启动 Webhook 或手动运行。

### 获取帮助

- [自托管概览](https://www.activepieces.com/docs/install/overview)
- [环境变量参考](https://www.activepieces.com/docs/install/reference/environment-variables)
- [Activepieces GitHub Issues](https://github.com/activepieces/activepieces/issues)
- [Activepieces Discord](https://discord.gg/activepieces)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Activepieces 中 `packages/ee/` 和 `packages/server/api/src/app/ee` 目录之外的内容采用 [MIT Expat License](https://github.com/activepieces/activepieces/blob/main/LICENSE)。企业版目录使用 `packages/ee/LICENSE` 中的许可证。本 Sealos 模板遵循 templates 仓库许可证。
