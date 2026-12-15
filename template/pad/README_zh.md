# 在 Sealos 上部署和托管 Pad

Pad 是自托管的项目与文档工作区，提供问题跟踪、灵活集合、富文本编辑、实时协作、本地附件存储，以及面向智能体的 CLI 和 API 工作流。本 Sealos 模板以单副本 StatefulSet 运行固定摘要的官方 Pad v0.25.0 镜像，提供公网 HTTPS、持久化存储和可选的 KubeBlocks PostgreSQL 16.4 数据库。

![Pad 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/pad/website-screenshot.webp)

## 关于 Pad 托管

Pad 将单个 Go 服务端与内嵌 SvelteKit 网页界面合并在一个二进制中，监听 `7777` 端口。团队可用它管理任务、想法、计划、文档、规范、剧本、自定义集合、wiki 链接、全文搜索、版本历史和实时协同编辑。同一二进制同时支撑网页界面、REST API、CLI 与智能体工作流，并在界面中提供基于角色的工作区权限和 API 令牌。

本 Sealos 模板部署一个 StatefulSet、一个 1Gi ReadWriteOnce `/data` 卷、一个 ClusterIP Service、一个根路径 TLS Ingress、一个专用 WebSocket 与 SSE Ingress，以及一个 Sealos App 入口。默认数据库为 SQLite。将布尔输入 `enable_postgresql` 设为 `true` 后，模板会创建 KubeBlocks PostgreSQL 16.4.0 Cluster、对应 RBAC 资源、`pg-init` Job 和 `wait-for-postgresql` init 容器，附件仍保存在 `/data`。

Pad 以单副本运行，因为协同编辑房间由 Pad 进程在内存中维护。模板将工作负载固定为一个副本，并让两种数据库模式都把附件字节保存在 `/data/attachments`。模板运行环境未部署 Redis、对象存储桶或邮件提供方。

## 常见使用场景

- **个人与团队项目跟踪**：在一个私有工作区中管理任务、优先级、计划、想法、截止日期、自定义字段和跨集合关联。
- **技术文档与决策记录**：使用 Markdown 富文本编辑器、wiki 链接、版本历史、评论和全文搜索管理文档与规格说明。
- **AI 辅助工程协作**：让 Pad CLI 与智能体工作流连接自托管服务，使用具名智能体归属、工作区规范与剧本。
- **实时团队计划**：通过 WebSocket 协同编辑条目文档，并让看板、列表、表格、仪表盘和活动流保持同步。
- **自托管附件与知识管理**：将上传的图片和文件与可搜索的项目记录一起保存在 Kubernetes 持久化存储中。

## Pad 托管依赖

默认 SQLite 模式创建 1 个 StatefulSet、1 个 ClusterIP Service、2 个 TLS Ingress、1 个 Sealos App 入口和挂载到 `/data` 的 1Gi ReadWriteOnce 卷。可选 PostgreSQL 模式会额外创建 KubeBlocks RBAC 资源、1 个单副本 PostgreSQL `16.4.0` Cluster（含 1Gi `openebs-backup` 数据声明）、1 个 `pg-init` Job 和 1 个 `wait-for-postgresql` init 容器。两种数据库模式都使用同一 PostgreSQL 客户端镜像执行数据库就绪检查和建库任务。

Pad 通过生成的 HTTPS 主机名提供网页界面、API、协同编辑 WebSocket 端点和 SSE 事件流。当你配置 webhook 或外部服务等可选上游集成时，应用需要出站 HTTPS 访问。本模板运行环境未部署托管缓存、对象存储桶或 SMTP 服务。

### 部署依赖

- [Pad 官方网站](https://getpad.dev) - 产品概览、文档入口、移动应用与发布信息
- [Pad 文档](https://getpad.dev/docs) - 用户、部署、CLI、API 与智能体文档
- [Pad 部署指南](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/docs/deployment.md) - 环境变量、PostgreSQL 与 Redis 拓扑、Kubernetes 清单说明以及单副本协作要求
- [Pad 备份与恢复指南](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/docs/backup.md) - SQLite 与 PostgreSQL 备份、恢复、加密密钥和附件备份要求
- [Pad Docker Compose 配置](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/docker-compose.yml) - 官方容器运行时、环境变量接线与数据库部署模式
- [Pad 官方容器镜像](https://github.com/PerpetualSoftware/pad/pkgs/container/pad) - 已发布的 `ghcr.io/perpetualsoftware/pad` 多架构镜像
- [Pad GitHub 仓库](https://github.com/PerpetualSoftware/pad) - 源代码、发布版本、Issue 与项目文档
- [Pad v0.25.0 README](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/README.md) - 功能概览、安装方式、首个管理员设置、CLI 参考与兼容性说明
- [Pad GitHub Issues](https://github.com/PerpetualSoftware/pad/issues) - 上游缺陷报告与支持
- [Sealos 文档](https://sealos.io/docs) - Kubernetes、持久化存储、公网访问、Canvas 与资源管理指南

## 实现细节

**架构组件：**

- **Pad StatefulSet（`${{ defaults.app_name }}`）**：单副本，`revisionHistoryLimit: 1`，`serviceName: ${{ defaults.app_name }}`，Launchpad 最小与最大副本注解固定为 `1`。Pod 禁用 ServiceAccount 令牌挂载，以非 root UID/GID `1000:1000` 与 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp 运行，移除全部 Linux capabilities，并将 `vn-data` 持久卷挂载到 `/data`。
- **Pad 主容器（`${{ defaults.app_name }}`）**：运行固定摘要的官方 v0.25.0 镜像并暴露 `7777/tcp`。同一 Go 二进制提供内嵌 SvelteKit 界面、REST API、`/api/v1/health*` 探针、`/api/v1/collab/{itemID}` 协作 WebSocket 和 `/api/v1/events` SSE 更新。SQLite 模式将数据库存放在 `/data`；PostgreSQL 模式将关系数据存放在 KubeBlocks。两种模式的附件字节都保存在 `/data/attachments`。
- **`wait-for-postgresql` init 容器**：仅在 `enable_postgresql` 为 `true` 时创建。它使用 `public.ecr.aws/docker/library/postgres:16.4-alpine` 并以 UID/GID `70:70` 运行，从 `${{ defaults.app_name }}-pg-conn-credential` 读取 `host`、`port`、`username` 与 `password`，对 `pad` 数据库轮询 `SELECT 1` 最多 300 秒，随后退出并允许主容器启动。
- **`pg-init` Job（`${{ defaults.app_name }}-pg-init`）**：仅在 `enable_postgresql` 为 `true` 时创建。它使用同一 PostgreSQL 客户端镜像和 KubeBlocks 凭据 Secret，最多等待 180 秒直至 PostgreSQL 就绪，检查 `pad` 数据库是否存在，并在缺失时通过 `createdb` 幂等创建。Job 配置 `backoffLimit: 5`、`activeDeadlineSeconds: 600`、`ttlSecondsAfterFinished: 300`，禁用 ServiceAccount 令牌，并以 UID/GID `70:70` 运行。
- **KubeBlocks PostgreSQL Cluster（`${{ defaults.app_name }}-pg`）**：仅在 `enable_postgresql` 为 `true` 时创建，使用 API `apps.kubeblocks.io/v1alpha1`、集群定义 `postgresql`、版本 `postgresql-16.4.0`、1 个名为 `postgresql` 的组件、1 个副本、`switchPolicy.type: Noop`、关闭 exporter、启用 running 日志以及首选 Pod 反亲和。其 `data` 声明在 `openebs-backup` 上申请 1Gi ReadWriteOnce 存储。
- **KubeBlocks RBAC 资源（`${{ defaults.app_name }}-pg`）**：条件创建的 ServiceAccount、Role 与 RoleBinding，供 Database Provider 资源使用。它们带有 Sealos 数据库发现所需的 `sealos-db-provider-cr` 和 `app.kubernetes.io/instance` 标签。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service，将 `80/tcp` 转发到主容器的 `http` 端口 `7777/tcp`，并带有匹配的 `app` 与 `cloud.sealos.io/app-deploy-manager` 标签。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，启用 HTTP 到 HTTPS 重定向，将 `/` 路由到端口 `80` 的应用 Service，允许 `32m` 请求体，设置 64k 客户端与代理缓冲区及更大的请求头缓冲区，关闭响应缓冲，以 HTTP/1.1 代理配置 300 秒读写超时，并为常见脚本、样式和图片资源设置 30 天缓存。
- **WebSocket 与 SSE Ingress（`${{ defaults.app_name }}-ws`）**：使用同一 TLS 主机名，将 `/api/v1/collab` 与 `/api/v1/events` 路由到应用 Service，设置 `backend-protocol: WS`，添加 WebSocket 升级请求头，关闭缓冲，并将读写超时延长到 3600 秒，以支持持续协同编辑和实时事件流。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：`app.sealos.io/v1` 链接，使用 Pad 名称和图标，从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **持久化应用卷（`vn-data`）**：1Gi ReadWriteOnce 卷声明，存储类为 `openebs-backup`，挂载到 Pad 容器的 `/data`。它在 SQLite 模式下保存 `/data/pad.db`，在两种模式下保存 `/data/attachments`，并在等待首个管理员设置期间保存一次性 `/data/.bootstrap-token`。

**配置：**

- **镜像**：Pad 使用 `ghcr.io/perpetualsoftware/pad:0.25.0@sha256:545db00d3557eeecf5c8657260179fd24c9635dcb8a8b855337324f6406abc01`，条件创建的 PostgreSQL init 容器与 Job 使用 `public.ecr.aws/docker/library/postgres:16.4-alpine`。KubeBlocks 数据库组件使用版本 `postgresql-16.4.0`。
- **生成默认值**：`app_name` 与 `app_host` 采用带 8 个随机字符的 `pad-<random>` 模式。`pad_encryption_key` 生成为 64 个字符的小写十六进制字符串，并通过 `PAD_ENCRYPTION_KEY` 注入，在 Pod 重启后保持服务端身份稳定。恢复或迁移实例时请保留该值。
- **模板输入**：`enable_postgresql` 为布尔值，默认 `false`。设为 `false` 时，StatefulSet 设置 `PAD_DB_DRIVER=sqlite`，关系数据存储在 `/data`。设为 `true` 时，它设置 `PAD_DB_DRIVER=postgres`，从 `${{ defaults.app_name }}-pg-conn-credential` 映射 `PG_HOST`、`PG_PORT`、`PG_USER` 与 `PG_PASSWORD`，设置 `PGPASSWORD`，并组合 `PAD_DATABASE_URL=host=$(PG_HOST) port=$(PG_PORT) user=$(PG_USER) dbname=pad sslmode=disable`。
- **公网与内部 URL**：`PAD_URL` 与 `PAD_CORS_ORIGINS` 使用 `https://<app_host>.<Sealos 域名>`，同时设置 `PAD_SECURE_COOKIES=true`、`PAD_HOST=0.0.0.0` 和 `PAD_PORT=7777`。ClusterIP Service 暴露端口 `80`，两个 Ingress 资源在同一生成主机名上终止 TLS。
- **运行时设置**：`PAD_DATA_DIR=/data`、`PAD_LOG_LEVEL=info`、`TZ=Asia/Shanghai`、`PAD_SSE_MAX_CONNECTIONS=1000`、`PAD_SSE_MAX_PER_WORKSPACE=100`、`PAD_SSE_MAX_PER_USER=50`、`PAD_COLLAB_MAX_PER_USER=50`。Pad 按每个运行实例计算 SSE 与协作连接限制。
- **健康探针**：startup 与 readiness 探针调用端口 `7777` 上的 `GET /api/v1/health/ready`，周期分别为 5 秒与 10 秒，超时为 5 秒，失败阈值为 `60` 与 `6`。liveness 探针调用 `GET /api/v1/health/live`，周期为 30 秒，超时为 5 秒，失败阈值为 `3`。`GET /api/v1/health` 提供通用健康端点。
- **安全上下文**：主容器以 UID/GID `1000:1000` 运行，启用 `fsGroup: 1000`、`RuntimeDefault` seccomp，禁用权限提升，移除全部 Linux capabilities，并禁用 ServiceAccount 令牌挂载。PostgreSQL init 容器与 Job 采用同一受限模式，运行用户为 UID/GID `70:70`。
- **首次启动认证**：模板保持 `PAD_BYPASS_SETUP_TOKEN` 未设置，因此全新实例会生成一次性引导令牌、写入 `/data/.bootstrap-token`，并在容器日志中打印包含 `/setup#token=<token>` 的 `Pad first-run setup` 链接。通过该链接创建的首个管理员会消耗令牌。Pad 没有预置管理员邮箱或密码，首个管理员创建完成后 `/setup` 关闭。
- **附件与持久化**：SQLite 与 PostgreSQL 部署的附件文件都位于 `/data/attachments`，数据库保存附件元数据。1Gi `vn-data` 声明在默认模式下还保存 SQLite 状态。线上 Pod 替换在两种数据库模式下都保留了已保存数据与上传文件，PostgreSQL 分支还保留了已认证会话，且 `pad` 数据库包含预期的应用表。
- **备份约定**：请同时备份数据库、`/data/attachments` 与部署的 `PAD_ENCRYPTION_KEY`。`pad db backup` 在 SQLite 模式使用 SQLite `VACUUM INTO`，在 PostgreSQL 模式使用 `pg_dump`；官方镜像包含 PostgreSQL 17 客户端。数据库备份不包含附件。`pad db restore` 支持两种数据库模式，`pad workspace export`/`import` 提供便携工作区导出包。
- **单副本协作约束**：上游文档说明每个条目的协同编辑房间与 op-log 串行化都位于单个 Pad 进程内。模板将 StatefulSet、Service、Ingress 与 Launchpad 管理器标识保持一致并固定为单副本。PostgreSQL 保存关系数据，`/data/attachments` 继续位于 ReadWriteOnce 卷，模板运行环境未部署 Redis。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pad 主容器 | 50m | 500m | 12Mi | 128Mi | `/data` 使用 1Gi |
| `wait-for-postgresql` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL 16.4.0 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi 数据声明 |

2026-12-16 的 Sealos 线上验证覆盖了 SQLite 与 KubeBlocks PostgreSQL 分支，Pad 最终限制为 `500m` CPU 与 `128Mi` 内存。SQLite 实例约 3 秒进入 Ready；PostgreSQL 实例在 `pg-init` 完成且 `wait-for-postgresql` 成功后约 2 秒进入 Ready。在冷启动、已认证浏览器操作、API 检查、上传和 60 秒稳定性观察期间，SQLite 峰值达到 `0.123` CPU 核与 `40.7Mi` 内存，CFS 节流周期为 `6/133`（`4.51%`）。PostgreSQL 峰值达到 `0.187` CPU 核与 `30.8Mi` 内存，CFS 节流周期为 `6/171`（`3.51%`）。两次运行均为 0 次 OOM kill、0 次重启和 0 次就绪抖动。较早的 SQLite `500m / 256Mi` 档位记录为 `0.120` CPU 核、`38.9Mi` 内存和 `8/149`（`5.37%`）节流周期；将内存限制降至 `128Mi` 后在验证窗口内保持稳定。

## 为什么在 Sealos 上部署 Pad？

- **一键部署完整工作区**：通过一个模板创建 StatefulSet、持久卷、Service、根路径 HTTPS Ingress、WebSocket 与 SSE Ingress、App 入口以及可选 KubeBlocks PostgreSQL Cluster。
- **托管公网 HTTPS**：为网页界面、API、协同 WebSocket 和事件流提供 Sealos 主机名和证书，并自动应用安全 Cookie 设置。
- **持久化自托管数据**：默认模式将 SQLite 记录保存在本地卷，或把关系记录存入托管 PostgreSQL Cluster，同时把附件字节保存在 Kubernetes 持久化存储的 `/data/attachments`。
- **Kubernetes 原生运维**：在 Sealos Canvas 中检查 StatefulSet、Pod、PVC、Service、两个 Ingress、`pg-init` Job 和可选 KubeBlocks Cluster，并集中查看探针状态与日志。
- **按需使用资源**：从经过验证的应用请求 `50m / 12Mi` 与限制 `500m / 128Mi` 开始，随着用量增长通过资源卡调整 CPU、内存和存储。
- **Canvas 与 AI 对话**：在 Sealos 工作区中查看负载健康、日志、资源消耗和存储用量，并使用 AI 对话获取运维指导。
- **安全导向默认配置**：以非 root 运行，移除 capabilities，启用 seccomp，关闭 ServiceAccount 令牌挂载，使用固定摘要的应用镜像、一次性引导令牌设置、TLS 终止和安全 Cookie。
- **可选托管 PostgreSQL**：开启 `enable_postgresql` 后可创建 KubeBlocks PostgreSQL 16.4，使用 Secret 注入凭据并自动建库，同时保留持久化附件目录。
- **面向智能体的工作流**：Pad 内嵌 CLI、REST API、工作区角色、版本历史、规范与剧本，支持人类和智能体通过同一自托管端点协作。

## 部署指南

1. 打开 [Pad 模板](https://sealos.io/products/app-store/pad)并点击 **Deploy Now**（立即部署）。
2. 保持 `enable_postgresql` 关闭，以在持久化应用卷上部署 SQLite；或开启它以创建带独立 1Gi 数据声明的 KubeBlocks PostgreSQL 16.4 Cluster。确认生成的 `app_name` 与 `app_host` 值后提交部署。
3. 典型部署在 2-3 分钟内完成。首次镜像拉取可能更久；部署后打开 Canvas 监控 StatefulSet、Pod、PVC、Service、Ingress、日志和可选数据库资源。
4. 等待 Pad Pod 显示 `1/1 Running`、`vn-data` PVC 显示 `Bound`，并确认重启次数保持为 0。启用 PostgreSQL 时，同时确认 `<app-name>-pg` KubeBlocks Cluster 为 `Running`、`<app-name>-pg-init` Job 为 `Complete`，且 `wait-for-postgresql` init 容器成功完成。
5. 打开 Canvas 查看 Pad 容器日志中的 `Pad first-run setup` 横幅，或在终端中读取设置链接：

   ```bash
   kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -A6 'Pad first-run setup'
   ```

6. 打开日志输出的 `https://<app-host>.<Sealos 域名>/setup#token=<一次性令牌>` 链接，使用邮箱、显示名称和至少 8 个字符且最多 72 字节的密码创建首个管理员。如果横幅已滚出日志尾部，请从 `/data/.bootstrap-token` 读取令牌，并构造同一 `/setup#token=<token>` URL。
7. 管理员创建完成后，确认设置 URL 已消耗，并在 `https://<app-host>.<Sealos 域名>/login` 登录。创建工作区、添加自定义集合与条目、编辑文档正文并上传测试附件，以验证数据库和 `/data` 存储路径。
8. 在两个浏览器标签页打开同一条目并编辑，确认实时协作；也可在浏览器开发者工具中检查 `/api/v1/collab/{itemID}` WebSocket 连接和 `/api/v1/events` SSE 流。
9. 启用 PostgreSQL 时，确认 Pad 日志显示 `Database using PostgreSQL`，核实 `pad` 数据库包含应用表，并确认上传附件出现在 `/data/attachments`。
10. 退出并使用新密码重新登录，然后在依赖该实例用于生产工作前，在 Canvas 中检查容器日志、资源卡、PVC 用量和数据库状态。

## 登录与首次访问

公网登录入口为 `https://<app-host>.<Sealos 域名>/login`。在尚无用户的全新实例中，根路径会将访问者引导到 `/setup`。Pad 生成一次性引导令牌，写入 `/data/.bootstrap-token`，并在日志中输出包含完整 URL `https://<app-host>.<Sealos 域名>/setup#token=<一次性令牌>` 的 `Pad first-run setup` 横幅。本模板保持引导令牌校验启用，没有预置管理员账号或默认密码。

首次登录步骤：

1. 从 Pad 容器日志中获取设置 URL：

   ```bash
   kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -A6 'Pad first-run setup'
   ```

   也可以从 Pod 内的 `/data/.bootstrap-token` 复制令牌，并将其附加到公网主机名的 `/setup#token=<token>` 路径。

2. 在浏览器中打开该链接。设置页面接收管理员邮箱、显示名称和密码。密码至少包含 8 个字符，且不超过 72 字节。
3. 提交表单。Pad 创建首个管理员并消耗引导令牌，后续检查不再显示设置横幅。
4. 使用新邮箱和密码在 `https://<app-host>.<Sealos 域名>/login` 登录。
5. 确认工作区仪表盘正常加载，然后在工作区设置中按 `owner`、`editor` 或 `viewer` 角色邀请其他成员。现有管理员可在 **Admin → Users** 管理账号，并在 **Settings → API tokens** 创建限定范围的 API 令牌。
6. 退出并重新登录，确认凭据保存和会话流程正常。

密码恢复：

- 本模板未配置邮件提供方，因此 `/forgot-password` 邮件流程无法发送邮件。
- 已认证管理员可在 **Admin → Users** 中重置其他用户的密码。
- 管理员无法登录时，可在 Pod 内运行 Pad 的服务端恢复命令：

  ```bash
  kubectl exec -n <namespace> <app-pod> -c <app-name> -- pad auth reset-password <email>
  ```

  该命令通过仅回环可访问的 `POST /api/v1/auth/local-reset` 端点生成一次性重置链接。添加 `--temp-password` 可生成临时密码并使所有现有会话退出；登录后请立即替换临时密码。
- 本地重置端点接受来自 Pod 内部的回环请求，并拒绝远程或代理请求。请保存 `/data`、数据库与加密密钥的备份，以便一起恢复凭据和服务器身份。

## 使用 Pad

- **工作区仪表盘与集合**：创建内置或自定义集合、类型化字段、条目、优先级、状态、关联、计划和进度视图。Pad 提供 Tasks、Ideas、Plans、Docs、Conventions、Playbooks 集合，以及可定制仪表盘和全文搜索。
- **富文本编辑与历史**：在基于 Tiptap 的编辑器中编辑条目文档，支持 Markdown、自动保存、wiki 链接、评论、检查清单和版本历史。线上验证在两种数据库模式下都创建了自定义集合、条目、正文内容和可搜索记录。
- **实时协作**：协同编辑为每个打开的条目使用一个位于 `/api/v1/collab/{itemID}` 的 WebSocket。专用 `<app-name>-ws` Ingress 升级该路由、关闭代理缓冲并设置 3600 秒超时。线上验证成功建立已认证的 WebSocket 协作连接。
- **实时事件**：工作区活动流与监听流使用 `/api/v1/events` 和 `/api/v1/events/stream`。线上验证确认公网 Ingress 返回 `text/event-stream` 并发送 `connected` 事件。
- **附件**：通过编辑器或 API 将图片和文件附加到条目。文件保存在 `/data/attachments`，数据库保存元数据、孤儿 GC 设置和每工作区限制。线上验证在 SQLite 与 PostgreSQL 模式都上传了 PNG 附件，确认文件位于 `/data/attachments`，并验证 Pod 替换后仍然保留。
- **CLI 与 API**：官方镜像包含 `pad` CLI。在 Pod 内运行 `kubectl exec -n <namespace> <app-pod> -c <app-name> -- pad --help` 可查看服务器、备份、认证、工作区、条目与数据迁移命令。界面中的 API 令牌可通过公网 HTTPS 端点认证脚本和智能体。
- **健康与 API 行为**：`GET /api/v1/health`、`/api/v1/health/ready` 与 `/api/v1/health/live` 返回健康状态。线上验证确认 `/api/v1/health/ready` 就绪时返回 HTTP `200`，不存在的 API 路由返回 HTTP `404`，SPA 路由刷新正常。
- **数据迁移与备份**：`pad db backup` 在 SQLite 模式通过 `VACUUM INTO` 创建在线安全备份文件，在 PostgreSQL 模式通过 `pg_dump` 创建 SQL 转储。请在容器内执行，并将输出复制出卷：

  ```bash
  kubectl exec -n <namespace> <app-pod> -c <app-name> -- pad db backup -o /data/pad-backup.db
  kubectl cp <namespace>/<app-pod>:/data/pad-backup.db ./pad-backup.db -c <app-name>
  kubectl exec -n <namespace> <app-pod> -c <app-name> -- tar -C /data -cf - attachments > pad-attachments.tar
  ```

  PostgreSQL 模式请使用 `.sql` 输出路径，并同时保存同一时间点的 `/data/attachments` 归档。请将部署的 `PAD_ENCRYPTION_KEY` 与两类制品一起保存。使用 `pad workspace export` 与 `pad workspace import` 可生成和导入便携工作区包。
- **升级**：Pad 启动时自动应用待执行的数据库迁移。SQLite 模式会在迁移前写入 `pad.db.pre-<version>-m<migration>` 快照。PostgreSQL 模式请在更改镜像标签前备份数据库并快照 KubeBlocks 卷。数据库结构版本高于二进制版本时，旧二进制会拒绝启动，需要升级二进制或恢复兼容备份。
- **单副本运行**：保持一个 Pad 副本可确保协同编辑一致。PostgreSQL 将关系数据存入 KubeBlocks，本地附件存储与进程内协作房间继续绑定到单个 Pad Pod。

## 扩缩容

请将 Pad StatefulSet 保持为单个副本。Pad 在运行进程内维护协同编辑房间并串行化条目 op-log 写入；上游文档明确要求单副本，因为第二个 Pod 会为同一条目创建独立房间并遗漏并发编辑。模板将 Launchpad 最小与最大副本注解设为 `1`，并挂载 ReadWriteOnce `/data` 卷。开启 `enable_postgresql` 后关系数据迁移到 KubeBlocks，附件继续使用 ReadWriteOnce `/data` 声明，且本模板运行环境未部署 Redis，因此横向扩缩容不受支持。

请通过 StatefulSet 资源卡对单副本 Pod 进行纵向扩容。经过验证的起始配置为请求 `50m` CPU、`12Mi` 内存，限制 `500m` CPU、`128Mi` 内存。线上验证中，SQLite 峰值为 `0.123` CPU 核与 `40.7Mi` 内存，CFS 节流 `4.51%`；PostgreSQL 峰值为 `0.187` CPU 核与 `30.8Mi` 内存，CFS 节流 `3.51%`，重启与 OOM 均为 0。增加协同编辑负载、搜索规模或并发用户时，请按 Sealos 资源阶梯逐档提高 CPU 与内存。每次调整资源后执行全新滚动发布，并验证冷启动、管理员登录、条目与附件写入、WebSocket 协作、SSE 事件、日志、OOM 事件以及至少 60 秒稳定性。

随着项目历史、搜索索引与附件增长，请扩展 1Gi `vn-data` 声明。使用支持卷扩容的存储类，或停止 StatefulSet、创建更大的替代声明、恢复数据库与 `/data/attachments` 数据，再以单副本重新启动。开启 `enable_postgresql` 时，请通过数据库资源卡单独扩展 1Gi KubeBlocks `data` 声明以容纳关系数据增长。调整容量或切换数据库模式前，请备份数据库、附件与加密密钥。

## 故障排查

### 设置页面提示令牌未知，或 `/setup` 不再可用

Pad 仅在尚无用户时打印首次设置链接。请检查当前 Pod 和日志中的设置横幅：

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300 | grep -A6 'Pad first-run setup'
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /data/.bootstrap-token
```

如果 `/data/.bootstrap-token` 存在，请复制其内容并打开 `https://<app-host>.<Sealos 域名>/setup#token=<token>`。首个管理员创建完成后，Pad 消耗令牌并返回正常登录页，后续访问应使用 `/login`。首个管理员密码丢失时，可使用下方恢复命令。模板保持 `PAD_BYPASS_SETUP_TOKEN` 未设置，并针对首个管理员创建要求一次性令牌。

### 密码恢复或忘记密码邮件失败

本模板运行环境未配置邮件提供方，因此 `/forgot-password` 无法发送重置邮件。现有管理员可在 **Admin → Users** 中重置其他用户密码。管理员无法登录时，请在 Pad 容器内执行恢复命令：

```bash
kubectl exec -n <namespace> <app-pod> -c <app-name> -- pad auth reset-password <email>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- pad auth reset-password <email> --temp-password
```

第一条命令打印一次性重置链接。第二条命令设置随机临时密码并使现有会话退出。底层 `POST /api/v1/auth/local-reset` 端点仅接受回环流量，因此请在 Pod 内运行 `pad auth reset-password`。命令失败时，请确认主容器已 Ready、`PAD_PORT=7777` 正在监听，且邮箱对应现有用户。

### Pod 保持 `Pending`、`0/1` 或无法进入 Ready

请检查 Pod 事件、PVC 绑定、init 状态和容器日志：

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl get pvc,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300
curl -i 'https://<app-host>.<Sealos 域名>/api/v1/health/ready'
```

确认 `vn-data` 为 `Bound`，且 UID `1000` 可写。SQLite 模式请确认 StatefulSet 没有 `wait-for-postgresql` init 容器，并设置 `PAD_DB_DRIVER=sqlite`。PostgreSQL 模式请检查 KubeBlocks Cluster、Job、Secret 和 init 容器：

```bash
kubectl get cluster.apps.kubeblocks.io,secret,job,pod -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c wait-for-postgresql --tail=200
kubectl logs -n <namespace> <app-pad-pg-init-pod> --tail=200
```

`<app-name>-pg` Cluster 必须进入 `Running`，`<app-name>-pg-conn-credential` Secret 必须提供 `host`、`port`、`username` 与 `password`，且 `pg-init` 必须创建 `pad` 数据库。主日志显示 `Database using PostgreSQL` 时，PostgreSQL 分支已生效。对现有部署更改 `enable_postgresql` 不会把现有 SQLite 行复制到 PostgreSQL；切换模式前请显式导出或迁移数据。

### 实时编辑或实时事件断开，或 WebSocket 路由报错

请检查两个 Ingress、Service、单副本状态与应用日志：

```bash
kubectl get statefulset,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300 | grep -i -E 'collab|websocket|event|error|warn'
curl -i -H 'Accept: text/event-stream' 'https://<app-host>.<Sealos 域名>/api/v1/events'
```

根路径 Ingress 以 300 秒超时处理 `/`，`<app-name>-ws` 使用 `backend-protocol: WS`、关闭代理缓冲、设置升级请求头和 3600 秒超时处理 `/api/v1/collab` 与 `/api/v1/events`。请确认 StatefulSet 副本数保持为 `1`。超过 `PAD_COLLAB_MAX_PER_USER=50` 会返回 `429 collab_limit_exceeded`，超过 SSE 限制会返回 `429 sse_limit_exceeded`；这些限制按每个运行实例计算。刷新浏览器会重新连接流，Pad 会从 op-log 重放已持久化的协作更新。

### CPU 节流、OOMKilled 或冷启动缓慢

Pad 的验证基线为请求 `50m / 12Mi`、限制 `500m / 128Mi`。请检查实时用量、终止原因和 cgroup 计数器：

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

最终验证档位在 SQLite 与 PostgreSQL 上都低于 `5%` CFS 节流，且 OOM kill 与重启均为 0。面对更大的工作区、更多并发编辑或繁重附件操作，请按 Sealos 资源阶梯逐档提高 CPU 与内存，然后执行全新滚动发布，并重复登录、写操作、WebSocket 与 SSE 检查、日志检查和 60 秒稳定性窗口。请求值请保持与所选限制的阶梯映射一致。

### 附件返回 `404 blob_missing`，或恢复后文件丢失

确认 PVC 已挂载并检查附件目录：

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /data /data/attachments
```

Pad 在每种数据库模式下都将附件文件存放在 `/data/attachments`，`pad db backup` 与 `pg_dump` 均排除该目录。请将数据库、`/data/attachments` 与部署的 `PAD_ENCRYPTION_KEY` 作为一个备份单元，并从同一时间点恢复三者。即使数据库元数据仍在，缺少 `/data/attachments` 文件时仍会返回 `404 blob_missing`。孤儿 GC 使用 `PAD_ORPHAN_GC_GRACE`（默认 `720h`，30 天）和 `PAD_ORPHAN_GC_INTERVAL`（默认 `24h`）；已删除附件文件在宽限期减 15 分钟内可恢复。

恢复 SQLite 数据库时，请先停止 StatefulSet，在维护 Pod 中挂载同一 `vn-data` 卷并使用 Pad 镜像与环境变量，执行 `pad db restore <backup-file>`，从匹配归档复制 `/data/attachments`，再以单副本重启 StatefulSet。恢复 PostgreSQL 时，请针对 KubeBlocks 连接执行 `pad db restore <dump-file>`，并恢复同一时间点的 `/data/attachments` 目录。请保留原始 `PAD_ENCRYPTION_KEY`；更换该值会改变服务器身份，并使已固定连接的移动端失效。

### 镜像变更后出现数据库结构错误

Pad 启动时自动应用待执行迁移，并写入名为 `pad.db.pre-<version>-m<migration>` 的 SQLite 迁移前快照。如果 Pod 失败并提示 `database schema is newer than this pad binary`，表示当前镜像版本早于现有数据库结构。请重新部署较新的 Pad 镜像，或在工作负载停止时恢复升级前备份。PostgreSQL 升级请在更改镜像标签前执行 `pad db backup` 或快照 KubeBlocks 数据声明。滚动发布后请验证 `GET /api/v1/health` 与 `/api/v1/health/ready`。

### 获取帮助

- [Pad 部署指南](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/docs/deployment.md)
- [Pad 备份与恢复指南](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/docs/backup.md)
- [Pad 官方文档](https://getpad.dev/docs)
- [Pad GitHub Issues](https://github.com/PerpetualSoftware/pad/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Pad 采用 [Apache License 2.0](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/LICENSE) 发布。复制、修改或再分发应用前，请阅读上游许可证与第三方声明。
