# 在 Sealos 上部署和托管 LogTide

LogTide 是一个自托管的可观测性平台与 SIEM，统一管理日志、Trace 和 Metric，并提供搜索、实时追踪、告警、Sigma 检测、可用性监控和硬件健康。本 Sealos 模板运行 LogTide 1.8.2，包含 nginx、KubeBlocks PostgreSQL/TimescaleDB 集群、后台 Worker、自动生成的凭据和公网 HTTPS 入口。

![LogTide 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/logtide/website-screenshot.webp)

## 关于托管 LogTide

LogTide 为工程、SRE 和安全团队提供一个统一工作区，用于查看应用日志、分布式 Trace、Metric、错误分组、事件、告警和安全检测。界面包含带查询语言的日志浏览器、分面过滤器、保存的搜索、实时追踪、仪表盘、项目级 API Key 和多组织访问。

本模板创建五个长期运行的 Pod：nginx 入口 Deployment、前端 Deployment、后端 API Deployment、Worker Deployment，以及运行 TimescaleDB 的 KubeBlocks PostgreSQL Pod。一次性 `pg-init` Job 负责准备 `logtide` 数据库和所需扩展。nginx 将 `/api/`、`/health`、`/mcp` 和 `/v1/otlp` 转发到后端，其余请求转发到前端。

首个注册账号自动成为实例管理员，模板不预置管理员凭据。PostgreSQL 在 1Gi 卷中保存用户、组织、项目、API Key、日志、Trace、Metric、告警和审计数据。后端与 Worker 各自使用 1Gi 持久化卷保存 SIEM 富化缓存和 Source Map 上传，这些数据在 Pod 重建后保留。

## 常见使用场景

- **集中式应用日志**：采集服务、容器和 Agent 的日志，在浏览器工作区中搜索和过滤。
- **全栈可观测性**：把日志与分布式 Trace、Metric、会话数据、Web Vitals 和错误分组关联起来。
- **安全监控与 SIEM**：应用 Sigma 规则，查看检测事件、审计活动和调查安全事件。
- **可用性与基础设施健康**：在应用遥测之外监控 Endpoint、状态页、主机和硬件指标。
- **隐私优先运维**：遥测数据保留在自己的命名空间内，完全控制保留期、访问权限和数据库存储。
- **多项目团队**：通过组织、项目、API Key 和项目级保留策略区分应用与环境。

## 托管 LogTide 的依赖

模板提供 nginx、前端、后端、Worker、PostgreSQL/TimescaleDB、自动生成的 API 与数据库凭据、健康探针、HTTPS Ingress 和 Sealos App 入口。命名空间需要容纳五个长期运行的 Pod、一个短时初始化 Job，声明限额合计最高 `3` CPU 和 `1.75Gi` 内存，以及 `3Gi` 持久化存储。

LogTide 使用模板内置服务即可运行，无需外部数据库、Redis 或对象存储。模板未配置 SMTP，因此邮件通知、邀请和密码找回功能在补充 SMTP 设置前保持禁用。公网入口必须能被所有发送日志、Trace 或 Metric 的服务访问。

### 部署依赖

- [LogTide 官方网站](https://logtide.dev) - 产品介绍、云服务、截图和功能概览
- [LogTide 文档](https://logtide.dev/docs) - 安装、部署、SDK、API 和运维指南
- [自托管部署指南](https://logtide.dev/docs/deployment) - Docker Compose 拓扑、环境变量和部署选项
- [LogTide GitHub 仓库](https://github.com/logtide-dev/logtide) - 源码、Release、Issue 和贡献指南
- [LogTide 1.8.2 Release](https://github.com/logtide-dev/logtide/releases/tag/v1.8.2) - 本模板使用的上游版本
- [官方精简 Compose 拓扑](https://github.com/logtide-dev/logtide/blob/v1.8.2/docker/docker-compose.simple.yml) - PostgreSQL/TimescaleDB、后端、Worker 和前端的依赖关系
- [后端容器镜像](https://hub.docker.com/r/logtide/backend) - 已发布的 API 与 Worker 镜像标签
- [前端容器镜像](https://hub.docker.com/r/logtide/frontend) - 已发布的 Web 镜像标签
- [LogTide GitHub Issue](https://github.com/logtide-dev/logtide/issues) - 上游缺陷报告与支持
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **nginx Deployment 与 ConfigMap**：一个 `1.31.9-alpine` nginx 副本；ConfigMap 挂载 `/etc/nginx/conf.d/default.conf`，将 `/api/`、`/health`、`/mcp` 和 `/v1/otlp` 转发到后端，将 `/` 转发到前端，支持 WebSocket 升级，并为应用响应头设置 64k 代理缓冲区。
- **前端 Deployment**：一个官方 LogTide 前端容器，监听 `3000` 端口；接收 `ORIGIN` 和 `PUBLIC_API_URL`，提供仪表盘、引导、认证和文档链接。
- **后端 Deployment**：一个官方 LogTide 后端容器，监听 `8080` 端口；启动时执行数据库迁移，提供 REST API、写入端点、实时追踪、MCP 和 OTLP 接收器。
- **后端 init 容器**：`wait-for-postgres` 通过 KubeBlocks 连接 Secret 轮询 `logtide` 数据库，最多等待六分钟。
- **Worker Deployment**：一个官方 LogTide 后端容器，以 `worker` 参数启动；运行 graphile-worker 任务，包括告警、Sigma 检测、事件聚合、保留期清理、通知、Webhook、日志管道和摘要生成。
- **Worker init 容器**：同样的 `wait-for-postgres` 门禁确保数据库可达后才启动 Worker。
- **KubeBlocks PostgreSQL 集群**：PostgreSQL 16.16 与 TimescaleDB 2.20.0，一个副本，数据目录使用 1Gi 卷，启用 `timescale` 许可证，并包含供 KubeBlocks 管理的 ServiceAccount、Role 和 RoleBinding。
- **`pg-init` Job**：等待 PostgreSQL 就绪，在缺失时创建 `logtide` 数据库，并安装 `timescaledb`、`uuid-ossp` 和 `pgcrypto` 扩展。
- **可写数据卷**：后端与 Worker 各自在 `/app/packages/backend/data` 挂载独立的 1Gi PersistentVolumeClaim，用于 GeoLite2、IPsum、NetAPI 缓存和 Source Map。
- **应用 Service**：ClusterIP Service 在命名空间内暴露 nginx `80`、前端 `3000`、后端 `8080`，以及 KubeBlocks PostgreSQL `5432` 和 pgbouncer `6432` 端口。
- **根路径 Ingress**：为 `/` 发布 `https://<app_host>.<Sealos 域名>`，启用 TLS、`32m` 请求体限制、64k 请求头缓冲区、300 秒代理超时和静态资源 30 天缓存。
- **Sealos App 入口**：通过 `app.sealos.io/v1` 链接从 Launchpad 和 Desktop 打开生成的 HTTPS 地址。
- **安全上下文**：后端、Worker 和前端以 UID/GID `1000` 运行，使用 `RuntimeDefault` seccomp，禁用权限提升并丢弃全部能力；nginx 禁用权限提升；PostgreSQL 使用 KubeBlocks Spilo 的安全模型。

**配置：**

- **镜像**：后端 `logtide/backend:1.8.2@sha256:e6889face3c6c7c4e00e0ff50c2529d32e08f6d98de978eb5fab45765c6dadc1`；前端 `logtide/frontend:1.8.2@sha256:5c7274d521da9eebf433c173bf18e6301100ec09e2abe6c865b5fd1f526a2897`；nginx `nginx:1.31.9-alpine@sha256:fb4658584bd9a916ffb6f6e365f97c25cfdb2923801f551ea08356e695f14ff7`。
- **数据库镜像**：`ghcr.io/yangchuansheng/spilo:16.16.0-timescale-2.20`，包含 PostgreSQL 16.16 和支持 TSL 许可证的 TimescaleDB 2.20.0。LogTide 对压缩 hypertable 的外键约束需要 TimescaleDB 2.20。
- **生成的默认值**：`app_name` 和 `app_host` 使用 `logtide-<random>`；`api_key_secret` 是自动生成的 64 位十六进制字符串。
- **数据库凭据**：KubeBlocks 创建 `-pg-conn-credential` Secret，包含 host、port、username 和 password；模板使用 `postgres` 账号和 `logtide` 数据库。
- **公网地址**：`FRONTEND_URL`、`ORIGIN`、Ingress 主机和 App 入口均使用 `https://<app_host>.<Sealos 域名>`。
- **端口与路由**：nginx `80/tcp` 对外公开；前端 `3000/tcp`、后端 `8080/tcp`、PostgreSQL `5432/tcp` 和 pgbouncer `6432/tcp` 仅在集群内使用。只有 nginx 通过 Ingress 暴露。
- **存储引擎**：`STORAGE_ENGINE=timescale`；通过 Spilo 配置注入 `timescaledb.license=timescale`。
- **认证方式**：注册开放。首个在 `/register` 创建的账号成为管理员，后续账号为普通用户。
- **API Key**：每个项目获得一个 `lp_` 开头的 API Key，在引导流程中只显示一次；写入请求使用 `X-API-Key` 请求头。
- **邮件行为**：SMTP 变量未设置，因此邮件验证、邀请、告警邮件和密码找回投递保持禁用。
- **内部日志**：`INTERNAL_LOGGING_ENABLED=false` 避免自写入循环；如需启用，应先规划独立的内部项目。
- **数据库初始化**：`pg-init` Job 和后端迁移都会确保 TimescaleDB、`uuid-ossp` 和 `pgcrypto` 扩展存在。
- **持久化**：PostgreSQL、后端和 Worker 各使用一个 1Gi ReadWriteOnce 卷。
- **健康检查**：后端使用 HTTP `/health`；nginx 使用 `/nginx-health`；前端使用 `/`；`pg-init` Job 和应用 init 容器使用 `pg_isready` 与 SQL 检查。
- **时区**：时间戳以 UTC 存储，并按浏览器选择的时区显示；本次实测使用 UTC+8。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| nginx 容器 | 50m | 500m | 12Mi | 128Mi | - |
| 前端容器 | 50m | 500m | 12Mi | 128Mi | - |
| 后端容器 | 100m | 1 | 51Mi | 512Mi | 1Gi |
| Worker 容器 | 50m | 500m | 51Mi | 512Mi | 1Gi |
| `wait-for-postgres` init 容器 | 50m | 500m | 12Mi | 128Mi | - |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | - |
| PostgreSQL 16.16 / TimescaleDB 2.20.0 | 50m | 500m | 51Mi | 512Mi | 1Gi |

Sealos 线上验证完成了首个管理员注册、创建组织 `Sealos QA` 和项目 `Production`、签发 API Key、写入 3,000+ 条日志、验证搜索与分面过滤、开启实时追踪接收新的错误日志，并确认后端 Pod 重建后数据仍然存在。实测占用约为后端 `232Mi`、Worker `216Mi`、PostgreSQL `197Mi`、前端 `26Mi`、nginx `25Mi`。资源调整后五个 Pod 保持 Ready，未出现 OOM 或持续重启。

## 为什么在 Sealos 上部署 LogTide？

- **一键可观测性栈**：通过一个模板创建公网入口、前端、API、Worker、PostgreSQL/TimescaleDB、凭据和 HTTPS 路由。
- **托管数据库生命周期**：KubeBlocks 自动创建 PostgreSQL、生成连接 Secret，并把数据库放在应用所在命名空间。
- **持久化遥测数据**：用户、项目、API Key、日志、Trace、Metric、告警和安全事件在 Pod 重建后保留。
- **公网写入端点**：任何服务都可以通过 Sealos 生成的证书和域名发送日志。
- **实测资源画像**：初始 CPU 和内存值经过注册、引导、写入、搜索、实时追踪和持久化验证。
- **Kubernetes 运维能力**：可从 Canvas 或 Sealos AI 对话框检查 Pod、Job、Service、Ingress、PVC、KubeBlocks 资源和日志。
- **按量付费容量**：通过资源卡片调整工作负载资源，并随遥测数据增长扩展 PostgreSQL 卷。
- **数据自主可控**：在自己的命名空间内运行完整的可观测性和 SIEM 流程。

## 部署指南

1. 打开 [LogTide 模板](https://sealos.io/products/app-store/logtide)，点击 **Deploy Now**。
2. 保留自动生成的应用名和主机名，然后提交部署。
3. 典型部署在 2-3 分钟内完成；首次部署在拉取 PostgreSQL 镜像时可能多花几分钟。打开 Canvas 查看五个 Pod、`pg-init` Job、Service、Ingress、PVC 和 KubeBlocks 集群。
4. 等待 nginx、前端、后端、Worker 和 PostgreSQL 集群进入 Ready。
5. 打开 `https://<app-host>/register` 创建首个账号，该账号自动成为实例管理员。
6. 完成引导：填写组织名称、首个项目名称，并复制只显示一次的 API Key。
7. 使用引导页提供的 cURL 示例发送一条测试日志，然后打开 **Logs** 确认记录出现。
8. 在仪表盘中配置更多项目、告警和 SDK 集成。

## 访问与首次登录

入口为 `https://<app-host>`，注册页为 `/register`，登录页为 `/login`。模板不预置管理员凭据。后端仅在显式设置 `INITIAL_ADMIN_*` 变量时读取初始管理员；本模板未设置这些变量，因此首个注册用户成为管理员。

首次登录步骤：

1. 打开 `https://<app-host>/register`。
2. 输入名称、邮箱和至少 12 位密码。密码强度使用 zxcvbn 评估，建议使用多个不相关单词组成的长口令。
3. 点击 **Create account**。首个账号自动获得管理员角色。
4. 完成引导：填写组织名称和首个项目名称，点击 **Create workspace**。
5. 在 **Connect your first app** 步骤复制 API Key。该 Key 只显示一次，离开页面后无法再次查看。
6. 使用 cURL 发送测试日志，页面显示 `Received logs` 后点击 **Continue**。
7. 打开 **Logs** 搜索已写入的记录，开启 **Live tail** 并确认新事件实时到达。
8. 退出后在 `/login` 重新登录，确认账号持久存在。

密码找回依赖邮件投递。本模板未配置 SMTP，因此找回邮件不会发送。如需使用邮件找回和通知，请先为后端和 Worker 配置 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASS` 和 `SMTP_FROM`。

### 写入示例

```bash
curl -X POST "https://<app-host>/api/v1/ingest" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: lp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" \
  -d '{"logs":[{"time":"2026-12-14T02:00:00.000Z","level":"info","service":"checkout","message":"Sealos QA hello from LogTide"}]}'
```

请求成功时返回 `{"received":1,"timestamp":"..."}`。`time` 字段接受 ISO 8601 时间戳，`service` 值会出现在日志浏览器的分面过滤器中。

## 使用 LogTide

- **日志浏览器**：使用 `level:error service:checkout` 等字段过滤条件搜索，应用分面过滤，保存搜索，并在表格与终端视图之间切换。
- **实时追踪**：无需刷新页面即可把新事件流入当前视图。
- **Trace 与 Metric**：查看分布式 Trace、Span 耗时和 Metric 序列，并按项目设置保留期。
- **错误分组**：聚合重复异常、查看堆栈，并关联受影响的会话。
- **告警与事件**：创建阈值或查询告警、路由通知，并把相关事件聚合为事件单。
- **安全能力**：应用 Sigma 规则、查看检测事件、审计用户活动并导出发现。
- **可用性与硬件**：监控 Endpoint、状态页、主机健康、磁盘、CPU、内存和网络指标。
- **MCP 与 OTLP**：通过 MCP 连接 AI Agent，并向 `/v1/otlp` 发送 OpenTelemetry 数据。

## 扩缩容

模板运行一个 nginx、前端、后端、Worker 和 PostgreSQL 副本。PostgreSQL 使用 ReadWriteOnce 卷，后端在启动时执行迁移，Worker 消费共享的 PostgreSQL 队列。这是一个经过验证的单写入部署，迁移和队列行为可预测。

前端和 nginx 无状态，可通过资源卡片纵向扩容。后端横向扩容需要评估会话亲和性、实时追踪连接、队列并发和迁移归属。当 graphile-worker 队列吞吐成为瓶颈时，可以增加 Worker 副本；迁移运行期间保持后端单副本。PostgreSQL 保持单主和 ReadWriteOnce 卷；在扩展数据库前，应切换到经过评估的 KubeBlocks 高可用拓扑。

每个工作负载都可以通过资源卡片纵向扩缩容。实测配置为：后端请求 `100m` CPU 和 `51Mi` 内存，限制 `1` CPU 和 `512Mi` 内存；Worker 请求 `50m` CPU 和 `51Mi` 内存，限制 `500m` CPU 和 `512Mi` 内存；前端请求 `50m` CPU 和 `12Mi` 内存，限制 `500m` CPU 和 `128Mi` 内存。大批量迁移或写入前应提高后端内存；Sigma 富化或 GeoLite2 处理出现峰值时应提高 Worker 内存。

PostgreSQL 初始为 1Gi。随着日志、Trace、Metric 和审计数据保留期增长，应扩展该卷；TimescaleDB 压缩会让旧数据块保持紧凑，因此请按最长保留窗口规划容量。后端和 Worker 各有 1Gi 卷，用于富化缓存和 Source Map；上传的 Source Map 或缓存数据接近容量时应扩展对应卷。

## 故障排查

### `/login` 或 `/register` 返回 HTTP 502 与 `upstream sent too big header`

内层 nginx 代理缓冲区不足以承载应用的响应头。本模板设置了 `proxy_buffer_size 64k`、`proxy_buffers 8 64k` 和 `proxy_busy_buffers_size 128k`。修改缓冲区后请确认 ConfigMap 已渲染并重启 nginx：

```bash
kubectl get configmap -n <namespace> <app-name> -o yaml | grep -A3 proxy_buffer
kubectl rollout restart deployment/<app-name> -n <namespace>
```

### 后端或 Worker 崩溃并报 `EACCES: permission denied, mkdir '/app/packages/backend/data/geolite2'`

LogTide 会在 `process.cwd()/data` 下初始化 SIEM 富化缓存。后端和 Worker 都必须在 `/app/packages/backend/data` 挂载可写卷。本模板挂载独立的 1Gi PersistentVolumeClaim，并设置 `fsGroup: 1000`。确认卷和 `securityContext`：

```bash
kubectl get deployment -n <namespace> <app-name>-backend -o yaml | grep -A4 volumeMounts
kubectl get deployment -n <namespace> <app-name>-worker -o yaml | grep -A4 volumeMounts
kubectl logs -n <namespace> deployment/<app-name>-backend --tail=100
```

### 迁移失败并报 `column "organization_id" must be used for segmenting`

LogTide 会在压缩 hypertable 上创建外键约束，需要 TimescaleDB 2.20 或更新版本。本模板使用包含 PostgreSQL 16.16 和 TimescaleDB 2.20.0 的 Spilo 镜像，并设置 `timescaledb.license=timescale`。确认镜像和许可证：

```bash
kubectl get cluster -n <namespace> <app-name>-pg -o yaml | grep -E 'image:|timescaledb.license'
kubectl exec -n <namespace> <postgres-pod> -c postgresql -- \
  psql -U postgres -d logtide -c "SHOW timescaledb.license"
```

预期输出为 `timescale`。如果输出为 `apache`，或镜像中的 TimescaleDB 为 2.14，请先更换 PostgreSQL 组件镜像再重试迁移。

### PostgreSQL 集群一直处于 `Creating`，但 Pod 显示 `4/4 Running`

KubeBlocks 会把运行中的容器镜像与 ComponentSpec 中的镜像进行匹配。仅使用 digest 的镜像引用可能被运行时报告为裸 config digest，导致就绪匹配失败。请使用 **配置** 一节中的 tag 引用，并确认 InstanceSet 报告可用副本：

```bash
kubectl get instanceset -n <namespace> <app-name>-pg-postgresql \
  -o jsonpath='{.status.availableReplicas}{"/"}{.status.replicas}{"\n"}'
```

### 日志已写入，但日志浏览器没有结果

检查当前选中的项目和查询时间范围，然后确认后端和 Worker 日志中出现写入和管道任务：

```bash
kubectl logs -n <namespace> deployment/<app-name>-backend --tail=100 | grep -i ingest
kubectl logs -n <namespace> deployment/<app-name>-worker --tail=100 | grep -i -E 'log-pipeline|Completed task'
```

确认 API Key 属于当前选中的项目，且请求返回 HTTP `200`。返回 `401` 表示 Key 无效或已被撤销，请在项目设置中重新创建。

### 获取帮助

- [LogTide 文档](https://logtide.dev/docs)
- [自托管部署指南](https://logtide.dev/docs/deployment)
- [LogTide GitHub Issue](https://github.com/logtide-dev/logtide/issues)
- [LogTide GitHub Discussions](https://github.com/logtide-dev/logtide/discussions)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

LogTide 使用 [GNU Affero General Public License v3.0](https://github.com/logtide-dev/logtide/blob/v1.8.2/LICENSE) 许可证。修改、分发或运营该应用前，请阅读上游许可证。
