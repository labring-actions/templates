# 在 Sealos 上部署和托管 OpenPencil

OpenPencil 是一个开源、自托管的协作式矢量设计工作台，提供完整的浏览器编辑器、云端文档历史、分享、邀请、工作区以及多人实时编辑能力，并由 PostgreSQL 与私有 S3 兼容对象存储支撑。

![OpenPencil 官网概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/open-pencil/website-screenshot.webp)

## 关于 OpenPencil 托管

本 Sealos 模板将固定版本的 OpenPencil Cloud `0.18.0` 镜像作为单副本 Deployment 运行，同时搭配一个 KubeBlocks PostgreSQL `16.4` Cluster、一个私有 Sealos `ObjectStorageBucket`、一个一次性 PostgreSQL 数据库初始化 Job、一组生成的配置、一个 ClusterIP Service、一个公网 HTTPS Ingress、一个用于实时协作的专用 WebSocket Ingress 以及一个 Sealos App 入口。应用容器在本地 Pod 卷中不保存文档数据；PostgreSQL 保存账户与文档元数据，私有存储桶保存 `.fig` 文件、图片、修订版本和协作快照。

邮箱与密码注册采用自托管服务端内的开放注册模式。模板要求填写 SMTP 输入，因为账户验证、邀请和密码重置链接都依赖可用的邮件投递。首位完成验证的注册用户会获得个人工作区，并成为该工作区的所有者与管理员；服务端全局部署管理员角色独立存在，需由运维方通过管理流程授予。模板不预置任何账户、默认密码或全局管理员。

2026-12-19 的线上验证覆盖了首位用户注册、Mailpit 邮箱验证、登录、新建设计文档、矩形与文本编辑、保存、刷新页面后图层保留、S3 对象更新、匿名访问存储桶被拒绝（`403`）以及未认证 API 访问被拒绝（`401`）。150 秒的最终资源采样记录了 `23.13m` CPU 峰值、`140.19MiB` 内存峰值、`2/199` 个 CFS 限流周期（`1.01%`）、零 OOM 终止、零重启，并在全部 24 次采样中保持连续 Ready。并行的 131 秒 PostgreSQL 采样记录了 `7m` CPU 与 `120MiB` 内存峰值。

## 常见使用场景

- **私有协作设计空间**：在自有域名上托管团队矢量编辑器、光标、评论和在线状态，同时将文件保存在部署所属的存储桶与数据库中。
- **OpenPencil 文档仓库**：在带版本管理的云端工作区中保存 `.fig`、`.pen` 和 `.sketch` 项目文件，并在任意已登录设备的浏览器中打开。
- **客户与利益相关方评审**：通过邮件或链接分享文档，控制查看与编辑权限，邀请反馈，并通过工作区成员管理访问范围。
- **设计系统与组件库**：在共享工作区中组织可复用组件、变体、自动布局画框、变量、Token 和视觉资产。
- **自托管设计运营**：运行带品牌标识的内部设计工作区，由运维方掌控数据驻留、保留策略、备份和 SMTP 投递。

## OpenPencil 托管依赖

- 一个能够调度单副本 OpenPencil Deployment、单副本 KubeBlocks PostgreSQL `16.4` Cluster 以及两个短生命周期 PostgreSQL 客户端 Job/初始化容器的 Sealos 工作区。已验证应用规格为请求 `50m` CPU / `25Mi` 内存，上限为 `500m` CPU / `256Mi` 内存。
- 一个位于 `openebs-backup` 的 `1Gi` ReadWriteOnce PostgreSQL 卷，通过 KubeBlocks Cluster 挂载到 `/var/lib/postgresql/data`。应用不使用本地 PVC。
- 一个私有 S3 兼容 `ObjectStorageBucket`，提供外部端点与路径风格访问，使用区域 `us-east-1`、元数据校验和验证，并支持预签名上传与读取。该存储桶必须允许来自生成公网 HTTPS 源的浏览器 `PUT`、`GET` 和 `Range` 请求，并接受不超过单文件配置上限的上传。
- 必填部署输入 `smtp_host`、`smtp_port`、`smtp_username`、`smtp_password` 和 `smtp_from`，以及 `smtp_secure`（端口 `465` 等隐式 TLS 设为 `true`，`587` 的 STARTTLS 或 `1025` 等本地中继设为 `false`）。账户验证、邀请和密码重置都需要可用的 SMTP 中继。
- 一个启用 TLS 终止和 WebSocket 升级转发的公网 HTTPS 主机名。Sealos 模板提供两个 Ingress 资源：根路径 HTTP/HTTPS Ingress 提供 SPA、API 与编辑器；第二个 Ingress 路由 `/api/collaboration/relay`，启用 WebSocket 代理和 3600 秒读写超时。
- 支持 JavaScript、WebAssembly、WebSocket 和 Web Crypto 的现代桌面浏览器。已验证流程通过 `ego-browser` 使用 Chromium 完成；编辑器无需安装桌面应用即可运行。
- 运维方将 PostgreSQL 与对象存储桶作为一个一致恢复集进行备份。数据库保存元数据、账户记录、邀请和修订索引；存储桶保存这些记录引用的文件载荷。
- 当需要服务端全局部署管理员时，可选地为运维方提供部署数据库访问与 OpenPencil 官方管理流程。自助注册默认授予工作区所有权。

### 部署依赖

- [OpenPencil 官网](https://openpencil.dev) — 产品介绍、编辑器、指南和下载。
- [OpenPencil Cloud 自托管指南](https://openpencil.dev/cloud/self-hosting/) — 官方架构、固定容器镜像、TOML 配置、反向代理和首位管理员指引。
- [OpenPencil Cloud 存储与邮件文档](https://openpencil.dev/cloud/self-hosting/storage-and-email) — S3 兼容性、校验和验证、清理保留策略、SMTP 传输和 outbox 行为。
- [OpenPencil Operations 文档](https://openpencil.dev/cloud/self-hosting/operations) — 迁移、清理、授权、备份、升级和运维管理员命令。
- [OpenPencil v0.18.0 发布页](https://github.com/open-pencil/open-pencil/releases/tag/v0.18.0) — 与固定容器镜像和 Compose 部署参考对应的发布版本。
- [官方自托管 Compose 文件](https://github.com/open-pencil/open-pencil/blob/v0.18.0/packages/cloud/deploy/compose.self-hosted.yml) — 作为运行时来源的上游 PostgreSQL、SeaweedFS S3 与 Mailpit 开发拓扑。
- [OpenPencil GitHub 仓库](https://github.com/open-pencil/open-pencil) — 源代码、问题追踪、架构以及桌面端、CLI 和 SDK 文档。
- [OpenPencil 账户文档](https://openpencil.dev/cloud/account) — 个人资料、邮箱变更、双因素登录、Passkey、访问 Token、会话、条款和账户删除流程。
- [OpenPencil 文档功能文档](https://openpencil.dev/cloud/documents) — 云端文档、版本历史、冲突处理、分享、回收站和恢复行为。
- [OpenPencil 分享与团队文档](https://openpencil.dev/cloud/sharing) — 文档邀请、分享链接、嵌入、工作区角色和协作权限。

## 实现细节

**架构组件：**

- **Template CR（`Template/open-pencil`）**：声明 `OpenPencil` 标题、官网与 GitHub 仓库、SVG 图标、网站截图、中英文 README 链接、`tool` 与 `frontend` 分类、生成的 `app_name` 与 `app_host` 默认值、生成的 64 字符 `better_auth_secret`，以及必填 SMTP 输入。该 CR 部署在 Sealos 应用命名空间，并拥有全部生成的运行时资源。
- **私有 ObjectStorageBucket（`${{ defaults.app_name }}`）**：一个 `spec.policy: private` 的 `objectstorage.sealos.io/v1` 存储桶，带有应用名称标签。它保存文档上传、修订 `.fig` 载荷、图片和协作快照。该存储桶是必需组件，因为本模板配置了 OpenPencil 对象存储后端，并且未挂载应用 PVC。
- **PostgreSQL Cluster（`${{ defaults.app_name }}-pg`）**：一个 KubeBlocks `Cluster`，使用 `clusterDefinitionRef: postgresql` 和 `clusterVersionRef: postgresql-16.4.0`，包含一个 `postgresql` 组件副本，设置 `terminationPolicy: Delete`、`disableExporter: true`、`running` 日志、`switchPolicy.type: Noop` 和优先 Pod 反亲和。KubeBlocks 自动管理最小权限的数据库 Pod RBAC（绑定 `kubeblocks-cluster-pod-role` 的 `kb-<cluster>`），并在删除集群时自动清理。
- **PostgreSQL 数据卷（`data`）**：Cluster 的 `volumeClaimTemplates` 在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，并生成 PVC `data-<app_name>-pg-postgresql-0`。该卷保存 OpenPencil 账户、会话、工作区、成员关系、邀请、文档元数据、修订历史、访问 Token 和事务性邮件 outbox。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：一个加固的 `batch/v1` Job，运行固定的 PostgreSQL `16.4` Alpine 镜像。它等待 KubeBlocks 连接 Secret，轮询 `pg_isready` 最长 600 秒，在 `openpencil` 数据库不存在时创建它并验证其存在。容器以 UID/GID `70` 运行，移除全部 capabilities，禁用 Token 自动挂载，并允许最多八次重试。
- **配置 ConfigMap（`${{ defaults.app_name }}`）**：保存两个只读键：`render-config.mjs` 验证 SMTP 与端点输入并写入权限为 `0600` 的 `/tmp/openpencil-cloud.toml`；`start.sh` 运行渲染脚本，然后启动 `node server.mjs`。两个文件通过各自的只读 subPath 挂载到 `/opt/openpencil/`。
- **OpenPencil Deployment（`${{ defaults.app_name }}`）**：运行一个加固副本，设置 `strategy.type: Recreate`、`revisionHistoryLimit: 1`、禁用 `serviceAccount` Token 自动挂载、30 秒终止宽限期、UID/GID `1000:1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp、禁止提权并移除全部 capabilities。Launchpad 最小和最大副本注解均保持为 `1`。
- **`wait-for-postgres` 初始化容器**：使用相同的固定 PostgreSQL `16.4` Alpine 镜像，最多等待 300 秒，直到生成的连接 Secret 可连接至能够针对 `openpencil` 数据库接受已认证查询的服务器。该容器在主服务启动前退出，确保数据库迁移在已初始化数据库上运行。
- **OpenPencil 主容器（`${{ defaults.app_name }}`）**：从 `/app` 运行 `ghcr.io/open-pencil/cloud:0.18.0@sha256:6f594e1741b0dacc19e865dfeed71ca1973cd1d399ac21833f48add5e8e0f28e`，通过名为 `http` 的端口暴露 `8787`，根据环境变量生成 TOML 配置，执行数据库迁移，提供浏览器编辑器与 API，并承载进程内协作中继。
- **应用 Service（`${{ defaults.app_name }}`）**：一个 ClusterIP Service，在端口 `80` 暴露名为 `http` 的端口，并转发至容器端口 `8787`。两个 Ingress 资源均通过匹配的 `app` 选择器将流量发送到该 Service。
- **根路径 HTTP/HTTPS Ingress（`${{ defaults.app_name }}`）**：使用平台证书 Secret 发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，强制 TLS 跳转，使用 HTTP 后端协议，接受最大 `32m` 的 API 请求体，配置 64k 客户端请求头与代理缓冲区，使用 300 秒代理超时，并为常见静态资源类型设置 30 天缓存。
- **协作 WebSocket Ingress（`${{ defaults.app_name }}-ws`）**：为同一主机名发布 `Prefix` 路径 `/api/collaboration/relay`，使用 WebSocket 后端协议、禁用缓冲、HTTP/1.1 升级请求头以及 3600 秒读写超时。它承载实时光标、在线状态、文档同步和协作房间流量。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：名为 `OpenPencil` 的 `link` App，设置 `displayType: normal` 与生成的 HTTPS 地址，为自托管服务提供 Launchpad、Desktop 和 Canvas 入口。
- **运行时资源清单**：一个 Template CR 加 9 个运行时资源：一个私有 `ObjectStorageBucket`、一个 KubeBlocks `Cluster`、一个 `pg-init` Job、一个 ConfigMap、一个包含一个初始化容器和一个主容器的 Deployment、一个 Service、两个 Ingress 资源以及一个 App 入口。模板不创建应用 PVC、Redis、消息队列或重复数据库。

**配置：**

- **固定镜像与监听端口**：`ghcr.io/open-pencil/cloud:0.18.0@sha256:6f594e1741b0dacc19e865dfeed71ca1973cd1d399ac21833f48add5e8e0f28e`，`imagePullPolicy: IfNotPresent`，通过容器默认主机/端口行为监听 `0.0.0.0:8787`。Service 将端口 `80` 映射到名为 `http` 的端口（`8787`）。
- **生成名称与公网 URL**：默认值为 `app_name` 和 `app_host` 同时生成 `open-pencil-${{ random(8) }}`，`PUBLIC_URL` 接收 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。App 入口与两个 Ingress 主机使用同一生成主机名。启动脚本将该值渲染到 TOML 的 `deployment.public_url` 字段。
- **生成认证密钥**：`better_auth_secret` 使用 `${{ random(64) }}` 并映射到 `BETTER_AUTH_SECRET`，用于签名认证状态和协作访问。请在部署生命周期内保持该值稳定；更改会使活跃认证会话和中继票据失效。
- **数据库连接**：`pg-init` Job 与 `wait-for-postgres` 初始化容器从 `<app_name>-pg-conn-credential` 读取 `host`、`port`、`username` 和 `password`。主容器组装 `DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/openpencil?sslmode=disable`，并在启动时运行 OpenPencil 迁移。
- **必填 SMTP 输入**：`smtp_host`、`smtp_port`、`smtp_username`、`smtp_password` 和 `smtp_from` 是必填字符串/密码输入，映射到 `OPENPENCIL_CLOUD_SMTP_*` 环境变量。`smtp_secure` 默认 `true`，用于隐式 TLS；`587` 端口的 STARTTLS 或 `1025` 端口的本地中继请设为 `false`。TOML 启用 `email_password` 和 `sign_up = true`，并通过该 SMTP 传输发送验证、邀请和重置邮件。
- **注册与密码策略**：注册使用 `mode = "open"`，管理员通知列表为空。邮箱/密码注册已启用，最小密码长度 `8`、最大长度 `128`，弱密码检查关闭。验证链接与密码重置链接在 `60` 分钟后过期。
- **双因素与 Passkey 设置**：TOTP 与恢复码均已启用，`required_for_admins = false`，受信任设备有效期为 `14` 天。Passkey 已启用，依赖方名称为 `OpenPencil Cloud`。用户可通过服务器 UI 链接的账户页面管理这些方式。
- **S3 对象存储**：`BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT` 来自 `object-storage-key.external`；`S3_BUCKET` 来自 `object-storage-key-<namespace>-<app_name>.bucket`；访问密钥与密钥来自 `object-storage-key`。渲染器写入 `object_storage.endpoint`、`region = "us-east-1"`、`force_path_style = true`、`checksum_verification = "metadata"` 和 `maximum_upload_bytes = 1073741824`（`1GiB`）。
- **文档限制与保留策略**：静态授权配置 `documents.maximum_file_bytes = 1073741824`、`revision_history = true` 和 `storage.maximum_bytes = 1099511627776`（`1TiB`）。清理工作进程会在文档于回收站保留 `documents.retention_days = 30` 天后删除不再被任何文档引用的文件，并在永久删除后等待 `documents.purge_grace_days = 7` 天执行清理。清理每 `60000` 毫秒运行一次，每批处理 `100` 个对象。
- **分享与协作**：分享功能启用链接、访客查看和访客在线状态，禁用访客编辑；协作允许每个房间 `100` 名参与者，技术中继上限为每个房间 `1000` 个连接、每条消息 `1MiB`。邮件工作进程每 `5000` 毫秒批量处理 `50` 封邮件，租约 `300000` 毫秒，最多重试 `5` 次。
- **可信代理请求头**：生成的 TOML 设置 `[authentication.trusted_proxies] headers = ["x-real-ip", "x-forwarded-for"]`。Sealos Ingress 用真实客户端地址覆盖 `X-Real-IP`，并将该地址追加到 `X-Forwarded-For`。这样可以消除 Better Auth 客户端 IP 警告，并按真实访客计算认证限流。
- **健康探针**：三个探针均通过名为 `http` 的端口调用 `GET /ready`。启动探针每 `5` 秒运行一次，超时 `5` 秒，失败阈值 `120`（最长 10 分钟）；就绪探针每 `10` 秒运行一次，超时 `3` 秒，阈值 `3`；存活探针每 `30` 秒运行一次，超时 `5` 秒，阈值 `3`。数据库迁移与存储检查完成后，就绪端点返回 HTTP `200`、`status: "ready"` 和对象存储能力信息。
- **运行时区与配置处理**：`TZ=Asia/Shanghai` 设置应用时区。容器每次启动都会以权限 `0600` 写入 `/tmp/openpencil-cloud.toml`，因此更改环境变量或重新部署会重新生成配置，而 PostgreSQL 与私有存储桶保留持久状态。应用容器文件系统不保存文档载荷。
- **Ingress 行为**：根路径 Ingress 允许 `32m` API 请求体，配置 `64k` 客户端请求头/代理缓冲区和 `4 128k` 大请求头缓冲区，设置 300 秒代理超时，并为 JavaScript、CSS、GIF、JPEG 和 PNG 响应添加 30 天公共缓存。WebSocket Ingress 为 `/api/collaboration/relay` 禁用代理缓冲，并将读写超时延长至 3600 秒。浏览器对象上传使用预签名 S3 请求直接发往存储桶端点，并受存储桶 CORS 与 `1GiB` 单文件应用上限约束。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenPencil 主容器 | 50m | 500m | 25Mi | 256Mi | 无 PVC；两个只读 ConfigMap subPath |
| `wait-for-postgres` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-postgres` 与 `pg-init` PostgreSQL 客户端镜像 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL `16.4` `postgresql` 组件 | 50m | 500m | 51Mi | 512Mi | `openebs-backup` 上的 `1Gi` ReadWriteOnce（`data`） |
| 私有 `ObjectStorageBucket` | — | — | — | — | 用于文档、修订版本、图片和协作快照的私有 S3 存储桶 |

2026-12-19 的最终配置中，主容器请求 `50m / 25Mi`、上限 `500m / 256Mi`，PostgreSQL 请求 `50m / 51Mi`、上限 `500m / 512Mi`，两个 PostgreSQL 客户端辅助容器请求 `50m / 12Mi`、上限 `500m / 128Mi`。完成注册、验证、登录、矩形与文本编辑、保存和刷新后，150 秒采样窗口收集了 24 次 cgroup 与就绪观察值。主容器 CPU 峰值为 `23.13m`，内存峰值为 `140.19MiB`，在 `199` 个 CFS 周期中记录 `2` 个限流周期（`1.01%`），并且零 OOM 终止、零重启、持续 Ready。并行的 131 秒 `kubectl top pod --containers` PostgreSQL 容器采样记录了 `7m` CPU 与 `120MiB` 内存峰值。较早测试的 `128Mi` 应用内存上限导致一次重启，因此被淘汰；`256Mi` 是已验证的应用内存上限，PostgreSQL 上限与 `1Gi` 卷声明在全部数据库初始化和编辑器操作期间实现零重启。

## 为什么在 Sealos 上部署 OpenPencil？

Sealos 将 Kubernetes 计算、存储、网络与运维能力整合为一个应用平台，适合运行私有浏览器设计工作区：

- **一键部署**：在 [Sealos](https://sealos.io) 上通过一个模板创建 Deployment、KubeBlocks PostgreSQL Cluster、数据库初始化 Job、私有对象存储桶、Service、两个 Ingress 资源与 App 入口。
- **托管 Kubernetes 运维**：在 Canvas 中检查 Pod、日志、事件、PVC、Job、Service 和 Ingress，同时以非 root、移除 capabilities 的 Pod 运行应用。
- **带持久化存储的托管 PostgreSQL**：运行已验证的 KubeBlocks PostgreSQL `16.4` 拓扑，使用生成凭据、自动数据库创建以及 `openebs-backup` 上的 `1Gi` 卷。
- **私有 S3 兼容对象存储**：将设计载荷、修订文件、图片与协作快照保存在私有 Sealos 存储桶中，凭据由平台 Secret 注入。
- **自动公网 HTTPS 与 WebSocket**：获得托管 TLS 主机名，并通过专用 HTTP 与 WebSocket Ingress 为编辑器和 `/api/collaboration/relay` 提供路由。
- **按量付费规格**：从实测的 `50m / 25Mi` 应用请求和已验证的 `500m / 256Mi` 上限起步，检查实时使用情况，并随团队和文档历史增长调整 CPU、内存或 PostgreSQL 存储。
- **Canvas、AI 对话与资源卡片**：使用 Sealos 桌面检查拓扑、查看日志并交互式调整资源。
- **开源基础**：运行 MIT 许可的 OpenPencil Cloud `0.18.0` 服务端，并将数据库、对象存储、SMTP 和客户文档纳入自己的备份与访问策略。

## 部署指南

1. 打开 [OpenPencil 模板](https://sealos.io/products/app-store/open-pencil) 并点击 **Deploy Now（立即部署）**。
2. 填写必填的 `smtp_host`、`smtp_port`、`smtp_username`、`smtp_password`、`smtp_from` 和 `smtp_secure` 输入。端口 `465` 的隐式 TLS 使用 `true`；`587` 的 STARTTLS 或 `1025` 等本地中继使用 `false`。确认生成的应用名与公网主机后提交部署。
3. 镜像和 PostgreSQL 调度完成后，典型部署会在 2-3 分钟内完成。打开 Canvas 检查 OpenPencil Deployment、`<app_name>-pg` KubeBlocks Cluster、`<app_name>-pg-init` Job、私有 ObjectStorageBucket、ConfigMap、Service、两个 Ingress 与 App 入口。
4. 等待 OpenPencil Pod 显示 `1/1 Running` 且重启次数为零，PostgreSQL Pod 显示 `4/4 Running`，KubeBlocks Cluster 显示 `Running`，`pg-init` Job 显示 `1/1`，且 `data-<app_name>-pg-postgresql-0` 显示 `Bound`。确认就绪端点返回 HTTP `200`：

```bash
curl -fsS https://<app-host>.<Sealos domain>/ready
```

预期响应：

```json
{"status":"ready","objectStorage":{"checksumVerification":"metadata","multipartUpload":true}}
```

5. 在浏览器中打开 `https://<app-host>.<Sealos domain>/`。在欢迎页选择注册，输入显示名称、电子邮箱以及 `8` 至 `128` 个字符的密码并提交。
6. 在 `60` 分钟内打开所配置 SMTP 服务器投递的验证链接。完成验证后登录。首位注册用户成为个人工作区的所有者与管理员；该账户的 API 返回 `deploymentRole: user`。
7. 点击 **New design（新建设计）** 创建云端文档。确认编辑器画布、图层面板、工具栏和设计检查器成功渲染。绘制矩形，添加文本图层，保存后刷新文档，确认两个图层均保留。
8. 打开 **Share（分享）** 检查邀请控件、链接权限与实时协作。确认另一个浏览器可以打开被邀请的文档，同时 WebSocket Ingress 承载在线状态与文档更新。
9. 如需服务端全局部署管理，请按官方运维流程授予部署管理员角色。自助注册仅提供工作区管理权限。正式使用前删除 QA 文档，将 PostgreSQL 与存储桶作为一个恢复集配置备份，并在密钥管理器中保存可用的 SMTP 凭据。

## 登录与首次启动

公网入口为 `https://<app-host>.<Sealos domain>/`。模板不创建固定用户名、默认密码或预置部署管理员。

1. 打开 `https://<app-host>.<Sealos domain>/`。未登录访客会看到 OpenPencil 欢迎页面，其中提供登录与注册选项，也可以试用本地编辑器界面。
2. 选择邮箱注册，输入显示名称、电子邮箱以及 `8–128` 个字符的密码并提交。注册配置为 `mode = "open"`，因此任何能够访问公网 URL 的人都可以注册。
3. OpenPencil 会通过生成的 PostgreSQL outbox 和 SMTP 工作进程排队发送验证邮件。验证链接在 `60` 分钟内有效。完成验证后，密码登录才会成功。
4. 使用已验证的邮箱地址和密码登录。首位完成验证的用户会创建个人工作区，并获得工作区 `role: admin`、`owner: true` 和 `deploymentRole: user`。
5. 通过服务器 UI 的 **Account and security（账户与安全）** 修改显示名称或头像、在验证新地址后更改邮箱、设置密码、添加 Passkey、启用带恢复码的认证器应用、检查活跃会话或创建带作用域的访问 Token。
6. 工作区管理员管理成员、邀请、角色（`Admin`、`Editor`、`Viewer`）和工作区删除。部署管理员运营整个服务端，包括全局账户管理、审批策略和服务端全局文档。请按照 [Operations 指南](https://openpencil.dev/cloud/self-hosting/operations) 中的官方运维流程授予部署管理员；自助注册不会将账户提升为该角色。
7. 忘记密码时，可以在登录页面通过有效期 `60` 分钟的 SMTP 链接重置。SMTP 投递不可用时，工作区所有者和运维方需要修复 SMTP，并使用针对 PostgreSQL 的官方运维恢复路径恢复访问。
8. 保持 `smtp_secure` 与 SMTP 端口和服务器一致。端口 `465` 通常使用隐式 TLS（`true`）；`587` 的 STARTTLS 和 `1025` 上的 Mailpit 等纯文本本地中继使用 `false`。模板的线上验证使用 `1025` 端口的 Mailpit SMTP，验证了邮件链接，随后使用已验证账户登录。

## 使用 OpenPencil

### 设计编辑器与文档

登录后，Home 视图会列出最近文档、个人与共享工作区、共享给你的文档、回收站和存储区域。**New design（新建设计）** 会创建一个具有独立 `/documents/<document-id>` 地址的云端文档。编辑器提供图层树、包含 Move、Frame、Rectangle、Pen、Text、Spec、Hand、Comment 和图标插入工具的工具栏，以及设计、动效、代码、AI 和检查面板。

编辑器会在编辑过程中自动保存到云端。文档标签页显示待上传项目，并在本地副本与服务器修订出现差异时显示恢复选项：保留双方版本、使用云端版本、替换云端版本或稍后决定。**File → Save to version history（文件 → 保存到版本历史）** 可创建带标题和变更说明的命名版本；版本历史支持查看、恢复、复制、创建版本链接和删除版本。产品支持打开 `.fig`、`.pen` 和 `.sketch` 设计文件；`.fig` 文件会把页面、组件、实例、变量和自动布局保留为可编辑图层。

线上验证中，新建设计生成了文档 `b23a8a0b-4aaf-470a-95a6-dbd3cc4dd88b`，绘制矩形生成了图层 `Rectangle 1`，添加文本生成了 `Sealos QA OpenPencil`。保存会更新私有存储桶中的 `.fig` 对象，刷新页面后两个图层和编辑器 UI 均恢复。已认证请求访问 `/api/account/status`、`/api/workspaces` 和 `/api/documents/<id>` 返回 HTTP `200`；没有会话时访问相同受保护 API 路由返回 HTTP `401`。

### 协作、分享与工作区

打开云端文档会立即加入其实时协作房间。已登录参与者可以实时看到光标、选区和编辑内容，任意参与者保存后，共享状态会对所有人持久化。模板通过独立 WebSocket Ingress 路由 `/api/collaboration/relay`，禁用缓冲并使用 3600 秒超时，使长时间编辑会话保持连接。

**Share（分享）** 对话框支持按邮箱邀请成员并设置 **Can edit（可编辑）** 或 **Can view（可查看）**，管理现有授权，创建分享链接，以及在 **Only people with access（仅限有访问权限的人）** 与 **Anyone with the link（任何拥有链接的人）** 之间切换通用访问权限。邀请在七天后过期。本模板启用访客查看和访客在线状态，保持访客编辑关闭，并要求访客登录后才能修改内容。在服务端支持的情况下，共享文档还可以以只读方式嵌入其他站点。

每个账户都会获得一个个人工作区，用户还可以创建额外的团队工作区。工作区角色包括 `Admin`、`Editor` 和 `Viewer`；管理员管理成员、待处理邀请、工作区设置、重命名、退出和删除，编辑者可修改文档，查看者可读取文档。管理员删除工作区前，工作区必须不包含任何文档，回收站中的内容在清理或永久删除完成前同样计入。

### 账户安全与管理

账户页面覆盖个人资料名称与头像、邮箱变更、密码修改、Passkey、认证器应用 TOTP、一次性恢复码、受信任设备有效期、会话审查和访问 Token。Passkey 使用依赖方名称 `OpenPencil Cloud`。TOTP 与恢复码对用户开放，管理员的多因素认证为可选配置。

访问 Token 在 **Account → Access tokens（账户 → 访问 Token）** 中创建，可选择 **Read only（只读）** 或 **Read and write（读写）** 作用域，以及 30 天、90 天或一年有效期。客户端发送 `Authorization: Bearer <token>`。只读 Token 执行写操作时返回 HTTP `403 insufficient_scope`；Token 不能管理登录方式、创建其他 Token 或访问服务端管理。Token 可立即撤销。

部署管理员与工作区管理员相互独立。已验证的首位用户在个人工作区中返回 `role: admin` 与 `owner: true`，同时返回 `deploymentRole: user`。服务端全局管理与审批模式账户配置均通过 OpenPencil 的运维管理流程并使用数据库访问完成。

## 存储与持久化

OpenPencil 在两个协同存储中持久化状态。KubeBlocks PostgreSQL `16.4` 在 PVC `data-<app_name>-pg-postgresql-0`（`openebs-backup` 上 `1Gi` ReadWriteOnce）中保存账户、密码哈希、会话、Passkey、MFA 记录、工作区、成员关系、邀请、文档记录、修订索引、访问 Token、分享授权和事务性邮件 outbox。私有 Sealos `ObjectStorageBucket` 在 `documents/` 和 `collaboration/` 等对象键下保存文档二进制载荷、`.fig` 上传文件、图片、修订快照和协作快照。

OpenPencil 容器不使用应用 PVC。它将 ConfigMap 脚本只读挂载到 `/opt/openpencil/render-config.mjs` 与 `/opt/openpencil/start.sh`，并将生成的配置以权限 `0600` 写入临时路径 `/tmp/openpencil-cloud.toml`。Pod 替换后会根据 Deployment 环境变量重新生成配置，运行数据库迁移，并重新连接同一 PostgreSQL 数据库与 S3 存储桶。

请将 PostgreSQL PVC 与对象存储桶一起备份。引用存储桶缺失对象的数据库快照会丢失文件内容，缺少数据库元数据的存储桶恢复会产生无引用对象。条件允许时启用存储桶版本控制或复制以获得额外恢复点，并在恢复后通过打开已保存文档和加载其历史来验证一致性。

清理工作进程会在对象于回收站中保留 `30` 天后、永久删除后经过 `7` 天后删除不再被任何文档引用的对象。请仅通过自定义部署调整 `documents.retention_days` 和 `documents.purge_grace_days`，并让备份保留时间覆盖清理窗口。`1Gi` PostgreSQL 卷保存元数据，即使文档载荷位于对象存储中，该卷也可能被元数据填满，因此请同时监控数据库大小和存储桶使用量。

## 扩缩容

模板将 OpenPencil Deployment 固定为 `replicas: 1`，Launchpad 最小与最大副本均为 `1`，`strategy.type: Recreate`，KubeBlocks PostgreSQL Cluster 保持单副本。协作中继在服务端进程中保存实时房间状态，已验证拓扑发布一个 Service 和一个应用进程。只有在增加共享中继/状态设计、适配 WebSocket 会话的粘性路由以及经过验证的 PostgreSQL 故障切换拓扑后，才应提高应用副本数。模板不包含 HorizontalPodAutoscaler。

可以在单副本拓扑内通过 Canvas 或 `kubectl set resources` 纵向扩缩容。已验证的起始配置为 OpenPencil 请求 `50m` CPU / `25Mi` 内存、上限 `500m` CPU / `256Mi` 内存，PostgreSQL 请求 `50m / 51Mi`、上限 `500m / 512Mi`，两个 PostgreSQL 客户端辅助容器请求 `50m / 12Mi`、上限 `500m / 128Mi`。每次只修改一个组件和一个资源档位，然后重新执行注册、登录、文档创建、形状/文本编辑、保存、刷新、分享和实时协作检查，同时观察 CFS 限流、内存工作集、OOM 事件、重启和日志。并发编辑者、修订版本和工作区增长时，应同步提高 PostgreSQL 内存与 CPU。

存储从 PostgreSQL 的 `1Gi` 和用于文档对象的私有 S3 存储桶开始。清空回收站并删除不需要的修订版本，可同时释放数据库元数据和存储桶对象。如果 `openebs-backup` StorageClass 支持卷扩展，可扩大 `data-<app_name>-pg-postgresql-0` 并确认新容量；否则请停止写入、执行已验证备份并迁移到更大的卷声明。需要另一个独立部署时，请创建具有唯一生成 `app_name`、`app_host`、PostgreSQL Cluster 和 ObjectStorageBucket 值的新实例。

## 故障排查

### Pod 停留在 Init 或 `/ready` 始终不成功

OpenPencil 主容器会在 KubeBlocks PostgreSQL 可访问且 `openpencil` 数据库存在后才启动。请先检查 Cluster、Job、PVC、连接 Secret 和初始化容器日志。

```bash
kubectl -n <namespace> get cluster,pod,pvc,job,secret | grep <app_name>
kubectl -n <namespace> logs job/<app_name>-pg-init --tail=100
kubectl -n <namespace> logs deploy/<app_name> -c wait-for-postgres --tail=100
kubectl -n <namespace> logs deploy/<app_name> -c <app_name> --tail=200
```

确认 `<app_name>-pg` Cluster 显示 `Running`，PostgreSQL Pod 显示 `4/4 Running`，`data-<app_name>-pg-postgresql-0` 为 `Bound`，且 `pg-init` Job 显示 `1/1`。检查 `<app_name>-pg-conn-credential` 中的 `host`、`port`、`username` 和 `password`。请勿手工编辑 KubeBlocks 管理的 Secret。启动探针允许最多 600 秒完成迁移和存储验证；超过该时长仍未 Ready 通常表示数据库连接、Secret 或 S3 配置故障。

### 验证邮件或密码重置邮件未送达

OpenPencil Cloud 需要可用的 SMTP，因为注册依赖邮箱验证，密码重置依赖邮件链接。请检查 SMTP 主机可达性、凭据、发件人地址和 TLS 模式。端口 `465` 的隐式 TLS 使用 `smtp_secure=true`；`587` 的 STARTTLS 或 `1025` 上的 Mailpit 等纯文本本地中继使用 `smtp_secure=false`。

```bash
kubectl -n <namespace> logs deploy/<app_name> -c <app_name> --tail=300 | grep -i -E 'email|smtp|mail|verification|worker|error'
kubectl -n <namespace> exec deploy/<app_name> -c <app_name> -- sed -E 's/^(password|secret|token).*/\1 = "<redacted>"/I' /tmp/openpencil-cloud.toml
```

检查生成的 `[email.smtp]` 主机、端口、secure 值以及 `email.from`。在自定义部署中修正 Deployment 环境变量后，请重启 Pod，使 `render-config.mjs` 重新生成 `/tmp/openpencil-cloud.toml`。验证或重置链接在 `60` 分钟内有效；修复 SMTP 后请申请新邮件。PostgreSQL outbox 会记录尝试并最多重试五次。

### 文档保存失败或对象上传返回访问错误

OpenPencil 使用 `S3_BUCKET`、`S3_ACCESS_KEY_ID` 和 `S3_SECRET_ACCESS_KEY` 通过私有存储桶端点写入文档数据。请先检查就绪响应，确认对象存储部分报告正常。

```bash
curl -fsS https://<app-host>.<Sealos domain>/ready
kubectl -n <namespace> get objectstoragebucket <app_name> -o yaml
kubectl -n <namespace> get secret object-storage-key object-storage-key-<namespace>-<app_name>
kubectl -n <namespace> logs deploy/<app_name> -c <app_name> --tail=300
```

确认 `ObjectStorageBucket` 状态健康，存储桶 Secret 包含生成的 `bucket` 值，`object-storage-key` 包含 `external`、`accessKey` 和 `secretKey`。确认 `object_storage.endpoint` 使用外部对象存储端点，并设置 `force_path_style = true`、区域 `us-east-1` 和元数据校验和验证。私有存储桶访问属于预期行为：匿名 `GET` 文档对象会返回 HTTP `403 AccessDenied`。如果服务端请求成功而浏览器上传失败，请检查存储桶针对公网 HTTPS 源的 `PUT`、`GET` 和 `Range` CORS 配置。超过 `1GiB` 的文件会被应用上限拒绝；通过根路径 Ingress 的 API 请求还受 `32m` 限制，而预签名浏览器上传会直接发往存储桶端点。

### 实时协作无法连接

实时协作中继使用相同公网主机名上的 `Prefix` 路径 `/api/collaboration/relay`，由独立的 `<app_name>-ws` Ingress 转发。确认两个 Ingress 资源存在，并且 WebSocket Ingress 保留 `nginx.ingress.kubernetes.io/backend-protocol: WS`、`proxy-buffering: 'off'`、HTTP/1.1 升级请求头以及 3600 秒读写超时。

```bash
kubectl -n <namespace> get ingress <app_name> <app_name>-ws -o yaml
kubectl -n <namespace> logs deploy/<app_name> -c <app_name> --tail=300 | grep -i -E 'collab|relay|websocket|upgrade|error'
```

确认生成主机的 TLS 有效，`PUBLIC_URL` 与 `https://<app-host>.<Sealos domain>` 一致，并确认所有上游代理转发 WebSocket 升级并保留长时间空闲连接。确认 `deployment.public_url` 与 `PUBLIC_URL` 使用相同协议和主机，使协作票据指向可访问的中继。

### 客户端 IP 警告或代理导致的登录限流

OpenPencil 依赖代理请求头识别真实客户端地址，用于认证日志和限流。生成的配置声明 `[authentication.trusted_proxies] headers = ["x-real-ip", "x-forwarded-for"]`。Sealos Ingress 会用实际客户端地址覆盖 `X-Real-IP`，并将客户端地址追加到 `X-Forwarded-For`。

如果日志报告缺少客户端 IP，或所有访客都显示为同一地址，请检查活跃 Ingress 注解和生成的 `/tmp/openpencil-cloud.toml`。自定义路由时请保留这两个可信代理请求头，并确保边缘代理覆盖客户端提供的值。

### 首个账户无法打开部署管理

自助注册会创建工作区管理员和个人工作区所有者。部署管理员角色管理整个服务端，并保持独立。已验证的首位账户返回 `deploymentRole: user`，同时其工作区列表显示 `role: admin` 与 `owner: true`。

请使用官方 [Operations 指南](https://openpencil.dev/cloud/self-hosting/operations) 并通过数据库访问授予服务端全局管理员角色。执行运维命令前先备份 PostgreSQL。工作区成员变更位于工作区的 **Members（成员）** 对话框，不会授予部署管理权限。

### 获取帮助

- [OpenPencil Cloud 自托管指南](https://openpencil.dev/cloud/self-hosting/)
- [OpenPencil 存储与邮件指南](https://openpencil.dev/cloud/self-hosting/storage-and-email)
- [OpenPencil 运维指南](https://openpencil.dev/cloud/self-hosting/operations)
- [OpenPencil GitHub 问题追踪](https://github.com/open-pencil/open-pencil/issues)
- [OpenPencil GitHub 讨论区](https://github.com/open-pencil/open-pencil/discussions)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

OpenPencil 基于 [MIT License](https://github.com/open-pencil/open-pencil/blob/v0.18.0/LICENSE) 发布。上游 GitHub 仓库声明 `MIT` 许可证元数据。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
