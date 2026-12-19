# 在 Sealos 上部署和托管 Buzz

Buzz 是一个开源、可自托管的 Nostr 工作区，让人类与 AI 智能体通过绑定身份的频道、话题、工作流、Git 仓库和私有媒体展开协作。本 Sealos 模板使用固定版本的 Buzz `0.3.0` Relay，搭配 KubeBlocks PostgreSQL `16.4`、带 Sentinel 的 KubeBlocks Redis `7.2.7`，以及内置私有 Silo S3 兼容存储。

![Buzz GitHub 仓库概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/buzz/website-screenshot.webp)

## 关于 Buzz 托管

本模板部署一个加固的单副本 Relay StatefulSet、一个 KubeBlocks PostgreSQL `16.4` Cluster、一个包含 Redis Sentinel 组件的 KubeBlocks Redis `7.2.7` Cluster，以及一个内置 Silo StatefulSet。Relay 通过 PostgreSQL 保存权威事件日志与仓库状态，通过 Redis 处理在线状态与发布订阅，通过 Silo 保存 Blossom 媒体与 Git pack 对象。三个初始化容器会依次等待 PostgreSQL、Redis 与私有 `buzz-media` 桶就绪，随后启动 Relay。

访问基于 Nostr 身份。必填输入 `owner_pubkey` 会通过 `RELAY_OWNER_PUBKEY` 引导 relay 所有者，匹配的私钥由运维者在自己的 Buzz 桌面端、移动端或 NIP-07 签名器中保管。模板提供浏览器请求 `text/html` 时显示的信息型 Buzz Web UI、面向普通 relay 客户端的 NIP-11 文档、NIP-98 认证 HTTP API、NIP-42 认证 WebSocket、`/media` Blossom 端点，以及 `/invite/<code>` 邀请落地页。

2026-12-20 的线上验证覆盖了所有者引导、未认证 API 返回 `401`、NIP-98 邀请签发与领取、重复领取幂等、NIP-42 成员认证、非成员拒绝、私有频道创建与成员加入、消息发布与查询、认证 Blossom PNG 上传与下载、匿名媒体读取返回 `401`、匿名访问桶返回 `403`、Relay 与 Silo Pod 替换后的数据保留、`/health` 返回 HTTP `200`，以及干净日志。必需的 Git 对象存储一致性探针在启动时通过，并在 Pod 替换后继续通过。

## 常见使用场景

- **人类与智能体项目房间**：为团队成员与自治智能体分配独立 Nostr 身份、频道成员资格、签名消息与可搜索项目历史，统一运行在自托管工作区中。
- **私有工程协作空间**：在自主控制的 HTTPS 域名上运行私有频道、邀请制成员、工作流、评审讨论、媒体批注与 Git 项目协作。
- **主权团队沟通**：把 relay、事件日志、仓库状态、媒体对象与服务凭据保存在同一个 Kubernetes 命名空间中，并按自己的备份策略管理持久卷。
- **可审计协作**：使用签名 Nostr 事件、NIP-42 WebSocket 认证、NIP-98 HTTP 认证和按身份划分的权限，追踪人员、智能体与自动化工作流。
- **内部社区或试点部署**：从经过实测的单节点拓扑起步，连接官方 Buzz 客户端，并随着频道、媒体和仓库增长通过 Sealos Canvas 扩展存储与资源。

## 部署 Buzz 的依赖

- 一个能够调度以下工作负载的 Sealos 工作区：一个 Relay StatefulSet（请求 `50m` CPU / `12Mi` 内存，限制 `500m` CPU / `128Mi` 内存）、一个 Silo StatefulSet（请求 `100m` / `12Mi`，限制 `1` / `128Mi`），以及下方列出的辅助容器与 KubeBlocks 数据库组件。
- 必填部署输入 `owner_pubkey`：64 位小写十六进制 Nostr 公钥。请在官方 Buzz 客户端或可信 Nostr 工具中生成密钥对，并把私钥保存在 Sealos 与本模板之外。
- 由 `openebs-backup` 支撑的五个持久卷声明：Relay Git 数据 `/data/git` 使用 `1Gi`，Silo `/data` 使用 `1Gi`，PostgreSQL 数据使用 `1Gi`，Redis 与 Redis Sentinel 各使用 `1Gi`。实测初始总存储为 `5Gi` ReadWriteOnce。
- 一个具备 TLS 终止、HTTP WebSocket 升级、最高 `32m` 请求体和长连接代理能力的公网 HTTPS 主机名。根路径 Ingress 会在同一个生成主机上承载 Web UI、NIP-11、API、WebSocket、邀请页面和 `/media` 路径。
- 官方 Buzz 客户端，例如 `block/buzz-app` 中的桌面端、`block/buzz-mobile` 中的移动端，或支持 NIP-42、NIP-98 与 Buzz 协议的 Nostr 客户端。仅使用浏览器时可以查看信息型 Web UI 与邀请落地页。
- 每位成员自己的 Nostr 密钥与客户端签名器。Relay 强制校验成员资格，因此新成员需要先由所有者或管理员签发邀请，或由运维者执行 `buzz-admin add-member`，之后其 WebSocket 连接才会被接纳。
- 把 PostgreSQL、Redis、Silo 桶数据与 Relay Git 卷作为一个一致性恢复集备份的运维流程。内置 Silo 存储为私有存储，仅通过内部 ClusterIP Service 访问。

### 部署依赖

- [Buzz GitHub 仓库](https://github.com/block/buzz) — Relay、共享 Rust crate、NIP 规范、CLI 与运维工具。
- [Buzz README](https://github.com/block/buzz/blob/relay-v0.3.0/README.md) — 产品概览、客户端仓库、快速开始与架构简介。
- [生产 Docker Compose 配置](https://github.com/block/buzz/blob/relay-v0.3.0/deploy/compose/compose.yml) — 上游单节点拓扑，包含 Relay、PostgreSQL、Redis、Silo、桶初始化与持久卷。
- [生产 Compose 指南](https://github.com/block/buzz/blob/relay-v0.3.0/deploy/compose/README.md) — 部署、升级、密钥稳定性、Silo 版本固定与对象存储一致性说明。
- [Relay 设置参考](https://github.com/block/buzz/blob/81fab771919b78fa860319968e050f4c89a688c8/docs/relay-settings.md) — 完整环境变量目录、默认值、访问门槛、媒体限制、Git 限制与启动选项。
- [对象存储上的 Git 规范](https://github.com/block/buzz/blob/relay-v0.3.0/docs/git-on-object-storage.md) — A3 条件写入要求、一致性探针与 Git 仓库存储模型。
- [Buzz 架构文档](https://github.com/block/buzz/blob/relay-v0.3.0/ARCHITECTURE.md) — Relay、数据库、发布订阅、媒体、Git 与客户端子系统边界。
- [官方 Dockerfile](https://github.com/block/buzz/blob/relay-v0.3.0/Dockerfile) — 固定镜像 `ghcr.io/block/buzz:0.3.0` 的构建与入口定义。
- [Buzz 桌面客户端仓库](https://github.com/block/buzz-app) — 用于连接 Nostr 身份并使用完整工作区的官方人类客户端。
- [Buzz 移动客户端仓库](https://github.com/block/buzz-mobile) — 面向 iOS 与 Android 的 Flutter 客户端。
- [Apache-2.0 许可证](https://github.com/block/buzz/blob/relay-v0.3.0/LICENSE) — 上游许可条款。

## 实现细节

**架构组件：**

- **Template CR（`Template/buzz`）**：声明 Buzz 标题、GitHub 项目地址、Logo、官网截图、中英文描述与 README 链接、`tool`、`ai`、`backend` 分类、自动生成的 `app_name` 与 `app_host` 默认值、自动生成的 relay/HMAC/Silo 密钥，以及必填输入 `owner_pubkey`。该 CR 在 Sealos 应用命名空间中持有全部运行时资源。
- **Relay StatefulSet（`${{ defaults.app_name }}`）**：运行一个加固副本，设置 `revisionHistoryLimit: 1`、`serviceName` 与生成的应用名一致、Launchpad 最小与最大副本注解均固定为 `1`、60 秒终止宽限期、非 root UID/GID `1000:1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp、移除全部 Linux capabilities，并禁用 ServiceAccount Token 自动挂载。
- **Buzz Relay 容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/block/buzz:0.3.0@sha256:84f34c5b801192665b1a05939518d746f25184babf4d6e927d0de7e12e9c5674`，设置 `imagePullPolicy: IfNotPresent`。容器暴露 `3000` 端口用于 HTTP、REST、WebSocket 与邀请页面，暴露 `8080` 端口用于 `/_liveness` 与 `/_readiness`。
- **`wait-for-postgresql` 初始化容器**：使用固定的 PostgreSQL `16.4` Alpine 客户端镜像，最多等待约 10 分钟，直到 `buzz` 数据库可以接受已认证的 `SELECT 1` 查询。连接信息从 `<app_name>-pg-conn-credential` 读取 `host`、`port`、`username` 与 `password`。
- **`wait-for-redis` 初始化容器**：使用固定的 Redis `7.2.7` Alpine 客户端镜像，通过 `<app_name>-redis-redis-account-default` 中的凭据向 `<app_name>-redis-redis-redis.<namespace>.svc.cluster.local:6379` 发送 `PING`，等待返回 `PONG`。
- **`wait-object-storage` 初始化容器**：使用 `ghcr.io/netvark/mc:RELEASE.2025-05-21T01-59-54Z@sha256:09f93f534cde415d192bb6084dd0e0ddd1715fb602f8a922ad121fd2bf0f8b44` 配置指向内部 Silo 的 `mc` 别名，以 `--ignore-existing` 创建 `buzz-media` 桶，通过 `mc anonymous set none` 关闭匿名访问，并用 `mc stat` 校验桶状态。
- **Relay Git 卷（`vn-datavn-git`）**：通过 `volumeClaimTemplates` 在 `openebs-backup` 上申请 `1Gi` ReadWriteOnce，带有 `path: /data/git` 注解并挂载到 `/data/git`，为 relay 提供 `BUZZ_GIT_REPO_PATH` 对应的 Git 仓库工作路径与 pack 缓存。
- **KubeBlocks PostgreSQL Cluster 与 RBAC（`${{ defaults.app_name }}-pg`）**：使用 `postgresql-16.4.0` 的 Cluster，包含一个 `postgresql` 组件副本、`terminationPolicy: Delete`、`switchPolicy.type: Noop`、`disableExporter: true`、`running` 日志和首选 Pod 反亲和，并带有匹配的 `ServiceAccount`、`Role` 与 `RoleBinding`。其 `data` 卷在 `openebs-backup` 上申请 `1Gi` ReadWriteOnce，保存 Nostr 事件日志、用户、成员关系、频道、仓库元数据、工作流、审计记录与搜索数据。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：以 UID/GID `70:70` 和 PostgreSQL `16.4` Alpine 镜像运行一次，等待 PostgreSQL 就绪，在 `buzz` 数据库不存在时创建它，并验证数据库存在后再由 Relay 启动。允许最多八次重试，完成 300 秒后清理。
- **KubeBlocks Redis Cluster 与 RBAC（`${{ defaults.app_name }}-redis`）**：使用 Redis `7.2.7` 的 Cluster，设置 `terminationPolicy: Delete`、首选 Pod 反亲和，并带有匹配的 `ServiceAccount`、`Role` 与 `RoleBinding`。它定义一个 `redis-7` 副本和一个 `redis-sentinel-7` 副本，两者各自在 `openebs-backup` 上申请 `1Gi` ReadWriteOnce 的 `data` 卷。Relay 通过 Redis 处理在线状态、发布订阅与成员名册分发。
- **私有 Silo StatefulSet（`${{ defaults.app_name }}-silo`）**：运行一个加固副本，镜像为 `pgsty/silo:RELEASE.2026-09-16T00-00-00Z@sha256:635197cb9f36d01bee221d34d1c7d7960f6a95c48b0b6c01d99cd13bdae51a46`，以非 root UID/GID `1000:1000` 运行 `server /data --console-address ':9001'`。它把 `vn-data`（`openebs-backup` 上 `1Gi` ReadWriteOnce）挂载到 `/data`，在 `9000` 端口提供 S3 API，并在 `/minio/health/live` 与 `/minio/health/ready` 提供健康检查。控制台端口 `9001` 保留在 Pod 内部。
- **Relay Service（`${{ defaults.app_name }}`）**：ClusterIP Service，将 `80` 端口转发到 Relay 容器的命名 `http` 端口 `3000`。
- **Silo Service（`${{ defaults.app_name }}-silo`）**：ClusterIP Service，将 `9000` 端口转发到 Silo 容器的命名 `api` 端口。Relay 与 `wait-object-storage` 通过 `http://<app_name>-silo.<namespace>.svc.cluster.local:9000` 访问它。
- **根 HTTP/HTTPS Ingress（`${{ defaults.app_name }}`）**：使用 `${{ SEALOS_CERT_SECRET_NAME }}` 发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，强制 HTTPS 跳转，允许 `32m` 请求体、`64k` 客户端请求头与代理缓冲区、`4 128k` 大客户端请求头缓冲区，关闭代理缓冲，使用 HTTP/1.1 后端代理，设置 300 秒发送与读取超时，并为 JavaScript、CSS、GIF、JPEG 与 PNG 响应缓存 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：名为 `Buzz` 的 `link` 类型 App，使用 `displayType: normal` 和生成的 HTTPS 地址，为 Launchpad、Desktop 与 Canvas 提供入口。
- **运行时清单**：一个 Template CR 加 15 个运行时资源：两个 KubeBlocks Cluster、两个 StatefulSet、两个应用 Service、两组数据库 RBAC 资源、一个 PostgreSQL 初始化 Job、一个 Ingress 和一个 App 入口。KubeBlocks 还会创建内部数据库 Service、配置、账户 Secret 与持久卷声明；模板不创建外部 `ObjectStorageBucket`。

**配置：**

- **固定运行时镜像**：Relay 使用 `ghcr.io/block/buzz:0.3.0@sha256:84f34c5b801192665b1a05939518d746f25184babf4d6e927d0de7e12e9c5674`；Silo 使用 `pgsty/silo:RELEASE.2026-09-16T00-00-00Z@sha256:635197cb9f36d01bee221d34d1c7d7960f6a95c48b0b6c01d99cd13bdae51a46`；`mc` 使用 `ghcr.io/netvark/mc:RELEASE.2025-05-21T01-59-54Z@sha256:09f93f534cde415d192bb6084dd0e0ddd1715fb602f8a922ad121fd2bf0f8b44`。所有镜像均设置 `imagePullPolicy: IfNotPresent`。
- **生成名称与公网源站**：`app_name` 与 `app_host` 默认都为 `buzz-${{ random(8) }}`。Relay 设置 `RELAY_URL=wss://<app_host>.<domain>`、`BUZZ_MEDIA_BASE_URL=https://<app_host>.<domain>/media` 与 `BUZZ_CORS_ORIGINS=https://<app_host>.<domain>`。Ingress、App 入口、TLS 主机与 API 源站使用同一个生成主机名。
- **所有者身份**：必填输入 `owner_pubkey` 必须是 64 位小写十六进制 Nostr 公钥，并映射到 `RELAY_OWNER_PUBKEY`。Relay 会把该身份引导为社区所有者与应急运维身份。匹配私钥保留在运维者的 Nostr 客户端或 NIP-07 签名器中，模板始终不保存私钥。
- **生成的应用密钥**：`relay_private_key` 与 `git_hook_hmac_secret` 均通过 `random(64)` 生成 64 位小写十六进制值，并把非十六进制字符替换为 `a`，分别映射到 `BUZZ_RELAY_PRIVATE_KEY` 与 `BUZZ_GIT_HOOK_HMAC_SECRET`。在部署整个生命周期内保持这两个值稳定，以维持 relay 签名身份、Git hook 校验与存储状态一致。
- **内部 Silo 凭据**：`silo_root_user` 默认是 `buzz`，`silo_root_password` 生成 32 位小写十六进制值。Relay 把它们作为 `BUZZ_S3_ACCESS_KEY` 与 `BUZZ_S3_SECRET_KEY`，Silo 把它们作为 `MINIO_ROOT_USER` 与 `MINIO_ROOT_PASSWORD`。升级期间保持两者稳定。
- **PostgreSQL 连接**：`pg-init` Job 与 `wait-for-postgresql` 初始化容器从 `<app_name>-pg-conn-credential` 读取 `host`、`port`、`username` 与 `password`。Relay 组合 `DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/buzz?sslmode=disable`，并通过 `BUZZ_AUTO_MIGRATE=true` 在启动时执行内置迁移。
- **Redis 连接**：`wait-for-redis` 与 Relay 从 `<app_name>-redis-redis-account-default` 读取用户名与密码，连接 `<app_name>-redis-redis-redis.<namespace>.svc.cluster.local:6379`，并构造 `REDIS_URL`。
- **S3 兼容存储**：Relay 设置 `BUZZ_S3_ENDPOINT=http://<app_name>-silo.<namespace>.svc.cluster.local:9000`、`BUZZ_S3_BUCKET=buzz-media`、`BUZZ_S3_REGION=us-east-1`、`BUZZ_S3_ADDRESSING_STYLE=path` 与生成的 Silo 访问密钥对。桶会在 Relay 启动前创建并设为私有。内置 Silo 满足 Buzz Git 存储一致性门槛所需的 A3 线性一致条件写入行为。
- **访问与成员门槛**：`BUZZ_REQUIRE_AUTH_TOKEN=true` 要求受保护 REST API 使用签名 NIP-98 认证；`BUZZ_REQUIRE_RELAY_MEMBERSHIP=true` 仅接纳 relay 成员；`BUZZ_ALLOW_NIP_OA_AUTH=true` 接受用于智能体认证的 NIP-OA 所有者证明。匿名 REST 请求返回 `401`，已认证但非成员的身份会被拒绝并返回 `restricted: not a relay member`。
- **Git 与推送设置**：`BUZZ_GIT_REPO_PATH=/data/git`、`BUZZ_SERVE_GIT_WEB_GUI=true` 与 `BUZZ_GIT_CONFORMANCE_PROBE=true` 配置 Git 后端路径、启用 Git 浏览路由，并在启动时运行 A3 对象存储一致性探针。`BUZZ_PUSH_ENABLED=false` 关闭移动推送，因为模板未包含推送网关凭据。
- **Ingress 请求协商**：同一个根域名在普通 relay 客户端访问 `GET /` 时返回 NIP-11 JSON，在请求头包含 `Accept: text/html` 时返回信息型 Buzz Web UI。`/invite/<code>` 邀请落地页会展示带有社区主机与 **Accept invite in Buzz** 操作的 HTML 页面。
- **健康探针**：Relay 的启动与存活探针调用 `8080` 端口的 `GET /_liveness`，就绪探针调用 `GET /_readiness`。启动探针每 2 秒运行一次，3 秒超时，失败阈值 `60`；就绪探针每 10 秒运行一次，阈值 `6`；存活探针每 30 秒运行一次，阈值 `3`。Silo 在 `9000` 端口使用 `/minio/health/live` 与 `/minio/health/ready`。
- **运行时用户与时区**：Relay 与 Silo Pod 以非 root UID/GID `1000:1000`、`fsGroup: 1000` 与 `RuntimeDefault` seccomp 运行。PostgreSQL 辅助容器以 `70:70` 运行，Redis 辅助容器以 `999:1000` 运行，`mc` 初始化容器以 `65534:65534` 运行。应用与 Silo 容器均设置 `TZ=Asia/Shanghai`；辅助容器继承 Pod 时区。
- **首次启动顺序**：KubeBlocks 启动 PostgreSQL 与 Redis，`pg-init` 创建 `buzz` 数据库，Silo 启动后由 `wait-object-storage` 创建私有桶；Relay 等待三个依赖全部就绪，执行迁移，确保部署社区存在，引导 `RELAY_OWNER_PUBKEY`，通过 A3 探针接纳 Git 对象存储后端，最后进入 Ready。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Buzz Relay 主容器（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | 通过 `vn-datavn-git` 在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce，挂载到 `/data/git` |
| `wait-for-postgresql` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-redis` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-object-storage` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| Silo 主容器（`${{ defaults.app_name }}-silo`） | 100m | 1 | 12Mi | 128Mi | 通过 `vn-data` 在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce，挂载到 `/data` |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL `16.4` `postgresql` 组件 | 50m | 500m | 51Mi | 512Mi | 通过 `data` 在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce |
| KubeBlocks Redis `7.2.7` `redis` 组件 | 50m | 500m | 51Mi | 512Mi | 通过 `data` 在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce |
| KubeBlocks Redis `7.2.7` `redis-sentinel` 组件 | 50m | 500m | 51Mi | 512Mi | 通过 `data` 在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce |

2026-12-20 的资源调优使用 80 次采样的线上窗口。Relay 在 `500m` CPU / `128Mi` 内存上限下记录到 CPU 峰值 `0.037` 核、内存峰值 `12.21MiB`、CFS 限流 `0/287`、零 OOM 终止、零重启，并完成冷启动、邀请、成员加入、频道、媒体、故障恢复与重启后检查。Silo 在 `500m` CPU 上限下记录到 `0.5232` 核峰值与 `131/335` 次 CFS 限流（`39.1%`），该档位被淘汰；提升到 `1` CPU / `128Mi` 内存后记录到 `0.5073` 核峰值、`45.26MiB` 内存峰值、`5/226` 次 CFS 限流（`2.21%`）、零 OOM 终止与零重启，并完成全部媒体检查。PostgreSQL 与 Redis 在所列配置下完成了初始化与完整流程。

## 为什么在 Sealos 上部署 Buzz？

Sealos 将 Kubernetes 工作负载、持久存储、HTTPS 网络与运维控制整合为一个平台，适合运行主权团队工作区：

- **一键部署**：在 [Sealos](https://sealos.io) 上通过一个模板创建 Relay 与 Silo StatefulSet、KubeBlocks PostgreSQL 与 Redis Cluster、初始化 Job、持久卷、Service、Ingress 与 App 入口。
- **托管 Kubernetes 基础**：在 Canvas 中检查 Pod、日志、事件、PVC、Job、Service、Secret 与两组 KubeBlocks Cluster，同时让工作负载以加固的非 root Pod 运行。
- **持久化自托管存储**：把 Nostr 事件、成员关系、频道、工作流、Git 状态与媒体保存在由 `openebs-backup` 支撑的持久卷中。
- **内置私有对象存储**：在应用命名空间内运行 Silo，为 Blossom 媒体与 Git pack 对象提供私有桶访问，无需把对象存储暴露到公网。
- **自动公网 HTTPS 与 WebSocket 路由**：获得托管 TLS 主机名、HTTP/1.1 WebSocket 代理、`32m` 请求体与 300 秒代理超时，无需单独维护反向代理。
- **按量付费资源**：从已验证的请求与上限起步，监控实时 CPU、内存与 PVC 用量，并随着社区增长在 Canvas 中调配各组件资源。
- **Canvas、AI 对话与资源卡片**：在 Sealos 桌面中可视化运维整套服务栈，查看拓扑、检查日志并交互式调整资源。
- **开源基础**：运行 Apache-2.0 许可的 Buzz `0.3.0`，完整掌控身份、数据驻留、备份、升级与网络策略。

## 部署指南

1. 打开 [Buzz 模板](https://sealos.io/products/app-store/buzz) 并点击 **Deploy Now**。
2. 将 `owner_pubkey` 填为 64 位小写十六进制 Nostr 公钥。可在 Buzz 客户端或可信 Nostr 签名器中生成或导出该公钥，并把匹配私钥保存在集群之外。确认生成的 `app_name` 与 `app_host` 后提交部署。
3. 镜像、PostgreSQL、Redis 与 Silo 就绪后，典型部署会在 2-3 分钟内完成。打开 Canvas，检查 Relay 与 Silo StatefulSet、`<app_name>-pg` 与 `<app_name>-redis` KubeBlocks Cluster、`<app_name>-pg-init` Job、五个 PVC、两个 ClusterIP Service、Ingress 与 App 入口。
4. 等待 Relay 与 Silo Pod 显示 `1/1 Running` 且重启次数为零，两个 KubeBlocks Cluster 显示 `Running`，`pg-init` 显示 `1/1`，所有 PVC 显示 `Bound`。确认 Relay 接纳 Git 后端且健康检查正常：

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -E 'Relay owner bootstrapped|git object-store backend admitted|Media storage connected'
curl -fsS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/health
```

健康端点返回 `200`，响应体为 `ok`。启动日志包含 `Relay owner bootstrapped` 与 `git object-store backend admitted: A3 conformance probe passed`。
5. 在浏览器打开 `https://<app-host>.<Sealos domain>/`。信息型 Buzz Web UI 会显示空社区状态与 **Open in Buzz** 操作。同一主机也接受 NIP-11 relay 客户端与已认证 WebSocket 连接。
6. 打开官方 [Buzz 桌面客户端](https://github.com/block/buzz-app) 或其他受支持的 Buzz 客户端，使用 `owner_pubkey` 对应的私钥，并连接 `wss://<app-host>.<Sealos domain>`。当 relay 发送挑战时完成 NIP-42 认证。
7. 以所有者身份通过 Buzz 客户端或已认证的 `POST /api/invites` 生成邀请。把得到的 `https://<app-host>.<Sealos domain>/invite/<code>` 链接分享给队友或智能体身份。邀请落地页会说明如何在 Buzz 中接受邀请，领取后新公钥会成为成员。
8. 创建频道、添加成员、发布消息、通过 Blossom 媒体端点上传图片，并确认替换 Relay 或 Silo Pod 后数据仍然存在。正式使用前删除 QA 数据，保持 `RELAY_OWNER_PUBKEY` 与生成密钥稳定，并为五个持久卷配置一致性备份。

## 登录与首次启动

Buzz 使用 Nostr 公钥身份取代用户名与密码账户。公网入口为 `https://<app-host>.<Sealos domain>/`；账户权威来自部署输入 `owner_pubkey`，并以 `RELAY_OWNER_PUBKEY` 传给 Relay。

1. **引导所有者**：Relay 启动时会验证 `RELAY_OWNER_PUBKEY` 为 64 位小写十六进制公钥，创建部署社区，并把该公钥记录为 `owner` 角色。启动日志会输出 `Relay owner bootstrapped`。
2. **准备签名器**：把对应私钥导入官方 Buzz 桌面端、移动客户端或兼容 NIP-07 的签名器。模板只保存公钥，从不接收私钥。请安全保管私钥；系统没有邮件密码重置或账户找回流程。
3. **连接客户端**：在客户端中配置 relay 地址 `wss://<app-host>.<Sealos domain>`，并使用所有者身份登录。Relay 会发送 NIP-42 挑战，验证签名，确认成员资格，再建立 WebSocket 会话。REST 客户端使用同一身份对准确的请求 URL 与方法签名 NIP-98 请求。
4. **邀请成员**：已认证的所有者与管理员通过 `POST /api/invites` 签发邀请；空 JSON 请求体创建 30 天有效的邀请，响应包含可分享的 `/invite/<code>` URL。加入者使用 NIP-98 认证调用 `POST /api/invites/claim` 领取。首次领取返回 `joined` 并加入符合条件的默认频道；重复领取返回 `already_member`。所有者与管理员可用 `GET /api/invites` 列出邀请，并用 `POST /api/invites/revoke` 撤销邀请。
5. **运维侧成员管理**：在 Relay Pod 内使用内置 `buzz-admin` 二进制执行应急成员管理：

```bash
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- buzz-admin list-members
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- buzz-admin add-member --pubkey <64-char-hex-or-npub> --role member
```

`buzz-admin add-member` 会写入成员名册并通过 Redis 重新发布。它会接纳该身份，但不会加入 `auto_join` 默认频道；通过邀请领取会执行默认频道加入。
6. **所有者变更与恢复**：`buzz-admin` 拒绝分配 `owner` 角色。需要转移所有权时，把 `RELAY_OWNER_PUBKEY` 修改为另一个通过验证的 64 位十六进制公钥，然后重启 Relay，让启动流程重新协调所有者名册。忘记凭据时，请通过自己的安全私钥备份流程恢复 Nostr 私钥。
7. **浏览器体验**：在浏览器打开 `/` 会显示信息型 Buzz Web UI，在尚未创建频道时展示空社区状态。打开 `/invite/<code>` 会显示 **You're invited**、社区主机、**Accept invite in Buzz** 与 **Download Buzz** 操作。完整工作区操作在已认证的 Buzz 客户端中进行。

## 使用 Buzz

### 核心工作区流程

连接所有者或成员身份后，打开 Buzz 桌面端或移动端并选择该 relay。可根据签名 Nostr 角色模型创建频道、邀请成员、发布消息、打开话题并管理频道成员。私有频道接纳受邀成员并拒绝外部密钥。自动化智能体使用自己的密钥对，并在 `BUZZ_ALLOW_NIP_OA_AUTH=true` 时使用 NIP-OA 所有者证明。

已验证流程创建了一个私有 stream 频道，加入第二名 relay 成员，由所有者与成员身份分别发布消息，并成功查询到两条消息。非成员 WebSocket 连接被拒绝并返回 `restricted: not a relay member`，匿名连接收到 NIP-42 认证挑战。

### 邀请与成员管理

由于 `BUZZ_REQUIRE_RELAY_MEMBERSHIP=true`，成员资格处于强制启用状态。Relay 暴露 `POST /api/invites`、`GET /api/invites`、`POST /api/invites/claim` 与 `POST /api/invites/revoke`。每个请求都需要针对准确 HTTPS 源站、方法与请求体的 NIP-98 签名。收件人客户端接受 `/invite/<code>` 链接，用收件人密钥签名领取请求，并获得 `member` 角色。

### 媒体与 Blossom 端点

Relay 发布 `BUZZ_MEDIA_BASE_URL=https://<app-host>.<Sealos domain>/media`，后端连接 Silo 中的私有 `buzz-media` 桶。已验证图片上传到 `/upload` 与 `/media/upload` 后会返回包含 SHA-256 哈希的对象元数据。对 `/media/<sha256>` 的已认证 `GET` 与 `HEAD` 请求返回存储字节，匿名媒体读取返回 `401`，直接匿名访问桶返回 `403`。验证使用的构建会以 HTTP `415` 拒绝纯文本伪装为图片的上传。根 Ingress 允许最高 `32m` 的请求体。

### Git 仓库与托管代码

模板挂载 `BUZZ_GIT_REPO_PATH=/data/git`，设置 `BUZZ_SERVE_GIT_WEB_GUI=true`，并启用 `BUZZ_GIT_CONFORMANCE_PROBE=true`。启动探针会执行条件写入，验证对象存储后端满足对象存储 Git refs 安全所需的 A3 契约。已验证部署在 Relay 与 Silo Pod 替换前后都记录 `git object-store backend admitted: A3 conformance probe passed`。

### 推送通知

`BUZZ_PUSH_ENABLED=false` 让移动推送保持关闭，因为模板不提供推送网关凭据。核心工作区、邀请、频道、消息、媒体与 Git 流程在无推送时仍可正常运行。仅在配置由运维者管理的推送网关与相应官方 relay 设置后启用推送。

## 存储与持久化

Buzz 通过五个持久卷保存状态：

- `vn-datavn-git-<app-name>-0`：在 `openebs-backup` 上申请 `1Gi` ReadWriteOnce，挂载到 `/data/git`，用于 Relay Git 仓库工作路径与本地 pack 缓存。
- `vn-data-<app-name>-silo-0`：在 `openebs-backup` 上申请 `1Gi` ReadWriteOnce，挂载到 `/data`，保存 Silo 的 `buzz-media` 桶，包括 Blossom 媒体以及不可变 Git pack 与 manifest 对象。
- `data-<app-name>-pg-postgresql-0`：在 `openebs-backup` 上申请 `1Gi` ReadWriteOnce，保存 PostgreSQL 事件日志、用户、成员关系、频道、工作流、审计数据、搜索索引与 Git 仓库状态。
- `data-<app-name>-redis-redis-0`：在 `openebs-backup` 上申请 `1Gi` ReadWriteOnce，保存 Redis 的发布订阅、在线状态与成员名册分发持久化数据。
- `data-<app-name>-redis-redis-sentinel-0`：在 `openebs-backup` 上申请 `1Gi` ReadWriteOnce，保存 Redis Sentinel 状态。

请把 PostgreSQL、Redis、Silo 数据与 Relay Git 卷作为一个一致性集合一起备份。恢复后的 PostgreSQL 状态会引用必须同时存在于 Silo 中的媒体哈希或 Git pack 对象；仅恢复 Silo 卷则会缺少指向这些对象的关系元数据。恢复验证应启动整套服务栈，确认 Relay Ready，以所有者身份登录，打开既有频道，读取媒体对象，并执行一次 Git 读取。

使用相同 `app_name` 替换 Relay 或 Silo Pod 会复用既有持久卷。模板生成的 Relay 密钥、Git HMAC 密钥与 Silo 凭据属于部署输入；原地恢复期间请保留原值，以维持既有签名与对象授权有效。清理未使用的频道、工作流与媒体时，请使用受支持的 Buzz API 或管理流程，并在缩小或迁移存储前检查桶与数据库用量。

## 扩缩容

本模板把 Relay、Silo、KubeBlocks PostgreSQL 与 KubeBlocks Redis 均固定为一个组件副本，两个 StatefulSet 的 Launchpad 最小与最大副本均设为 `1`。该拓扑使用 ReadWriteOnce 卷、单写入者 PostgreSQL Cluster、单个 Redis/Sentinel 组合以及 Relay 进程内 WebSocket 会话。横向扩展需要上游支持的多实例设计、共享数据库与高可用服务、粘性 WebSocket 路由、共享对象存储和协调后的在线状态；模板不包含 HorizontalPodAutoscaler。

纵向扩展可通过 Canvas 资源卡片或 `kubectl set resources` 完成。起始配置为：Relay 请求 `50m` CPU / `12Mi` 内存，限制 `500m` / `128Mi`；Silo 请求 `100m` / `12Mi`，限制 `1` / `128Mi`；`pg-init` 与三个初始化容器请求 `50m` / `12Mi`，限制 `500m` / `128Mi`；PostgreSQL、Redis 与 Sentinel 请求 `50m` / `51Mi`，限制 `500m` / `512Mi`。每次只调整一个组件与一个资源档位，然后重新执行所有者登录、邀请领取、WebSocket 消息、媒体上传与读取、Git 探针验证、Pod 替换和至少 60 秒稳定采样，同时检查 OOM 事件、重启、就绪抖动、日志与 CFS 限流。

初始存储总量为五个卷合计 `5Gi`。随着事件保留、搜索数据、用户与工作流增长，扩大 PostgreSQL 存储；随着媒体与 Git pack 对象增加，扩大 Silo 存储；随着持久化数据增长，扩大 Redis 存储；并为 Relay Git 体积保持足够的仓库工作缓存空间。若 `openebs-backup` 支持卷扩展，可直接扩大对应 PVC 并验证新容量；否则请停止写入，执行一致性备份，然后迁移到更大卷，或使用唯一名称创建新部署。

## 故障排查

### Relay 停留在初始化容器或始终未就绪

Relay 在启动前等待 PostgreSQL、`buzz` 数据库、Redis 与私有 `buzz-media` 桶。首先检查 Pod、初始化容器日志、两个 KubeBlocks Cluster、`pg-init` Job 与 PVC。

```bash
kubectl -n <namespace> get statefulset,pod,svc,pvc,job,cluster,secret | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c wait-for-postgresql --tail=100
kubectl -n <namespace> logs <app-name>-0 -c wait-for-redis --tail=100
kubectl -n <namespace> logs <app-name>-0 -c wait-object-storage --tail=100
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=100
```

确认 `<app-name>-pg` 与 `<app-name>-redis` 报告 `Running`，PostgreSQL 与 Redis Pod 均 Ready，五个 PVC 为 `Bound`，并且 `<app-name>-pg-conn-credential` 与 `<app-name>-redis-redis-account-default` 存在。避免手工编辑 KubeBlocks 管理的 Secret。如果 PVC 持续 Pending，请检查 `openebs-backup` 容量与工作区配额。

### Git 一致性探针失败或 Relay 启动退出

Relay 在就绪前运行 `BUZZ_GIT_CONFORMANCE_PROBE=true`，并要求对象存储满足 Buzz A3 契约中的条件写入。失败会在 Relay 日志的 `git object-store backend admitted` 或 `A3 conformance probe` 附近显示，并阻止启动。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=300 | grep -i -E 'conformance|A3|object-store|s3|conditional'
kubectl -n <namespace> get statefulset <app-name>-silo
kubectl -n <namespace> logs statefulset/<app-name>-silo --tail=200
curl -fsS http://<app-name>-silo.<namespace>.svc.cluster.local:9000/minio/health/ready
```

保留内置 Silo 后端，或替换为能通过同一 A3 探针的 S3 兼容后端。检查 Silo Pod Ready 状态、`buzz-media` 桶、生成的 `silo_root_password` 以及 Relay 到 Silo 的网络可达性。修复存储后删除失败的 Relay Pod，让启动流程重新执行探针。

### owner_pubkey 无效、所有者引导失败或认证被拒

启用 `BUZZ_REQUIRE_RELAY_MEMBERSHIP=true` 时，relay 要求 64 位小写十六进制公钥。无效输入会在启动时触发 `RELAY_OWNER_PUBKEY` 校验错误；有效的公钥缺少匹配私钥时 Pod 可正常运行，但客户端认证会失败。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -E 'RELAY_OWNER_PUBKEY|owner|restricted|membership'
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- buzz-admin list-members
```

确认 `owner_pubkey` 恰好包含 64 位小写十六进制字符（`[0-9a-f]{64}`），不包含 `npub` 前缀或空白，并确认签名客户端持有匹配私钥。HTTP API 需要使用准确的 `https://<app-host>.<Sealos domain>` URL、方法与请求体签名 NIP-98；WebSocket 需要回应 NIP-42 挑战。确认客户端使用生成主机名且时钟同步。

### 邀请领取失败或成员无法连接

邀请领取需要有效、未过期、未撤销的邀请码，以及来自加入者公钥的准确 NIP-98 签名。通过 `buzz-admin add-member` 加入的成员可以通过 WebSocket 认证，但不会自动加入 `auto_join` 默认频道；邀请领取会完成默认频道加入。

```bash
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- buzz-admin list-members
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=300 | grep -i -E 'invite|membership|restricted|401|403'
```

当邀请码过期或被撤销时，请由所有者或管理员身份重新签发邀请。确认邀请是为当前领取的主机名签发。如果成员已出现在 `list-members` 中但仍无法操作，请检查频道成员资格与角色；relay 会有意区分 relay 成员资格、频道成员资格与所有者/管理员权限。

### 媒体上传或读取失败

Relay 要求受保护媒体路由使用 NIP-98 认证，并且只提供已授权读取。图片校验会拒绝无效或不支持的文件内容；验证构建会对伪装成图片的纯文本返回 HTTP `415`。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=300 | grep -i -E 'media|blossom|s3|bucket|upload'
kubectl -n <namespace> logs <app-name>-0 -c wait-object-storage --tail=100
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/media/<sha256>
```

确认上传请求携带有效的 NIP-98 认证、图片路由收到真实图片、`wait-object-storage` 已成功完成、Silo 处于 Ready。匿名访问 `/media/<sha256>` 应返回 `401`；直接匿名访问桶返回 `403`。如果上传超过 Ingress 限制，请让经过本模板的文件体保持在 `32m` 以下，或为更大的运维工作流提高代理限制。

### Pod 重启、内存增长或 Silo 被 CPU 限流

检查实时用量、重启原因、上一次日志与 CFS 限流。媒体验证期间 `500m` CPU 上限对 Silo 不足；已验证配置为 Silo 使用 `1` CPU / `128Mi` 内存，Relay 使用 `500m` / `128Mi`。

```bash
kubectl -n <namespace> top pod <app-name>-0 --containers
kubectl -n <namespace> top pod <app-name>-silo-0 --containers
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> describe pod <app-name>-silo-0
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --previous --tail=200
kubectl -n <namespace> logs statefulset/<app-name>-silo --previous --tail=200
```

每次只调整一个组件与一个资源档位。事件量或连接数增长时，同时检查 PostgreSQL 与 Redis 用量。每次变更后重新执行所有者登录、邀请领取、频道消息、图片上传与读取、Git 探针启动、Pod 替换和 60 秒稳定窗口验证。

### 获取帮助

- [Buzz 生产 Compose 指南](https://github.com/block/buzz/blob/relay-v0.3.0/deploy/compose/README.md)
- [Buzz Relay 设置](https://github.com/block/buzz/blob/81fab771919b78fa860319968e050f4c89a688c8/docs/relay-settings.md)
- [Buzz Git 对象存储规范](https://github.com/block/buzz/blob/relay-v0.3.0/docs/git-on-object-storage.md)
- [Buzz GitHub Issues](https://github.com/block/buzz/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Buzz 基于 [Apache License 2.0](https://github.com/block/buzz/blob/relay-v0.3.0/LICENSE) 发布。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
