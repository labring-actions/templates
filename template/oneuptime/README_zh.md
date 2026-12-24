# 在 Sealos 上部署和托管 OneUptime

OneUptime 是一款一体化开源可观测平台，集可用性监控、状态页、事件管理、值班排班、日志、指标与分布式追踪于一体。本 Sealos 模板部署摘要固定的社区版发布栈（`app`、`nginx`、`probe-1`、`global-runner`）、KubeBlocks 托管 PostgreSQL `16.4.0` 与 Redis `7.2.7`、单副本 ClickHouse `26.7.38.18` StatefulSet、自动数据库迁移以及带自动初始化主管理员账户的公网 HTTPS 入口。

![OneUptime 英文官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/oneuptime/website-screenshot.webp)

## 关于 OneUptime 托管

本部署创建一套 KubeBlocks `postgresql-16.4.0` 集群（由 `pg-init` Job 初始化 `oneuptimedb` 数据库）、一套 KubeBlocks `redis-7.2.7` 复制集群（`redis` + `redis-sentinel`）、一个单副本 ClickHouse `26.7.38.18` StatefulSet（`oneuptime` 库，内置 ClickHouse Keeper），以及一个四容器主 StatefulSet（`nginx`、`app`、`probe-1` 与 `global-runner`），共享三块 `1Gi` `openebs-backup` ReadWriteOnce 存储卷（`/run/oneuptime-secrets`、`/run/oneuptime-agent-secrets` 与 `/var/lib/oneuptime/telemetry-wal`）。四个业务容器同处一个 Pod 内，避免 `ReadWriteOnce` 多节点挂载冲突，内部通信走 `127.0.0.1`，对外仅通过 ClusterIP Service 与 HTTPS Ingress 暴露 Nginx 网关（`7849`）。

首次启动时，`init-secrets` 将密钥文件写入共享 PVC，`app` 自动执行 `1,389` 条 PostgreSQL 结构迁移与 `254` 条 ClickHouse 数据迁移，根据 `ONEUPTIME_FIRST_ADMIN_EMAIL` / `ONEUPTIME_FIRST_ADMIN_NAME` / `ONEUPTIME_FIRST_ADMIN_PASSWORD` 初始化主管理员账户，并写入内置全局 Runner 记录（`00000000-0000-0000-0000-000000000002`）。待 `app` 就绪后，`probe-1` 与 `global-runner` 自动完成注册并在各自 `/status/ready` 返回 HTTP `200`。

为适配非特权 Kubernetes 运行环境，模板精简了 Playwright `browser-runner` 与需 `NET_RAW` 权限的抓包能力。`app` 容器显式同时设置 `APP_PORT` 与 `PORT` 为 `'3002'`，确保 Node.js 进程稳定监听 `3002` 端口供 Nginx 与 `global-runner` 访问；`GLOBAL_RUNNER_KEY` 以环境变量直接注入，因为 `SeedBundledGlobalRunner` 直接读取 `process.env.GLOBAL_RUNNER_KEY` 而非 `*_FILE` 文件路径。

## 常见使用场景

- **网站与 API 可用性监控**：通过内置 `probe-1` 全局探针执行持续 HTTP、TCP 与状态检查。
- **公开状态页与事件响应**：在同一工作区发布服务健康页、追踪事件时间线并编排值班轮换。
- **OpenTelemetry 日志、指标与追踪**：依托内置 ClickHouse `26.7.38.18` 接收并查询可观测遥测数据。
- **自托管 Runbook 自动化**：通过内置 `global-runner`（`runnerId=00000000-0000-0000-0000-000000000002`）在沙箱中运行 JavaScript 自动化步骤。

## OneUptime 托管依赖

- 一个可调度 KubeBlocks PostgreSQL `16.4.0`、KubeBlocks Redis `7.2.7`（含 Sentinel）、ClickHouse `26.7.38.18`（限额 `1` CPU / `1024Mi`）及四容器主 StatefulSet（合计运行限额 `7` CPU / `1664Mi`），并提供七块 `1Gi` `openebs-backup` ReadWriteOnce 存储卷的 Sealos 工作空间。
- 如需发送邀请、密码重置与事件告警邮件，可在 **Admin Dashboard → Settings → Emails**（`/admin/settings/smtp`）中配置 SMTP。

### 部署依赖

- [OneUptime 官方网站](https://oneuptime.com) - 产品介绍与平台能力说明。
- [OneUptime GitHub 仓库](https://github.com/OneUptime/oneuptime) - 源码、发行版本与容器镜像。
- [OneUptime 官方文档](https://oneuptime.com/docs) - 自托管参考、监控、状态页与遥测接入指南。
- [OneUptime 快速启动 Compose 参考](https://github.com/OneUptime/oneuptime/blob/master/compose.quickstart.yml) - 上游单机拓扑与环境变量参考。

## 实现细节

### 架构组件

- **KubeBlocks PostgreSQL（`${{ defaults.app_name }}-pg`）**：托管 `postgresql-16.4.0` 集群（含 ServiceAccount/Role/RoleBinding 及 `1Gi` `openebs-backup` 卷），存储用户、项目、监控项、事件与状态页元数据。
- **PostgreSQL 初始化 Job（`${{ defaults.app_name }}-pg-init`）**：运行 `public.ecr.aws/docker/library/postgres:16.4-alpine` 等待数据库就绪并幂等创建 `oneuptimedb` 库。
- **KubeBlocks Redis（`${{ defaults.app_name }}-redis`）**：托管 `redis-7.2.7` 复制集群（`redis` + `redis-sentinel`，各 `1Gi`），承接 BullMQ 队列、分布式锁与缓存。
- **ClickHouse ConfigMap、StatefulSet 与 Service（`${{ defaults.app_name }}-clickhouse`）**：运行 `clickhouse/clickhouse-server:26.7.38.18`，内置 ClickHouse Keeper（`9181`/`9182`）、6 小时系统日志 TTL 规则、内存上限（服务上限 `768MiB`）、HTTP `8123`、TCP `9000` 及 `1Gi` `/var/lib/clickhouse`。
- **网关启动脚本 ConfigMap（`${{ defaults.app_name }}`）**：提供 `/opt/ou/ingress-start.sh`（键名 `vn-optvn-ouvn-ingressvn-startvn-sh`），读取密钥文件并导出默认 `NGINX_*`、`HOME_PORT`、`INGEST_PORT`、`SERVER_*` 变量后拉起 Nginx。
- **主 StatefulSet（`${{ defaults.app_name }}`）**：先运行 `init-secrets`（`public.ecr.aws/docker/library/alpine:3.22`），再启动四个运行容器：Nginx 网关（`${{ defaults.app_name }}`，`:7849` HTTP 与 `:7851` 状态）、`app`（`:3002`）、`probe-1`（`:3874`）及 `global-runner`（`:3877`）。三块 `1Gi` 卷分别挂载 `/run/oneuptime-secrets`、`/run/oneuptime-agent-secrets` 与 `/var/lib/oneuptime/telemetry-wal`。
- **Service 与 Ingress（`${{ defaults.app_name }}`）**：ClusterIP Service 将端口 `80` 转发至 `7849`，配合 TLS Ingress（`proxy-body-size: 32m`、读写超时 `300s`、代理缓冲 `64k`）暴露 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **App（`${{ defaults.app_name }}`）**：Sealos 桌面应用卡片，打开 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。

### 配置

- **镜像（摘要固定）**：`ghcr.io/oneuptime/nginx:release`、`ghcr.io/oneuptime/app:release`、`ghcr.io/oneuptime/probe:release`、`ghcr.io/oneuptime/runner:release`、`clickhouse/clickhouse-server:26.7.38.18`、`public.ecr.aws/docker/library/postgres:16.4-alpine` 与 `public.ecr.aws/docker/library/alpine:3.22`。
- **模板输入项**：`admin_email`（默认 `admin@example.com`）与 `admin_name`（默认 `Admin`）用于首次启动时创建主管理员账户。
- **自动生成密钥**：`defaults` 自动生成 `oneuptime_secret`、`encryption_secret`、`clickhouse_password`、`register_probe_key`、`global_probe_1_key`、`global_runner_key` 及 24 位 `admin_password`。`app` 通过 `/run/oneuptime-secrets` 读取 `ONEUPTIME_SECRET_FILE`、`ENCRYPTION_SECRET_FILE`、`CLICKHOUSE_PASSWORD_FILE` 与 `REGISTER_PROBE_KEY_FILE`，并通过环境变量直接接收 `GLOBAL_RUNNER_KEY` 以适配 `SeedBundledGlobalRunner`。
- **端口与公网地址**：`HOST` 设为 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，`HTTP_PROTOCOL=https`。`app` 同时设置 `APP_PORT=3002` 与 `PORT=3002`（`StartServer.ts` 读取 `PORT`）；Nginx 监听 `0.0.0.0:7849`（状态端口 `7851`）并设 `NGINX_WORKER_PROCESSES=2`；`probe-1` 监听 `3874`；`global-runner` 监听 `3877`。
- **遥测与计费默认项**：`DISABLE_TELEMETRY=true`、`DISABLE_UPDATE_CHECK=true`、`DISABLE_INSTANCE_CHECK_IN=true`、`BILLING_ENABLED=false`、`ALLOW_PRIVATE_NETWORK_WEBHOOKS=false`、`PROBE_ALLOW_PRIVATE_NETWORK_MONITORS=false`、`ONEUPTIME_RUNNER_ENABLE_AI_COMMANDS=false`。
- **健康探针**：Nginx 探测 HTTP `/status/ready:7851`；`app` 使用 `/status/ready:3002`（启动/就绪）与 `/status/live:3002`（存活）；`probe-1` 与 `global-runner` 分别在 `3874` 与 `3877` 上探测 `/status/live`（启动/存活）与 `/status/ready`（就绪）；ClickHouse 探测 `/ping`（`8123`）与 Keeper `/ready`（`9182`）。
- **运行安全**：两个 StatefulSet 均设置 `automountServiceAccountToken: false`、`enableServiceLinks: false` 与 `terminationGracePeriodSeconds: 60`，采用默认非特权运行且不申请 `NET_RAW`。

### 资源分配

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | --- | --- | --- | --- | --- |
| Nginx 网关（`${{ defaults.app_name }}`） | `100m` | `1` | `25Mi` | `256Mi` | `/run/oneuptime-secrets`（只读） |
| App（`app`） | `200m` | `2` | `102Mi` | `1024Mi` | `1Gi` `/var/lib/oneuptime/telemetry-wal`、`/run/oneuptime-secrets`（只读） |
| 全局探针（`probe-1`） | `200m` | `2` | `25Mi` | `256Mi` | `/run/oneuptime-agent-secrets`（只读） |
| 全局执行器（`global-runner`） | `200m` | `2` | `12Mi` | `128Mi` | `/run/oneuptime-agent-secrets`（只读） |
| 初始化（`init-secrets`） | `50m` | `500m` | `12Mi` | `128Mi` | `1Gi` `/run/oneuptime-secrets`、`1Gi` `/run/oneuptime-agent-secrets` |
| ClickHouse（`${{ defaults.app_name }}-clickhouse`） | `100m` | `1` | `102Mi` | `1024Mi` | `1Gi` `/var/lib/clickhouse`（`openebs-backup`） |
| KubeBlocks PG（`${{ defaults.app_name }}-pg`） | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` `openebs-backup` |
| PG 初始化 Job（`${{ defaults.app_name }}-pg-init`） | `50m` | `500m` | `12Mi` | `128Mi` | 无状态 |
| KubeBlocks Redis（`redis` + `redis-sentinel`） | 各 `50m` | 各 `500m` | 各 `51Mi` | 各 `512Mi` | 各 `1Gi`（`openebs-backup`） |

Sealos 线上实例 `oneuptime-vbhfkrqr` 实测全部四个主容器与 ClickHouse 均达到 `Ready` 且 `0` 重启、`0` OOM：`nginx` 内存 `41.4MiB`（`1` CPU 限流 `3/134` = `2.24%`），`app` 内存 `561.2MiB`（`2` CPU 限流 `63/1586` = `3.97%`），`probe-1` 内存 `142.0MiB`（由 `1` CPU 限流 `20.97%` 上调至 `2` CPU 后降至 `6/266` = `2.26%`），`global-runner` 内存 `72.4MiB`（由 `1` CPU 限流 `18.48%` 上调至 `2` CPU 后降至 `0/104` = `0.00%`），`clickhouse` 内存 `199.3MiB`（`1` CPU 限流 `24/2102` = `1.14%`）。

## 为什么在 Sealos 上部署 OneUptime？

- **一键部署**：通过单个 [Sealos](https://sealos.io) 模板拉起托管 PostgreSQL、Redis、ClickHouse、Nginx、主应用、全局探针、全局执行器与公网 HTTPS 入口。
- **Kubernetes 底座**：依托 KubeBlocks 保障关系型数据与任务队列持久性，各容器按健康探针逐级就绪。
- **按需计费资源**：CPU 与内存请求严格对齐实测占用，可在 Sealos 画布内按需纵向扩缩容。
- **持久化存储**：数据库、ClickHouse 遥测数据、WAL 缓冲与自动生成密钥在 Pod 重启后完整保留，并可通过 Sealos 资源卡片与 AI 对话直观管理。

## 部署指南

1. 打开 [OneUptime 模板页](https://sealos.io/products/app-store/oneuptime) 并点击 **Deploy Now**（立即部署）。
2. 按需修改 `admin_email`（默认 `admin@example.com`）与 `admin_name`（默认 `Admin`）。所有密钥、令牌与初始管理员密码均自动生成。
3. 镜像拉取及 `app` 执行首次 PostgreSQL 和 ClickHouse 迁移后，通常 2-3 分钟即可完成部署。确认 KubeBlocks PG、Redis、ClickHouse 与主 StatefulSet 均达到 `Running`（`1/1` 就绪）。
4. 打开生成的公网 HTTPS 地址（`https://<app_host>.<Sealos domain>`），访问 `/accounts/` 进入登录页。
5. 在 Sealos 应用详情的 `app` 容器环境变量中获取自动生成的 `ONEUPTIME_FIRST_ADMIN_PASSWORD`，搭配 `admin_email` 登录。
6. 在 `/dashboard/welcome` 创建首个项目，并在需要发送告警或邀请邮件时前往 **Admin Dashboard → Settings → Emails**（`/admin/settings/smtp`）配置 SMTP。

## 登录与访问

OneUptime 通过 `CreateFirstAdminFromConfiguration` 在首次启动时自动创建主管理员账户：

- **登录入口**：`https://<app_host>.<Sealos domain>/accounts/`
- **用户名**：`admin_email` 输入值（默认 `admin@example.com`）
- **密码来源**：`app` 容器中自动生成的 24 位环境变量 `ONEUPTIME_FIRST_ADMIN_PASSWORD`（可在 Sealos 应用详情 → 环境变量中查看）。
- **首次登录步骤**：打开 `/accounts/`，填入 `admin_email` 与 `ONEUPTIME_FIRST_ADMIN_PASSWORD`，点击登录，随后在 `/dashboard/welcome` 创建首个项目。
- **密码找回**：在 `/admin/settings/smtp` 配置 SMTP 后即可启用 `/accounts/forgot-password` 找回邮件；也可通过调整 `ONEUPTIME_FIRST_ADMIN_PASSWORD` 或数据库/管理工具重置凭据。

## 使用 OneUptime

### 项目、监控、状态页与全局代理

创建项目（线上实测项目名 `Sealos QA`）后，左侧导航即可进入 **Monitors**、**Incidents**、**Status Pages** 与 **Settings**。内置 `probe-1` 探针与 `global-runner`（`00000000-0000-0000-0000-000000000002`）会在启动后自动注册，`/status/ready` 均返回 `{"status":"ok"}`。

## 存储与持久化

持久状态分布在七块 `1Gi` `openebs-backup` ReadWriteOnce 存储卷中：KubeBlocks PostgreSQL、KubeBlocks Redis（`redis` + `redis-sentinel`）、ClickHouse（`/var/lib/clickhouse`）、`/run/oneuptime-secrets`、`/run/oneuptime-agent-secrets` 以及 `/var/lib/oneuptime/telemetry-wal`。

## 扩缩容

由于挂载卷均为 `ReadWriteOnce` 且 ClickHouse 运行单节点内置 Keeper，本模板将主 StatefulSet 与 ClickHouse StatefulSet 固定为单副本（`minReplicas: 1`、`maxReplicas: 1`）。

- 随着监控数量与 OpenTelemetry 采集量增长，可在 Sealos 画布内纵向提升 `app` 与 `clickhouse` 的 CPU 和内存规格。
- 在数据保留接近默认 `1Gi` 上限前，请提前扩容 ClickHouse `/var/lib/clickhouse` 与 PostgreSQL 磁盘容量。
- 队列积压或并发看板访问增加时，可在 Sealos 数据库管理界面升级 KubeBlocks PostgreSQL 或 Redis 规格。

## 故障排查

### `nginx` 返回 `502` 或 `global-runner` 注册失败

确认 `app` 容器同时配置了 `APP_PORT=3002` 与 `PORT=3002`，并核对 `GLOBAL_RUNNER_KEY` 已作为环境变量直接注入 `app`（而非仅配置 `GLOBAL_RUNNER_KEY_FILE`）。初始迁移完成后，可在 `app` 容器内请求 `http://127.0.0.1:3002/status/ready` 验证监听状态。

### `app` 与 `probe-1` 已运行但公网地址返回 `503`

Kubernetes 会等待全部容器就绪探针通过后再挂载 Service Endpoints。若公网返回 `503`，请检查 `global-runner` 日志，直到出现 `Runner registered | runnerId=00000000-0000-0000-0000-000000000002` 与 `OneUptime Runner ready.`。

### 日志中出现 `email is not set up` 或 `Agentless host work` 告警

未配置 SMTP 时，周期健康检查会记录 `This server has no email set up` 提示，前往 `/admin/settings/smtp` 配置发信后即消除。未添加无代理主机时，`probe-1` 可能输出 `Agentless host work request failed`（HTTP `400`），其 `/status/ready` 仍保持 `{"status":"ok"}`。

### 获取帮助

- [OneUptime 官方文档](https://oneuptime.com/docs)
- [OneUptime GitHub Issues](https://github.com/OneUptime/oneuptime/issues)
- [Sealos 官方文档](https://sealos.io/docs)

## 许可证

OneUptime 社区版（`ee/` 目录之外的全部内容）基于 [Apache License 2.0](https://github.com/OneUptime/oneuptime/blob/main/LICENSE) 发布；`ee/` 目录内容适用 OneUptime Enterprise License。
