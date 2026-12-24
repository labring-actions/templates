# 在 Sealos 上部署和托管 Alexandrie

Alexandrie 是一款开源、离线优先的 Markdown 知识库，支持双向链接、嵌套页面、工作区、全文搜索、文件附件和本地备份。本 Sealos 模板以 8.14.4 版本运行 Alexandrie，将前端与后端拆分为两个 Deployment，结构化数据保存在 KubeBlocks MySQL 集群中，附件保存在 Sealos 对象存储中，并通过同一个 HTTPS 地址对外提供编辑器和 API。

![Alexandrie 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/alexandrie/website-screenshot.webp)

## 关于 Alexandrie 托管

Alexandrie 将用户、会话、文档节点、权限、标签和设置保存在 MySQL 中。Nuxt 前端在 `8200` 端口提供编辑器和控制台，Go 后端在 `8201` 端口提供 `/api` 接口。前后端容器都以非 root 用户运行，丢弃全部 Linux capabilities，并启用 RuntimeDefault seccomp 配置。每个 Deployment 对应一个 ClusterIP Service，两个 Ingress 共用生成的 HTTPS 域名：根路径进入前端，`/api` 进入后端。

模板会创建单副本的 KubeBlocks MySQL 8.0.30 集群和 1Gi 数据卷，并通过一次性 Job 创建 `alexandrie` 数据库。启用对象存储时，模板还会创建两个 Sealos 存储桶：一个 `publicRead` 桶用于编辑器图片和下载文件，一个 `private` 桶用于备份归档。后端首次启动时会创建缺失的存储桶、执行数据库迁移，并在 MySQL 可连接后启动 HTTP 服务。

注册默认开放，首个注册账号是普通用户。管理员权限来自模板输入 `admin_accounts`，该输入接受逗号分隔的 Alexandrie 用户 ID。后端每次启动都会重新读取该列表，因此授予或撤销管理员权限都通过同一个输入加一次后端重启完成。模板只生成一次 `JWT_SECRET`，保持该值不变即可在 Pod 替换和重新部署后保留登录会话。

## 常见使用场景

- **个人知识库**：用 Markdown 记录日常笔记，建立页面之间的链接和嵌套结构，并搜索整个工作区。
- **团队文档**：为项目创建独立工作区，邀请成员协作，并管理内部手册、方案和新人文档的页面权限。
- **Notion 或 Obsidian 迁移**：导入 Markdown 文件，保留页面层级、标签和附件，并把数据放在自己的基础设施中。
- **研究资料整理**：在同一个可搜索资料库中保存包含公式、图表、代码块、表格和图片附件的长文档。
- **私有内容发布**：公开附件桶用于共享图片，备份文件继续保存在私有桶中。
- **多租户笔记**：在同一个 Alexandrie 实例上为不同团队或客户建立独立工作区，隔离内容与权限。

## Alexandrie 托管依赖

该部署需要一个能够调度约 `0.7` CPU、`0.63Gi` 内存和 `1Gi` 持久化存储的 Sealos 工作区。集群会从 `ghcr.io` 拉取前端和后端镜像，并从数据库提供方拉取 KubeBlocks MySQL 镜像。对象存储由同一地域的 Sealos ObjectStorage 服务提供。

核心编辑、搜索、登录和持久化功能不需要集群外网出口。可选的 OIDC/SSO 提供商和外部 SMTP 服务需要后端 Pod 能够访问对应地址。公开域名需要保持稳定，因为 Cookie、生成的链接和附件 URL 都会引用该域名。

### 部署依赖

- [Alexandrie 官网](https://alexandrie-hub.fr) - 产品介绍、功能演示、在线体验和价格信息
- [GitHub 仓库](https://github.com/Smaug6739/Alexandrie) - 源码、发布版本、问题跟踪和更新日志
- [自托管 Wiki](https://github.com/Smaug6739/Alexandrie/wiki) - 安装、配置、备份和升级说明
- [Docker Compose 部署](https://github.com/Smaug6739/Alexandrie/blob/main/docker-compose.yml) - 包含 MySQL、对象存储以及前后端的官方多容器参考
- [环境变量参考](https://github.com/Smaug6739/Alexandrie/blob/main/.env.example) - 认证、数据库、存储、邮件和 OIDC 的运行时变量
- [GitHub 发布页](https://github.com/Smaug6739/Alexandrie/releases) - 已发布的版本和更新说明
- [Sealos 应用商店](https://sealos.io/products/app-store/alexandrie) - 本模板的一键部署入口

## 实现细节

**架构组件：**

- **前端 Deployment**：`ghcr.io/smaug6739/alexandrie-frontend:v8.14.4` 在 `8200` 端口运行 Nuxt 服务，提供产品首页、注册、登录、控制台、编辑器、设置、CDN 浏览和管理页面，并从 `NUXT_PUBLIC_BASE_URL` 读取公开域名。
- **后端 Deployment**：`ghcr.io/smaug6739/alexandrie-backend:v8.14.4` 在 `8201` 端口运行 Go API，处理认证、文档、节点、权限、标签、上传、备份和数据库迁移，并通过数据库提供方的 Secret 连接 MySQL。
- **MySQL 等待 init 容器**：`mysql:8.0.46-debian` 在后端启动前对数据库提供方 Service 执行 `mysqladmin ping`，最多重试四分钟，避免 MySQL 冷启动期间后端进程崩溃。
- **MySQL 集群**：KubeBlocks `ac-mysql-8.0.30-1` 运行一个 `mysql` 组件，使用 1Gi 的 `openebs-backup` 数据卷，并通过 `<app>-mysql-mysql` Service 暴露 `3306` 端口。连接凭据保存在 `<app>-mysql-conn-credential` Secret 中。
- **数据库初始化 Job**：`mysql:8.0.46-debian` 等待 MySQL 就绪，然后创建使用 `utf8mb4` 和 `utf8mb4_unicode_ci` 的 `alexandrie` 数据库。
- **对象存储桶**：`enable_s3_storage=true` 时，模板创建 `publicRead` 附件桶和 `private` 备份桶。后端通过 `80` 端口访问集群内 S3 端点，浏览器通过公开的 `objectstorageapi` 域名访问附件。
- **前端 Service 与 Ingress**：ClusterIP Service 将 `80` 端口转发到 `8200`；根路径 HTTPS Ingress 发布生成域名，并为图片、脚本和样式设置 30 天缓存。
- **API Service 与 Ingress**：ClusterIP Service 将 `80` 端口转发到 `8201`；`/api` 前缀 Ingress 将 API 请求发送到同一域名下的后端。
- **应用入口**：Sealos 桌面入口打开生成的 Alexandrie 地址。
- **认证模型**：默认启用用户名和密码注册，会话由 `JWT_SECRET` 签名，Cookie 仅作用于当前域名，OIDC 提供商列表初始为空。

**配置：**

- **镜像**：`ghcr.io/smaug6739/alexandrie-frontend:v8.14.4` 和 `ghcr.io/smaug6739/alexandrie-backend:v8.14.4`，`index.yaml` 中同时固定了镜像摘要
- **端口**：前端 `8200`、后端 `8201`、Service `80`、公网 HTTPS Ingress `443`
- **公开地址**：`NUXT_PUBLIC_BASE_URL`、`NUXT_PUBLIC_BASE_API` 和 `FRONTEND_URL` 都使用 `https://<app_host>.<cloud_domain>`；`ALLOW_UNSECURE=false` 强制 HTTPS
- **数据库**：`DATABASE_HOST`、`DATABASE_PORT`、`DATABASE_USER` 和 `DATABASE_PASSWORD` 来自 KubeBlocks 连接 Secret；`DATABASE_NAME=alexandrie`
- **对象存储**：`MINIO_ENDPOINT=object-storage.objectstorage-system.svc.cluster.local:80`、`MINIO_SECURE=false`，公开 CDN 地址来自 `object-storage-key` Secret
- **附件**：Ingress 接受最大 `32m` 的请求体；前端提供 CDN 浏览器和编辑器图片选择器；上传文件通过桶策略获得公开读取权限
- **备份**：私有 `<app>-backups` 桶保存备份归档；提供方拒绝生命周期策略时后端会记录警告，备份文件仍可正常上传
- **管理员**：`admin_accounts` 接受逗号分隔的用户 ID；后端启动时为匹配账号授予管理员角色，并从列表中移除的账号撤销该角色
- **会话**：`JWT_SECRET` 由 64 位随机字符生成；升级时保持该值不变即可继续使用已有会话
- **持久化**：MySQL 使用 1Gi ReadWriteOnce 数据卷保存结构化数据；应用容器无状态，不保存持久文件
- **首次启动**：`wait-for-mysql` init 容器先确认数据库提供方 Service 可以建立连接；后端随后创建缺失的存储桶、执行数据库迁移，并在 `8201` 端口启动，前端独立启动并在后端就绪前持续重试 API 请求
- **健康检查**：前端用 `/` 执行启动和就绪探针，用 TCP 执行存活探针；后端用 TCP 执行启动、就绪和存活探针，启动窗口为 10 分钟
- **运行时安全**：前端 UID/GID `1000`，后端 UID/GID `65532`，丢弃 capabilities，禁用权限提升，不挂载服务账号令牌，并启用 RuntimeDefault seccomp 配置
- **部署输入**：`admin_accounts` 默认为空；`enable_s3_storage` 默认为 `true`，关闭后可运行不带附件和备份的实例

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Alexandrie 前端 | 50m | 500m | 51Mi | 512Mi | 无 |
| Alexandrie 后端 | 50m | 500m | 51Mi | 512Mi | 无 |
| MySQL 等待 init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| MySQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| MySQL 初始化 Job | 50m | 500m | 51Mi | 512Mi | 无 |
| 公开附件桶 | 由 Sealos 管理 | 由 Sealos 管理 | 由 Sealos 管理 | 由 Sealos 管理 | 对象存储 |
| 私有备份桶 | 由 Sealos 管理 | 由 Sealos 管理 | 由 Sealos 管理 | 由 Sealos 管理 | 对象存储 |

最终模板实例中，两个 Deployment 都达到 `1/1 Ready`，重启次数为零；`wait-for-mysql` init 容器在后端进程启动前完成。使用相同镜像和环境配置的功能验证注册了 `sealos-qa`，创建了带 `sealos-qa` 标签的 `Sealos QA Notes` 文档，上传了 320x180 PNG，确认公开附件 URL 返回 `200 image/png`，Markdown 预览成功渲染图片，并在刷新页面后确认文档和标签仍然存在。替换后端 Pod 后，登录会话和文档保持不变。替换后的 Pod 中，后端约占 `5m` CPU 和 `7Mi` 内存，前端约占 `5m` CPU 和 `52Mi` 内存，MySQL 约占 `8m` CPU 和 `238Mi` 内存。

## 为什么在 Sealos 上部署 Alexandrie？

Sealos 将 Alexandrie 前端、后端、MySQL 集群、初始化 Job、对象存储桶、Service、Ingress、TLS 证书、公开域名和应用入口组合为一个可部署应用。工作区提供 Kubernetes 调度、Pod 替换、Canvas 资源卡片、按量计费的 CPU 与内存，以及可跨 Pod 和节点保留的持久化存储。应用商店入口支持一键部署，生成的 HTTPS 地址提供可直接使用的编辑器，无需额外维护反向代理或证书流程。

## 部署指南

1. 打开 [Alexandrie 模板](https://sealos.io/products/app-store/alexandrie)，点击 **Deploy Now**。
2. 保留生成的应用名称和公开域名，或替换为自己的值。模板为每个字段提供了默认值。
3. 保持 `enable_s3_storage` 启用，以使用 Sealos 对象存储保存附件和备份。关闭后运行不包含附件和备份的实例。
4. 首次部署时保持 `admin_accounts` 为空，检查资源配额后提交部署。
5. 等待 MySQL 集群、初始化 Job 和两个 Deployment 就绪。首次部署通常需要 2-3 分钟。
6. 打开生成的 HTTPS 地址，选择 **注册** 创建第一个账号。
7. 登录后创建文档、添加标签，并在编辑器工具栏上传图片，验证存储链路。

### 注册与登录首个账号

公开地址打开 Alexandrie 首页。选择 **注册**，填写用户名、电子邮件、密码和确认密码，然后提交表单。注册完成后 Alexandrie 会跳转到登录页，使用同一组用户名和密码登录。

`CONFIG_DISABLE_SIGNUP=false` 时注册保持开放。分享地址前先创建自己的账号。Alexandrie 没有默认管理员凭据：所有账号都以普通用户身份开始，首个注册账号同样没有特殊权限。

未配置 SMTP 时无法发送密码重置邮件。请妥善保存管理员账号凭据，或在依赖邮件找回前为后端 Deployment 配置 `SMTP_HOST`、`SMTP_MAIL` 和 `SMTP_PASSWORD`。

### 授予管理员权限

Alexandrie 通过 `admin_accounts` 输入授予管理员角色。该值是逗号分隔的 Alexandrie 用户 ID，例如 `784504333285851137,784504333285851138`。

获取用户 ID 的方式：注册并登录后请求公开用户信息：

```bash
curl -s https://<your-host>/api/users/public/<username>
```

响应中的 `id` 字段就是用户 ID。重新部署或更新实例时把该 ID 填入 `admin_accounts`，然后重启后端 Deployment 使新环境变量生效。下一次后端启动会记录 `User <name> has been granted admin role.`，顶部导航随后出现管理图标，点击后进入 `/dashboard/admin`。

从 `admin_accounts` 中移除某个 ID 并重启后端即可撤销管理员角色。该列表在每次启动时替换上一组管理员。

### 使用 Alexandrie

- **控制台**：查看文档和工作区数量，创建新文档，或加入已有工作区。
- **Markdown 编辑器**：使用标题、列表、任务列表、表格、公式、图表、代码块、链接、脚注和图片编写内容；点击 Save 会同时保存标题、描述、标签和正文。
- **CDN 与附件**：在编辑器工具栏打开图片选择器上传文件，搜索已有图片并插入公开 URL；CDN 页面列出已上传文件和预览链接。
- **搜索**：使用侧边栏搜索框或 Command Center 按标题和标签查找文档。
- **工作区与权限**：创建工作区、邀请协作者，并在文档菜单中设置页面级权限。
- **设置**：更新个人资料、外观、编辑器偏好、代码片段、备份选项和安全设置；Backup 页面可下载工作区归档。

### 备份与恢复

Alexandrie 将结构化数据写入 MySQL，将附件写入公开桶。完整备份由 MySQL 逻辑导出、附件桶内容和备份桶内容组成。可在 **设置 → Backup** 下载工作区归档用于文档级恢复，同时保留数据库导出用于账号、权限和会话恢复。

备份时一并保存 `JWT_SECRET`。相同的 Secret 可以保留已签名的会话；恢复后使用不同的 Secret 会使现有会话失效。

## 扩缩容

本模板运行一个前端副本、一个后端副本和一个 MySQL 副本。后端在启动时执行数据库迁移，单写入副本可以保证迁移顺序确定。前端无状态，可以承载更多流量；后端通过共享的 MySQL 和对象存储处理上传与备份。

支持的扩容方式是纵向调整。上传、导入或并发编辑增加时提高后端 CPU 或内存限制；控制台或编辑器流量增加时提高前端限制。结构化内容都保存在 MySQL 中，因此调整后端限制时同步提高 MySQL 限制。

MySQL 数据卷从 1Gi 开始。文档历史、权限或会话数据接近卷容量时提高 PVC 请求，并在变更前确认存储类支持扩容。附件和备份保存在 Sealos 对象存储中，媒体文件增长会消耗对象存储容量，不会占用 MySQL 数据卷。

## 故障排查

### 后端日志停在 “Embedded configuration loaded successfully”

后端在启动 HTTP 服务前会初始化对象存储。内部端点不可达时，启动会停在这条日志。确认 `object-storage.objectstorage-system.svc.cluster.local:80` 能从命名空间内解析并建立 TCP 连接。`MINIO_ENDPOINT` 使用 `80` 端口，`MINIO_SECURE=false`；Sealos 对象存储 Service 不暴露 MinIO 默认的 `9000` 端口。

工作区没有对象存储服务时，将 `enable_s3_storage=false` 后重新部署。实例会在没有附件和备份的情况下启动。

### 部署后前端返回 502 或 503

前端可能先于 MySQL 和后端就绪。检查 MySQL 集群状态、初始化 Job 和后端日志：

```bash
kubectl get cluster,pods,jobs -n <namespace>
kubectl logs deploy/<app>-api -n <namespace>
```

迁移完成后后端会记录 `Starting server on port: 8201`。看到该日志后刷新页面。初始化 Job 失败通常意味着 MySQL 连接 Secret 缺失，或数据库提供方仍在创建实例。

### 缺少管理图标或 `/dashboard/admin`

Alexandrie 只向 `admin_accounts` 中的 ID 授予管理员权限。从 `/api/users/public/<username>` 获取用户 ID，加入该输入并重启后端 Deployment。确认日志出现 `User <name> has been granted admin role.`，然后重新登录以刷新前端角色。

### 上传图片返回 403 或无法显示

确认 `enable_s3_storage=true`、两个存储桶都已创建，并且公开桶策略为 `publicRead`。Sealos 提供方在 S3 API 之外管理桶策略，因此后端可能记录 `Failed to set public bucket policy ... Access Denied`，同时桶仍保持公开可读。在新标签页打开 CDN 页面中的附件 URL，返回 `200 image/png` 说明链路正常。

大文件上传返回 `413` 时检查 Ingress 请求体限制。模板设置 `nginx.ingress.kubernetes.io/proxy-body-size: 32m`；上传更大文件时需要同步提高该值和应用上传限制。

### 重新部署后会话消失

重新部署时重新生成 `JWT_SECRET` 会使已有会话失效。保留原始 Secret，或在替换实例前从运行中的后端 Deployment 复制该值。恢复相同 Secret 后，浏览器中的现有 Cookie 继续有效。

### MySQL Pod 一直 Pending 或 PVC 未绑定

检查存储配额和 `openebs-backup` 存储类：

```bash
kubectl describe pvc -n <namespace> | grep -A5 -i event
kubectl describe cluster <app>-mysql -n <namespace>
```

释放工作区存储或提高配额后重建集群。模板为 MySQL 数据卷请求 1Gi。

### 获取帮助

- [Alexandrie Wiki](https://github.com/Smaug6739/Alexandrie/wiki)
- [Alexandrie GitHub Issues](https://github.com/Smaug6739/Alexandrie/issues)
- [Alexandrie Discussions](https://github.com/Smaug6739/Alexandrie/discussions)

## 许可证

Alexandrie 使用 [MIT 许可证](https://github.com/Smaug6739/Alexandrie/blob/main/LICENSE)。
