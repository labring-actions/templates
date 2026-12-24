# 在 Sealos 上部署和托管 AiSOC

AiSOC 是一款开源自托管 AI 安全运营中心（SOC），集成告警研判、MITRE ATT&CK 调查、免 API 密钥的确定性 Agent 流水线与可回放决策账本。本 Sealos 模板以单副本 StatefulSet 部署精简版 `v24.5.0` 核心四件套（`aisoc-web`、`aisoc-core-api`、`aisoc-agents` 与 `aisoc-realtime`），底层接入 KubeBlocks PostgreSQL `16.4.0` 与 Redis `7.2.7`，自动完成数据库迁移、Fernet 密钥生成与初始管理员创建。

![AiSOC 英文官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/aisoc/website-screenshot.webp)

## 关于 AiSOC 托管

参考上游精简部署架构（`infra/fly/README.md`），模板在单个 StatefulSet 内同 Pod 运行四个摘要固定的 `v24.5.0` 容器：`aisoc-web`（Next.js 控制台，端口 `3000`）、`api`（FastAPI 核心接口，端口 `8000`）、`agents`（LangGraph 编排器，端口 `8084`，启用 `deterministic` 离线模式）和 `realtime`（WebSocket 网关，端口 `4000`）。`migrate-and-bootstrap` 初始化容器会在 `/opt/aisoc/keys/credential.key` 生成持久化 32 字节 urlsafe-base64 Fernet 密钥，执行 `python -m app.scripts.run_migrations` 并通过 `python -m app.scripts.bootstrap_admin --password-stdin` 创建初始管理员。KubeBlocks PostgreSQL `16.4.0`（经 `pg-init` Job 建库）通过 `aisoc_app` 运行时角色强制启用行级安全策略（RLS），KubeBlocks Redis `7.2.7`（`replication` 拓扑）提供缓存、队列与发布订阅。

Sealos 线上实测确认 `182` 条 PostgreSQL `16.4.0` 迁移顺利创建 `226` 张表，`admin@example.com` 成功初始化为活跃管理员，浏览器登录后进入 `/onboarding`（`Get started | AiSOC`），访问 `/alerts`、`/cases`、`/threat-intel` 与 `/settings` 均正常响应，零重启、零 OOM。最终定档实测：`aisoc-web` 内存 `98.6MiB`（`2` CPU 下限流 `0/61 = 0.00%`），`api` 内存 `244.6MiB`（`1` CPU 下限流 `1/143 = 0.70%`），`agents` 内存 `145.1MiB`（`1` CPU 下限流 `1/121 = 0.83%`），`realtime` 内存 `25.8MiB`（`1` CPU 下限流 `5/98 = 5.10%`）。

## 常见使用场景

- **自托管告警研判与案件台**：在带 HTTPS 登录鉴权的单一工作台集中管理告警、调查队列、案件与 MITRE 覆盖视图。
- **免密钥确定性 AI 体验**：借助 `AISOC_AGENT_MODE=deterministic`，无需外部 LLM 密钥即可完整体验调查流程。
- **可审计安全决策账本**：统一回看每一步智能体研判、检测规则与合规面板。
- **API 与 WebSocket 自动化**：在同一个 Sealos 域名下通过 `/api/v1/*` 和 `/ws/*` 对接外部工作流。

## AiSOC 托管依赖

- 一个可调度单副本 StatefulSet（`web` `2/256Mi`、`api` `1/512Mi`、`agents` `1/256Mi`、`realtime` `1/128Mi`）、KubeBlocks PostgreSQL `16.4.0`（`500m/512Mi`、`1Gi`）、KubeBlocks Redis `7.2.7` 主从拓扑（`redis` 与 `sentinel` 各 `500m/512Mi` 与 `1Gi`）以及一块 `1Gi` `openebs-backup` PVC（`/opt/aisoc/keys`）的 Sealos 工作空间。
- `admin_email` 需使用合法域名邮箱（例如 `admin@example.com`；Pydantic `EmailStr` 会拒绝 `.local`、`.test` 与 `.invalid`）。

### 部署依赖

- [AiSOC 官方文档](https://beenuar.github.io/AiSOC/) - 产品介绍、架构说明与运维手册。
- [AiSOC GitHub 仓库](https://github.com/beenuar/AiSOC) - 源码、发行版本与镜像构建。
- [AiSOC 精简部署参考](https://github.com/beenuar/AiSOC/blob/main/infra/fly/README.md) - 基于 PostgreSQL 与 Redis 的官方四服务拓扑。

## 实现细节

### 架构组件

- **StatefulSet（`${{ defaults.app_name }}`）**：同 Pod 部署 `aisoc-web`（`3000`）、`api`（`8000`）、`agents`（`8084`）和 `realtime`（`4000`），前置 `migrate-and-bootstrap` 初始化容器。
- **建库任务（`${{ defaults.app_name }}-pg-init`）**：使用 `postgres:16.4-alpine` 幂等创建 `aisoc` 数据库。
- **PostgreSQL（`${{ defaults.app_name }}-pg`）**：KubeBlocks `postgresql-16.4.0` 单副本集群（`1Gi` `openebs-backup`）。
- **Redis（`${{ defaults.app_name }}-redis`）**：KubeBlocks `redis-7.2.7` 主从集群（`redis` 与 `redis-sentinel` 各挂 `1Gi` `openebs-backup`）。
- **ConfigMap（`${{ defaults.app_name }}`）**：提供 `/opt/aisoc/api-start.sh` 与 `/opt/aisoc/agents-start.sh`，运行时读取 `/opt/aisoc/keys/credential.key` 并拼接数据库连接串。
- **持久化卷（`vn-optvn-aisocvn-keys`）**：`1Gi` `openebs-backup` ReadWriteOnce 卷，持久化保存 `/opt/aisoc/keys/credential.key`。
- **Service（`${{ defaults.app_name }}`）**：单个 ClusterIP 转发 `80 -> 3000`、`8000 -> 8000`、`8084 -> 8084` 与 `4000 -> 4000`。
- **HTTP 与 WS Ingress（`${{ defaults.app_name }}`、`${{ defaults.app_name }}-ws`）**：首条规则路由 `/`（便于应用管理识别公网地址），`/api/v1` 与 `/auth` 指向 `api:8000`，`/api/v1/contextual`、`/api/v1/playbooks`、`/api/v1/hunt`、`/api/v1/hunts`、`/api/v1/copilot` 与 `/api/v1/explain` 指向 `agents:8084`，`/ws` 通过独立 WebSocket Ingress（`3600s` 超时）指向 `realtime:4000`。
- **App（`${{ defaults.app_name }}`）**：Sealos 桌面卡片，打开 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。

### 配置

- **镜像（`v24.5.0`）**：`ghcr.io/beenuar/aisoc-web:v24.5.0@sha256:d71ff592b89786f264064826f9970fb19356662491750225af4e64b7f3800f79`、`ghcr.io/beenuar/aisoc-core-api:v24.5.0@sha256:72165c71f4f26b032a42cf5dc2b644867fce6b0f7bb906615878932376c5cfb9`、`ghcr.io/beenuar/aisoc-agents:v24.5.0@sha256:3ff35d11c38efb65987360c3112007f0e2b6fe9788638c006dfc60586a4a309d`、`ghcr.io/beenuar/aisoc-realtime:v24.5.0@sha256:91010c46bfdc44b6787390eb50b0b329f46e810446018674148d7bac3c5a0bbc` 与 `public.ecr.aws/docker/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`。
- **用户输入**：`admin_email`（默认 `admin@example.com`）与 `admin_username`（默认 `admin`）。
- **自动生成默认变量**：`secret_key`、`jwt_secret`、`realtime_jwt_secret`、`realtime_internal_token`、`aisoc_service_token`、`aisoc_api_service_token`、`aisoc_agents_service_token`、`aisoc_internal_token`、`aisoc_approval_token_secret`、`metrics_token`、`aisoc_app_db_password` 与 `admin_password`。
- **生产安全基线**：`ENVIRONMENT=production`、`AISOC_DEV_MODE=0`、`AISOC_ALLOW_CLEARTEXT_DB=1`、`AISOC_AGENT_MODE=deterministic`，`AISOC_CORS_ORIGINS` 与 `ALLOWED_ORIGINS` 锁定当前 Sealos 域名，`PASSKEY_RP_ID` 匹配主机名。
- **健康探针**：`aisoc-web` 探测 HTTP `/`；`api` 与 `agents` 启动/就绪探测 HTTP `/readyz`、存活探测 `/health`；`realtime` 采用 `4000` 端口 TCP 探测（由于精简模式省略可选 Kafka，`/healthz` 会返回 `503`）。

### 资源分配

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | --- | --- | --- | --- | --- |
| 控制台（`${{ defaults.app_name }}`） | `200m` | `2` | `25Mi` | `256Mi` | 无状态 |
| 核心 API（`api`） | `100m` | `1` | `51Mi` | `512Mi` | 只读 `/opt/aisoc/keys` |
| 智能体（`agents`） | `100m` | `1` | `25Mi` | `256Mi` | 只读 `/opt/aisoc/keys` |
| 实时网关（`realtime`） | `100m` | `1` | `12Mi` | `128Mi` | 无状态 |
| 迁移初始化（`migrate-and-bootstrap`） | `100m` | `1` | `51Mi` | `512Mi` | `1Gi` `/opt/aisoc/keys`（`openebs-backup`） |
| 建库任务（`pg-init`） | `50m` | `500m` | `12Mi` | `128Mi` | 无状态 |
| PostgreSQL（`-pg`） | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi`（`openebs-backup`） |
| Redis（`-redis`） | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi`（`openebs-backup`） |
| Redis Sentinel（`-redis-sentinel`） | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi`（`openebs-backup`） |

Sealos 线上实测：`web` 为 `98.6MiB`（`2` CPU 下限流 `0/61 = 0.00%`），`api` 为 `244.6MiB`（`1` CPU 下限流 `1/143 = 0.70%`），`agents` 为 `145.1MiB`（`1` CPU 下限流 `1/121 = 0.83%`），`realtime` 为 `25.8MiB`（`1` CPU 下限流 `5/98 = 5.10%`），零 OOM、零重启。

## 为什么在 Sealos 上部署 AiSOC？

- **一键部署精简栈**：单个 [Sealos](https://sealos.io) 模板即可拉起四项核心服务、PostgreSQL `16.4.0`、Redis `7.2.7`、迁移初始化、Fernet 密钥与 HTTPS/WS 路由。
- **生产鉴权基线**：默认 `ENVIRONMENT=production`、`AISOC_DEV_MODE=0`，生成独立服务间令牌并通过 `aisoc_app` 角色启用行级安全。
- **离线免密钥可用**：默认 `AISOC_AGENT_MODE=deterministic`，无需付费大模型密钥即可体验核心工作流。
- **低请求按量计费**：四个运行时容器合计请求仅 `500m` CPU 与 `113Mi` 内存。

## 部署指南

1. 打开 [AiSOC 模板页](https://sealos.io/products/app-store/aisoc) 并点击 **Deploy Now**（立即部署）。
2. 保留或修改 `admin_email`（填写合法域名邮箱，如 `admin@example.com`）与 `admin_username`。
3. 镜像拉取完成后等待 2-3 分钟，确认 PostgreSQL `16.4.0`、Redis `7.2.7`、`pg-init`、`migrate-and-bootstrap` 及四个主容器均为 `1/1 Running`。
4. 在 Sealos 应用管理查看实例详情，从 `migrate-and-bootstrap` 初始化容器环境变量复制 `AISOC_ADMIN_PASSWORD`（也可在 `api` 容器内执行 `python -m app.scripts.bootstrap_admin --email <admin_email> --reset-password` 重置）。
5. 访问公网 HTTPS 地址（自动 `307` 跳转至 `/login`），输入 `admin_email` 与 `AISOC_ADMIN_PASSWORD` 登录并进入 **Get started** 引导页。

## 访问与安全

AiSOC 以 `ENVIRONMENT=production` 与 `AISOC_DEV_MODE=0` 运行，未登录访客跳转至 `/login`，受保护接口（如 `/api/v1/system/version`）返回 HTTP `401`。初始仅存在 `bootstrap_admin` 创建的管理员账号；首次登录后请修改密码并妥善备份 `/opt/aisoc/keys/credential.key` 以保证已加密连接器凭据持续可读。

## 使用 AiSOC

### 控制台主要入口

- **Get started（`/onboarding`）**：查看流水线状态并接入数据连接器。
- **Alerts 与 Cases（`/alerts`、`/cases`）**：处理告警研判、调查队列与可审计案件记录。
- **Threat Intel（`/threat-intel`）**：浏览威胁情报指标与 MITRE 覆盖视图。
- **Settings（`/settings`）**：管理用户、角色、双因素认证、连接器与可选大模型密钥。

## 存储与持久化

所有关系型数据、租户、用户、告警、案件及 `182` 条 `aisoc_schema_migrations` 迁移记录均保存在 KubeBlocks PostgreSQL `16.4.0`（`1Gi` `openebs-backup`）中；Redis `7.2.7` 负责缓存与消息分发；32 字节 urlsafe-base64 Fernet 密钥保存在 `1Gi` `/opt/aisoc/keys` ReadWriteOnce 卷中。

## 扩缩容

由于 `/opt/aisoc/keys` 采用 `ReadWriteOnce` 卷，本精简模板锁定单副本（`minReplicas: 1`、`maxReplicas: 1`）。如需承载大规模采集或完整 SIEM 工作负载，可参考上游完整 Compose/Helm 栈扩展 ClickHouse、Qdrant 与 Kafka，并将 `api` 和 PostgreSQL 限额提升至 `512Mi` 以上。

## 故障排查

### `realtime` 输出 `ECONNREFUSED localhost:9092` 或 `/api/v1/realtime/healthz` 返回 `404`

本精简模板参考官方 Railway/Fly 方案省略了 Kafka 与 ClickHouse。`realtime` 会在后台重试 Kafka 同时保持监听 TCP `4000`，因此探针采用 TCP 端口探测；`/api/v1/realtime/healthz` 当前透传路径至 `realtime:4000` 未做重写，浏览器实时连接走独立的 `/ws` WebSocket Ingress。

### `api` 日志提示 `lake migrations could not run`（`localhost:9000`）或 `ready_degraded`（`SchemaSkewed`）

未部署 ClickHouse 时，可选数据湖迁移警告属正常现象。核心 `182` 条 PostgreSQL 迁移（`226` 张表）已由 `migrate-and-bootstrap` 正常完成。

### 获取帮助

- [AiSOC 官方文档](https://beenuar.github.io/AiSOC/)
- [AiSOC GitHub Issues](https://github.com/beenuar/AiSOC/issues)
- [Sealos 官方文档](https://sealos.io/docs)

## 许可证

AiSOC 基于 [AGPL-3.0 许可证](https://github.com/beenuar/AiSOC/blob/main/LICENSE) 发布。
