# 在 Sealos 上部署和托管 QuantDinger

QuantDinger 是一款开源自托管量化交易操作系统，将 AI 资产研究、Python 指标、策略编写、回测、模拟交易与券商连接整合到同一个浏览器工作台。本 Sealos 模板以单副本 StatefulSet 同容器组部署摘要固定的 `v7.1.7` 前后端镜像，底层接入 KubeBlocks PostgreSQL `16.4.0` 与 Redis `7.2.7`，内置自动建库迁移、随机密钥注入、`/app/data` 持久化卷与 HTTPS Ingress 入口。

![QuantDinger 英文官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/quantdinger/website-screenshot.webp)

## 关于 QuantDinger 托管

部署会创建一个运行双容器（前端代理 `quantdinger-frontend:v7.1.7` Nginx 与后端 API `quantdinger-backend:v7.1.7` Gunicorn/Flask、`QD_PROCESS_ROLE=api`）的单副本 StatefulSet，启动前由 `pg-init` Job 创建数据库并通过 `migrate` initContainer 执行 `python -m app.commands.migrate` 初始化 KubeBlocks PostgreSQL `16.4.0` 表结构。KubeBlocks Redis `7.2.7`（`replication` 拓扑，含 Redis 与 Sentinel）分别提供缓存（DB `/2`）、Celery broker（DB `/0`）与结果存储（DB `/1`）。ClusterIP Service 暴露 `80` 端口，托管 TLS Ingress 对外发布页面与 `/api` 路由。

Sealos 线上实测确认 PostgreSQL `16.4.0` 迁移通过（`DB permission probe OK (16 critical tables readable)`），自动创建 `quantdinger` 管理员账号，浏览器登录后可正常访问 `/#/portfolio`、`/#/indicator-ide`、`/#/strategy-ide`、`/#/backtest-center`、`/#/user-manage` 与 `/#/settings`，核心 API 均返回 HTTP `200`。实测发现初始 `128Mi` 前端容器因 Nginx `worker_processes auto;` 在 16 核宿主机上拉起 16 个 worker（占用 `227.2MiB` 内存、`500m` 限流 `14.1%`）触发 OOMKilled，模板已固定 `worker_processes 2;` 并将前端配额上调至 `1` CPU / `256Mi`。此外日志显示重启会在临时文件系统 `/app/.env` 中重新生成 `CREDENTIAL_ENCRYPTION_KEY`，模板现已通过环境变量固化随机生成的 `CREDENTIAL_ENCRYPTION_KEY`。后端浏览核心页面后内存稳定在 `177.4MiB`，`1` CPU 下 CFS 限流为 `11/309`（`3.56%`），收敛至 `512Mi` 余量充足。

## 常见使用场景

- **策略研发与历史回测**：在浏览器 IDE 中编写指标与 Python 策略，在回测中心查看历史任务记录。
- **投资组合与自选管理**：在统一 HTTPS 工作台中管理持仓、币种切换、自选池与行情看板。
- **多用户量化团队协作**：通过用户管理与系统设置维护角色权限、套餐与外部接口配置。
- **Agent 与 API 集成**：通过内置 `/api/agent/v1` 网关及配置的 LLM、行情密钥对接自动化工作流。

## QuantDinger 托管依赖

- 一个可调度单副本 StatefulSet（前端 `1` CPU / `256Mi`、后端 `1` CPU / `512Mi`）、KubeBlocks PostgreSQL `16.4.0`（`500m/512Mi`、`1Gi`）、KubeBlocks Redis `7.2.7` 主从拓扑（`redis` 与 `sentinel` 各 `500m/512Mi` 与 `1Gi`）以及一块 `1Gi` `openebs-backup` PVC（`/app/data`）的 Sealos 工作空间。
- 如需访问 Binance、外汇或大宗商品等公网行情源，可在系统设置中补充行情 API 密钥与 LLM 服务密钥。

### 部署依赖

- [QuantDinger 官方网站](https://quantdinger.com) - 产品介绍与文档入口。
- [QuantDinger GitHub 仓库](https://github.com/OpenByteInc/QuantDinger) - 源码、发行版本与镜像构建。
- [QuantDinger GHCR Compose 参考](https://github.com/OpenByteInc/QuantDinger/blob/v7.1.7/docker-compose.ghcr.yml) - 上游镜像、迁移流程与运行时环境变量。

## 实现细节

### 架构组件

- **StatefulSet（`${{ defaults.app_name }}`）**：同 Pod 运行 Nginx 前端容器（`${{ defaults.app_name }}`，端口 `80`，`BACKEND_URL=http://127.0.0.1:5000`）与 Gunicorn 后端容器（`backend`，端口 `5000`，`GUNICORN_WORKERS=1`，`GUNICORN_THREADS=4`）。
- **建库任务（`${{ defaults.app_name }}-pg-init`）**：使用 `postgres:16.4-alpine` 幂等创建 `quantdinger` 数据库。
- **迁移 initContainer（`migrate`）**：在主容器启动前循环重试执行 `python -m app.commands.migrate`。
- **PostgreSQL（`${{ defaults.app_name }}-pg`）**：KubeBlocks `postgresql-16.4.0` 单副本集群（`1Gi` `openebs-backup`）。
- **Redis（`${{ defaults.app_name }}-redis`）**：KubeBlocks `redis-7.2.7` 集群，`replication` 拓扑（`redis` 与 `redis-sentinel` 各挂 `1Gi` `openebs-backup`）。
- **ConfigMap（`${{ defaults.app_name }}`）**：提供 `/opt/qd/start.sh`（键名 `vn-optvn-qdvn-startvn-sh`），在执行官方入口前将 Nginx `worker_processes` 固定为 `2`。
- **持久化卷（`vn-appvn-data`）**：`1Gi` `openebs-backup` ReadWriteOnce 卷，挂载至 `migrate` 与 `backend` 的 `/app/data`。
- **Service 与 Ingress（`${{ defaults.app_name }}`）**：ClusterIP `80` 端口与托管 TLS HTTPS Ingress，`32m` 上传上限与 `300s` 超时。
- **App（`${{ defaults.app_name }}`）**：Sealos 桌面卡片，打开 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。

### 配置

- **镜像**：`ghcr.io/openbyteinc/quantdinger-frontend:v7.1.7@sha256:72fc0afd018372ecf9141f2d5f81a1ca8998e4727b2d81b901042957e033bbd7`、`ghcr.io/openbyteinc/quantdinger-backend:v7.1.7@sha256:6ec01432f8d25452e266c689ebaf674cbdfb9f10bdc488e5dfe682f697584614` 与 `public.ecr.aws/docker/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`。
- **自动生成默认变量**：`secret_key`（64 位）、`credential_encryption_key`（64 位）与 `admin_password`（24 位），分别注入 `SECRET_KEY`、`CREDENTIAL_ENCRYPTION_KEY` 与 `ADMIN_PASSWORD`。
- **管理员初始化**：`ADMIN_USER=quantdinger` 在数据库为空时自动创建初始管理员账号。
- **Redis 库映射**：`REDIS_DB=2`（`quantdinger:cache:v1`）、`CELERY_BROKER_DB=0` 与 `CELERY_RESULT_DB=1`，指向 `${{ defaults.app_name }}-redis-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local:6379`。
- **运行时开关**：`DB_TYPE=postgresql`、`SKIP_AUTO_MIGRATE=true`、`RESEARCH_ENABLED=false`、`CACHE_ENABLED=true`、`STRATEGY_COMMANDS_ENABLED=true`、`CELERY_TASKS_ENABLED=true`、`LOG_FORMAT=json` 与 `TZ=Asia/Shanghai`。
- **Nginx 进程上限**：前端启动命令在调用 `/docker-entrypoint.sh nginx -g 'daemon off;'` 前将 `worker_processes auto;` 改为 `worker_processes  2;`，避免按宿主机核数拉起大量进程。
- **健康探针**：前端探测 `http` 端口上的 GET `/health`；后端执行 `curl -sf http://127.0.0.1:5000/api/health`。

### 资源分配

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | --- | --- | --- | --- | --- |
| 前端（`${{ defaults.app_name }}`） | `100m` | `1` | `25Mi` | `256Mi` | 无状态 |
| 后端（`backend`） | `100m` | `1` | `51Mi` | `512Mi` | `1Gi` `/app/data`（`openebs-backup`） |
| 迁移初始化（`migrate`） | `100m` | `1` | `51Mi` | `512Mi` | 共享 `/app/data` |
| 建库任务（`pg-init`） | `50m` | `500m` | `12Mi` | `128Mi` | 无状态 |
| PostgreSQL（`-pg`） | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi`（`openebs-backup`） |
| Redis（`-redis`） | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi`（`openebs-backup`） |
| Redis Sentinel（`-redis-sentinel`） | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi`（`openebs-backup`） |

Sealos 线上实测浏览五个核心页面后后端内存为 `177.4MiB`，`1` CPU 下 CFS 限流 `11/309`（`3.56%`）；前端限制 Nginx 进程前（16 worker）占用 `227.2MiB`，改为 2 个 worker 后可显著降低内存占用。

## 为什么在 Sealos 上部署 QuantDinger？

- **一键部署全套栈**：通过单个 [Sealos](https://sealos.io) 模板自动拉起 PostgreSQL `16.4.0`、Redis `7.2.7`、迁移任务、Nginx 代理、后端 API 与 HTTPS 入口。
- **凭据与数据持久化**：在容器重建时通过环境变量固定 `SECRET_KEY`、`CREDENTIAL_ENCRYPTION_KEY` 与 `ADMIN_PASSWORD`，配合 `/app/data` 与托管数据库保留状态。
- **精简前端与后端资源**：固定 Nginx worker 数防止宿主机核数放大内存开销，请求档位低，适配按量计费。
- **托管 KubeBlocks 数据库**：将 PostgreSQL 与 Redis 的生命周期、账号凭据与备份交给 KubeBlocks。

## 部署指南

1. 打开 [QuantDinger 模板页](https://sealos.io/products/app-store/quantdinger) 并点击 **Deploy Now**（立即部署）。
2. 镜像拉取完成后等待 2-3 分钟，确认 PostgreSQL `16.4.0`、Redis `7.2.7`、`pg-init` Job、`migrate` 初始化容器与双主容器均为 `1/1 Running`。
3. 打开 Sealos 应用管理（App Launchpad）进入实例详情，在 `backend` 容器环境变量中复制自动生成的 `ADMIN_PASSWORD`（用户名为 `quantdinger`）。
4. 访问生成的公网 HTTPS 地址进入 `/#/user/login`。
5. 输入 `quantdinger` 与 `ADMIN_PASSWORD`，勾选法律免责声明与隐私协议框后点击 **Login** 进入 **Portfolio**。
6. 在左侧导航切换 **Indicator**、**Strategy**、**Backtest**、**User Management** 与 **Settings**，按需配置行情与 LLM 服务商。

## 访问与安全

QuantDinger 首次启动时会自动创建管理员账号，用户名为 `quantdinger`，初始密码来自 `backend` 容器环境变量中的 24 位随机 `ADMIN_PASSWORD`。未登录访客统一跳转 `/#/user/login`。建议首次登录后在 **My Profile** 修改密码，保存券商凭据后保持 `SECRET_KEY` 与 `CREDENTIAL_ENCRYPTION_KEY` 不变。

## 使用 QuantDinger

### 核心工作区页面

- **Portfolio**：查看持仓汇总、币种切换与全球市场看板（Indices、FX、Commodities、Crypto）。
- **Indicator 与 Strategy IDE**：管理内置指标与存储在 PostgreSQL 中的 Python 策略脚本。
- **Backtest Center**：运行历史回测并查看回测记录。
- **User Management 与 Settings**：配置角色、套餐、市场目录与外部 API 服务商。

## 存储与持久化

关系型数据、用户、自选列表、指标与策略存储在 KubeBlocks PostgreSQL `16.4.0`（`1Gi` `openebs-backup`）中；缓存与 Celery 队列使用 KubeBlocks Redis `7.2.7`；运行时文件保存在 `1Gi` `/app/data` ReadWriteOnce 卷中。实测经容器重启后，用户 `1`（`quantdinger`）完整保留且跳过重复初始化。

## 扩缩容

由于 `/app/data` 使用 `ReadWriteOnce` 卷且 Gunicorn 固定 `GUNICORN_WORKERS=1`，本模板锁定为单副本（`minReplicas: 1`、`maxReplicas: 1`）。

若需运行重度回测、因子扫描或支持更多并发用户：

- 在 Sealos 画布将 `backend` 内存从 `512Mi` 提升至 `1024Mi` 或 `2048Mi`，CPU 从 `1` 提升至 `2`。
- 同步上调 PostgreSQL 与 Redis 限额至 `500m/512Mi` 以上，并将数据库 PVC 扩容至 `1Gi` 以上。

## 故障排查

### 市场概览停留在 `Loading…` 或出现行情抓取超时日志

杭州区域实测未配置外部代理或数据源密钥时，日志出现访问 Binance、外汇与大宗商品公共行情的 `ConnectionError` 警告。若所在集群区域无法直连目标行情源，请在 **Settings** 中配置可用的行情 API 密钥或代理。

### 前端启动期间 OOMKilled 或频繁重启

请确认前端启动命令保留 `worker_processes  2;` 以阻止 Nginx 按宿主机核数拉起过量工作进程，并将前端内存限制保持在 `256Mi` 及以上。

### 获取帮助

- [QuantDinger 官方网站](https://quantdinger.com)
- [QuantDinger GitHub Issues](https://github.com/OpenByteInc/QuantDinger/issues)
- [Sealos 官方文档](https://sealos.io/docs)

## 许可证

QuantDinger 基于 [Apache-2.0 许可证](https://github.com/OpenByteInc/QuantDinger/blob/main/LICENSE) 发布。
