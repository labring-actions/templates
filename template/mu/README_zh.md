# 在 Sealos 上部署和托管 Micro

Micro 是一款自托管个人 AI 工作空间，提供笔记、任务、文件、应用、智能体与工作流，并支持从网页、HTTP API 和 MCP 访问助手。本 Sealos 模板以摘要锁定的 `v3.4.1` 镜像运行单个加固 StatefulSet，在 `/data` 提供 `1Gi` 持久卷，可选创建私有 Sealos ObjectStorageBucket，并发布自动生成的 HTTPS 地址。

![Micro 官方网站首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mu/website-screenshot.webp)

## 关于 Micro 托管

模板将官方 `micro/mu` `v3.4.1` Linux 发布二进制打包为精简 distroless 镜像，并通过 `mu --serve` 启动。容器设置 `HOME=/data` 与 `TMPDIR=/data`，因此账号、设置、笔记、任务、事件、应用记录、令牌、密钥、日志和本地文件都位于挂载卷上的 `/data/.mu`。布尔输入 `enable_s3_storage` 为 false 时使用默认本地磁盘存储；为 true 时将上传文件和归档图片写入私有 Sealos ObjectStorageBucket。`<app-name>-storage-mode` ConfigMap 标记本地存储模式，S3 分支则向 StatefulSet 注入桶名、端点、区域和凭据。

单副本 StatefulSet 以非 root UID/GID `65532` 运行，使用只读根文件系统并丢弃全部 Linux capabilities。ClusterIP Service 将 `80` 端口转发至容器 `8080` 监听端口，TLS Ingress 发布 `https://<app-host>.<Sealos domain>`，支持 `32m` 请求体、WebSocket、`3600` 秒代理超时并关闭代理缓冲。模板关闭邮件、IMAP、邮件提交、XMPP、XMPP S2S 与 WhatsApp 监听器，仅公开 HTTP 工作空间和 API。Sealos App 入口提供自动生成的 URL 与图标。

2026-12-22 的线上验证覆盖了 Sealos 上的两种存储分支。全新部署在 `/setup` 完成首个管理员创建、登录、创建笔记、应用与事件、通过 `/files` 上传下载文件，并在删除重建 Pod 后保持会话与内容。本地模式中一个 12,257 字节文件与 S3 模式中一个 13,974 字节文件在替换 Pod 后均保持相同 SHA-256 校验和。S3 模式中，使用桶凭据直连读取的对象与源文件逐字节一致，匿名读取对象和列出桶均返回 HTTP `403 AccessDenied`。两个分支均达到 Ready、重启次数为零、`/status` 返回 HTTP `200`，最终 Pod 日志中的 panic、fatal、OOM 与 traceback 计数均为零。后台新闻、行情与地点抓取在测试命名空间中记录了外部出站超时，未影响核心工作空间。

## 常见使用场景

- **个人工作空间**：在一个自托管账号中集中保存笔记、任务、日程事件、文件、应用与信息流。
- **私有 AI 工作空间**：接入自己的 Anthropic、Atlas Cloud、Gemini、OpenRouter、AI/ML API 或 OpenAI 兼容模型密钥，围绕个人数据创建智能体与工作流。
- **内部应用门户**：在 Studio 中构建应用，或从 Micro XYZ 目录安装应用包，在带权限控制的工作空间中统一使用。
- **自动化与外部客户端**：签发按服务限定范围的 Token，让本地工具、脚本或 MCP 客户端接入 `/api`、`/tools` 与 `/mcp`。
- **家庭或小团队中心**：为每位成员创建独立账号，由人类管理员在网页控制台管理角色、审批、封禁、删除与邀请。

## Micro 托管依赖

- 具备一个单副本 StatefulSet 与一个 `1Gi` ReadWriteOnce 持久卷容量的 Sealos 命名空间。起始配置请求 `50m` CPU 与 `12Mi` 内存，限制为 `500m` CPU 与 `128Mi` 内存。
- `enable_s3_storage` 为 true 时，还需要一个私有 `ObjectStorageBucket` 及其自动生成的桶级 Secret；为 false 时，部署仅使用 `/data` 处的 `1Gi` 卷。
- 现代桌面或移动浏览器。无需外部 PostgreSQL、MySQL、MongoDB、Redis 或消息队列。
- 无需必填用户输入。`app_name` 与 `app_host` 自动生成，`enable_s3_storage` 默认为 `false`。
- 助手、智能体与 AI 摘要需要可选的模型供应商密钥或可访问的 OpenAI 兼容端点。笔记、任务、事件、文件、应用、服务与管理功能无需模型即可运行。
- 模型供应商、新闻、行情、地点与 Web 搜索需要可选出站 HTTPS 访问。模板关闭入站邮件、IMAP、SMTP 提交、XMPP 与 WhatsApp 监听器，仅通过自动生成的 Ingress 发布 HTTP `8080` 端口。

### 部署依赖

- [Micro 官方网站](https://micro.mu/) — 托管产品概览、服务页面与文档入口。
- [Micro GitHub 仓库](https://github.com/micro/mu) — 源码、发布版本、Issue 跟踪与贡献指南。
- [Micro v3.4.1 README](https://github.com/micro/mu/blob/v3.4.1/README.md) — 功能概览、安装、服务模型、AI 供应商选择与开发者链接。
- [官方 Dockerfile](https://github.com/micro/mu/blob/v3.4.1/Dockerfile) — Go 构建与 `mu --serve` 容器入口。
- [官方 Docker Compose 文件](https://github.com/micro/mu/blob/v3.4.1/docker-compose.yml) — 上游单服务部署与 `/data` 持久化配置。
- [托管与维护指南](https://github.com/micro/mu/blob/v3.4.1/docs/HOSTING.md) — 反向代理、TLS、存储布局、备份与升级说明。
- [配置参考](https://github.com/micro/mu/blob/v3.4.1/docs/CONFIGURATION.md) — 环境变量、AI 供应商、对象存储、邮件端口与安全控制。
- [架构指南](https://github.com/micro/mu/blob/v3.4.1/docs/ARCHITECTURE.md) — 客户端、服务、智能体、存储与协议设计。
- [Micro XYZ 目录](https://github.com/micro/xyz) — 可安装到 Studio 的应用与软件包。
- [v3.4.1 发布页](https://github.com/micro/mu/releases/tag/v3.4.1) — 发布资产与版本说明。
- [GitHub Issues](https://github.com/micro/mu/issues) — 上游问题反馈与社区支持。
- [Sealos 文档](https://sealos.io/docs) — 工作空间、Canvas、应用商店与 Kubernetes 运维说明。

## 实现细节

**架构组件：**

- **Template CR（`Template/mu`）**：声明 Micro 标题、`https://micro.mu` 官网、`micro/mu` 仓库、作者 `micro`、中英文描述、README 链接、图标、截图、`tool` 分类、自动生成的 `app_name` 与 `app_host`，以及可选 `enable_s3_storage` 布尔输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1` 与 `serviceName: ${{ defaults.app_name }}`。禁用 ServiceAccount Token 挂载，以 UID/GID `65532:65532` 运行，使用 `fsGroup: 65532` 与 `fsGroupChangePolicy: OnRootMismatch`，并启用 `RuntimeDefault` seccomp。
- **应用容器（`${{ defaults.app_name }}`）**：通过 `mu --serve` 入口运行摘要锁定的 Micro 镜像，在名为 `http` 的容器端口 `8080` 监听，使用只读根文件系统、`allowPrivilegeEscalation: false`，并丢弃全部 Linux capabilities。
- **持久卷声明（`vn-data`）**：位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 声明带 `path: /data` 与 `value: "1"` 注解，挂载到 `/data`，保存 `HOME=/data` 与完整 `/data/.mu` 状态树。
- **条件 ObjectStorageBucket（`${{ defaults.app_name }}`）**：`enable_s3_storage` 为 `true` 时创建，设置 `policy: private`。Sealos 分配物理桶名 `<namespace>-<app-name>`。StatefulSet 从 `Secret/object-storage-key` 与自动生成的桶级 Secret `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}` 读取凭据，文件对象写入 `files/` 前缀。
- **条件 ConfigMap（`${{ defaults.app_name }}-storage-mode`）**：`enable_s3_storage` 为 `false` 时创建，内容为 `storageMode: local`。容器保持 S3 配置为空并设置 `BACKUP_S3=off`，将上传文件保存到 `/data` 卷。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 TCP `80` 端口，并转发至命名容器端口 `http`（`8080`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，将 HTTP 重定向至 HTTPS，允许 `32m` 请求体，设置 `3600` 秒读写超时，启用 WebSocket 后端协议并关闭代理缓冲以支持流式响应。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Micro` 的 `link` App，设置 `displayType: normal`、模板图标与自动生成的 HTTPS URL。
- **运行资源清单**：一个 StatefulSet、一个应用容器、一个 ConfigMap 或一个私有 ObjectStorageBucket 及其桶级 Secret、一个 `1Gi` ReadWriteOnce 卷声明、一个 ClusterIP Service、一个 TLS Ingress 与一个 App 入口。模板不创建外部数据库、缓存、队列、Job、CronJob、sidecar 或 HorizontalPodAutoscaler。

**配置：**

- **镜像与入口**：`ghcr.io/yangchuansheng/mu:v3.4.1@sha256:455643003c753206f027a40f08bc821e9e2f7d53e669f3193e22b00734bc2736`，设置 `imagePullPolicy: IfNotPresent`。该镜像将官方 `micro/mu` `v3.4.1` Linux 发布二进制打包到 `gcr.io/distroless/static-debian12:nonroot`，并以 UID/GID `65532:65532` 运行 `mu --serve`。
- **自动生成值**：`app_name` 与 `app_host` 默认为 `mu-${{ random(8) }}`。`MU_DOMAIN` 设置为 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，使 OAuth 发行者、生成链接与 Ingress 主机名一致。
- **存储输入**：`enable_s3_storage` 为可选布尔值，默认 `'false'`。为 false 时，模板渲染本地存储模式 ConfigMap 并设置 `BACKUP_S3=off`；为 true 时，创建私有桶并注入 `S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY`、`S3_BUCKET`、`S3_ENDPOINT` 与 `S3_REGION=us-east-1`；`S3_ENDPOINT` 使用共享存储 Secret 中的 `https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`。
- **运行环境**：`HOME=/data`、`TMPDIR=/data`、`MU_LOG_STDOUT=true`、`TZ=Asia/Shanghai`、`ALERTS=off`、`OPINIONS=off`、`BLOG_DIGESTS=off`、`DAILY_IMAGES=off`、`WHATSAPP_ENABLED=false`，并将 `MAIL_PORT`、`IMAP_PORT`、`SUBMISSION_PORT`、`XMPP_PORT` 与 `XMPP_S2S_PORT` 设置为 `off`。
- **持久化**：`/data` 处的 `1Gi` 卷保存 `/data/.mu/data`、`/data/.mu/store`、`/data/.mu/keys` 与日志；启用本地模式时还保存文件字节。启用 S3 后，文件字节位于私有桶的 `files/` 下，账号、设置、密钥、元数据与搜索索引保留在 PVC 上。
- **首次启动行为**：`/setup` 仅在没有人类管理员时开放。在此第一个创建的用户名与密码获得管理员权限，随后 `/setup` 重定向到 `/login`。系统没有默认凭据，也没有环境变量注入密码。名为 `admin` 的内置系统身份用于运营邮件，无法登录。
- **身份认证与会话**：浏览器登录设置 30 天 `session` Cookie，包含 `HttpOnly`、`SameSite=Lax`，并在 `X-Forwarded-Proto` 为 `https` 时设置 `Secure`。按上游默认策略，其他账号可在 `/signup` 注册，管理员也可在 `/admin/invite` 创建一次性邀请。已登录用户在 `/account` 修改密码，`/account/tokens` 签发 API Token。
- **健康探针**：startup、readiness 与 liveness 均调用命名端口 `http` 上的 `GET /status`。startup 每 5 秒执行一次，超时 3 秒，失败阈值 60；readiness 每 10 秒执行一次，超时 3 秒，失败阈值 6；liveness 每 30 秒执行一次，超时 3 秒，失败阈值 3。
- **已验证路由**：`/` 提供首页与工作空间入口；`/setup` 执行首次管理配置；`/login` 与 `/signup` 处理账号；`/status` 返回健康状态；`/home`、`/notes`、`/tasks`、`/events`、`/apps`、`/apps/new`、`/studio`、`/agents`、`/services`、`/files`、按需启用的 `/inbox`、`/account`、`/account/tokens`、`/admin`、`/admin/config`、`/admin/users`、`/admin/backup`、`/tools` 与 `/api` 提供工作空间、管理与开发者功能。
- **Ingress 与会话行为**：Ingress 接受最大 `32m` 的请求体、保留 WebSocket 连接、将读写超时设为 `3600` 秒，并将 HTTP 流量重定向到 TLS。应用在 Ingress 之后执行账号、Token 范围与管理员校验。
- **安全上下文**：Pod 与容器以非 root UID/GID `65532:65532` 运行，使用 `fsGroup: 65532` 与 `fsGroupChangePolicy: OnRootMismatch`，设置 `readOnlyRootFilesystem: true`、禁止提权、丢弃全部 capabilities 并启用 `RuntimeDefault` seccomp；ServiceAccount Token 挂载处于禁用状态。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Micro 容器（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | 位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 声明 `vn-data`，挂载到 `/data`，另可选私有 ObjectStorageBucket |

2026-12-22 使用最终 `500m` CPU / `128Mi` 内存配置进行资源调优，在浏览器与 HTTP 操作期间采集 68 个 cgroup 样本，持续 68.94 秒。Pod 的 CPU 峰值为 `0.0136` 核（限制的 `2.72%`），内存峰值为 `28,389,376` 字节（`27.1Mi`），CFS 节流为 `6/465` 个周期（`1.29%`），OOM 终止次数为零。本地与 S3 部署均达到 Ready 且重启次数为零。请求值采用阶梯中的最低档 `50m` CPU 与 `12Mi` 内存。文件库较大、频繁生成应用、索引数据增多或并发用户较多时，将内存提高到 `256Mi` 或更高。

## 为什么在 Sealos 上部署 Micro？

- **一键部署**：通过单一可审阅模板创建 StatefulSet、持久卷、存储模式配置、Service、TLS Ingress 与 App 入口。
- **Kubernetes 基础能力**：以标准 Pod 方式运行应用，具备探针、安全上下文、资源控制与声明式配置。
- **Canvas 运维**：通过 Sealos 控制台或 `kubectl` 查看与调整 StatefulSet、Pod、PVC、Service、Ingress、日志和资源卡。
- **开箱即用的公网 HTTPS**：自动获得 TLS 主机名、HTTP 到 HTTPS 重定向与应用商店卡片。
- **持久且可扩展的存储**：使用 `1Gi` 卷保存状态，并通过一个布尔输入将上传文件与归档图片分流到私有 Sealos ObjectStorageBucket。
- **按量付费资源**：从验证过的 `50m` / `12Mi` 请求与 `500m` / `128Mi` 限制起步，通过 Canvas 按需纵向扩容。
- **内置 AI 对话**：在 Canvas 与日志之外使用 Sealos AI 对话检查部署状态并加快排障。
- **开源可控**：在自有基础设施上运行 AGPL 许可的工作空间，按需接入 AI 供应商、客户端与集成。

## 部署指南

1. 打开 [Micro 模板](https://sealos.io/products/app-store/mu) 并点击 **Deploy Now**。
2. 选择是否启用 `enable_s3_storage`。关闭时使用本地 `1Gi` 存储；开启时创建私有 ObjectStorageBucket 并将上传文件存入其中。镜像可用时，典型部署在 2-3 分钟内完成。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`、Pod 为 `Running` 且重启次数为 0、`vn-data-<app-name>-0` PVC 为 `Bound`，并确认 Service、Ingress 与 App 入口存在。使用 S3 存储时，同时确认私有 ObjectStorageBucket 及其桶级 Secret 存在。
4. 查看启动与应用日志：

```bash
kubectl -n <namespace> get statefulset,pod,pvc,svc,ingress | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=150
kubectl -n <namespace> get objectstoragebucket,secret | grep <app-name>
```

5. 确认公网入口与健康路由返回 HTTP `200`：

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -o /dev/null -w '%{http_code}\n' "$BASE/"
curl -fsS "$BASE/status"
```

6. 打开 App 卡片或 `https://<app-host>.<Sealos domain>/setup`。创建首个管理员账号，选择 AI 供应商或勾选 **Not yet — start without an agent**，然后提交 **Start Mu**。
7. 打开 Home、Notes、Apps 与 Events，创建一条笔记、在 Studio 中创建一个小应用、安排一个事件，并在 Files 中上传文件。下载文件并确认内容一致。
8. 使用 S3 分支时，确认上传文件出现在私有桶的 `files/` 下，确认匿名访问桶返回 `403`，并在登录状态通过 Micro 下载文件。妥善保管桶凭据，文件通过应用提供访问。
9. 可选地重启 StatefulSet，然后重复登录、查看笔记与下载文件，确认替换 Pod 后数据保持完整：

```bash
kubectl -n <namespace> rollout restart statefulset/<app-name>
kubectl -n <namespace> rollout status statefulset/<app-name>
```

10. 使用完成后删除 Instance。导出或备份重要数据后，确认派生出的 `vn-data-<app-name>-0` PVC、可能的 `ObjectStorageBucket` 及其桶级 Secret 也已删除。

## 登录与访问

公网入口为 `https://<app-host>.<Sealos domain>/`。全新数据库首次访问时，`/setup` 会保持开放，直到创建首位人类管理员。

1. 打开 `/setup` 并设置管理员用户名。用户名长度为 4-24 个字符，以小写字母开头，仅包含小写字母、数字或下划线；`admin` 等保留名称会被拒绝。
2. 设置至少 6 个字符的密码，生产环境建议使用更长的唯一密码。已有密钥时可选择 AI 供应商，也可保留 **Not yet — start without an agent**，稍后在 `/admin/config` 配置。
3. 提交 **Start Mu**。Micro 创建首个管理员、启用管理员权限，并设置 30 天 `session` Cookie，包含 `HttpOnly` 与 `SameSite=Lax`；在 TLS 后还会设置 `Secure`。线上验证在提交后立即进入 `/home`。
4. 之后可在 `/login` 使用相同用户名与密码登录。管理员存在后，`/setup` 会重定向到 `/login`，无法再创建第二个初始管理员。
5. 按上游默认策略，其他用户可在 `/signup` 注册，也可由管理员在 `/admin/invite` 创建一次性邀请链接。`/admin/users` 允许管理员切换 Admin 与 Agent 标记、审批账号、封禁或解封、删除账号以及发放 Credit。内置 `admin` 系统身份无法登录。
6. 已登录用户修改密码时，打开 **Account → Security**，两次输入新密码并保存；当前会话继续保持有效。`v3.4.1` 不提供自助邮件密码重置路由，管理员也无法在 `/admin/users` 直接设置其他用户的密码。
7. 密码恢复依赖保留的 `/data/.mu` 服务端备份或 PVC 快照，其中包含账号、加密密钥与设置。**Account → Your data** 的 ZIP 导出包含工作空间内容，排除密码哈希、会话、API 凭据与密钥。请妥善保存管理员密码，并为卷保留离线恢复副本。
8. 在 `/account/tokens` 生成 API 凭据。Token 可作为应用、邮件客户端与外部程序的密码；请按所需服务限定每个 Token 的权限，并撤销不再使用的 Token。连接说明位于 `/account/clients`、`/tools`、`/api` 与 `/mcp`。

线上浏览器验证通过 `/setup` 创建首个管理员，确认可进入 Home 与已登录工作空间，创建笔记、应用与事件，上传下载文件，访问管理页面，并确认会话、内容与文件在替换 Pod 后仍然保留。

## 使用 Micro

### 首页、笔记、任务与事件

**Home** 汇总个人工作空间、信息流、应用与助手入口。**Notes** 以标题和正文保存结构化笔记；线上测试创建了多条笔记，并确认在替换 Pod 后仍可在列表中查看和读取。**Tasks** 与 **Events** 提供轻量规划与日程安排；线上测试创建了一条日期为 2026 年 12 月 23 日的事件，并确认其出现在 Events 列表中。这些核心记录无需 AI 模型即可使用。

### 应用、智能体与工作流

**Studio** 用于创建并发布小型 HTML 应用，并可使用共享服务与工作空间权限。`/apps/new` 通过名称、描述、标签与 HTML 创建应用；线上测试创建了一个应用、打开其生成路由，并确认渲染内容在替换 Pod 后仍然保留。**Apps** 也可从 [Micro XYZ 目录](https://github.com/micro/xyz) 安装应用包。**Agents** 保存命名智能体的指令与允许使用的服务，**Workflows** 保存可由智能体按需或定时运行的可复用步骤。助手、智能体与模型摘要需要已配置的 AI 供应商；可在 `/setup`、`/admin/config` 或通过环境变量配置。

### 文件与存储

**Files** 通过 `/files` 上传并提供账号文件。本地模式下，文件字节保存在 `1Gi` 卷的 `/data/.mu/files`；设置 `enable_s3_storage=true` 后，模板创建私有 ObjectStorageBucket，并将新对象写入 `files/` 前缀。Mu 在提供文件前校验已登录账号，匿名访问 S3 返回 `403`。从本地切换到 S3 后，已有本地文件仍可读取，新写入进入桶。

线上验证在两种分支中分别上传文件、通过已认证应用下载，并确认源文件、应用下载与直连 S3 读取的 SHA-256 校验和完全一致。删除并重建 Pod 后，浏览器下载仍与原始校验和一致，替换后的 Pod 拥有新的 UID。

### 管理、日志与备份

`/admin` 是管理员面板。`/admin/config` 编辑供应商密钥与运行设置，`/admin/users` 管理用户与邀请，`/admin/backup` 展示自动本地快照并创建新快照，`/admin/logs` 提供应用日志。设置 `MU_LOG_STDOUT=true` 后，`kubectl logs` 也能收到启动与请求日志流。模板保持 `ALERTS`、`OPINIONS`、`BLOG_DIGESTS` 与 `DAILY_IMAGES` 关闭；新闻、行情与地点卡片仍会抓取公开来源，在命名空间出站受限时会记录超时。

### API、Token 与 MCP

Micro 在 `/api/v1/` 与 `/api` 提供服务 HTTP API，在 `/tools` 提供服务工具发现，在 `/mcp` 提供 MCP 接入。在 `/account/tokens` 创建按范围限定的 Token，然后在 CLI、SDK 或兼容外部助手中使用。`/developers` 说明客户端与 API 入口，`/account/clients` 显示当前实例的连接信息。线上验证确认已登录账号界面与 Token 创建页可正常渲染，笔记和文件由会话背后的工作空间 API 提供。

## 持久化存储与备份

- **卷**：位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 声明 `vn-data` 挂载到 `/data`。`/data/.mu` 下的内容构成实例状态：`data/` 保存账号与设置，`files/` 保存本地文件字节，`store/` 保存内部状态，`keys/` 保存加密与签名密钥，`logs/` 保存日志文件。
- **S3 分支**：私有 ObjectStorageBucket 在 `files/` 下保存上传文件字节，并在上游启用 `BACKUP_S3` 时于 `backups/` 下保存异地备份对象。账号、设置、密钥、元数据与搜索索引保留在 PVC 上，因此完整恢复需要同时备份卷与桶。
- **账号导出**：已登录用户可在 **Account → Your data** 下载工作空间 ZIP。该 ZIP 排除密码哈希、会话、供应商凭据、钱包密钥与其他秘密，可用于内容迁移；完整灾难恢复使用卷或桶备份。
- **服务端备份**：`/admin/backup` 为管理员提供本地快照与立即快照功能。需要可移植恢复时，上游 `mu backup create`、`mu backup verify` 与 `mu backup restore` 命令可生成并校验带 SHA-256 清单的归档；归档包含凭据与密钥，请妥善保管。
- **重启与升级**：替换 Pod 与更新镜像继续使用同一个 PVC 和 S3 桶。升级时保留 `HOME=/data`、声明名称、桶名与凭据。升级后确认 `/status`、登录、打开笔记并下载文件。
- **删除**：删除 Instance 会移除 StatefulSet、Pod、Service、Ingress、App 入口与存储模式 ConfigMap。StatefulSet 卷声明与可选 ObjectStorageBucket 可能需要显式清理；请先导出或快照重要数据，再确认并删除 `vn-data-<app-name>-0`、`<app-name>` ObjectStorageBucket 与桶级 Secret。

## 扩缩容

模板通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 将 StatefulSet 固定为一个副本。Micro 将账号、会话、搜索索引、密钥与本地文件作为单个个人工作空间运行，内部使用进程内服务传输并挂载 ReadWriteOnce 卷；增加副本会形成多份相互竞争的工作空间状态，并使本地文件分歧，因此受支持的模型是对单个 Pod 进行纵向扩缩容。需要独立管理员或隔离工作空间时，请部署多个实例。

通过 Canvas 资源卡或编辑 StatefulSet 资源来提升 CPU 与内存。验证起点为请求 `50m` CPU 与 `12Mi` 内存，限制为 `500m` CPU 与 `128Mi` 内存；该配置通过冷启动、首次设置、登录、笔记、应用、事件、文件上传下载以及 68 秒观察，OOM 终止、重启与 CFS 节流分别为零、零与 `1.29%`。文件集合较大、频繁生成应用、索引规模增长或并发用户较多时，将内存提高到 `256Mi` 或更高；长请求或资源生成出现节流时提高 CPU。每次调整后，等待替换 Pod 就绪，完成登录与两项代表性操作，检查日志，并观察至少 60 秒，确认 CPU 低于限制的 70%、CFS 节流低于 10%、OOM 为零且重启为零。

`1Gi` 卷适合小型个人部署。本地存储接近容量上限时，启用 `enable_s3_storage` 让新上传文件与归档图片进入私有桶；也可备份 `/data`、创建更大声明、恢复数据并更新 StatefulSet。请单独关注桶增长，并通过应用清理不再需要的大文件。

## 故障排查

### `/setup` 重定向到 `/login` 或不知道管理员密码

**现象：** 打开 `/setup` 后跳转到 `/login`，“Welcome to Mu”表单不再可用，或首个账号的密码均无法通过验证。

**原因与处理：** 只要存在一位人类管理员，Micro 就会关闭 `/setup`。系统没有默认凭据，也没有环境变量注入密码，内置 `admin` 运营身份无法登录。请使用首次设置时创建的用户名和密码。如果密码遗失，可从备份或 PVC 快照恢复原有 `/data/.mu` 数据，重启 Pod 后再次登录。若本意是全新部署，请确认新实例使用新的 `app_name` 与空 PVC，避免旧账号数据阻止首次设置：

```bash
kubectl -n <namespace> get pvc,pod | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
```

登录后，在 **Account → Security** 修改密码，并为卷保留离线恢复副本。

### S3 上传失败或文件仍留在本地卷

**现象：** 已启用 `enable_s3_storage`，但新文件未出现在桶中、上传失败，或日志提示缺少 S3 配置。

**原因与处理：** 上游要求同时提供 `S3_BUCKET`、`S3_ACCESS_KEY_ID` 与 `S3_SECRET_ACCESS_KEY`；任一值缺失时会记录配置错误并回退到磁盘。确认部署时已开启该输入、私有 ObjectStorageBucket `${{ defaults.app_name }}` 存在，并确认共享 `object-storage-key` Secret 与自动生成的桶级 Secret 均存在。检查 StatefulSet 环境变量与桶状态：

```bash
kubectl -n <namespace> get objectstoragebucket <app-name> -o yaml
kubectl -n <namespace> get secret | grep <app-name>
kubectl -n <namespace> get statefulset <app-name> -o yaml | grep -E 'S3_|BACKUP_S3'
```

匿名访问桶或对象 URL 按设计返回 `403 AccessDenied`。请在登录状态通过 `https://<app-host>.<Sealos domain>/files` 打开文件。从本地存储切换后，旧文件仍可从磁盘读取，新写入进入桶。

### Pod 无法写入 `/data` 或启动时重启

**现象：** Pod 停留在 `CrashLoopBackOff`，日志出现 `EACCES` 或 `no space left on device`，或应用无法打开状态目录。

**原因与处理：** 镜像以非 root UID/GID `65532` 运行并使用只读根文件系统，状态仅写入 `/data`。确认 `vn-data-<app-name>-0` 为 `Bound`，且 StatefulSet 保持 `fsGroup: 65532`、`fsGroupChangePolicy: OnRootMismatch` 与 `/data` 挂载。使用 `kubectl logs`、`kubectl describe` 与 `/status` 排查；distroless 镜像不含 shell：

```bash
kubectl -n <namespace> get pvc,pod,statefulset | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
curl -fsS "https://<app-host>.<Sealos domain>/status"
```

卷已满时，先备份 `/data/.mu`，再扩容或替换声明；属主异常时，从干净卷重建声明并恢复备份。

### 助手提示未配置模型或供应商请求失败

**现象：** 笔记、文件与应用可用，Chat 或 Agents 提示未配置模型，或返回供应商超时。

**原因与处理：** 选择 **Not yet — start without an agent** 时，Micro 会在没有 AI 供应商的情况下启动。以管理员登录后打开 `/admin/config`，添加 Anthropic、Atlas Cloud、Gemini、OpenRouter、AI/ML API 等受支持供应商密钥，或配置 OpenAI 兼容的 `OPENAI_BASE_URL` 与 `OPENAI_MODEL`。确认命名空间到供应商的出站 HTTPS 与 DNS，然后创建或打开智能体并发送简短测试提示。模型尚未配置期间，核心工作空间功能持续可用。

### 新闻、行情或地点卡片缺少数据

**现象：** 工作空间保持健康，Pod 日志出现 `overpass returned status 502`、新闻或加密货币源 `i/o timeout`，或视频客户端缺失消息。

**原因与处理：** 这些卡片会抓取公开第三方端点。在 Sealos 验证命名空间中，多个信息源的出站请求超时，Overpass 返回 `502`，同时 `/status` 保持 `200`、笔记与文件可用，日志中的 panic、fatal、OOM 与 traceback 均为零。如需实时信息流，请允许访问对应域名的出站 HTTPS；无需这些集成时可忽略后台抓取。检查最近日志定位具体来源：

```bash
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200 | grep -E 'places|markets|news|timeout|502'
```

### 删除 Instance 后留下 PVC、桶或 Secret

**现象：** Instance、StatefulSet、Pod、Service、Ingress 与 App 已消失，`vn-data-<app-name>-0`、ObjectStorageBucket 或其桶级 Secret 仍存在。

**原因与处理：** Kubernetes 不会自动删除 StatefulSet 的 `volumeClaimTemplates`，云对象存储资源也可能需要显式清理。请先备份 `/data/.mu` 并导出或复制重要桶对象，确认准确资源名称，再删除残留资源：

```bash
kubectl -n <namespace> get pvc,objectstoragebucket,secret | grep <app-name>
kubectl -n <namespace> delete pvc vn-data-<app-name>-0
kubectl -n <namespace> delete objectstoragebucket <app-name>
```

如需进一步帮助，请参阅 [Micro README](https://github.com/micro/mu/blob/v3.4.1/README.md)、[托管指南](https://github.com/micro/mu/blob/v3.4.1/docs/HOSTING.md)、[配置参考](https://github.com/micro/mu/blob/v3.4.1/docs/CONFIGURATION.md)、[GitHub Issues](https://github.com/micro/mu/issues) 与 [Sealos 文档](https://sealos.io/docs)。

## 许可证

Micro 使用 [GNU Affero General Public License v3.0](https://github.com/micro/mu/blob/v3.4.1/LICENSE) 许可，并允许按条款用于商业用途。商业许可与支持选项见 [commercial licensing and support](https://github.com/micro/mu/blob/v3.4.1/COMMERCIAL.md)，也可 [sponsor the project](https://github.com/sponsors/asim)。本 Sealos 模板遵循 `labring-actions/templates` 仓库许可；第三方库与容器基础镜像遵循各自许可。
