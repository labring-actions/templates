# 在 Sealos 上部署和托管 WyrmRSS

WyrmRSS 是一个面向 Web、移动端和桌面的自托管 RSS 阅读器与聚合器，支持订阅发现、文件夹、过滤规则、稍后读、归档、Webhook、多账户以及托管 PostgreSQL 16 数据库。本 Sealos 模板以独立的 server 和 Web UI Deployment 运行 WyrmRSS `0.43.1`，后端连接一个 KubeBlocks PostgreSQL 副本，并提供自动生成的 HTTPS 访问地址。

![WyrmRSS 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/wyrmrss/website-screenshot.webp)

## 关于托管 WyrmRSS

模板会创建一个 server Deployment、一个 Web UI Deployment、一个 `pg-init` Job、一个带 `1Gi` 数据库声明的 KubeBlocks PostgreSQL `16.4.0` Cluster、数据库 RBAC、两个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos 应用入口。Web UI 在端口 `3000` 上运行 nginx，提供 React 单页应用，并把 `/api` 请求（包括可选的 `/api/fever` 端点）代理到端口 `3001` 的 server Service。Rust server 在启动时执行数据库迁移，通过进程内 worker 轮询订阅源，提供 REST 与 Fever API，并把账户、会话、订阅源、文章、文件夹、偏好设置、Webhook 和主机凭据保存在 PostgreSQL 中。

认证使用用户名和密码以及 HTTP-only 会话。全新部署没有默认账户或固定密码：界面显示 **Set up the owner account**，首个所有者需要输入 server 日志中打印的一次性 setup token。server 校验该令牌后创建管理员并关闭后续初始化。用户注册默认关闭；管理员可以在设置中开启注册、管理用户以及授予其他管理员权限。模板把 `WYRM_PUBLIC_URL` 设置为自动生成的 HTTPS 来源，并使用时区 `Asia/Shanghai`。

WyrmRSS 支持从站点或订阅源 URL 自动发现 feed、三种展示模式（River、Feed Only 和 Radar）、按订阅源过滤、OPML 导入导出、基于 `pg_trgm` 的全文搜索、稍后读、归档、键盘快捷键、Webhook、可选 RSSHub、可选 Fever API 和可选 OpenID Connect 登录。本模板默认不配置 RSSHub、Fever 和 OpenID Connect；部署后可通过设置或环境变量启用。

## 常见使用场景

- **个人 RSS 阅读中心**：使用文件夹、稍后读、归档和键盘操作持续阅读博客、新闻站点、发布说明以及 YouTube 或 HLS 视频订阅源。
- **团队或社区新闻室**：在一个实例上托管多个账户，分配管理员，并控制用户是否可以自行注册。
- **研究与监控流程**：结合文件夹、展示模式、按订阅源的包含或排除过滤、全文搜索和 Webhook，跟踪主题并把新文章推送到 Slack、Discord 或自定义端点。
- **注重隐私的订阅聚合**：把订阅、阅读历史和账户数据保存在自托管 PostgreSQL 数据库中，并通过自动生成的 HTTPS 地址访问。
- **自动化与阅读器应用集成**：启用 Fever 后连接兼容 Fever 的阅读器应用，或通过 RSSHub 实例聚合没有原生 RSS 的网站。

## 托管 WyrmRSS 的依赖

- 能够调度两个 `500m / 128Mi` 副本、一个 `500m / 512Mi` KubeBlocks PostgreSQL 副本以及一个短时 `pg-init` Job 的 Sealos 工作区。
- 位于 `openebs-backup` StorageClass 上的一个 `1Gi` ReadWriteOnce PostgreSQL 卷。
- 供自动生成的 TLS Ingress 和安全会话 Cookie 使用的公网 HTTPS 主机名。Sealos 提供主机名和通配符证书。
- 用于首次所有者初始化、订阅源管理和阅读的现代浏览器。
- 从 server Pod 到所配置订阅源、图标以及 Webhook 或 RSSHub 端点的出站 HTTPS 访问。默认禁止私有和回环地址。
- 用于 OpenID Connect 的可选身份提供方凭据与回调访问，以及可选的可达 RSSHub 部署。

### 部署依赖

- [WyrmRSS 官方网站](https://wyrmrss.com/) - 产品概览与文档。
- [WyrmRSS GitHub 仓库](https://github.com/wyrmrss/WyrmRSS) - 源代码、发行版本和问题跟踪。
- [WyrmRSS v0.43.1 README](https://github.com/wyrmrss/WyrmRSS/blob/v0.43.1/README.md) - 功能、技术栈和安装链接。
- [WyrmRSS Docker 指南](https://wyrmrss.com/getting-started/docker/) - 官方 PostgreSQL、server 和 UI Compose 配置。
- [WyrmRSS Docker Compose 文件](https://github.com/wyrmrss/WyrmRSS/blob/v0.43.1/templates/docker-compose.yaml) - 官方 server、UI 与 PostgreSQL 配置。
- [WyrmRSS Kubernetes 清单](https://github.com/wyrmrss/WyrmRSS/blob/v0.43.1/templates/kubernetes.yaml) - 官方 server 与 UI Deployment 拓扑。
- [WyrmRSS 首次运行初始化指南](https://wyrmrss.com/getting-started/setup/) - 所有者创建与 setup token 行为。
- [WyrmRSS 账户文档](https://wyrmrss.com/configuration/accounts/) - 注册、角色、密码修改与账户管理。
- [WyrmRSS server 配置](https://wyrmrss.com/configuration/server/) - 环境变量与 OIDC 设置。
- [WyrmRSS GitHub 问题跟踪](https://github.com/wyrmrss/WyrmRSS/issues) - 上游缺陷与支持请求。

## 实现细节

**架构组件：**

- **Template CR（`Template/wyrmrss`）**：定义标题、官网、仓库、双语描述、README 链接、图标、截图、自动生成的 `app_name` 和自动生成的 `app_host`。模板不声明用户输入字段。
- **Server Deployment（`${{ defaults.app_name }}-server`）**：运行一个 `ghcr.io/wyrmrss/wyrm-server:0.43.1` 副本，设置 `revisionHistoryLimit: 1` 和固定单副本 Launchpad 注解，并包含一个 `wait-for-postgresql` 初始化容器。
- **Server 容器（`${{ defaults.app_name }}-server`）**：以非 root UID/GID `1000` 运行，监听 `3001/tcp`，启动时执行 Diesel 数据库迁移，启动订阅源 worker，并提供 REST 与可选 Fever API。
- **数据库等待容器（`wait-for-postgresql`）**：以 UID/GID `70` 运行 `postgres:16.4-alpine`，在启动 server 前等待 `wyrm` 数据库和 `pg_trgm` 扩展可用。
- **Web UI Deployment（`${{ defaults.app_name }}-ui`）**：运行一个 `ghcr.io/wyrmrss/wyrm-ui:0.43.1` 副本，设置 `revisionHistoryLimit: 1` 和固定单副本 Launchpad 注解，并包含一个容器。
- **Web UI 容器（`${{ defaults.app_name }}-ui`）**：以非 root UID/GID/fsGroup `101` 运行，监听 `3000/tcp`，提供 React SPA 和静态资源，并把 API 流量代理到内部 server Service。
- **PostgreSQL RBAC（`${{ defaults.app_name }}-pg`）**：为 KubeBlocks PostgreSQL 组件创建 ServiceAccount、命名空间级 Role 和 RoleBinding。
- **KubeBlocks PostgreSQL Cluster（`${{ defaults.app_name }}-pg`）**：运行单副本 PostgreSQL `16.4.0`，设置 `terminationPolicy: Delete`，在 `openebs-backup` 上使用一个 `1Gi` ReadWriteOnce 声明，并生成名为 `${{ defaults.app_name }}-pg-conn-credential` 的连接 Secret。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：运行一个 `postgres:16.4-alpine` Pod，等待 PostgreSQL 就绪，以幂等方式创建 `wyrm` 数据库并启用 `pg_trgm` 扩展。Job 使用 `backoffLimit: 6` 和 `ttlSecondsAfterFinished: 600`。
- **Server Service（`${{ defaults.app_name }}-server`）**：ClusterIP Service 发布端口 `3001/tcp`，转发到 server 容器的命名 `http` 端口，供内部 UI 代理流量使用。
- **Web UI Service（`${{ defaults.app_name }}-ui`）**：ClusterIP Service 发布端口 `80/tcp`，转发到 UI 容器的命名 `http` 端口。
- **根路径 Ingress（`${{ defaults.app_name }}-ui`）**：把 `https://<app-host>.<Sealos domain>` 发布到 UI Service，配置托管 TLS、HTTPS 跳转、`32m` 请求体上限、64k 请求和代理缓冲区、300 秒读写超时，以及常见脚本、样式和图片资源的 30 天缓存。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：在 Launchpad 和 Sealos Desktop 中打开自动生成的 HTTPS 地址。
- **运行时清单**：渲染后的部署包含两个 Deployment、两个 Pod、一个 `pg-init` Job 及其 Pod、一个 KubeBlocks Cluster 及其 PostgreSQL Pod、一个 PVC、两个应用 Service 与提供方创建的数据库 Service、一个 Ingress、一个应用入口、数据库 RBAC，以及提供方创建的 Secret 和 ConfigMap。模板不创建 Redis、消息队列或对象存储桶。

**配置：**

- **镜像与端口**：Server 使用 `ghcr.io/wyrmrss/wyrm-server:0.43.1@sha256:e5d6f153ba9efbdd58590403f4f5e488647469cb56c7f3bd50e6fb884782b00a`，监听 `3001/tcp`；UI 使用 `ghcr.io/wyrmrss/wyrm-ui:0.43.1@sha256:dfa44e82863b7a37888ae6a113ee2802b74a3b5229ad96e5b2a53e0f96bade17`，监听 `3000/tcp`。两者都使用 `imagePullPolicy: IfNotPresent`。
- **公网路由**：公网 HTTPS 来源访问 UI Service 的端口 `80`，再转发到 nginx 的端口 `3000`。`WYRM_BACKEND_URL=http://${{ defaults.app_name }}-server:3001` 让浏览器 API 调用保持同源，同时由 nginx 把请求代理到私有 server Service。
- **公网来源**：`WYRM_PUBLIC_URL` 为不带路径、查询参数、片段或内嵌凭据的 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。缺少或无效时 server 会拒绝启动；该值还用于 CSRF 来源校验和 OIDC 回调 URL。
- **数据库连接**：`WYRM_DATABASE_CONNECTION=postgres://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/wyrm?sslmode=disable` 由 KubeBlocks 连接 Secret 组合而成。`WYRM_DATABASE_POOL_SIZE=30`。server 启动时运行内置迁移，`pg-init` 以幂等方式创建 `wyrm` 和 `pg_trgm`。
- **运行时变量**：server 和 UI workload 使用 `WYRM_PORT=3001`、`WYRM_WEB_PORT=3000` 与 `TZ=Asia/Shanghai`。默认部署不需要镜像仓库、SMTP、OIDC 或 RSSHub 凭据。
- **健康探针**：server 在端口 `3001` 使用 TCP 探针：启动探针每 5 秒执行、阈值 `60`；就绪探针每 10 秒执行、阈值 `6`；存活探针每 30 秒执行、阈值 `3`。UI 在端口 `3000` 使用 HTTP `GET /`：启动探针每 5 秒执行、阈值 `36`；就绪探针每 10 秒执行、阈值 `6`；存活探针每 30 秒执行、阈值 `3`。
- **运行身份**：两个 Deployment 都设置 `runAsNonRoot: true`、`seccompProfile: RuntimeDefault`、`automountServiceAccountToken: false`、`allowPrivilegeEscalation: false`，并移除全部 Linux capabilities。server 使用 UID/GID/fsGroup `1000`；nginx UI 使用 UID/GID/fsGroup `101` 与 `fsGroupChangePolicy: OnRootMismatch`。初始化和 Job 容器使用 Alpine `postgres` 的 UID/GID `70`。
- **数据库兼容性**：模板在 server 启动前初始化 `wyrm` 数据库和 `pg_trgm` 扩展，server 每次冷启动都会验证迁移。KubeBlocks 的 `16.4.0` 数据库替代了上游 Compose 示例中的 PostgreSQL `18`，并已通过全部数据库迁移和订阅源操作验证。
- **首次启动行为**：没有所有者时，server 在日志中打印 `No owner account yet. Open Wyrm and enter this setup token: <token>`，界面显示 **Set up the owner account**。一次性令牌在 server 启动时生成；初始化完成前如果 server 重启，令牌会重新生成。初始化成功后创建所有者账户并自动登录，后续初始化请求返回 HTTP `409`。
- **账户规则**：用户名会被规范化为 3-32 个小写 ASCII 字母、数字或下划线。密码长度必须为 8-128 个字符，并使用 Argon2id 哈希。首个账户是管理员。注册默认关闭（`registration_mode: closed`），之后可在 Settings → Instance 中开启。
- **会话与 API 安全**：会话 Cookie 使用 HTTP-only、`SameSite=Lax` 和 `Secure`；已认证的非 GET API 请求要求携带 `x-wyrm-csrf: 1` 请求头。未认证 API 请求返回 HTTP `401`，缺失的 API 路由返回 HTTP `404`，缺失静态资源返回 HTTP `200` 的 SPA HTML 外壳。
- **持久化布局**：所有持久状态都保存在 KubeBlocks PostgreSQL 的 `1Gi` 声明中：用户、会话、实例设置、订阅源、文件夹、文章、归档记录、收藏、Webhook、主机凭据和每用户偏好设置。两个应用 Deployment 都不挂载持久卷。
- **Ingress 行为**：启用 TLS 跳转。Ingress 接受最大 `32m` 的请求体，使用 64k 请求和代理缓冲区、300 秒代理读写超时，以及 30 天静态资源缓存。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| WyrmRSS server | 50m | 500m | 12Mi | 128Mi | 无 |
| WyrmRSS Web UI | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-postgresql` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 共享数据库 Secret |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 共享数据库 Secret |
| KubeBlocks PostgreSQL 16.4 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |

2026-12-18 的 Sealos 线上验证完成了全新模板部署、使用日志 setup token 创建首个所有者、创建文件夹和订阅源、成功抓取 Rust Blog 的 10 篇文章、已认证订阅列表、手动轮询、搜索、稍后读、归档、退出并重新登录，以及 Pod 替换后账户、订阅源和文章数据保留。server 最终的 `50m / 12Mi` 请求和 `500m / 128Mi` 上限档位在 60 次、60 秒稳定窗口中 CPU 峰值为 `0.0524` 核、内存峰值为 `25.39Mi`，CFS 限流为零；全新所有者初始化期间 CPU 峰值为 `0.0673` 核、内存峰值为 `33.73Mi`，CFS 限流为 `1.27%`。UI 在 `50m / 12Mi → 500m / 128Mi` 配置下 CPU 峰值为 `0.0107` 核、内存峰值为 `26.81Mi`，60 秒窗口限流为 `0%`，累计启动限流为 `1.34%`。两者均保持零 OOM Kill、零重启，`pg-init` Job 也在 `50m / 12Mi → 500m / 128Mi` 配置下完成冷启动执行。PostgreSQL 使用 KubeBlocks 的 `50m / 51Mi → 500m / 512Mi` 配置和 `1Gi` 声明。

## 为什么在 Sealos 上部署 WyrmRSS？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管 WyrmRSS 实例提供计算、数据库生命周期、持久存储、公网 HTTPS 和运维能力：

- **一键部署**：通过一个模板创建 WyrmRSS server、Web UI、PostgreSQL、初始化 Job、TLS Ingress 和应用入口。
- **托管 Kubernetes 基础**：由 Sealos 与 KubeBlocks 处理 Deployment、数据库 Cluster、Service、Secret、存储声明、发布和 Pod 恢复。
- **默认公网 HTTPS**：使用自动生成的主机名和证书保障首次所有者初始化、登录会话和浏览器访问的安全。
- **持久化存储**：把账户、订阅源、文章、文件夹、归档记录和设置保存在可跨 Pod 替换保留的 PostgreSQL 声明中。
- **按量使用资源**：两个应用 Deployment 均从经过验证的低负载配置 `50m / 12Mi` 请求和 `500m / 128Mi` 上限起步，在用量增长时提高 CPU、内存或 PostgreSQL 存储。
- **Canvas 与 AI 对话**：在同一 Sealos 工作区中查看 Pod、日志、事件、数据库状态、PVC 和就绪状态。

## 部署指南

1. 打开 [WyrmRSS 模板](https://sealos.io/products/app-store/wyrmrss) 并点击 **Deploy Now**。
2. 保留自动生成的应用名和公网主机，然后提交部署。模板不需要凭据输入，会创建 server、UI、PostgreSQL、数据库 RBAC、初始化 Job、TLS Ingress 和应用入口。
3. 典型部署在 2-3 分钟内完成。在 Canvas 中查看 Deployment、Job、KubeBlocks Cluster、Pod、Service、Ingress 和 PVC。
4. 等待 PostgreSQL Cluster 显示 `Running`，`pg-init` 显示 `Complete`，两个应用 Pod 显示 `1/1 Running` 且重启次数为零，并且 `1Gi` 声明显示 `Bound`。
5. 在 Canvas 中打开 server Pod 日志，或在工作区命名空间中执行以下命令，复制 setup token：

   ```bash
   kubectl logs -n <namespace> <server-pod> -c <app-name>-server | grep "setup token"
   ```

6. 打开应用卡片或自动生成的 HTTPS 地址。输入 setup token，选择用户名（3-32 个小写字母、数字或下划线），设置 8-128 个字符的密码，然后点击 **Create account**。
7. 打开 Settings → Folders 创建文件夹，再订阅博客主页或 RSS/Atom URL。确认订阅源成功抓取文章，且文章数量与预期一致。
8. 打开一篇文章，加入 **Read Later**，执行归档，搜索标题或描述，并刷新页面确认阅读状态保留。
9. 通过 Settings → Account 退出登录，再使用相同用户名和密码重新登录。
10. 检查 `GET https://<app-host>.<Sealos domain>/api/v1/instance`，确认未认证的 `GET /api/v1/feeds` 返回 HTTP `401`，并查看 server 和 UI 日志是否有错误。
11. 在保存生产数据前，确认 `1Gi` PostgreSQL 声明的健康状态并配置备份流程。

## 登录与初始设置

公网入口为 `https://<app-host>.<Sealos domain>/`。全新数据库会在界面显示 **Set up the owner account**；已有所有者后显示 **Sign in**。本模板不提供默认用户名、邮箱地址或密码。

setup token 来自正在运行的 server Pod 日志。server 在没有所有者时会打印 `No owner account yet. Open Wyrm and enter this setup token: <token>`，并在初始化完成前每次重启都重新生成令牌：

```bash
kubectl logs -n <namespace> <server-pod> -c <app-name>-server | grep "setup token"
```

1. 打开自动生成的 HTTPS 地址，等待 **Set up the owner account** 表单出现。
2. 粘贴 server 日志中的当前 setup token。
3. 选择用户名。用户名不区分大小写，会被规范化为小写，并且必须由 3-32 个 ASCII 字母、数字或 `_` 组成。表单默认填入 `admin`；如有需要可改为唯一名称。
4. 输入 8-128 个字符的密码并确认。密码使用 Argon2id 处理。
5. 点击 **Create account**。首个账户成为管理员并自动登录。
6. 确认阅读器主界面打开。使用 **Settings → Account → Sign out** 结束会话，再使用相同用户名和密码登录。
7. 如需创建更多读者账户，打开 **Settings → Instance**，把 **Sign-up** 设置为 **Open** 并保存。通过 **Sign up** 创建的账户默认不是管理员。管理员可在 **Settings → Users** 中提升、降级或删除用户。

WyrmRSS 没有内置邮件密码找回。已登录用户可以在 **Settings → Account** 修改密码，该操作需要当前密码，并会退出其他会话。如果所有管理员都失去访问权限，请从经过验证的备份恢复 PostgreSQL 卷，或使用新的应用名部署全新实例；在保存生产数据前，应保留经过测试的备份并妥善保管管理员凭据。

## 使用 WyrmRSS

### 订阅源、文件夹与 OPML

输入站点主页或直接 RSS/Atom URL 即可订阅。WyrmRSS 会发现 feed、保存图标并立即抓取文章。每个订阅源都有刷新间隔（`ttl`，单位为分钟；界面默认 `60`），可归入文件夹，并支持 River、Feed Only 或 Radar 展示模式。默认手动刷新间隔为 `60` 秒，因此一分钟内重复点击刷新会返回 HTTP `429`；自动轮询和每个订阅源的 TTL 仍独立运行。

在 **Settings → OPML** 中导入或导出订阅。导入会根据 OPML 文件夹推断分组名，并跳过重复的订阅 URL。在 **Settings → Feeds** 中可以查看订阅源健康状态、上次抓取时间、错误、暂停状态和按订阅源过滤规则。过滤规则可按 URL、标题或内容包含或排除文章。

### 阅读、搜索、稍后读与归档

从 River、订阅源页面或搜索结果打开文章，即可在内置阅读器中阅读。可在 **Settings → General** 配置打开时标记已读、滚动时标记已读、手动标记或不自动标记；页面大小以及可选的旧已读或未读文章自动删除也在该页面配置。帖子过期设置不会删除稍后读和已归档文章。

使用收藏操作把文章加入 **Read Later**，使用归档操作把文章移入 **Archive**。两个视图都会保存文章，并在重启和 Pod 替换后保留。搜索覆盖文章标题和描述。可在 **Settings → Shortcuts** 中查看或重新绑定键盘快捷键。

### 设置、账户、Webhook 与集成

管理员在 **Settings → Instance** 中管理实例级轮询间隔、HTTP 超时、重试次数、User-Agent、私有地址访问、注册模式和登录方式。`allow_private_addresses` 默认为 `false`，会阻止订阅源、图标和 Webhook 访问回环与私有网络。只有在信任账户并确实需要内部订阅源时才应开启。

管理员可在 **Settings → Users** 中管理账户。每个账户拥有独立的订阅源、文章、文件夹、过滤规则、Webhook、设置、快捷键和主机凭据。

可在 Webhook 页面配置 Webhook 并绑定到订阅源，把新文章通知发送到 Discord、Slack 或自定义端点。可选 RSSHub 支持可在 **Settings → Integrations** 中启用，需要提供可达的 RSSHub URL。可选 OpenID Connect 登录可通过设置 `WYRM_OIDC_ISSUER_URL`、`WYRM_OIDC_CLIENT_ID` 以及机密客户端所需的 `WYRM_OIDC_CLIENT_SECRET` 启用；可使用 `WYRM_OIDC_ALLOWED_SUBJECTS` 限制允许的主体。模板默认不设置这些变量。

可选 Fever API 默认关闭。管理员可在 **Settings → Integrations** 中启用，每个读者设置单独的 Fever 密码，兼容 Fever 的客户端通过 `/api/fever`（带或不带尾部斜杠）连接。

### 健康与运维检查

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/v1/instance
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/v1/feeds
```

`GET /api/v1/instance` 为公开接口，返回 HTTP `200` 以及 `is_setup` 和运行时设置。未认证的 `GET /api/v1/feeds` 返回 HTTP `401`，已认证但不存在的 API 路由返回 HTTP `404`，缺失静态资源返回 HTTP `200` 的 SPA HTML 外壳。server 日志会记录订阅源轮询和错误，不会输出账户密码。

## 数据持久化与备份

所有持久应用状态都保存在 KubeBlocks PostgreSQL Pod 中挂载的 `1Gi` ReadWriteOnce PostgreSQL 声明里。账户、密码哈希、会话、实例设置、订阅源、文件夹、文章、归档记录、收藏、Webhook、主机凭据和用户偏好都保存在 `wyrm` 数据库中。server 和 UI 容器无状态，不挂载持久卷。

使用相同应用名替换任一应用 Pod、滚动发布两个 Deployment 或升级镜像时，数据库 Cluster、其 PVC 和全部阅读数据都会保留。使用新的应用名会创建全新的 PostgreSQL Cluster 和空实例。上游 Compose 示例使用 PostgreSQL 18，本模板使用 KubeBlocks PostgreSQL 16.4；数据库迁移与订阅源操作已在该版本上验证。

请使用 `pg_dump` 或存储快照等一致性方法备份数据库，并在备份元数据中保留数据库连接 Secret。在 Canvas 中监控 PostgreSQL 磁盘用量，特别是在订阅源很多、文章保留时间很长或文章内容较多时。**Settings → General** 中的帖子过期设置可以减少已读或未读文章增长，而稍后读和归档文章会持续保留，直到用户主动删除。

## 扩缩容

模板通过 `spec.replicas: 1` 和匹配的 Launchpad 最小与最大副本注解把两个 Deployment 都固定为单副本。官方 Compose 和 Kubernetes 清单同样运行一个 server 和一个 UI 副本。水平扩展 server 会在没有共享 worker 协调机制的情况下重复运行进程内订阅源 worker 和计划任务；请保留经过验证的单副本基线。UI 本身无状态，但模板为匹配官方拓扑同样保持一个副本。

可通过 Deployment 资源卡片纵向调整。经过验证的个人低负载配置为 server 和 UI 均使用 `50m` CPU、`12Mi` 内存请求以及 `500m` CPU、`128Mi` 内存上限。当账户数量或大规模订阅源刷新增加 server 负载时，每次只提高一个 CPU 或内存档位，并重新验证首次所有者初始化或登录、订阅源轮询、手动刷新、搜索、归档、OOM 事件、CFS 限流和 60 秒稳定窗口。数据库活动增长时，通过 KubeBlocks Cluster 提高 PostgreSQL CPU 和内存。

PostgreSQL 声明起步为 `1Gi`。在 Canvas 中监控数据库用量，并在文章、索引、文件夹或会话数据填满卷之前，通过 StorageClass 扩容声明。存储扩容或镜像升级前应先备份数据库。

## 故障排查

### 初始化表单拒绝令牌或重启后再次显示 Setup

在没有所有者时，server 每次启动都会生成新的 setup token，因此 Pod 重启前复制的旧令牌会失效。请从正在运行的 server Pod 日志读取当前令牌：

```bash
kubectl logs -n <namespace> <server-pod> -c <app-name>-server | grep "setup token"
```

确认用户名由 3-32 个小写 ASCII 字母、数字或 `_` 组成，密码为 8-128 个字符。创建所有者后，初始化端点返回 HTTP `409`，界面会改为显示 **Sign in**。

### curl 登录正常，但浏览器提示 `csrf check failed` 或丢失会话

WyrmRSS 会基于 `WYRM_PUBLIC_URL` 校验写操作请求，并把会话 Cookie 标记为 `Secure`。请打开精确的自动生成 `https://<app-host>.<Sealos domain>` 地址，确认 TLS 有效，并检查 server Deployment 中的 `WYRM_PUBLIC_URL` 与该来源一致，不含路径、错误端口或子路径。如果修改了应用主机名，需要同步更新 `WYRM_PUBLIC_URL` 并重启 server。发送 POST、PATCH 或 DELETE 请求的 API 客户端必须携带 `x-wyrm-csrf: 1` 并保留会话 Cookie。

### 手动刷新返回 HTTP 429 或不显示新文章

默认每用户手动刷新间隔为 60 秒，自动轮询间隔为 900 秒，每个订阅源还有以分钟为单位的 TTL。一分钟内重复点击刷新会返回 HTTP `429`；请等待冷却结束或让 worker 自动轮询。订阅源失败时，打开 **Settings → Feeds** 查看最近错误，确认集群可以访问订阅 URL，并检查出站 DNS 和 HTTPS 连通性。如果订阅源位于私有或本地地址，请保持 `allow_private_addresses` 关闭，直到信任所有账户，再在 **Settings → Instance** 中启用。

### Server Pod 持续未就绪或 UI 返回 `502 Bad Gateway`

检查 `pg-init` Job、PostgreSQL Cluster、PVC、数据库 Secret 以及两个应用日志：

```bash
kubectl get cluster,pod,pvc,job -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <pg-init-pod> --tail=200
kubectl logs -n <namespace> <server-pod> -c wait-for-postgresql --tail=200
kubectl logs -n <namespace> <server-pod> -c <app-name>-server --tail=300
kubectl logs -n <namespace> <ui-pod> -c <app-name>-ui --tail=200
```

如果 `pg-init` 失败，请确认 KubeBlocks PostgreSQL Cluster 为 `Running`、`1Gi` 声明为 `Bound`，并且 `${{ defaults.app_name }}-pg-conn-credential` Secret 存在。如果 `wait-for-postgresql` 超时，请检查 `wyrm` 数据库或 `pg_trgm` 扩展是否缺失。如果 server 已就绪但 UI 显示 `502`，请确认 server Service 名称和端口与 `WYRM_BACKEND_URL=http://<app-name>-server:3001` 一致。

### UI 因 nginx 权限错误重启

官方 `wyrm-ui` 镜像使用 UID/GID 为 `101` 的 nginx 用户。模板将 `runAsUser`、`runAsGroup` 和 `fsGroup` 设置为 `101`，使 `/etc/nginx/conf.d` 和 `/etc/nginx/templates` 可写。如果自定义 UI Deployment，请保留 UID/GID `101`，或使用匹配的可写配置或 `emptyDir` 挂载；以 UID `1000` 运行该镜像会导致 nginx 无法写入生成的配置，也无法监听 `3000` 端口。

### Pod 被 OOMKilled、频繁重启或高负载变慢

检查重启次数、终止原因和 cgroup 指标：

```bash
kubectl describe pod -n <namespace> <pod>
kubectl exec -n <namespace> <pod> -- cat /sys/fs/cgroup/memory.events
kubectl exec -n <namespace> <pod> -- cat /sys/fs/cgroup/cpu.stat
```

经过验证的低负载最低配置为 server 和 UI 的 CPU 上限 `500m`、内存上限 `128Mi`，以及 CPU 请求 `50m`、内存请求 `12Mi`。每次只提升一个资源档位，重启发布，并重新验证初始化或登录、订阅源轮询、搜索、归档、OOM 检查以及 60 秒稳定采样。大规模订阅源刷新或大量并发账户可能需要更高 server 内存或 CPU；大量文章历史可能需要扩容 PostgreSQL 声明。

### 密码恢复或账户锁定

WyrmRSS 不发送密码重置邮件。已登录用户可在 **Settings → Account** 输入当前密码后修改密码，其他所有会话会被退出。如果管理员无法登录，请从经过验证的备份恢复 PostgreSQL 数据库，或使用新的应用名部署全新实例。在依赖该部署前，应确保至少一个管理员账户可访问并定期测试备份。

### 获取帮助

- [WyrmRSS README](https://github.com/wyrmrss/WyrmRSS/blob/v0.43.1/README.md)
- [WyrmRSS 首次运行初始化](https://wyrmrss.com/getting-started/setup/)
- [WyrmRSS server 配置](https://wyrmrss.com/configuration/server/)
- [WyrmRSS GitHub 问题跟踪](https://github.com/wyrmrss/WyrmRSS/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

WyrmRSS 使用 [GNU Affero General Public License v3.0](https://github.com/wyrmrss/WyrmRSS/blob/v0.43.1/LICENSE)。本 Sealos 模板按 templates 仓库许可证分发。
