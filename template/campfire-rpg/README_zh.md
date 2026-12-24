# 在 Sealos 上部署和托管 Campfire RPG

Campfire RPG（`AwsomeFox/campfire`）是一款自托管、支持 AI 操作的桌面 RPG 跑团战役管理工具，涵盖任务、NPC、世界地点、带战争迷雾的战斗地图、战斗追踪、本地认证、可选 OIDC 与内置 277 个工具的 MCP 服务。本 Sealos 模板以单副本非 root StatefulSet 部署锁定摘要的 `ghcr.io/awsomefox/campfire` 镜像，并使用持久化卷托管 SQLite 数据库。

![Campfire RPG 官方英文网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/campfire-rpg/website-screenshot.webp)

## 关于 Campfire RPG 托管

部署会创建一个以非 root UID/GID `1000`（`node`）运行的单副本 StatefulSet，镜像为 `ghcr.io/awsomefox/campfire:0.16.2`，并挂载一个 `1Gi` ReadWriteOnce 卷至 `/data`，同时创建映射 `80 -> 8080` 的 ClusterIP Service、启用 `TRUST_PROXY=1` 且 `ORIGIN` 与公网 HTTPS 域名一致的 TLS Ingress，以及 Sealos 应用入口。本模板使用 `campfire-rpg` 作为 slug，用于区分应用商店中另一款名为 `campfire` 的 AI 编码协作模板。

在 Sealos 线上实测调优中，`500m` 与 `1` CPU 档位在 NestJS 冷启动阶段分别出现 `66/94`（`70.2%`）与 `23/51`（`45.1%`）的 CFS 限流，因此将上限调整为 `2` CPU / `256Mi` 内存。在该档位下，冷启动与 60 秒稳定窗口累计 CFS 限流仅为 `2/119`（`1.68%`），内存占用 `147.5MiB`（`154693632` 字节），零 OOM、零重启。浏览器验证完成首个管理员创建与 `Sealos QA Campaign` 战役创建，`/readyz` 返回 HTTP `200`，未认证 `/api/v1/campaigns` 返回 HTTP `401`，不存在的 API 路径返回 HTTP `404`，Pod 重启后管理员会话与战役数据完整保留。

## 常见使用场景

- **私有跑团战役中心**：为 D&D 5e、Pathfinder 2e、Open Legend 或自创规则管理任务、NPC、阵营、地点、时间线与跑团记录。
- **桌面战斗与玩家投屏**：使用先攻追踪、掷骰器、带战争迷雾的战术地图与适合电视投屏的玩家界面（`/c/:id/screen`）。
- **AI 辅助主持人工作流**：将外部 MCP 客户端接入内置 277 工具 MCP 服务，或启用实验性 co-DM 提案审批队列。
- **单容器 SQLite 自托管**：所有战役数据与上传地图保存在单个 `/data` 持久卷中，无需部署外部数据库。

## Campfire RPG 托管依赖

- 可调度单个 StatefulSet（上限 `2` CPU / `256Mi`）并支持在 `openebs-backup` 上申请一个 `1Gi` ReadWriteOnce 卷的 Sealos 工作空间。
- 若需在本地账号之外启用外部单点登录，可准备 OIDC/SSO 服务凭据。
- 若需在线导入 Open5e 或 Archives of Nethys 等开放规则包，需具备出站 HTTPS 网络能力。

### 部署依赖

- [Campfire RPG 官方网站](https://playcampfire.net) - 产品概览与文档入口。
- [Campfire RPG GitHub 仓库](https://github.com/AwsomeFox/campfire) - 源代码、发行版与容器构建文件。
- [服务端认证与架构说明](https://github.com/AwsomeFox/campfire/blob/main/apps/server/README.md) - SQLite 存储、本地认证、会话、PAT 与 API 路由说明。
- [Campfire RPG GitHub 问题反馈](https://github.com/AwsomeFox/campfire/issues) - 上游 Bug 反馈与社区支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/campfire-rpg`）**：声明元数据、图标、截图、README 链接、`game` 与 `tool` 分类，以及自动生成的 `app_name` 与 `app_host`。
- **StatefulSet（`${{ defaults.app_name }}`）**：单副本非 root 工作负载（`runAsUser: 1000`、`runAsGroup: 1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`），镜像为 `ghcr.io/awsomefox/campfire:0.16.2@sha256:516da3f17567b28b93c2bcd641170220f59f4af549e32ec1ebb2758133c2e533`。
- **持久化卷（`vn-data`）**：一个基于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷，挂载至 `/data`（保存 SQLite WAL 数据库、上传文件与审计归档）。
- **Service 与 Ingress**：ClusterIP Service 将 `80/tcp` 映射至容器端口 `8080/tcp`，主 TLS Ingress 配置 HTTPS 重定向、`32m` 请求体上限与 `300s` 代理超时。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：在 Launchpad 与 Canvas 中打开 `https://<app_host>.<Sealos 域名>`。

**配置：**

- **镜像与端口**：`ghcr.io/awsomefox/campfire:0.16.2@sha256:516da3f17567b28b93c2bcd641170220f59f4af549e32ec1ebb2758133c2e533`，监听 `8080/tcp`（`PORT=8080`）。
- **运行模式与代理**：`NODE_ENV=production`、`TRUST_PROXY=1`、`ORIGIN=https://<app_host>.<Sealos 域名>`、`TZ=Asia/Shanghai`。
- **持久化**：`DATA_DIR=/data`，由 `1Gi` ReadWriteOnce 卷 `vn-data` 提供。
- **健康探针**：启动探针（`5s`、`failureThreshold: 30`）与就绪探针（`10s`）请求 `GET /readyz`；存活探针（`30s`）请求 `http` 端口的 `GET /healthz`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Campfire RPG StatefulSet | 200m | 2 | 25Mi | 256Mi | 1Gi RWO `/data` |

在 `2` CPU / `256Mi` 档位下实测 cgroup 统计：冷启动限流 `2/37`（`5.4%`，内存 `130.6MiB`），完成管理员初始化、创建战役与 60 秒稳定窗口后累计限流 `2/119`（`1.68%`，内存 `147.5MiB`，累计限流时长 `132ms`），零 OOM、零重启。

## 为什么在 Sealos 上部署 Campfire RPG？

- **一键部署**：通过单个 [Sealos](https://sealos.io) 模板完成持久化 SQLite 存储、HTTPS 域名与反向代理来源配置。
- **Kubernetes 底座**：以受限非 root StatefulSet（`UID 1000`、`RuntimeDefault` seccomp、丢弃全部 Linux 能力）运行，内置 `/readyz` 与 `/healthz` 探针。
- **按量付费资源**：仅请求 `200m` CPU 与 `25Mi` 内存，同时为 NestJS 冷启动提供 `2` CPU / `256Mi` 突发余量。
- **持久化存储**：Pod 替换后保留 SQLite WAL 数据库、战斗地图与战役导出数据。

## 部署指南

1. 打开 [Campfire RPG 模板](https://sealos.io/products/app-store/campfire-rpg) 并点击 **Deploy Now**。
2. 确认自动生成的应用名与公网域名并提交部署，无需手动填写机密参数。
3. 镜像拉取完成后，典型部署耗时约 2-3 分钟。等待 StatefulSet 达到 `1/1 Running` 与 `0` 次重启，并确认 `vn-data` 状态为 `Bound`。
4. 打开公网 HTTPS 地址或应用卡片；首次启动页面显示 **Light the fire — set up the first admin account**。
5. 填写用户名、可选显示名称与密码，点击 **Light the fire** 创建管理员账号。
6. 点击 **New campaign**，选择规则系统（或 **None / homebrew**），再点击 **Create campaign** 进入战役工作台。

## 登录与访问

Campfire RPG 采用首用户本地初始化机制，无预设密码。`GET /api/v1/auth/status` 返回 `{"setupRequired":true,"localLoginEnabled":true,"signupEnabled":false,"oidcEnabled":false}`。

1. 打开 `https://<app_host>.<Sealos 域名>/`。
2. 填写 **Username**、可选 **Display name**、**Password** 与 **Confirm password**，点击 **Light the fire**。
3. 后续访问通过 `campfire_session` httpOnly Cookie 鉴权（凭据使用 `scrypt` 哈希存储，30 天滑动有效期，最长 90 天）。
4. 可在 **API tokens**（`/tokens`）创建作用域受限的个人访问令牌（`cf_pat_...`）用于 REST 或 MCP 客户端。未认证请求 `/api/v1/campaigns` 返回 HTTP `401`。
5. 默认未开启邮件找回密码功能，管理员可在 **Admin**（`/admin`）管理用户与重置操作。

## 使用 Campfire RPG

### 战役、规则系统与 MCP

创建战役后，左侧边栏提供 **Dashboard**、**Party**、**Inventory**、**Encounters**、**Cast**、**My Notes**、**Quests**、**Session Zero**、**Storylines**、**Compendium**、**Library**、**World**、**NPCs**、**Factions**、**Sessions** 与 **Timeline**。可在 **Admin -> Rule systems**（`/admin/rules`）安装开放规则包，或直接使用 **None / homebrew** 模式。

## 存储与持久化

所有持久状态保存在 `1Gi` ReadWriteOnce 卷 `vn-data` 挂载的 `/data` 目录，包括 SQLite WAL 数据库、`/data/uploads` 头像与地图文件以及 `/data/audit-archives` 审计归档。经 Pod 重启实测，创建的 `Sealos QA Final` 战役与登录会话完整保留，`/readyz` 返回 HTTP `200`。

## 扩缩容

Campfire RPG 在单个 `ReadWriteOnce` 卷上运行嵌入式 SQLite（`better-sqlite3` WAL 模式），因此本模板将副本数固定为 `1`（`minReplicas: 1`、`maxReplicas: 1`），不支持多副本水平扩容。

面对更大地图库或高频战役活动时：

- 在 Canvas 中按 Sealos 资源阶梯纵向提高 CPU 与内存上限（如导入大量规则包导致内存上升时从 `256Mi` 升至 `512Mi`）。
- 如需存放大量战斗地图或消除 `DISK_SPACE_LOW` 就绪告警，可在 Sealos 中扩大 `/data` 卷容量。

## 故障排查

### `/readyz` 返回 `degraded: true` 且 `disk: DISK_SPACE_LOW`

在默认 `1Gi` 卷下，Campfire 仍返回 HTTP `200` 且 `DATABASE_OK`、`WRITE_OK`、`SCHEMA_OK`、`WAL_OK`、`QUICK_CHECK_OK` 均为正常，`DISK_SPACE_LOW` 为容量提示告警。如需存放大量地图或消除该告警，可在 Sealos 中将 `/data` 扩容至 `2Gi` 及以上。

### 反向代理后登录 Cookie 或 API 请求异常

请确认 `TRUST_PROXY=1` 且 `ORIGIN` 与 Ingress 上配置的 `https://<app_host>.<Sealos 域名>` 完全一致。更换域名后若未同步更新 `ORIGIN`，浏览器请求会触发 CORS 拒绝。

### 获取帮助

- [Campfire RPG 官方文档](https://playcampfire.net)
- [Campfire RPG GitHub 问题反馈](https://github.com/AwsomeFox/campfire/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Campfire RPG 采用 MIT 许可证（`MIT`），详见 [Campfire RPG GitHub 仓库](https://github.com/AwsomeFox/campfire)。本 Sealos 模板遵循 `templates` 仓库的许可证。
