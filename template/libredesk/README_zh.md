# 在 Sealos 上部署和托管 LibreDesk

LibreDesk 是一个开源客服工作台，统一管理共享邮箱、网页实时聊天与 WhatsApp 收件箱，并提供帮助中心、自动化、报表与 AI 助手。本 Sealos 模板在单个 StatefulSet 中运行 LibreDesk v2.10.0，配套 KubeBlocks PostgreSQL 16.4、带 Sentinel 的 KubeBlocks Redis 7.2.7、PostgreSQL 初始化 Job、1Gi 上传卷，以及公网 HTTPS 与 WebSocket Ingress 路由。

![LibreDesk 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/libredesk/website-screenshot.webp)

## 关于 LibreDesk 托管

LibreDesk 为客服团队提供一个自托管工作空间来管理客户会话。客服可以在共享收件箱中回复网页实时聊天访客，使用团队与标签整理会话，发布帮助中心，自动分配与路由会话，并查看响应和解决率报表。模板会部署官方 LibreDesk v2.10.0 镜像，同时配置 PostgreSQL 存储结构化应用数据，并配置 Redis 处理队列、会话与实时协作。

部署时需要填写管理员密码输入项。首次 bootstrap 运行时，LibreDesk 会安装数据库结构，使用该密码创建内置 `System` 管理员，并执行内置的全部迁移。全新部署随后会打开登录页，管理员可以立即创建 Live Chat 收件箱。邮箱、WhatsApp、Google 或 Microsoft 登录以及 AI 服务提供方属于可选集成，部署后需要额外的外部凭据。

## 常见使用场景

- **共享客服收件箱**：让多名客服在同一位置读取、分配、打标签、暂缓和解决客户会话。
- **网站实时聊天**：直接在 LibreDesk 中创建 Live Chat 收件箱，并将小部件嵌入公网网站，无需外部消息服务提供方。
- **帮助中心与知识库**：发布可搜索的帮助文章，并用这些内容支持客户和 AI 辅助回复。
- **客服自动化与 SLA 跟踪**：自动路由会话，使用宏套用保存的回复，并通过 SLA 策略监控响应目标。
- **自托管服务台**：将客户会话、账号数据、知识内容与文件上传保留在团队控制的设施中。
- **报表与质量复盘**：在管理员工作区查看响应时间、解决率、客服活动、CSAT 反馈与活动日志。

## LibreDesk 托管依赖

本模板创建一个 StatefulSet，包含四个 init 容器和 LibreDesk 服务容器；创建一个带数据库初始化 Job 的 KubeBlocks PostgreSQL 16.4.0 集群，一个包含 Redis 与 Sentinel 组件的 KubeBlocks Redis 7.2.7 集群；并创建 ClusterIP Service、根路径 HTTP Ingress、负责 `/ws` 与 `/widget/ws` 的 WebSocket Ingress、生成的 ConfigMap 和 Sealos App 入口。启动应用无需外部数据库、Redis 服务、对象存储桶或邮件提供方。

公网 HTTPS 由 Sealos Ingress 在 `https://<app-host>.<Sealos 域名>` 提供。根 Ingress 将全部应用与 API 流量转发到端口 `80` 的 LibreDesk Service；辅助 Ingress 使用 WebSocket 协议设置与一小时超时转发 `/ws` 和 `/widget/ws`。应用通过 `${{ defaults.app_name }}-pg-conn-credential` Secret 中的凭据连接 KubeBlocks PostgreSQL Service，并通过 `${{ defaults.app_name }}-redis-redis-account-default` 中的凭据连接 Redis Service。

### 部署依赖

- [LibreDesk 官网](https://libredesk.io/) - 官方产品网站、功能概览与在线演示
- [LibreDesk GitHub 仓库](https://github.com/abhinavxd/libredesk) - 源代码、版本发布与问题跟踪
- [LibreDesk 安装指南](https://docs.libredesk.io/getting-started/installation) - 官方 Docker、二进制及 PostgreSQL/Redis 安装说明
- [官方 LibreDesk Docker Compose 文件](https://github.com/abhinavxd/libredesk/blob/v2.10.0/docker-compose.yml) - 上游运行时拓扑、bootstrap 命令与环境契约
- [LibreDesk 实时聊天指南](https://docs.libredesk.io/configuration/livechat) - 小部件设置与 Live Chat 收件箱行为
- [LibreDesk GitHub Issues](https://github.com/abhinavxd/libredesk/issues) - 上游问题报告与社区支持
- [Sealos 文档](https://sealos.io/docs) - Kubernetes、网络、持久化存储、Canvas 与资源管理指南

## 实现细节

**架构组件：**

- **LibreDesk StatefulSet（`${{ defaults.app_name }}`）**：单副本，设置 `revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`，Launchpad 副本注解固定为最小 `1`、最大 `1`。Pod 关闭 ServiceAccount 令牌挂载，使用 `fsGroup: 1000` 与 `OnRootMismatch`，启用 `RuntimeDefault` seccomp，并以非 root UID/GID `1000:1000` 运行 init 容器与应用容器。
- **`wait-for-postgres` init 容器**：使用 PostgreSQL 16.4 Alpine 客户端镜像，对 KubeBlocks PostgreSQL 连接 Secret 执行 `pg_isready`，最多等待 360 秒，直到 `libredesk` 数据库可以接受连接。容器以 UID/GID `1000:1000` 运行并移除全部 Linux capabilities。
- **`wait-for-redis` init 容器**：使用摘要固定的 Redis 7.2.7 Alpine 镜像，向 Redis Service 发送带认证的 `PING`，最多等待 360 秒以获得 `PONG`。密码来自 KubeBlocks Redis 账号 Secret，容器以 UID/GID `1000:1000` 运行。
- **`prepare-data` init 容器**：以 UID/GID `1000:1000` 运行 BusyBox，在 LibreDesk bootstrap 或服务启动前，于持久卷上创建 `/data/uploads`。
- **`bootstrap` init 容器**：使用固定版本的 LibreDesk 镜像，依次执行 `./libredesk --install --idempotent-install --yes` 与 `./libredesk --upgrade --yes`。在全新数据库上，它会安装数据库结构、使用 `LIBREDESK_SYSTEM_USER_PASSWORD` 创建 `System` 用户，并执行全部内置迁移；后续启动时安装步骤会跳过，结构已是最新时升级步骤也无需执行。
- **LibreDesk 服务容器（`${{ defaults.app_name }}`）**：在端口 `9000` 上从 `/libredesk` 运行 `./libredesk`。它从生成的 ConfigMap 读取 `/libredesk/config.toml`，将上传文件保存到 `/data/uploads`，并通过 KubeBlocks Secret 与 Service DNS 名称连接 PostgreSQL 和 Redis。
- **KubeBlocks PostgreSQL 集群（`${{ defaults.app_name }}-pg`）**：一个 `postgresql-16.4.0` Cluster，包含一个 `postgresql` 组件、专用 ServiceAccount、Role、RoleBinding、一个 1Gi 的 `openebs-backup` 数据卷，以及标准 `50m/51Mi` 至 `500m/512Mi` 资源档位。
- **`pg-init` Job（`${{ defaults.app_name }}-pg-init`）**：使用 `pg_isready` 等待 PostgreSQL，当非默认数据库 `libredesk` 不存在时创建它，并验证数据库连接。它使用 PostgreSQL 16.4 Alpine 客户端镜像，以 UID/GID `1000:1000` 运行，并从 KubeBlocks 连接 Secret 读取凭据。
- **KubeBlocks Redis 集群（`${{ defaults.app_name }}-redis`）**：一个 `redis-7.2.7` Cluster，设置 `topology: replication`，包含一个 `redis` 组件和一个 `redis-sentinel` 组件，各自拥有 1Gi `openebs-backup` 卷与标准 `50m/51Mi` 至 `500m/512Mi` 资源档位。Redis 为 LibreDesk 提供队列、缓存与实时协作能力。
- **生成的 ConfigMap（`${{ defaults.app_name }}`）**：在 `vn-configvn-toml` 键中保存完整的 LibreDesk TOML 配置，包括公网 `root_url`、上传提供方、PostgreSQL/Redis 默认值、工作线程数量、速率限制与应用会话设置。它通过 `subPath` 只读挂载到 `/libredesk/config.toml`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service，对外暴露端口 `80`，转发到 LibreDesk 容器的 `http` 端口 `9000`。
- **根 HTTP Ingress（`${{ defaults.app_name }}`）**：发布由 `app_host` 定义的 HTTPS 地址，将 HTTP 重定向到 HTTPS，把 `/` 转发到应用 Service，允许最大 `32m` 请求体，设置 64k 客户端与代理缓冲区，关闭代理缓冲，配置 300 秒读写超时，并为常见静态资源配置 30 天缓存。
- **WebSocket Ingress（`${{ defaults.app_name }}-ws`）**：使用 `backend-protocol: WS`、关闭缓冲与 3600 秒读写超时，将 `/ws` 和 `/widget/ws` 路由到同一 Service，使客服与访客的实时连接保持在线。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：一个 `app.sealos.io/v1` 链接，可从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **持久化存储**：`vn-data` 是挂载到 `/data` 的 1Gi ReadWriteOnce 存储声明，用于 `/data/uploads`。PostgreSQL、Redis 与 Redis Sentinel 各自使用一个独立的 1Gi ReadWriteOnce KubeBlocks 数据声明，存储类为 `openebs-backup`。本模板不创建对象存储桶。

**配置：**

- **镜像**：LibreDesk `libredesk/libredesk:v2.10.0@sha256:84a1640e169a0aa67c985b3530a8c7790171480ad6ddc6b8d53efb4467b478d2`；PostgreSQL 客户端与初始化 Job `public.ecr.aws/docker/library/postgres:16.4-alpine`；Redis 客户端 `redis:7.2.7-alpine@sha256:ddd16a9b1575a774c7e62956be8daa1de5b32cfb5c25b7a216aefed8e0919f9b`；数据目录准备 `busybox:1.37.0`。KubeBlocks 提供 PostgreSQL `16.4.0` 与 Redis `7.2.7`。
- **生成的默认值**：`app_name` 与 `app_host` 使用 `libredesk-<random>` 形式；`libredesk_encryption_key` 生成随机 32 位值，由 bootstrap、服务容器与生成的 `config.toml` 共享。请在部署生命周期内保持该密钥一致。
- **模板输入**：

  | 输入 | 必需 | 默认值 | 用途 |
  | --- | --- | --- | --- |
  | `system_user_password` | 是 | 无 | `System` 管理员的初始密码，长度为 10 至 72 位，并包含大写字母、小写字母、数字与特殊字符 |

- **公开与内部端点**：公网入口为 `https://<app_host>.<Sealos 域名>`，并写入 `app.root_url`。根 Ingress 覆盖 `/`，辅助 Ingress 覆盖 `/ws` 与 `/widget/ws`，健康检查使用端口 `9000` 上的 `GET /health`。在 Pod 内部，PostgreSQL 通过 `${{ defaults.app_name }}-pg-conn-credential` 访问；Redis 使用 `${{ defaults.app_name }}-redis-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local:6379`，密码来自 `${{ defaults.app_name }}-redis-redis-account-default`。
- **运行时设置**：`TZ=Asia/Shanghai`；`LIBREDESK_UPLOAD__FS__UPLOAD_PATH=/data/uploads`；`config.toml` 设置 `app.log_level=info`、`app.env=prod`、`app.check_updates=false`、`app.server.address=0.0.0.0:9000`、`disable_secure_cookies=false`、`session_lifetime=9h`、`local_login_enabled=true`、`upload.provider=fs`、`max_file_upload_size=32` 以及上文列出的 32 MB 最大请求体。PostgreSQL 与 Redis 的主机、端口、用户和密码通过 KubeBlocks Secret 注入，并未硬编码在 ConfigMap 中。
- **持久化与首次启动行为**：`vn-data` 在 `/data/uploads` 保留上传文件；PostgreSQL 保存应用记录，Redis 保存队列与会话状态。`pg-init` Job 会在 bootstrap 运行前创建 `libredesk` 数据库。bootstrap 只安装一次数据库结构与初始 `System` 用户，之后每次重启都幂等升级。删除 Instance 会同时移除应用与 KubeBlocks 存储声明。
- **健康探针**：LibreDesk 服务使用 `GET /health` 完成 startup、readiness 与 liveness 检查。startup 探针每 5 秒运行一次，允许 60 次失败；readiness 每 10 秒运行一次，允许 3 次失败；liveness 每 20 秒运行一次，允许 3 次失败。健康响应为 HTTP `200` 与 `{"status":"success","data":true}`。
- **安全上下文**：Pod 使用 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch` 与 `RuntimeDefault` seccomp。全部应用与 init 容器以 UID/GID `1000:1000` 运行，启用 `runAsNonRoot: true`、`allowPrivilegeEscalation: false` 并移除全部 Linux capabilities。Pod 关闭 ServiceAccount 令牌挂载。
- **认证与恢复**：本地登录已启用，内置管理员用户名为 `System`，不存在默认密码。必需的 `system_user_password` 输入提供首次密码。本模板未配置 SMTP 或外部身份提供方，因此密码重置邮件和团队邀请邮件的投递需要在部署后配置外部邮件集成。管理员密码可在运行中的容器内通过官方命令重置。
- **渠道行为**：Live Chat 无需外部凭据，可直接在管理员收件箱页面创建。邮箱渠道需要 IMAP/SMTP 或 Google/Microsoft OAuth 设置，WhatsApp 需要 Meta Cloud API 凭据，AI 功能需要单独的服务提供方配置。本模板不会预填这些外部集成。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| `wait-for-postgres` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-redis` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `prepare-data` init 容器 | 50m | 500m | 12Mi | 128Mi | 共享 `/data` 的 1Gi ReadWriteOnce |
| `bootstrap` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| LibreDesk 服务容器 | 50m | 500m | 12Mi | 128Mi | `/data` 使用 1Gi ReadWriteOnce |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |
| Redis 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |
| Redis Sentinel 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |

最终资源档位已在 Sealos 上验证：服务容器使用 `500m / 128Mi`，请求为 `50m / 12Mi`。使用最终模板的全新部署在 `500m / 128Mi` 档位完成数据库结构初始化与迁移；服务容器稳定在 `49Mi` 至 `61Mi` 内存与 `9m` 至 `18m` CPU，累计 CFS 节流周期为 `4/1316`（`0.30%`），并在 60 秒稳定窗口内保持零 OOM、零重启。登录、管理员导航、创建 Live Chat 收件箱、Pod 替换以及认证 API 回读均通过。bootstrap 与等待 init 容器也已在 `500m / 128Mi` 档位完成冷启动。

## 为什么在 Sealos 上部署 LibreDesk？

- **一键部署客服工作台**：通过单个模板创建 StatefulSet、PostgreSQL、带 Sentinel 的 Redis、数据库初始化 Job、Service、TLS Ingress、App 入口与持久卷。
- **托管公网 HTTPS 与 WebSocket**：获得 Sealos 域名与证书，并为 `/ws` 与 `/widget/ws` 配置独立的长连接 WebSocket 路由。
- **持久化自托管数据**：在 Kubernetes 持久卷上保留上传文件、会话、设置与知识内容，在 Pod 替换后继续使用。
- **Kubernetes 原生运维**：通过 Sealos Canvas 查看 StatefulSet、KubeBlocks 集群、Pod、Job、Service、Ingress、PVC 与日志。
- **按需使用资源**：随着团队和会话量增长，通过资源卡调整 CPU、内存与持久化存储。
- **安全导向的默认配置**：使用摘要固定镜像、生成密钥、非 root 容器、移除 capabilities、禁用权限提升、启用 seccomp 并关闭 ServiceAccount 令牌挂载。
- **Canvas 与 AI 对话**：在 Sealos 工作区中查看用量、容器健康、日志与存储占用。
- **可重复部署**：使用相同拓扑与经过验证的资源档位，重新创建完整的私有 LibreDesk 部署。

## 部署指南

1. 打开 [LibreDesk 模板](https://sealos.io/products/app-store/libredesk) 并点击 **Deploy Now**。
2. 填写必需的 `system_user_password`，长度 10 至 72 位，并包含大写字母、小写字母、数字与特殊字符。保留自动生成的 `app_name` 与 `app_host`，或填写有效替代值，然后提交部署。
3. 典型部署在 2-3 分钟内完成；首次镜像拉取可能更久。部署后打开 Canvas 查看 StatefulSet、Pod、KubeBlocks PostgreSQL 与 Redis 集群、`pg-init` Job、PVC、Service、Ingress 与容器日志。
4. 等待 Pod 显示 `1/1 Running` 且全部 init 容器完成，两个 KubeBlocks 集群显示 `Running`，`pg-init` Job 显示 `Completed`。确认 `GET https://<app-host>.<Sealos 域名>/health` 返回 HTTP `200`。
5. 打开 `https://<app-host>.<Sealos 域名>/`，使用用户名 `System` 与部署时填写的密码登录。
6. 打开 **Admin** > **Inboxes** 并创建一个 **Live Chat** 收件箱，填写名称与品牌设置。随后通过小部件发送测试消息或创建会话，确认实时投递。
7. 基础部署健康后，再配置可选的邮箱、WhatsApp、帮助中心、AI 与团队设置。在面向生产开放前，通过 Canvas 检查日志、资源卡与持久卷用量。

## 登录与首次访问

公网入口为 `https://<app-host>.<Sealos 域名>`。未认证访问会打开 LibreDesk 登录页。内置管理员账号的用户名为 `System`，初始密码来自必需的 `system_user_password` 输入。系统不存在默认密码，该管理员也不需要执行首个用户注册步骤。

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>/`，等待登录页加载完成。
2. 在 **Email** 字段输入 `System`，在 **Password** 字段输入 `system_user_password` 对应的密码，然后点击 **Sign in**。
3. 管理员进入 `/inboxes/assigned`，可从侧边栏打开 **Admin**，进入工作区、收件箱、会话、生产力、团队成员、通知、安全与集成设置。
4. 打开 **Admin** > **Inboxes** > **New inbox**，选择 **Live Chat**，填写名称与品牌名称后点击 **Create**。新的收件箱会立即出现在列表中。
5. 打开收件箱的 **Setup** 标签页，复制小部件代码或在公开站点测试小部件。客服与访客之间的实时消息使用 `/ws` 和 `/widget/ws` 路由。
6. 退出登录并重新登录以确认凭据。全新部署中 `config.toml` 的会话有效期为 9 小时。

需要重置内置 `System` 密码时，在运行中的 LibreDesk 容器内执行官方命令，并按提示输入新密码：

```bash
kubectl exec -it -n <namespace> <app-pod> -c <app-name> -- \
  ./libredesk --set-system-user-password
```

本模板未配置 SMTP，因此密码重置邮件与团队邀请邮件需要在配置邮件集成后才能投递。对重新部署的实例修改 `system_user_password` 输入不会替换已有密码；请使用上述命令重置。

## 使用 LibreDesk

- **收件箱与会话**：创建 Live Chat 收件箱，并使用 My Inbox、Mentions、Unassigned 与 All 视图组织会话。邮箱、WhatsApp 与其他渠道在具备外部凭据后，于 **Admin** > **Inboxes** 中配置。
- **实时聊天测试**：打开 Live Chat 收件箱的 **Setup** 标签页，预览访客小部件、复制嵌入代码，并确认访客会话能够进入客服收件箱。
- **管理员工作区**：通过 **Admin** > **General** 设置站点名称、根 URL、语言、时区、品牌、上传限制与工作区默认值。线上验证确认该页面可在登录会话中正常加载。
- **帮助中心与 AI**：管理员导航中提供 Help Center 与 AI 区域。AI 功能需要配置外部模型或服务提供方，本模板未默认启用。
- **健康与 API 检查**：`GET /health` 返回 HTTP `200`；携带会话访问 `/api/v1/inboxes` 会返回已创建的收件箱；未认证访问 `/api/v1/inboxes` 返回 HTTP `401` 与无效会话提示；缺失的静态资源返回 HTTP `404`。
- **日志与持久化**：服务启动日志应显示构建版本、语言文件加载与 `server starting`（监听 `0.0.0.0:9000`）。首次安装时 bootstrap 日志应显示 `database schema installed successfully`、`system user created successfully` 与 `upgrade complete`。Pod 替换后，管理员会话与 `Sealos QA Support` 收件箱仍可通过认证 API 读取。

## 扩缩容

请将 LibreDesk StatefulSet 保持在单个副本。该部署使用 ReadWriteOnce 上传卷，单个应用服务连接一个 PostgreSQL 实例与一个带 Sentinel 的 Redis 数据副本。Launchpad 的最小与最大副本注解固定为 `1`，与此拓扑保持一致。模板中的 KubeBlocks PostgreSQL 组件与 Redis 复制拓扑也保持单数据副本。

通过容器资源卡与 KubeBlocks 资源配置进行纵向扩容。经过验证的资源档位为：LibreDesk 服务与全部 init 容器请求 `50m / 12Mi`、限制 `500m / 128Mi`；PostgreSQL、Redis 与 Redis Sentinel 请求 `50m / 51Mi`、限制 `500m / 512Mi`。请保持数值符合 Sealos 资源阶梯，并在调整档位后观察 `kubectl top`、CFS 节流、OOM 事件、就绪状态与重启次数。

随着上传文件、会话、帮助中心内容与附件增长，扩展 `/data` 上的 `vn-data` 存储声明与 KubeBlocks PostgreSQL 存储声明。Redis 数据与 Sentinel 状态各自拥有 1Gi 声明；如果队列或缓存状态需要长期保留，可相应扩展。升级、较大迁移或调整存储前，请将 `/data/uploads` 与 PostgreSQL 一并备份。

## 故障排查

### Pod 停留在 Init，且 `prepare-data` 日志出现 `chown` 权限错误

持久卷以 `fsGroup: 1000` 挂载，`prepare-data` init 容器以 UID/GID `1000:1000` 创建 `/data/uploads`。在移除 `CHOWN` capability 后手动执行 `chown` 会失败并提示 `Operation not permitted`。请检查 init 容器日志，并保持非 root 所有权模型：

```bash
kubectl logs -n <namespace> <app-pod> -c prepare-data --tail=100
kubectl logs -n <namespace> <app-pod> -c wait-for-postgres --tail=100
kubectl logs -n <namespace> <app-pod> -c wait-for-redis --tail=100
kubectl get pod,pvc,clusters.apps.kubeblocks.io -n <namespace> | grep <app-name>
```

如果 PostgreSQL 或 Redis 仍在创建，请等待两个 KubeBlocks 集群都显示 `Running`。如果 `/data/uploads` 所有权错误，请删除失败的测试 Pod，使其使用模板中的 `fsGroup` 与 UID `1000` 设置重新创建。

### `System` 无法登录，或管理员密码未知

在登录页的 **Email** 字段使用用户名 `System`。初始密码是部署时填写的必需输入 `system_user_password`，系统没有内置默认密码。请确认 bootstrap 日志包含 `system user created successfully`，并检查 bootstrap 与服务容器中是否存在密码策略错误：

```bash
kubectl logs -n <namespace> <app-pod> -c bootstrap --tail=100
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=100
```

如果密码丢失，或全新部署复用了已有数据库，请执行 `kubectl exec -it -n <namespace> <app-pod> -c <app-name> -- ./libredesk --set-system-user-password` 重置。配置 SMTP 前，密码重置邮件不可用。

### `/health` 不可用或出现 PostgreSQL 连接失败

确认 `pg-init` 已完成、全部四个 init 容器已完成，并检查 PostgreSQL 与 Redis KubeBlocks 集群状态：

```bash
kubectl get job,pod,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
curl -fsS https://<app-host>.<Sealos 域名>/health
```

健康响应为 HTTP `200` 与 `{"status":"success","data":true}`。如果 bootstrap 报告数据库连接错误，请确认 `pg-init` Job 已完成且 PostgreSQL 连接 Secret 存在。如果 Redis 队列操作失败，请确认 Redis 集群为 `Running`，并确认带认证的 Redis Service 主机名可在 Pod 内解析。

### 上传失败或浏览器收到 HTTP 413

模板将应用上传限制设为 32 MB，请求体大小设为 `33554432` 字节，Ingress `proxy-body-size` 设为 `32m`。超过配置限制的文件会被应用或 Ingress 拒绝。请确认上传卷已挂载且可写：

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /data/uploads
```

检查 `vn-data` 声明剩余空间，并在提高允许上传大小前先扩容。如果调整应用的 `max_file_upload_size`，请同步保持 Ingress 请求体限制一致。

### 实时聊天或小部件消息不更新

LibreDesk 使用 `/ws` 与 `/widget/ws` 两个 WebSocket 路由。请确认公网主机名同时存在根 Ingress 与 `<app-name>-ws` Ingress，并确认 WebSocket Ingress 使用 `backend-protocol: WS` 与 3600 秒超时：

```bash
kubectl get ingress -n <namespace> | grep <app-name>
kubectl describe ingress <app-name>-ws -n <namespace>
```

同时检查浏览器网络面板中是否存在失败的 WebSocket 握手，并查看服务日志。WebSocket Ingress 缺失或配置错误时，登录与普通 HTTP 路由仍可用，但实时更新会失败。

### KubeBlocks 数据库或 Redis Pod 未就绪

检查集群状态、组件 Pod 与事件。冷集群上 KubeBlocks 资源可能需要一到两分钟；LibreDesk init 容器会等待两个服务最多 360 秒：

```bash
kubectl get clusters.apps.kubeblocks.io,pods,services -n <namespace> | grep <app-name>
kubectl describe cluster <app-name>-pg -n <namespace>
kubectl describe cluster <app-name>-redis -n <namespace>
kubectl get events -n <namespace> --sort-by=.lastTimestamp | tail -n 40
```

排查期间除非是临时测试实例，请不要删除 KubeBlocks 数据声明。如果 PostgreSQL 集群正在运行但 `libredesk` 数据库缺失，请检查 `pg-init` Job 日志，并通过全新部署重新执行初始化。

### 获取帮助

- [LibreDesk 安装指南](https://docs.libredesk.io/getting-started/installation)
- [LibreDesk 实时聊天指南](https://docs.libredesk.io/configuration/livechat)
- [LibreDesk GitHub 仓库](https://github.com/abhinavxd/libredesk)
- [LibreDesk GitHub Issues](https://github.com/abhinavxd/libredesk/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

LibreDesk 采用 [GNU Affero General Public License v3.0](https://github.com/abhinavxd/libredesk/blob/v2.10.0/LICENSE)。修改或再分发应用前，请阅读上游许可证与声明。
