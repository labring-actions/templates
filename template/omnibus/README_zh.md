# 在 Sealos 上部署和托管 Omnibus

Omnibus 是自托管的漫画管理器，整合媒体库整理、请求自动化、元数据同步、OPDS 访问和原生 Web 阅读器。本 Sealos 模板运行官方 Omnibus 1.4.11 Web 与 Rust Engine 镜像，配套 Redis、持久化媒体库存储、自动生成的 HTTPS 访问地址、默认 SQLite 数据库，以及面向大型媒体库的可选 KubeBlocks PostgreSQL 16.4 集群。

![Omnibus 项目主页与功能概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/omnibus/website-screenshot.webp)

Omnibus 未发布独立产品官网，截图使用官方 GitHub 项目主页。

## 关于 Omnibus 托管

Omnibus 由 Next.js Web 应用和 Rust Engine 组成。Web 容器提供仪表盘、媒体库、请求、阅读列表、日历、管理页面、OPDS 目录和阅读器。Engine 负责媒体库扫描、压缩包转换、元数据任务、下载和搜索。Redis 承载 BullMQ 后台队列。

本模板创建 1 个 Omnibus StatefulSet，包含 Web 与 Engine 容器；创建 2 个 1Gi ReadWriteOnce 卷，分别挂载 `/config` 和 `/data`；创建 1 个 KubeBlocks Redis 7.2.7 Cluster，包含 Redis 与 Sentinel 组件；同时创建 ClusterIP Service、根 HTTPS Ingress 和 Sealos App 入口。默认 `enable_postgres=false` 分支把数据库保存在 `/config/omnibus.db`。`enable_postgres=true` 分支额外创建 KubeBlocks PostgreSQL 16.4 Cluster、创建 `omnibus` 数据库的 `pg-init` Job，以及 `wait-for-postgres` 初始化容器。

同一镜像支持两种数据库。`DATABASE_URL` 以 `postgresql://` 开头时，镜像入口脚本会切换 Prisma 数据源、重新生成客户端、同步 schema，然后启动 Web 服务。`db-init` 初始化容器在主容器启动前完成相同的数据库准备。全新实例会把首位访问者重定向到 `/setup`，由该访问者创建管理员账号。

## 常见使用场景

- **个人漫画库**：把 CBZ、CBR、CB7、ZIP、RAR 和 EPUB 文件整理成可搜索的媒体库，并保留封面、元数据、阅读进度和书签。
- **家庭或社团服务器**：创建多个用户，按媒体库授权，关注系列，共享阅读列表，并跟踪每个用户的阅读状态。
- **请求自动化**：接入 Prowlarr、qBittorrent、Transmission、Deluge、SABnzbd 或 GetComics，请求缺失期号并监控后续发行。
- **大型归档管理**：媒体库规模超出零配置 SQLite 后切换 PostgreSQL。
- **外部阅读器访问**：通过 OPDS 与 Komga 兼容目录连接 Panels、KOReader、Paperback 或其他阅读应用。

## Omnibus 托管依赖

模板提供 Omnibus StatefulSet、Redis Cluster、数据库准备资源、Service、HTTPS Ingress、App 入口和可选 PostgreSQL Cluster。你需要在 Sealos 中准备一个命名空间，配额至少覆盖 1 个 Omnibus Pod、1 个 Redis Pod、1 个 Redis Sentinel Pod，以及所选数据库拓扑。

Web 与 Engine 容器共享 `/config` 和 `/data` 卷，因为二者都会打开 SQLite 数据库并解析漫画路径。`/config` 需要块存储。模板为两个路径都使用持久化卷声明，因此 SQLite 数据库和媒体库文件在 Pod 替换后保留。

ComicVine 是默认元数据源，提供封面、简介、创作者和期号列表。Omnibus 使用你自己的免费 ComicVine API Key。Metron 是可选第二元数据源。Prowlarr 和下载客户端均为可选组件，媒体库与阅读器在没有它们时也能正常工作。

### 部署依赖

- [Omnibus GitHub 仓库](https://github.com/hankscafe/omnibus) - 源码、文档、Issues 和发行说明
- [Omnibus v1.4.11 发行版](https://github.com/hankscafe/omnibus/releases/tag/v1.4.11) - 本模板使用的版本
- [官方 Docker Compose 文件](https://github.com/hankscafe/omnibus/blob/v1.4.11/docker-compose.yml) - Web、Engine 与 Redis 的 SQLite 拓扑
- [官方 PostgreSQL Compose 文件](https://github.com/hankscafe/omnibus/blob/v1.4.11/docker-compose.postgres.yml) - PostgreSQL 规模拓扑
- [Omnibus 升级与数据库指南](https://github.com/hankscafe/omnibus/blob/v1.4.11/UPGRADING.md) - SQLite 与 PostgreSQL 选择、备份和恢复
- [Omnibus Web 镜像](https://github.com/hankscafe/omnibus/pkgs/container/omnibus) - 本模板使用的 GHCR 镜像
- [Omnibus Engine 镜像](https://github.com/hankscafe/omnibus/pkgs/container/omnibus-engine) - 本模板使用的 Rust Engine 镜像
- [ComicVine API Key](https://comicvine.gamespot.com/api/) - 免费元数据 API Key，用于封面和期号数据
- [Metron](https://metron.cloud/) - 可选元数据源和发行日历来源
- [Sealos 文档](https://sealos.io/docs) - Sealos 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **Omnibus StatefulSet**：1 个副本，包含 2 个共享网络命名空间、`/config` 和 `/data` 的容器。
- **Omnibus Web 容器**：在 `3000` 端口运行 Next.js 服务，提供 `/setup`、`/login`、`/library`、`/reader`、`/requests`、`/reading-lists`、`/calendar`、`/admin`、OPDS 和 REST API。
- **Omnibus Engine 容器**：在 `8000` 端口运行 Rust Engine，处理扫描、转换、元数据任务、下载、搜索和备份；仅通过 Pod 内的 `http://127.0.0.1:8000` 访问。
- **`db-init` 初始化容器**：根据 `DATABASE_URL` 选择 Prisma 提供方，在需要时重新生成 PostgreSQL 客户端，并在主容器启动前同步 schema。
- **`wait-for-postgres` 初始化容器**：仅在 `enable_postgres=true` 时执行，等待 `omnibus` 数据库可以完成 `SELECT 1`。
- **Redis Cluster**：KubeBlocks Redis 7.2.7 Cluster，包含 1 个 `redis` 组件和 1 个 `redis-sentinel` 组件，每个组件使用 1Gi 数据卷。
- **Redis 凭据**：`<app-name>-redis-redis-account-default` Secret 向 `REDIS_PASSWORD` 和 `OMNIBUS_REDIS_URL` 提供自动生成的密码。
- **可选 PostgreSQL Cluster**：KubeBlocks `postgresql` Cluster，版本 `postgresql-16.4.0`，1 个副本、1Gi 数据卷、`Noop` 切换策略，并关闭 exporter。
- **`pg-init` Job**：等待 PostgreSQL 就绪，并在 `omnibus` 数据库不存在时创建它。
- **PostgreSQL RBAC**：为 Redis 和 PostgreSQL provider 配置独立 ServiceAccount、Role 和 RoleBinding。
- **Service**：ClusterIP Service 把 `80` 端口映射到名为 `http` 的 `3000` 容器端口。
- **根 Ingress**：发布 `https://<app_host>.<Sealos 域名>`，启用 TLS、`32m` 请求体上限、64k 代理缓冲区、300 秒读写超时，以及图片和静态资源 30 天缓存规则。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源从 Sealos 桌面和 Launchpad 打开生成的 HTTPS 地址。
- **持久化卷**：`vn-config` 挂载 `/config`，保存数据库、缓存、日志和备份；`vn-data` 挂载 `/data`，保存漫画库、监控目录和未匹配文件。两个声明均请求 1Gi。
- **安全上下文**：Pod 使用 `RuntimeDefault` seccomp，以 UID/GID `1000` 和 `fsGroup: 1000` 运行，禁止提权，移除全部 capabilities，并关闭 ServiceAccount token 挂载。

**配置：**

- **Web 镜像**：`ghcr.io/hankscafe/omnibus:v1.4.11@sha256:e737e4f55b319e5b3a8fd9472edd11076b4f5f7aed7134badd11d93a00b77ffe`
- **Engine 镜像**：`ghcr.io/hankscafe/omnibus-engine:v1.4.11@sha256:67160777aebde1619348c1196c28939f1b0c6a5e5ad3e8ac78162e161ec9b214`
- **端口**：Web `3000`、Pod 内 Engine `8000`、Service `80/tcp`，公网 HTTPS 经由根 Ingress
- **公网地址**：`NEXTAUTH_URL=https://<app_host>.<Sealos 域名>`；该值需要与浏览器来源一致，以满足会话 Cookie 和回调校验
- **会话密钥**：`NEXTAUTH_SECRET` 接收随机 64 位小写十六进制值；Web 与 Engine 容器共享同一值
- **默认数据库**：`enable_postgres=false` 把数据库配置设为 `file:/config/omnibus.db`
- **PostgreSQL 数据库**：`enable_postgres=true` 从 `<app-name>-pg-conn-credential` Secret 组合 `postgresql://<username>:<password>@<host>:<port>/omnibus?schema=public`
- **数据库 URL 传递**：容器命令在运行官方入口脚本和服务进程前，把 `DATABASE_CONFIG` 导出为 `DATABASE_URL`
- **数据库提供方选择**：镜像入口脚本在同步 schema 前切换 Prisma 数据源并重新生成客户端
- **Redis**：`REDIS_HOST` 指向 KubeBlocks Redis Service；`REDIS_PASSWORD` 来自自动生成的 Secret；`OMNIBUS_REDIS_URL` 组合二者
- **Engine 连接**：`OMNIBUS_ENGINE_URL=http://127.0.0.1:8000` 通过共享 Pod 网络访问 sidecar
- **持久化路径**：`OMNIBUS_CACHE_DIR=/config/cache`、`OMNIBUS_LOGS_DIR=/config/logs`、`OMNIBUS_BACKUPS_DIR=/config/backups`、`OMNIBUS_WATCHED_DIR=/data/watched`、`OMNIBUS_AWAITING_MATCH_DIR=/data/unmatched`
- **媒体库路径**：在设置向导或 Admin → Settings → Library & Files 中把 `/data/comics` 配置为根媒体库目录，把 `/data/downloads` 配置为下载扫描根目录
- **时区**：`TZ=Asia/Shanghai`
- **健康检查**：Web 的 startup 和 readiness 探针请求 `/api/setup/check`，liveness 探针使用 `3000` 端口 TCP 检查；Engine 的 startup、readiness 和 liveness 探针请求 `/health`
- **首次启动**：`db-init` 同步 schema，`/setup` 创建首位管理员，Home 检查清单链接后续媒体库、元数据和 Discover 步骤
- **可选数据库输入**：`enable_postgres` 是布尔输入，默认值为 `'false'`；设为 `true` 会创建 PostgreSQL 和 `omnibus` 数据库

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Omnibus Web 容器 | 200m | 2 | 51Mi | 512Mi | 共享 1Gi `/config` 与 1Gi `/data` PVC |
| Omnibus Engine 容器 | 50m | 200m | 25Mi | 256Mi | 共享 1Gi `/config` 与 1Gi `/data` PVC |
| `db-init` 初始化容器 | 50m | 500m | 25Mi | 256Mi | 共享 1Gi `/config` 与 1Gi `/data` PVC |
| `wait-for-postgres` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| Redis 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| Redis Sentinel 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| `enable_postgres=true` 时的 `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| `enable_postgres=true` 时的 PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |

Sealos 线上验证覆盖了两条数据库分支。两次部署都达到 `2/2 Ready`，重启次数为 0。SQLite 部署创建了管理员、完成登录、保存 `/data/comics` 和 `/data/downloads`、扫描 43,591 字节 CBZ，并在 Web 阅读器中渲染 192x192 PNG 页面。PostgreSQL 部署在 PostgreSQL 中创建管理员记录、保留媒体库设置、索引 1 个系列和 1 个期号，并渲染同一阅读器页面。

最终 Web 容器稳定在约 `204MiB` 内存，在 2 CPU 限制下 CFS 限流周期为 `3.3%`。Engine 使用约 `7.6MiB` 内存，在 200m 限制下 CFS 限流周期为 `8.3%`。`256Mi` Web 内存限制曾达到 `228MiB`，因此模板使用 `512Mi` 限制，并保留实测的 `51Mi` 请求。

## 为什么在 Sealos 上部署 Omnibus？

- **一键应用栈**：用一个模板创建 Web 应用、Rust Engine、Redis、数据库、凭据、持久化卷、HTTPS 路由和可选 PostgreSQL。
- **零配置起步**：个人媒体库继续使用 SQLite，归档增长后切换托管 PostgreSQL。
- **持久漫画存储**：数据库、缓存、备份、漫画文件、下载和未匹配文件保存在持久化卷中，Pod 替换后保留。
- **公网 HTTPS 访问**：通过生成的 Sealos 域名和证书发布仪表盘、API 和 OPDS 目录。
- **托管 Redis 与 PostgreSQL**：KubeBlocks 提供 Redis 7.2.7 和 PostgreSQL 16.4，并自动生成凭据和持久化存储。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话查看 Pod、卷、事件、日志和资源卡片。
- **按量计费容量**：从实测 requests 起步，并通过工作负载资源卡片提升 CPU 或内存。
- **命名空间隔离**：把漫画文件、元数据、数据库凭据和队列凭据放在独立命名空间中。

## 部署指南

1. 打开 [Omnibus 模板](https://sealos.io/products/app-store/omnibus)，点击 **立即部署**。
2. 保留生成的应用名称和公网域名。SQLite 部署保持 `enable_postgres` 关闭；需要 KubeBlocks PostgreSQL 16.4 集群时开启。
3. 提交部署。典型部署在 2-3 分钟内完成；PostgreSQL 分支在 Cluster、`pg-init` Job 和数据库 schema 初始化期间可能更久。部署后打开 Canvas 观察 StatefulSet、Cluster、Job 和 Pod。
4. 等待 Omnibus Pod 显示 `2/2 Running`。使用 PostgreSQL 时，同时等待 PostgreSQL Cluster 显示 `Running`、`<app-name>-pg-init` Job 显示 `Completed`。
5. 打开 `https://<app-host>`。全新实例会重定向到 `/setup`。
6. 用用户名、邮箱、密码和确认密码创建主账号，然后点击 **Next Step**。管理员账号会在后续向导步骤之前写入。
7. 继续完成向导，或在 `/login` 登录后配置其余设置。在 Paths 步骤把媒体库目录设为 `/data/comics`，把下载扫描根目录设为 `/data/downloads`。
8. 打开 **Admin → Settings → Metadata**，添加免费的 [ComicVine API Key](https://comicvine.gamespot.com/api/)。Metron 凭据为可选项。
9. 把漫画复制到 `/data/comics`，打开 **Library** 并点击 **Refresh**。打开系列并点击 **Read** 使用 Web 阅读器。

## 登录与访问

首次访问入口是 `https://<app-host>/setup`。Omnibus 没有默认管理员凭据。完成主账号表单的访问者自行设置用户名、邮箱和密码，该账号获得 `ADMIN` 角色。

常规入口是 `https://<app-host>/login`。使用用户名或邮箱和设置阶段选择的密码登录。登录后可以使用 Home 仪表盘、Library、Requests、Reading Lists、Calendar 和管理页面。

公开注册默认在 `/register` 启用。管理员可以在 **Admin → Settings → Access & Security** 中关闭注册、审批新用户、在 **Admin → Users** 手动创建账号，并使用 **Login As** 提供支持。

模板未配置 SMTP。添加 SMTP 设置前，密码重置邮件无法投递；SMTP 设置位于 **Admin → Settings → Notifications**。请妥善保存管理员凭据，并从 **Admin → Users** 创建其他账号。

验证期间，主账号在 `/setup` 创建、在 `/login` 登录，并用于保存 `/data/comics`、`/data/downloads`、扫描 CBZ 和打开阅读器。验证密码未写入模板。

## 使用 Omnibus

- **媒体库**：添加一个或多个根目录，扫描漫画，按系列浏览，并跟踪阅读状态。
- **Web 阅读器**：打开系列或期号，逐页阅读，保留进度并添加书签。
- **元数据**：添加 ComicVine Key 获取封面、简介、创作者和期号列表；添加 Metron 作为第二来源和发行日历数据源。
- **请求**：接入 Prowlarr 和下载客户端，请求缺失期号并监控后续发行；GetComics 无需下载客户端即可工作。
- **阅读列表**：跨系列组织期号，并按顺序阅读列表。
- **OPDS 与外部阅读器**：通过目录端点连接 Panels、KOReader、Paperback 或其他 OPDS 客户端。
- **管理**：管理用户、媒体库、索引器、下载客户端、通知、过滤器、SSO、备份和系统健康。

验证流程使用 1 个包含 192x192 PNG 页面的有效 CBZ。扫描索引了系列、生成封面，阅读器通过 `/api/reader/image` 加载页面，日志无解码错误。PostgreSQL 分支把同一系列和期号写入 PostgreSQL，并在全新 Pod 滚动后保留。

## 扩缩容

模板运行 1 个 Omnibus 副本。默认 SQLite 数据库位于 ReadWriteOnce `/config` 卷，由 Web 和 Engine 容器共享，因此已验证拓扑把两个容器放在同一 Pod。PostgreSQL 分支把数据库移到独立 Cluster，而 `/config` 和 `/data` 仍为 ReadWriteOnce 卷。水平扩容需要共享 ReadWriteMany 媒体库存储、共享 PostgreSQL 数据库、外部化会话和队列协调，以及避免并发 schema 变更的迁移策略；该配置超出本模板的验证范围。

垂直扩容通过 StatefulSet 资源卡片完成。已验证 Web 配置使用 `200m` CPU 请求、`2` CPU 限制、`51Mi` 内存请求和 `512Mi` 内存限制。Engine 使用 `50m` CPU 请求、`200m` CPU 限制、`25Mi` 内存请求和 `256Mi` 内存限制。导入超大压缩包或执行多个并发转换前，提升 Web 内存限制；扫描或转换吞吐量不足时，提升 Engine CPU 限制。

`/config` 和 `/data` 卷从 1Gi 起步。随着数据库、缓存、备份、漫画和下载增长，从 StatefulSet 卷声明或 Sealos 卷资源卡片扩容。可选 PostgreSQL 卷同样从 1Gi 起步，可从 Cluster 卷声明扩容。

从 **Admin → Backup** 备份应用。备份使用 `NEXTAUTH_SECRET` 加密，恢复时需要相同值。把 `/data/comics`、PostgreSQL 卷和应用备份一起备份，以保留同一时间点的文件与元数据。

## 故障排查

### Pod 因 PostgreSQL 不可用停留在 Init

`wait-for-postgres` 初始化容器对 `omnibus` 数据库执行 `SELECT 1`。确认 PostgreSQL Cluster 为 `Running`、`<app-name>-pg-conn-credential` Secret 存在、`pg-init` Job 已完成。

```bash
kubectl get cluster,job,pod,secret -n <namespace>
kubectl logs -n <namespace> job/<app-name>-pg-init
kubectl logs -n <namespace> pod/<app-name>-0 -c wait-for-postgres
```

### 设置向导显示 Save Failed Unauthorized

主账号在 Admin 步骤前进时创建。后续向导步骤通过已认证会话保存设置。会话尚未建立时，向导可能显示 `Save Failed` 和 `Unauthorized`。

在 `/login` 使用管理员凭据登录，打开 **Admin → Settings → Library & Files**，添加根媒体库目录 `/data/comics`，把下载扫描根目录设为 `/data/downloads`，然后点击 **Save All Changes**。空白媒体库行会触发 `Root Path of library "Unnamed": No folder is set`；保存前删除空白行。

### Web 阅读器显示解码错误

阅读器通过 Engine 提取页面。损坏压缩包会返回 `Format error decoding Png: CRC error` 等错误。上传前验证压缩包：

```bash
unzip -t "comic.cbz"
```

用有效 CBZ 替换文件，并再次执行 **Library → Refresh**。已验证的 43,591 字节 CBZ 通过 `unzip -t`，并渲染 192x192 PNG 页面。

### Library Refresh 找不到漫画

确认根媒体库目录为 `/data/comics`，且文件在容器内该路径可见。检查 StatefulSet 卷挂载和 `vn-data` 声明，然后再次执行 **Library → Refresh**。

```bash
kubectl exec -n <namespace> <app-name>-0 -c <app-name> -- ls -la /data/comics
kubectl logs -n <namespace> <app-name>-0 -c <app-name> | grep -i 'scan'
```

### 启动第一分钟出现 Redis 连接错误

Web 容器在 KubeBlocks Redis Pod 就绪前启动 BullMQ，因此首次启动可能记录若干 `connect EPERM` 或连接重试消息。Redis 显示 `Running` 后这些消息停止。持续错误指向缺失的 Redis Service、Secret 或密码：

```bash
kubectl get cluster,pod,svc,secret -n <namespace> | grep redis
kubectl logs -n <namespace> <app-name>-0 -c <app-name> | grep -i redis
```

### Pod 以退出码 137 重启

退出码 137 表示容器超过内存限制。从 StatefulSet 资源卡片提升 Web 内存限制，然后重试扫描、转换或上传。`256Mi` 限制曾达到 `228MiB`，最终验证配置使用 `512Mi`。

### 获取帮助

- [Omnibus GitHub Issues](https://github.com/hankscafe/omnibus/issues)
- [Omnibus 文档](https://github.com/hankscafe/omnibus#readme)
- [Omnibus 升级指南](https://github.com/hankscafe/omnibus/blob/v1.4.11/UPGRADING.md)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Omnibus 使用 [GNU General Public License v3.0](https://github.com/hankscafe/omnibus/blob/v1.4.11/LICENSE) 授权。修改、分发或以网络服务方式运营该应用前，请阅读上游许可证。
