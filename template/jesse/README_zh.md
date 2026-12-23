# 在 Sealos 上部署和托管 Jesse

Jesse 是一款开源、可自托管的 Python 量化交易框架与 Web 工作台，支持策略编辑、回测、参数优化、蒙特卡洛分析、规则显著性检验与 MCP 接入。本 Sealos 模板部署 Jesse `3.7.7`（内置 Rust 协调器）、挂载在 `/home` 的 `1Gi` ReadWriteOnce 工作区卷、用于 `/ws` 的独立 WebSocket Ingress，以及托管的 KubeBlocks PostgreSQL `16.4.0` 数据库（`TIMESCALEDB_ENABLED=FALSE`）。

![Jesse 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/jesse/website-screenshot.webp)

## 关于 Jesse 托管

Jesse 提供 300+ 技术指标和交互式 K 线/回测仪表盘，让用户在浏览器中直接编写并调试 Python 交易策略。在 3.x 架构下，Jesse 使用内置 Rust 协调器管理会话消息，无需部署 Redis，整体仅需 Jesse 服务与 PostgreSQL。

本模板使用普通 KubeBlocks PostgreSQL `16.4.0`（`TIMESCALEDB_ENABLED=FALSE`），通过一次性初始化 Job 幂等创建 `jesse_db` 数据库，并由 `prepare-jesse-project` init 容器在每次冷启动时准备 `/home/strategies/ExampleStrategy`、`/home/storage/logs` 目录以及基于 KubeBlocks Secret 动态生成的 `/home/.env`（权限 `0600`）。由于 Jesse 首次启动会向包目录下载 `python-language-server` v1.0.11，主容器显式声明了 `500Mi` 请求 / `2Gi` 限制的 `ephemeral-storage`，避免触发默认 `100Mi` LimitRange 驱逐。

仪表盘、REST API 与内置 MCP 服务（`/mcp`）统一受必填参数 `dashboard_password` 保护。未鉴权的 API 与 MCP 请求均返回 `HTTP 401`；MCP Bearer 令牌由该密码派生，登录后可在首页助手弹窗或 `POST /auth/mcp-token` 中获取。

## 常见使用场景

- **策略开发与调试**：在浏览器代码编辑器中基于 `ExampleStrategy` 脚手架编写策略，并获得 Python Language Server 语法诊断。
- **历史数据回测**：将 K 线数据导入 PostgreSQL，运行现货或合约回测并查看可视化图表与绩效指标。
- **参数优化与稳健性验证**：执行参数网格优化、蒙特卡洛模拟以及规则显著性检验。
- **AI 助手协作（MCP）**：将 Claude Code、Codex、Cursor 或 VS Code 接入 `https://<app-host>.<Sealos domain>/mcp`，使用派生令牌驱动回测与策略分析。

## Jesse 托管依赖

### 部署依赖

- [Jesse 官方网站](https://jesse.trade)
- [Jesse 官方文档](https://docs.jesse.trade)
- [Jesse Docker 部署指南](https://docs.jesse.trade/docs/getting-started/docker)
- [Jesse MCP 服务配置指南](https://docs.jesse.trade/docs/mcp/setup)
- [Jesse GitHub 仓库](https://github.com/jesse-ai/jesse)
- [Jesse 项目模板仓库](https://github.com/jesse-ai/project-template)

## 实现细节

**架构组件：**

- **StatefulSet（`${{ defaults.app_name }}`）**：单副本 Jesse `3.7.7` 服务，在 `/home` 目录下执行 `jesse run`，监听容器端口 `9000`，同时提供 Nuxt 仪表盘、REST API、本地回环 LSP（`127.0.0.1:9001`）、WebSocket（`/ws`）和 MCP 服务（`/mcp`）。
- **Init 容器（`prepare-jesse-project`）**：基于 `postgres:16.4-alpine` 等待 `jesse_db` 就绪，按需初始化 `/home/strategies/ExampleStrategy` 与 `/home/storage/logs`，并从 KubeBlocks Secret 与 `dashboard_password` 原子写入 `/home/.env`（权限 `0600`）。
- **KubeBlocks PostgreSQL 集群（`${{ defaults.app_name }}-pg`）**：托管 `postgresql-16.4.0` 单副本数据库，配套 RBAC（`ServiceAccount`、`Role`、`RoleBinding`）与 `openebs-backup` 上的 `1Gi` `ReadWriteOnce` 数据卷。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：幂等等待 PostgreSQL 就绪并创建 `jesse_db` 数据库。
- **ConfigMap（`${{ defaults.app_name }}`）**：存放引导脚本，挂载至 `/etc/jesse/bootstrap.sh`（`subPath: vn-etcvn-jessevn-bootstrapvn-sh`）。
- **持久化存储卷（`vn-home`）**：挂载于 `/home` 的 `1Gi` `ReadWriteOnce` PVC，持久化保存策略代码、`.env`、`AGENTS.md`、`pyrightconfig.json`、鉴权密钥与日志。
- **Service（`${{ defaults.app_name }}`）**：`ClusterIP` 服务，将端口 `80` 转发至容器端口 `http`（`9000`）。
- **Ingress（`${{ defaults.app_name }}` 与 `${{ defaults.app_name }}-ws`）**：根路径 HTTPS Ingress（`32m` 请求体上限、`300s` 超时）与独立的 `/ws` WebSocket Ingress（`backend-protocol: WS`、`3600s` 超时）。
- **App CR（`${{ defaults.app_name }}`）**：在 Sealos 工作台注册指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 的应用卡片。

**配置：**

- **镜像**：`docker.io/salehmir/jesse:3.7.7@sha256:3d10541cd9e751cae1664943e3b3103d594b7521d50db5028b3277d9a2d56e15` 与辅助镜像 `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`（`IfNotPresent`）。
- **必填输入**：`dashboard_password`（非空字符串），写入 `/home/.env` 的 `PASSWORD`，用于仪表盘登录和 MCP Bearer 令牌派生。
- **端口与路由**：容器端口 `9000`（`http`），Service 端口 `80`，本地回环 LSP 端口 `9001`，公网入口 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，WebSocket `/ws`，MCP `/mcp`。
- **数据库连接**：`POSTGRES_HOST`、`POSTGRES_PORT`、`POSTGRES_USERNAME` 与 `POSTGRES_PASSWORD` 均引用 KubeBlocks Secret `${{ defaults.app_name }}-pg-conn-credential`，配合 `POSTGRES_NAME=jesse_db` 与 `TIMESCALEDB_ENABLED=FALSE`。
- **运行与日志变量**：`PYTHONUNBUFFERED=1`、`MCP_LOG_IN_TERMINAL=true`、`APP_PORT=9000`、`LSP_PORT=9001`，`DASHBOARD_URL` 绑定公网 HTTPS 源地址。
- **临时存储**：主容器配置 `ephemeral-storage` 请求 `500Mi` / 限制 `2Gi`，确保 `python-language-server` v1.0.11 下载解压不触发 `100Mi` LimitRange 驱逐。
- **健康探针**：在 `http`（`9000`）端口配置 `tcpSocket` 启动（`300s` 预算）、就绪与存活探针。
- **持久化**：`/home`（`1Gi` `ReadWriteOnce`）与 PostgreSQL `data`（`1Gi` `ReadWriteOnce`）。首次启动会在 `jesse_db` 中自动创建 30 张表。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Jesse 服务（`${{ defaults.app_name }}`） | 200m | 2 | 102Mi | 1024Mi | `1Gi` ReadWriteOnce 挂载至 `/home`（`ephemeral-storage` `500Mi` / `2Gi`） |
| Init 容器（`prepare-jesse-project`） | 50m | 500m | 12Mi | 128Mi | 共享 `/home` |
| 数据库初始化 Job（`${{ defaults.app_name }}-pg-init`） | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL（`${{ defaults.app_name }}-pg`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |

Sealos 线上实测（2026-12-23）：初始 `1 CPU` / `512Mi` 出现 `46/206`（`22.3%`）CFS 节流、内存峰值 `510.6MiB`，并在下载 `python-language-server` v1.0.11 时因默认 `100Mi` 临时存储上限触发驱逐。最终 `2 CPU` / `1024Mi`（请求 `200m` / `102Mi`）配合 `500Mi` / `2Gi` `ephemeral-storage` 完成冷启动、LSP 安装、30 张数据表初始化、登录及 API/MCP 验证，累计 CFS 节流 `11/1030`（`1.07%`），60 秒稳定性窗口（12 次 × 5 秒）新增节流 `0` 次，峰值内存 `616.8MiB`，5 秒峰值平均 CPU 约 `26m`，零 OOMKilled、零驱逐、零重启。

## 为什么在 Sealos 上部署 Jesse？

- **一键部署完整栈**：同时创建 Jesse 服务、KubeBlocks PostgreSQL `16.4.0`、初始化 Job、持久化卷、HTTP/WebSocket Ingress 与应用卡片。
- **Kubernetes 底座**：在隔离命名空间运行，可直接查看 Pod、PVC、Job、数据库集群与运行日志。
- **按需弹性计费**：从实测最低稳定档位 `2 CPU` / `1024Mi` 起步，仅在跑大规模参数优化或蒙特卡洛任务时扩容。
- **持久化存储**：Pod 重建后完整保留策略代码、`.env`、日志、K 线数据与回测记录。
- **公网 HTTPS 与 WebSocket**：自动托管 TLS 证书，直接支持仪表盘、`/ws` 实时流与 `/mcp` 端点。
- **Canvas 可视化运维**：在 Sealos Canvas 中查看数据库状态、修改环境变量、重启服务并调整资源规格。
- **Sealos AI 对话**：排障时直接让内置助手检查事件、初始化 Job、日志与资源指标。
- **资源卡片**：在控制台直接调整 CPU、内存与 PVC 存储容量。

## 部署指南

1. 打开 [Jesse 模板页面](https://sealos.io/products/app-store/jesse)，点击 **Deploy Now**（立即部署）。
2. 填写强密码 `dashboard_password`（必填）。镜像拉取、PostgreSQL 启动、建库与 Python Language Server 安装通常在 2-3 分钟内完成。
3. 打开 Sealos Canvas，确认 `${{ defaults.app_name }}-pg` 为 `Running`、`${{ defaults.app_name }}` 为 `1/1 Ready` 且零重启，PVC `vn-home-<app-name>-0` 为 `Bound`。
4. 点击 **Jesse** 应用卡片（或访问 `https://<app-host>.<Sealos domain>`），确认正常打开登录页面。

## 首次登录与 MCP 接入

- **登录入口**：`https://<app-host>.<Sealos domain>`
- **凭据来源**：单密码鉴权，使用部署时填写的 `dashboard_password` 原值登录（无独立用户名、无默认密码、无公开注册）。
- **首登步骤**：
  1. 打开公网地址进入 **Welcome Back!** 登录页。
  2. 输入 `dashboard_password` 并点击 **Sign In**。
  3. 依次可访问 **Strategies**、**Import Candles**、**Backtest**、**Optimization** 与 **Settings**；点击首页 **Connect an assistant** 可获取 MCP 地址（`https://<app-host>.<Sealos domain>/mcp`）与派生 Bearer 令牌。
- **修改与找回密码**：在 Sealos Canvas 中更新 StatefulSet 的 `PASSWORD` 环境变量并重启 Pod，`prepare-jesse-project` 会在启动时重新生成 `/home/.env` 并派生新的 MCP 令牌。
- **预期未鉴权响应**：未携带有效令牌请求 `POST /system/general-info/local`、`GET /lsp-config` 与 `POST /mcp` 均返回 `HTTP 401`；缺失静态资源返回 `HTTP 404`；`GET /` 返回 `HTTP 200`。

## 扩缩容

Jesse 以 **1 副本** StatefulSet 运行，因为 `/home` 使用 `ReadWriteOnce` 卷保存策略、日志与鉴权状态，且内置 Rust 协调器随主进程运行，请保持应用副本数为 1。

如需加速并行优化、蒙特卡洛模拟或大批量 K 线导入，可在 Sealos Canvas 中上调 StatefulSet 的 CPU 与内存限制（如额外安装 Python 包，请同步关注 `ephemeral-storage`）。当历史 K 线数据超过 `1Gi` 时，可在存储管理中在线扩容 PostgreSQL `data` PVC 与 `/home` PVC，既有数据会完整保留。

## 故障排查

### Pod 因 `ephemeral local storage usage exceeds ... 100Mi` 被驱逐

- **现象**：冷启动下载 `python-language-server` v1.0.11 期间，kubelet 驱逐 Pod 并提示临时存储超出 `100Mi`。
- **处理**：请保留模板中主容器的 `ephemeral-storage` 配置（请求 `500Mi` / 限制 `2Gi`）。若所在环境无法访问 `github.com`，可将启动参数改为 `["jesse", "run", "--skip-lsp"]` 以跳过语言服务器下载。

### 刚部署完成时浏览器提示 `no healthy upstream`

- **现象**：镜像刚拉取完立即访问登录页时，接口返回 `no healthy upstream` 或连接重置。
- **处理**：Jesse 启动时依次执行数据库迁移、下载 `python-language-server`（约 9-10 秒）并启动内置 MCP 工作进程，之后才开始监听 `9000` 端口。请等待 20-30 秒，待 Pod 日志出现 `Application startup complete` 后刷新页面。

### 官方支持

- [Jesse 官方文档](https://docs.jesse.trade)
- [Jesse GitHub Issues](https://github.com/jesse-ai/jesse/issues)

## 许可证

Jesse 基于 [MIT 许可证](https://github.com/jesse-ai/jesse/blob/master/LICENSE) 开源发布。
