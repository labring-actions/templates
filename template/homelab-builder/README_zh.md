# 在 Sealos 上部署和托管 HLBuilder

HLBuilder（`homelab-builder`）是一款开源可视化家庭实验室基础设施规划平台，支持网络拓扑设计、IPAM 子网校验、硬件推荐、AI 助手以及由 PostgreSQL 支持的 MCP 服务。本 Sealos 模板在单个 HTTPS Ingress 后部署三个固定摘要的上游服务（`frontend`、`backend`、`ipam`）、一个托管 KubeBlocks PostgreSQL `16.4.0` 集群和一个数据库初始化 Job。

![HLBuilder 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/homelab-builder/website-screenshot.webp)

## 关于 HLBuilder 托管

HLBuilder 帮助自托管用户在采购硬件前规划家庭实验室、LAN 聚会与游戏服务器。用户可以在交互式画布上绘制路由器、交换机、服务器与存储节点，浏览内置硬件与自托管服务库，通过 Go `hlbipam` 服务校验 IP/VLAN 地址规划，并通过 MCP 接入外部 LLM 客户端。

本模板打包固定 `sha-a713097` 的上游镜像（`homelab-builder-frontend`、`homelab-builder-backend`、`homelab-builder-ipam`）、一个 KubeBlocks PostgreSQL `16.4.0` 集群（`openebs-backup` 上 `1Gi` ReadWriteOnce 卷），以及一次性 `pg-init` Job（幂等创建 `homelab_builder` 数据库并启用 `pgcrypto` 扩展）。自定义 nginx ConfigMap 将 Compose 默认地址 `http://backend:8080` 替换为 Kubernetes Service FQDN（`http://<app-name>-backend.<namespace>.svc.cluster.local:8080`），覆盖 `/api/`、`/api/assistant/`、`/mcp`、`/auth/` 与 `/health`。

默认情况下 `GOOGLE_CLIENT_ID` 为空，HLBuilder 直接以本地工作区模式启动，身份为 **Local Admin**（`local@homelab.local`）。2026-12-24 在 Sealos 命名空间 `ns-pt2kqczm` 的线上验证确认了 `/health`（`200`）、`/auth/config`（`auth_disabled: true`）、`/api/services`（`200`，63 KB 预置目录）、缺失路径 `404`（`/api/does-not-exist-xyz` 与静态资源）、浏览器端 **Projects**、**Inventory**、**Hardware Catalog**、**Service Library**、**Settings** 与 **New project** 弹窗交互、三个容器日志干净无报错，以及调优至 `500m` CPU / `128Mi` 内存后三个服务全部 0 节流。

## 常见使用场景

- **可视化家庭实验室架构规划**：在采购设备前绘制路由器、交换机、Proxmox 节点、NAS 与存储拓扑。
- **IPAM 与子网校验**：通过独立的 `hlbipam` 微服务分配并校验 CIDR 子网与 VLAN。
- **服务与硬件选型**：浏览自托管服务库与硬件目录，规划功耗、机柜与容量预算。
- **AI 辅助规划与 MCP 集成**：在设置中生成个人访问令牌，将 `/mcp` 接入外部 LLM 工具。
- **LAN 聚会与游戏服布局**：通过引导式规划器设计交换机端口、上联与本地服务拓扑。

## HLBuilder 托管依赖

- 具备足够配额的 Sealos 命名空间，需容纳三个单副本 Deployment（`frontend`、`backend`、`ipam`）、一个 KubeBlocks PostgreSQL `16.4.0` 集群、一个初始化 Job、一个 ConfigMap、三个 ClusterIP Service 与一个 TLS Ingress。
- `openebs-backup` StorageClass（或兼容存储类），用于 PostgreSQL 的 `1Gi` ReadWriteOnce 卷。
- 仅在配置 Google OAuth（`google_client_id`）、内置 AI 助手外部模型密钥或外部集成时需要出站 HTTPS 网络。
- 现代桌面浏览器，用于交互式画布与拓扑编辑器。

### 部署依赖

- [HLBuilder 官方网站](https://hlbldr.com) — 产品介绍、在线演示与文档。
- [HLBuilder GitHub 仓库](https://github.com/Butterski/homelab-builder) — 源码、Docker Compose 配置、Issue 与发布版本。
- [官方 docker-compose.yml](https://github.com/Butterski/homelab-builder/blob/main/docker-compose.yml) — `postgres`、`hlbipam`、`backend` 与 `frontend` 上游拓扑。
- [AGPL-3.0 许可证](https://github.com/Butterski/homelab-builder/blob/main/LICENSE) — 上游开源许可证。
- [Sealos 文档](https://sealos.io/docs) — 应用商店、Canvas、Kubernetes、数据库、存储与网络指南。

## 实现细节

**架构组件：**

- **Template CR（`Template/homelab-builder`）**：声明元数据、图标、截图、README 链接、`tool` 和 `dev-ops` 分类、自动生成的 `app_name`/`app_host`/`jwt_secret`，以及可选 `google_client_id` 输入。
- **PostgreSQL 集群（`${{ defaults.app_name }}-pg`）**：托管 KubeBlocks `postgresql-16.4.0` 单副本集群，包含 `ServiceAccount`、`Role`、`RoleBinding`，请求 `50m / 51Mi`、上限 `500m / 512Mi`，挂载 `openebs-backup` 上 `1Gi` ReadWriteOnce PVC。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：一次性 `postgres:16.4-alpine` Job，等待 PostgreSQL 就绪后幂等创建 `homelab_builder` 数据库并启用 `pgcrypto` 扩展。
- **前端 ConfigMap（`${{ defaults.app_name }}`）**：提供 `/etc/nginx/conf.d/default.conf`（键名 `vn-etcvn-nginxvn-confvn-dvn-defaultvn-conf`），将 `/api/`、`/api/assistant/`（SSE）、`/mcp`、`/auth/` 与 `/health` 反向代理至后端 Service FQDN。
- **IPAM Deployment 与 Service（`${{ defaults.app_name }}-ipam`）**：运行 `ghcr.io/butterski/homelab-builder-ipam:sha-a713097`，监听 `8081` 端口并配置 `/health` 探针。
- **后端 Deployment 与 Service（`${{ defaults.app_name }}-backend`）**：通过 `wait-for-pg` 初始化容器（`postgres:16.4-alpine`）等待数据库就绪后启动 `ghcr.io/butterski/homelab-builder-backend:sha-a713097`（端口 `8080`），通过 `secretKeyRef` 连接 KubeBlocks PostgreSQL，调用 `IPAM_URL` 并在启动时执行 GORM AutoMigrate。
- **前端 Deployment、Service 与根 Ingress（`${{ defaults.app_name }}`）**：运行 `ghcr.io/butterski/homelab-builder-frontend:sha-a713097`（nginx `80` 端口），通过 ClusterIP Service 与 TLS Ingress `https://<app-host>.<Sealos 域名>` 对外暴露。

**配置：**

- **镜像与标签**：固定为 `sha-a713097` 并附带 SHA-256 摘要（`homelab-builder-frontend`、`homelab-builder-backend`、`homelab-builder-ipam`），数据库工具镜像固定为 `postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`，全部设置 `imagePullPolicy: IfNotPresent`。
- **端口与公网路由**：公网 HTTPS Ingress 将 `/` 指向 nginx `80` 端口；nginx 将 `/api/`、`/api/assistant/`、`/mcp`、`/auth/` 与 `/health` 代理至后端 `8080` 端口，后端通过集群内域名调用 `ipam:8081`。实测响应：`/health` → `200`、`/auth/config` → `200`、`/api/services` → `200`、`/api/does-not-exist-xyz` → `404`、`/assets/missing-20261224.js` → `404`。
- **默认生成值与可选输入**：`app_name` 与 `app_host` 默认为 `homelab-builder-${{ random(8) }}`；`jwt_secret` 默认为 `${{ random(48) }}`。可选 `google_client_id`（默认 `''`）映射至 `GOOGLE_CLIENT_ID`；留空时 `auth_disabled` 为 `true`，后端自动在 PostgreSQL 内生成 `SECRETS_KEY`。
- **环境变量与运行用户**：`GIN_MODE=release`、`DB_NAME=homelab_builder`、`DB_SSLMODE=disable`、`MCP_ENABLED=true`、`ASSISTANT_ENABLED=true`、`SECRETS_KEY_VERSION=1`、`PUBLIC_APP_URL=https://<app-host>.<Sealos 域名>`、`TZ=UTC`。后端与 IPAM 镜像以 `appuser` 运行。
- **持久化与健康探针**：状态存储在 KubeBlocks PostgreSQL 的 `1Gi` ReadWriteOnce PVC 中。前端探测 `GET /`，后端与 IPAM 探测 `GET /health`（后端配备 120 秒启动探针窗口）。
- **首次启动行为**：`pg-init` 创建 `homelab_builder` 并启用 `pgcrypto`；后端执行 GORM AutoMigrate 并初始化服务目录；`GOOGLE_CLIENT_ID` 留空时打开 `/` 直接以 `Local Admin` 进入本地工作区。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | --- |
| 前端（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | 无状态（挂载 ConfigMap） |
| 后端（`${{ defaults.app_name }}-backend`） | 50m | 500m | 12Mi | 128Mi | 无状态（使用 PostgreSQL） |
| 后端初始化容器（`wait-for-pg`） | 20m | 200m | 25Mi | 256Mi | 一次性初始化容器 |
| IPAM（`${{ defaults.app_name }}-ipam`） | 50m | 500m | 12Mi | 128Mi | 无状态 |
| 数据库初始化 Job（`${{ defaults.app_name }}-pg-init`） | 20m | 200m | 25Mi | 256Mi | 一次性 Job |
| PostgreSQL（`${{ defaults.app_name }}-pg`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |

2026-12-24 在 `ns-pt2kqczm` 的线上调优显示，`200m` CPU 下 `frontend` 节流 `7/43`（`16.3%`）、`backend` 节流 `5/33`（`15.2%`），`ipam` 在 `100m` 下节流 `2/11`、在 `200m` 下节流 `1/5`。三个 Deployment 统一调至 `500m` CPU / `128Mi` 内存（请求 `50m` / `12Mi`）后，60 秒稳定性窗口内 `frontend` 节流 `0/12`（`14.5MiB`）、`backend` 节流 `0/32`（`9.3MiB`）、`ipam` 节流 `0/4`（`3.1MiB`），零 OOM、零重启。

## 为什么在 Sealos 上部署 HLBuilder？

- **一键部署多服务架构**：通过单个模板同时拉起 nginx 前端、Go 后端、Go IPAM、KubeBlocks PostgreSQL `16.4.0`、初始化 Job、ConfigMap、Service 与 TLS Ingress。
- **Kubernetes 基础能力**：在 Canvas 或 `kubectl` 中原生查看 Pod、Deployment、Job、Service、Ingress 与 PostgreSQL 状态。
- **按量使用资源**：从经过实测的每服务 `500m / 128Mi` 规格起步，按实际需求扩缩。
- **持久化存储**：所有拓扑设计、硬件清单与配置都保存在 KubeBlocks PostgreSQL 的 `1Gi` 卷内。
- **公网 HTTPS**：通过 Sealos Ingress 自动签发和续期 TLS 证书，并配置 SSE 与 MCP 长超时代理。
- **Canvas 运维**：在拓扑图中直观重启服务、查看状态并调整 `GOOGLE_CLIENT_ID` 等环境变量。
- **Sealos AI 对话**：使用内置助手排查日志、事件与数据库就绪情况。
- **资源卡片**：在控制台直接调整 CPU、内存与数据库存储大小。

## 部署指南

1. 打开 [HLBuilder 模板](https://sealos.io/products/app-store/homelab-builder) 并点击 **Deploy Now**。
2. 保留或自定义 `app_name` 与 `app_host`。本地工作区模式将 `google_client_id` 留空，公网部署可填入 Google OAuth Client ID 启用登录。部署通常在 2-3 分钟内完成。
3. 打开 Canvas，确认 PostgreSQL 集群处于 `Running`、`pg-init` 已完成、三个 Deployment（`frontend`、`backend`、`ipam`）均为 `1/1 Ready` 且重启次数为 0，Ingress 已就绪。
4. 通过公网域名校验健康检查与认证配置：

```bash
BASE="https://<app-host>.<Sealos 域名>"
curl -sS "$BASE/health"
curl -sS "$BASE/auth/config"
```

5. 在浏览器打开 `$BASE/` 即可进入 HLBuilder 工作区创建项目。
6. 验证完成后删除测试 Instance 及保留的 PostgreSQL PVC。

## 登录与访问

- **默认模式（`google_client_id` 为空）**：无登录弹窗，打开 `https://<app-host>.<Sealos 域名>/` 直接以 **Local Admin**（`local@homelab.local`）进入工作区（2026-12-24 实测 `auth_disabled: true`）。
- **Google OAuth 模式（填写 `google_client_id`）**：在模板输入中提供 Google OAuth Client ID（或在 Canvas 中修改后端 Deployment 的 `GOOGLE_CLIENT_ID` 并重启）。面向公网生产部署时，建议同时配置 `GOOGLE_CLIENT_ID` 与外部 `SECRETS_KEY`（`openssl rand -base64 32`）。
- **密码与找回说明**：HLBuilder 采用 Google OAuth 或本地单工作区模式，不提供本地用户名/密码账号与密码找回流程；在 Canvas 中轮换 `JWT_SECRET` 或 `GOOGLE_CLIENT_ID` 即可重置会话。

## 使用 HLBuilder

- **Projects 与 Guided Planner**：从空白画布或引导规划器创建家庭实验室、LAN 聚会与游戏服务器方案。
- **Inventory 与 Hardware Catalog**：管理自有硬件清单并浏览硬件目录，辅助选型与预算评估。
- **Service Library**：浏览预置自托管服务并拖拽到拓扑画布。
- **Settings 与 MCP**：生成个人访问令牌，将 `/mcp` 接入外部 AI 编程或规划客户端。

## 扩缩容

个人低负载部署建议保持 `frontend`、`backend` 与 `ipam` 为 `1` 副本，PostgreSQL 保持 `1` 副本（`openebs-backup` 上 `1Gi` ReadWriteOnce 卷）。由于全部业务状态保存在 PostgreSQL 中，`frontend` 与 `ipam` 为无状态服务，在配置外部 `SECRETS_KEY` 后 `backend` 也可水平扩展。

可在 Canvas 中按 Deployment 或 PostgreSQL 集群资源卡片调整 CPU 和内存。当前实测基线为每个应用 Deployment `500m / 128Mi`（请求 `50m / 12Mi`）、PostgreSQL `500m / 512Mi`（请求 `50m / 51Mi`）。当保存大量目录、对话历史或共享拓扑时，可在 Canvas 中扩容 PostgreSQL 的 `1Gi` 卷。

## 故障排查

### 后端停留在 `wait-for-pg` 或无法连接数据库

**现象：** `backend` 持续处于 `Init:0/1` 或启动阶段重启。

**原因与处理：** 确认 KubeBlocks 集群 `<app-name>-pg` 处于 `Running` 状态且 `<app-name>-pg-init` Job 已完成（`Completed`）。检查 `pg-init` 日志确认 `homelab_builder` 数据库和 `pgcrypto` 扩展均已创建。

### `/api` 或 `/auth` 返回 502 Bad Gateway

**现象：** 首页可以打开，但 `/api/services`、`/auth/config` 或 `/health` 返回 `502`。

**原因与处理：** 检查前端 ConfigMap 键 `vn-etcvn-nginxvn-confvn-dvn-defaultvn-conf` 是否已挂载至 `/etc/nginx/conf.d/default.conf` 且上游指向 `<app-name>-backend.<namespace>.svc.cluster.local:8080`，同时确认后端 Pod 处于 `1/1 Ready`。

### 后端日志提示未设置 `SECRETS_KEY`

**现象：** 启动日志出现 `SECRETS_KEY is not set, so provider keys and integration tokens are encrypted with a key kept in this database`。

**原因与处理：** 这是默认自托管模式下的正常提示。如需将加密主密钥保存在数据库之外，可运行 `openssl rand -base64 32` 生成 32 字节 Base64 密钥并写入后端 Deployment 的 `SECRETS_KEY` 环境变量。

上游使用与问题反馈请参阅 [HLBuilder GitHub 仓库](https://github.com/Butterski/homelab-builder) 与 [Issues](https://github.com/Butterski/homelab-builder/issues)。平台问题请参阅 [Sealos 文档](https://sealos.io/docs)。

## 许可证

HLBuilder 采用 [AGPL-3.0](https://github.com/Butterski/homelab-builder/blob/main/LICENSE) 许可证。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
