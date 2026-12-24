# 在 Sealos 上部署和托管 Temporal

Temporal 是一个开源持久化执行平台，用于构建可靠的应用程序、AI Agent 和长时间运行工作流，并支持从服务、网络与进程故障中恢复。这个 Sealos 模板将 Temporal Server、Temporal Web UI、Basic Authentication 网关和 PostgreSQL 持久化组合为一个可部署应用。

![Temporal 持久化执行平台](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/temporal/website-screenshot.webp)

## 关于 Temporal 托管

Temporal 将 Workflow 的每一步记录为持久化状态，应用程序可以在崩溃、发布或依赖故障后从最近完成的 Activity 继续执行。开发者使用 Temporal SDK 编写编排逻辑，由 Temporal Service 管理任务队列、定时器、重试、信号、可见性和状态持久化。

这个模板以单进程方式运行 `temporalio/server:1.32.2`，监听 `7233` 端口；同时运行 `temporalio/ui:2.59.0` 的 Web UI，监听 `8081` 端口；非特权 Nginx 网关监听 `8080` 端口。KubeBlocks PostgreSQL `16.4.0` 保存 Workflow 执行状态和可见性记录。

一个公网 HTTPS Ingress 通过 Nginx Basic Authentication 发布 Temporal Web UI。内部 ClusterIP Service 向同一命名空间中的 Worker 和其他工作负载提供完整 gRPC Frontend。PostgreSQL 使用 1Gi 的 `openebs-backup` 持久卷，因此 Workflow、命名空间和执行历史在应用 Pod 替换后仍然保留。

## 常见使用场景

- **AI Agent 与流水线**：协调多步骤模型调用、工具调用、人工审批和重试，支持长时间 Agent 会话。
- **订单履约**：在部分依赖故障时持续推动支付、库存、物流和通知步骤。
- **Saga 与补偿事务**：通过持久化 Activity 和明确的补偿动作实现分布式事务。
- **CI/CD 与基础设施自动化**：以持久化状态和重试运行部署、迁移、验证与回滚步骤。
- **长时间业务流程**：持续数天或数周执行业务流程，同时保留进度、定时器和信号。

## Temporal 托管依赖

模板包含 Temporal Deployment、Web UI 与 Nginx 容器、KubeBlocks PostgreSQL、三个引导 Job、一个依赖初始化容器、两个 Service、HTTPS Ingress、App 入口、工作空间 RBAC 和 Nginx ConfigMap。访问 Web UI 只需要现代浏览器，Temporal SDK 连接内部 gRPC Service。

集群需要访问 Docker Hub 以拉取 Temporal 镜像，并访问 Sealos 镜像服务以拉取 PostgreSQL 镜像。模板内置数据库，无需外部数据库。Worker 需要访问同一工作空间命名空间中的内部 gRPC Service。

### 部署依赖

- [Temporal 官方网站](https://temporal.io/) - 产品介绍、使用场景和平台信息
- [Temporal Server 仓库](https://github.com/temporalio/temporal) - 服务端源代码、版本和问题跟踪
- [Temporal UI 仓库](https://github.com/temporalio/ui) - Web UI 源代码和配置参考
- [自托管部署指南](https://docs.temporal.io/self-hosted-guide/deployment) - 官方服务端、Schema、UI 和数据库指南
- [小型自托管部署](https://docs.temporal.io/self-hosted-guide/small-deployment) - PostgreSQL 支撑的单服务拓扑
- [官方 PostgreSQL Compose 示例](https://github.com/temporalio/samples-server/blob/main/compose/docker-compose-postgres.yml) - Server、admin-tools、Schema、Namespace 和 UI 启动顺序
- [Temporal Server 镜像](https://hub.docker.com/r/temporalio/server) - 主容器使用的 Docker 镜像
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维文档

## 实现细节

**架构组件：**

- **Temporal Deployment**：一个副本，包含三个容器。主容器 `temporalio/server` 在 `7233` 端口以单进程运行 Frontend、History、Matching 和 Worker 服务；Temporal UI 监听 `8081` 端口；Nginx 在 `8080` 端口发布带认证的 Web 入口。
- **`wait-for-schema` 初始化容器**：等待 `temporal` 和 `temporal_visibility` 数据库出现版本化 Temporal Schema 表后再启动服务端。
- **PostgreSQL Cluster**：KubeBlocks PostgreSQL `16.4.0`，单个服务副本、自动生成凭据和 1Gi `openebs-backup` 持久卷。
- **`pg-init` Job**：等待 PostgreSQL 就绪，并以幂等方式创建 `temporal` 和 `temporal_visibility` 数据库。
- **`schema-init` Job**：使用 `temporalio/admin-tools:1.32.2` 检测未版本化数据库，在需要时初始化 `0.0` Schema，然后向两个数据库应用匹配的 PostgreSQL v12 Schema。
- **`namespace-init` Job**：等待 Temporal 集群健康，然后通过 `temporal` CLI 创建或确认 `default` 命名空间。
- **公网 Service**：ClusterIP Service 监听 `80` 端口，转发到 Nginx 容器的 `8080` 端口。
- **内部 gRPC Service**：名为 `<应用名>-grpc` 的 ClusterIP Service 监听 `7233` 端口，向工作空间内 Worker 和客户端提供 Temporal Frontend。
- **Ingress 与 App 入口**：根路径 HTTPS Ingress 使用 32Mi 请求体限制和 300 秒代理超时；App 入口打开生成的 Web URL。
- **ConfigMap**：提供 Nginx 反向代理配置，以及根据部署输入生成 Basic Authentication 文件的启动脚本。
- **健康检查**：服务端使用 `7233` 端口 TCP 探针；Web UI 使用 `/healthz`；Nginx 使用 `/healthz`，并对该路径免认证。

**配置：**

- **镜像**：Temporal Server `1.32.2`、Temporal Admin Tools `1.32.2`、Temporal UI `2.59.0`、Nginx `1.31.7-alpine-slim` 和 PostgreSQL `16.4-alpine`
- **Web UI 凭据**：`ui_username` 默认为 `admin`；`ui_password` 为必填项且没有默认值
- **容器与 Service 端口**：Temporal gRPC `7233`；Web UI `8081`；Nginx `8080`；公网 Service `80`
- **公网路由**：通过 HTTPS Ingress 访问 `https://<生成域名>/`
- **CORS 来源**：Web UI 允许生成的公网 HTTPS 域名
- **数据库**：`temporal` 保存执行状态，`temporal_visibility` 保存可见性记录
- **PostgreSQL 连接**：主机、端口、用户名和密码来自 KubeBlocks 自动生成的 `-pg-conn-credential` Secret
- **Temporal 地址**：Web UI 使用服务端回环地址；内部 Service 为 `<应用名>-grpc.<命名空间>.svc:7233`
- **Temporal 命名空间**：引导 Job 在缺失时创建 `default` 命名空间
- **Schema 契约**：从匹配的 `temporalio/admin-tools:1.32.2` 镜像应用 PostgreSQL v12 Schema
- **运行时隔离**：Temporal 与 admin-tools 使用 UID/GID `1000`；Nginx 使用 UID/GID `101`；PostgreSQL 初始化工具使用 UID/GID `70`；禁止提权并移除 Linux capabilities
- **持久化**：PostgreSQL 持有唯一持久化应用卷；服务端、UI 和 Nginx 运行文件保留在容器镜像或容器可写文件系统
- **部署行为**：`Recreate` 策略和单副本保持单服务拓扑，并避免替换期间出现两个不兼容服务端进程
- **首次启动**：PostgreSQL 启动，`pg-init` Job 创建两个数据库，Schema 初始化完成，服务端通过健康检查，随后创建 `default` 命名空间

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Temporal Server | 200m | 2 | 204Mi | 2048Mi | 无 |
| Temporal UI | 50m | 500m | 51Mi | 512Mi | 无 |
| Nginx 网关 | 50m | 200m | 12Mi | 128Mi | 无 |
| `wait-for-schema` 初始化 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| `schema-init` Job | 100m | 1 | 51Mi | 512Mi | 无 |
| `namespace-init` Job | 50m | 500m | 25Mi | 256Mi | 无 |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |

该配置为四服务合一的 Temporal 进程、Schema 工具和 Web UI 预留启动余量，同时保持引导容器轻量。在线上以十批提交 100 个 Workflow 的突发测试中，Temporal Server 峰值约为 57m CPU 和 100Mi 内存，Web UI 为 6m 和 16Mi，Nginx 为 4m 和 25Mi，PostgreSQL 为 11m 和 185Mi。Nginx 的 12Mi 和 PostgreSQL 的 51Mi 请求遵循 Sealos 基线，128Mi 和 512Mi 限制覆盖实测峰值。限制值为更大的 History 和高并发留出空间；调整 Schema 版本、命名空间数量或 Workflow 规模后，应重新验证启动时间和内存。

## 为什么在 Sealos 上部署 Temporal？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将部署、网络、存储和运维整合在一个界面中。在 Sealos 上部署 Temporal 可以获得：

- **一键部署持久化执行平台**：同时创建 Temporal Server、Web UI、认证、PostgreSQL、引导 Job 和 HTTPS。
- **托管数据持久化**：使用 KubeBlocks PostgreSQL、Sealos 持久存储和自动生成的私有凭据。
- **内部 gRPC 端点**：工作空间内 Worker 通过内部 Frontend Service 连接。
- **受保护的 Web 控制台**：通过 Basic Authentication 和公网 HTTPS 证书发布 Temporal Web UI。
- **运维可观测性**：在 Canvas 或 Sealos AI 对话框中检查 Pod、日志、数据库集群、存储卷和资源使用。
- **按量使用资源**：在应用和数据库资源卡中调整 CPU、内存和 PostgreSQL 存储。

## 部署指南

1. 打开 [Temporal 模板](https://sealos.io/products/app-store/temporal)，点击 **Deploy Now**。
2. 检查生成的应用名称和公网域名。设置 `ui_username` 和强密码 `ui_password`。
3. 提交部署并等待完成，通常需要 2-3 分钟。首次启动在镜像拉取、PostgreSQL 和 Schema Job 完成时需要更长时间。
4. 打开生成的公网 URL，输入配置的 Basic Authentication 用户名和密码。
5. 打开 `default` 命名空间，确认 Workflow 列表和命名空间控件可以加载。

### 登录与访问

公网 Web UI 使用 HTTP Basic Authentication。配置的 `ui_username` 和 `ui_password` 是所有浏览器会话的凭据。模板不会在 UI 内创建独立的 Temporal 账号。

用户名中不要包含 `:` 或换行符。保持 `ui_password` 非空。轮换凭据时，同时更新两个输入并应用部署变更；Pod 会重新创建，Nginx 认证文件也会重新生成。

`/healthz` 路径免认证，供 Kubernetes 探针使用，只返回健康响应。其他所有路径都要求 Basic Authentication。

### 连接 Worker 与 SDK

同一命名空间中的应用连接：

```text
<应用名>-grpc.<命名空间>.svc:7233
```

例如，在 Worker Deployment 中设置 `TEMPORAL_ADDRESS=temporal-abcd1234-grpc.ns-example.svc:7233`。默认使用 `default` 命名空间；通过 Temporal CLI 创建额外命名空间后也可以切换。

gRPC Frontend 保持在集群内部。公网 Ingress 仅提供 Web UI。需要外部 Worker 网络时，应按照安全模型增加 TCP 暴露，并配置 Temporal TLS 或 Authorizer。

## 使用 Temporal

Web UI 提供命名空间选择、Workflow 搜索、执行历史、Event History、调用栈、待处理 Activity、Schedule、Task Queue，以及 Signal、Cancel、Terminate、Reset 等 Workflow 控制能力。Worker 注册 Workflow Type 和 Task Queue 后，可以从 UI 或 SDK 启动 Workflow。

Web UI 从 Temporal Server 读取执行状态。Worker 通过内部 gRPC Service 连接并轮询 Task Queue。Temporal Server 将执行状态和可见性状态保存到 PostgreSQL，因此浏览器刷新、Web UI 重启或应用 Pod 替换后，已完成的工作流进度仍然保留。

本地客户端可以通过连接 gRPC Service 的 `temporal` CLI 执行命名空间、搜索属性、集群和批量操作。升级时保持 Server 与 admin-tools 镜像版本一致。

## 存储与备份

PostgreSQL 保存 Workflow 执行状态、可变状态、事件、任务队列、命名空间记录和可见性数据。1Gi `openebs-backup` 持久卷在 Temporal Pod 替换和 Web UI 变更后仍然保留。

在服务端升级和重大 Workflow 变更前后，使用 KubeBlocks 快照或 `pg_dump` 备份 PostgreSQL。`temporal` 与 `temporal_visibility` 两个数据库构成一个逻辑备份集。备份时应同时保存自动生成的 PostgreSQL 连接 Secret。

Temporal Server 与 Web UI 容器将运行文件放在持久存储之外。需要恢复时，使用固定版本镜像和数据库备份重新创建即可。

## 扩缩容

这个模板使用一个应用副本。单 Temporal 进程在多个内部服务之间共享 Schema、命名空间状态和 PostgreSQL 存储，Deployment 使用 `Recreate` 策略。

支持的扩缩容方式是垂直扩缩容。History 数据量、并发 Workflow 数量、Task Queue 活动或 Web UI 流量增加时，将 Temporal Server 内存限制提高到 `2048Mi` 以上。持续出现启动或重放限流时提高 CPU 限制。PostgreSQL 的 CPU、内存和存储可以独立调整。

需要水平生产扩展时，使用 Temporal 的独立 Frontend、History、Matching 和 Worker 服务拓扑，并配置高可用 PostgreSQL。存储压力出现前，在 Sealos 数据库资源卡中扩展存储卷。

## 故障排查

### 应用 Pod 停留在 `Init`

检查 `wait-for-schema` 容器。`pg-init` 和 `schema-init` Job 必须完成，两个数据库都必须包含版本化 Temporal Schema 表。Job 失败时，先检查日志和 PostgreSQL Cluster 状态，再重启应用。

### `schema-init` 报告 Schema 版本错误

Job 会检测未版本化数据库，先初始化 `0.0` Schema，再应用版本化文件。确认 admin-tools 镜像与服务端版本一致，并确认两个数据库连接都使用自动生成的 KubeBlocks 凭据 Secret。修复原因后删除失败的 Job，下一次部署会重新创建。

### 浏览器收到 HTTP 401

对照输入检查 Basic Authentication 用户名和密码，并确保用户名中不包含冒号。修改任一值后更新部署并刷新页面。`/healthz` 按设计免认证，不能用于确认密码。

### Nginx 返回 HTTP 502 或 503

检查 `temporal-ui` 容器的 `/healthz` 就绪状态，以及 Temporal Server 的 `7233` 端口启动探针。Web UI 依赖同 Pod 中的服务端进程。重启 Deployment 前，先检查服务端日志中的 PostgreSQL 连接或 Schema 错误。

### `namespace-init` 无法创建命名空间

在同一命名空间的调试 Pod 中针对内部 gRPC Service 运行 `temporal operator cluster health`。确认 `<应用名>-grpc` Service 具有 Ready 端点并监听 `7233` 端口。Job 会重试命名空间创建，并在 `default` 已存在时返回成功。

### Worker 无法连接 Temporal

使用完整内部地址 `<应用名>-grpc.<命名空间>.svc:7233`。其他命名空间的 Worker 需要跨命名空间路由或复制 Service；公网 Web UI Ingress 承载浏览器流量和 Web UI 代理，HTTP 端口用于认证控制台。

### Workflow 保留旧的可见性结果

Temporal 可见性记录保存在 PostgreSQL，并依赖服务端正常处理。确认 `temporal` 和 `temporal_visibility` Schema 都是当前版本，且 `default` 命名空间出现在 Web UI 中。数据被 Temporal 之外的操作删除时，使用匹配的数据库备份恢复。

### 获取帮助

- [自托管部署指南](https://docs.temporal.io/self-hosted-guide/deployment)
- [小型自托管部署](https://docs.temporal.io/self-hosted-guide/small-deployment)
- [Temporal Server 配置参考](https://docs.temporal.io/references/configuration)
- [Temporal 社区论坛](https://community.temporal.io/)
- [Temporal GitHub Issues](https://github.com/temporalio/temporal/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Temporal Server 和 Temporal UI 使用 [MIT 许可证](https://github.com/temporalio/temporal/blob/main/LICENSE)。官方部署示例使用 [MIT 许可证](https://github.com/temporalio/samples-server/blob/main/LICENSE)。PostgreSQL、Nginx 和 KubeBlocks 分别遵循各自许可证。这个 Sealos 模板遵循 templates 仓库许可证。
