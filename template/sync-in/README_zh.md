# 在 Sealos 上部署和托管 Sync-in

Sync-in 是面向团队的自托管文件存储、同步、分享与协作平台，适合希望直接掌控数据的组织。本 Sealos 模板运行官方 Sync-in 2.7.0 服务、MariaDB 11.4.7、文件和数据库持久化存储、公网 HTTPS 入口、预置管理员账户，并提供经过实测的资源规格。

![Sync-in 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/sync-in/website-screenshot.webp)

## 关于 Sync-in 托管

Sync-in 集成了现代网页文件管理器、个人与共享空间、基于角色的权限、公开链接、评论、活动记录、WebDAV、桌面客户端、文件锁定和文件内容全文搜索。用户可以从桌面或移动浏览器完成拖放上传、预览、图库浏览、排序、筛选、文档创建和多语言访问。

本模板创建两个 StatefulSet、两个 ClusterIP Service、两个 1Gi ReadWriteOnce 卷、一个由 ConfigMap 承载的应用配置、一个根路径 HTTPS Ingress 和一个 Sealos App 入口。Sync-in 工作负载把文件存储在 `/app/data`；MariaDB 工作负载把账户、空间、权限、文件元数据、分享、评论、搜索索引和应用状态存储在 `/var/lib/mysql`。

应用使用一个 Node.js Worker、MySQL 缓存和集群 WebSocket 适配器。模板在首次启动时使用必填的 `admin_login` 与 `admin_password` 创建初始管理员，后续 Pod 替换会复用持久化账户和文件数据。内置文本与 Markdown 文档选项保持可用；外部办公套件、draw.io、OCR、邮件发送和桌面发布包托管可在需要时单独配置。

## 常见使用场景

- **私有团队存储**：为文件、文档、照片和项目资料提供个人空间与共享空间。
- **受控外部分享**：发布带有效期和密码的链接，同时保护完整工作区。
- **文件同步**：让 Sync-in 桌面客户端或支持 WebDAV 的工具连接自托管入口。
- **部门协作**：通过空间、用户组、访客、管理员、嵌套分享、评论和文件锁定隔离团队。
- **文档检索**：为常见的办公文档和文本格式建立全文索引，并在授权范围内搜索。
- **数据主权托管**：在可读的持久化卷中保存文件，同时把账户和权限数据留在命名空间内。

## Sync-in 托管依赖

模板提供 Sync-in 服务、MariaDB 11.4.7、应用配置、管理员初始化、文件卷与数据库卷、Service、HTTPS Ingress、App 入口、健康探针，以及实测的 CPU 和内存规格。你需要在 Sealos 中准备一个命名空间，可容纳两个 Pod、最多 `2.5` CPU、约 `1Gi` 资源上限内存和 `2Gi` 持久化存储。

核心文件管理、认证、分享、WebDAV、桌面同步和全文索引都在模板内运行。可选的办公文档编辑器需要额外的 Collabora Online、OnlyOffice、Euro-Office 或 draw.io 服务；本模板保持这些编辑器适配器关闭。OCR 保持关闭，让部署更精简。SMTP 在运维人员配置邮件服务器之前保持未设置状态。桌面端和 CLI 客户端可以通过公网地址连接，桌面发布包由上游项目分发。

### 部署依赖

- [Sync-in 官方网站](https://sync-in.com/) - 产品介绍、托管选项、在线演示和企业信息
- [Sync-in 官方文档](https://sync-in.com/docs) - 安装、管理、权限、编辑器、WebDAV、客户端和运维指南
- [官方 Docker 安装指南](https://sync-in.com/docs/setup-guide/docker) - 环境文件、管理员初始化、卷和 Docker Compose 参考
- [官方 NPM 安装指南](https://sync-in.com/docs/setup-guide/npm) - Node.js 安装路径和运行前置条件
- [Sync-in 服务端仓库](https://github.com/Sync-in/server) - 源代码、版本、问题、讨论和贡献文档
- [Sync-in 2.7.0 版本](https://github.com/Sync-in/server/releases/tag/v2.7.0) - 本模板采用的上游版本
- [官方 Docker Compose 拓扑](https://github.com/Sync-in/server/blob/v2.7.0/docker/docker-compose.yaml) - Sync-in、MariaDB、端口、环境变量、健康依赖和命名卷
- [官方环境参考](https://github.com/Sync-in/server/blob/v2.7.0/docker/environment.yaml) - 服务、数据库、认证、公网地址、编辑器和文件设置
- [官方 Sync-in 容器](https://hub.docker.com/r/syncin/server) - 官方服务镜像标签与镜像说明
- [Sync-in 桌面端与 CLI 仓库](https://github.com/Sync-in/desktop) - Windows、macOS、Linux 和命令行客户端源码
- [Sync-in GitHub Issues](https://github.com/Sync-in/server/issues) - 上游缺陷与支持入口
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **Sync-in StatefulSet**：一个应用副本，挂载一个 ReadWriteOnce 卷到 `/app/data`。
- **Sync-in 服务容器**：运行官方 `syncin/server:2.7.0` 镜像，监听 `8080` 端口，提供 Angular 网页界面与 API、处理 WebSocket 流量，并把文件写入 `/app/data`。
- **应用 ConfigMap**：保存挂载到 `/app/environment/environment.yaml` 的配置文件，包含公网地址、MariaDB 连接、缓存、WebSocket、认证、传输、索引和回收站设置。
- **MariaDB StatefulSet**：一个 MariaDB 11.4.7 容器，挂载一个 ReadWriteOnce 卷到 `/var/lib/mysql`。
- **MariaDB 配置**：启用事件调度器和 InnoDB 全文缓存，把数据包上限提升到 `1G`，使用 `utf8mb4` 与 `utf8mb4_uca1400_ai_ci`，并忽略存储根目录中的 `lost+found`。
- **数据库凭据 ConfigMap**：向 MariaDB 容器提供生成的 `MARIADB_ROOT_PASSWORD`，避免把密码直接写入 StatefulSet 清单。
- **Sync-in Service**：ClusterIP Service 把 `80` 端口映射到名为 `http` 的容器端口 `8080`。
- **MariaDB Service**：ClusterIP Service 通过内部 DNS 名称 `<app-name>-mariadb` 向 Sync-in Pod 暴露 `3306` 端口。
- **两个持久化卷**：一个 1Gi 卷保存文件，一个 1Gi 卷保存 MariaDB 数据。
- **根路径 Ingress**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，请求体上限 `32m`，缓冲区 64k，读写超时 300 秒，静态资源缓存 30 天。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源可从 Sealos Desktop 和 Launchpad 打开公网地址。
- **运行安全**：两个 Pod 都关闭 ServiceAccount Token 自动挂载；Sync-in Pod 使用 `fsGroup: 8888` 和 `fsGroupChangePolicy: OnRootMismatch`，入口脚本使用 `PUID=8888` 与 `PGID=8888`。

**配置：**

- **Sync-in 镜像**：`syncin/server:2.7.0@sha256:54135938375d302ca4edfd6e31aec5f30192357c7912835b73853b9b9adbc565`
- **MariaDB 镜像**：`mariadb:11.4.7@sha256:39596f079862334be04f4231664862e55d4febe54309cc62f750f2297de85b06`
- **数据库拓扑**：原生 MariaDB 11 StatefulSet 提供 Sync-in 2.7.0 所需的排序规则和存储程序能力。本 Sealos 版本可用的 KubeBlocks 定义提供 MySQL 8 和 MariaDB 10.6，因此模板沿用现有 `erpnext` 模式，直接打包 MariaDB 11。
- **数据库设置**：数据库名为 `sync_in`，应用通过命名空间内部 MariaDB Service 使用 `root` 用户，排序规则为 `utf8mb4_uca1400_ai_ci`，并启用 `--event-scheduler=ON`、`--innodb_ft_cache_size=16000000` 和 `--max-allowed-packet=1G`。
- **生成密钥**：`mariadb_root_password`、`auth_encryption_key`、`access_token_secret` 和 `refresh_token_secret` 默认都是 64 位小写十六进制随机值。
- **管理员输入**：`admin_login` 与 `admin_password` 为必填项。密码至少四个字符，建议使用更长且唯一的值。
- **首启管理员**：`INIT_ADMIN=true` 在登录名和邮箱都不存在时创建初始管理员。自动生成的邮箱为 `<admin_login>@sync-in.com`；实测登录名 `admin` 对应 `admin@sync-in.com`。
- **公网地址**：`SYNCIN_SERVER_PUBLICURL`、挂载环境文件、Ingress 和 App 入口统一使用 `https://<app_host>.<Sealos 域名>`。
- **运行模式**：一个 Node.js Worker，启用 `trustProxy: true` 和 `restartOnFailure: true`，缓存适配器为 MySQL、TTL 为 60 秒，WebSocket 适配器为 cluster。
- **认证设置**：启用本地 MySQL 账户，启用发证方为 `Sync-in` 的 TOTP，Cookie 使用 `SameSite=Strict`，访问令牌默认 15 分钟，刷新令牌默认 4 小时。
- **加密密钥行为**：用户启用 TOTP 后应保持 `auth_encryption_key` 不变；更换该值会使已加密的 MFA 密钥无法读取。
- **文件存储**：托管文件使用 `/app/data`，由 `vn-appvn-data` 持久化卷保存。
- **传输限制**：应用接受最大 `5GB` 的逻辑文件，默认客户端分片阈值为 `30MB`。Ingress 单请求上限为 `32m`，浏览器和配套客户端通过低于边缘上限的可恢复分片完成传输。
- **全文搜索**：启用文件内容索引；OCR 关闭，办公文档内容提取使用应用支持的内置格式。
- **回收站保留**：用户空间和共享空间的自动清理关闭，由运维人员决定清空时间并关注卷增长。
- **示例文档**：新建文档对话框提供 OpenDocument、Microsoft、draw.io、文本和 Markdown 选项。
- **文档编辑器**：Collabora Online、OnlyOffice、Euro-Office 和 draw.io 适配器在模板中关闭，因为它们的伴随服务不在本次打包拓扑内。
- **邮件**：SMTP 未配置。依赖邮件通知或邮件找回之前，需要补充上游的 `mail.host`、端口、发件人和认证设置。
- **桌面发布包**：模板没有挂载 `/app/static/releases`；请从上游项目安装桌面端和 CLI，再把客户端指向公网地址。
- **端口**：Sync-in 容器 `8080/tcp`，MariaDB 容器 `3306/tcp`；只有 Sync-in 通过 Ingress 和 App 入口公开。
- **持久化**：两个 1Gi ReadWriteOnce 卷，分别对应 `/app/data` 和 `/var/lib/mysql`。
- **健康检查**：Sync-in 启动、就绪和存活探针请求 `http` 端口的 `GET /healthz/ready`。MariaDB 探针使用配置的 root 密码执行 `mariadb-admin ping`。
- **时区**：模板没有设置自定义 `TZ`，两个容器都使用镜像默认值。
- **Ingress 行为**：请求体上限 `32m`；边缘使用 64k 客户端、Header 和代理缓冲区，以及 300 秒上游超时。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sync-in 应用容器 | 200m | 2 | 51Mi | 512Mi | 1Gi，挂载到 `/app/data` |
| MariaDB 11.4.7 容器 | 50m | 500m | 51Mi | 512Mi | 1Gi，挂载到 `/var/lib/mysql` |
| `vn-appvn-data` PVC | - | - | - | - | 1Gi |
| `vn-varvn-libvn-mysql` PVC | - | - | - | - | 1Gi |

Sealos 线上实测完成了管理员登录、个人空间打开、`Sealos QA` 文件夹创建、38 字节文本文件和 20MiB 二进制文件上传、下载校验、公开分享和无登录匿名下载。两个下载文件的 SHA-256 都与原文件一致。删除应用 Pod 后，账号、文件夹、文件和分享链接全部保留。最终 60 秒窗口内，Sync-in 使用约 `0.019` CPU 核和 `189Mi` 内存，没有 OOM 事件或 CFS 节流；MariaDB 使用约 `129Mi`，没有 OOM 事件。两个容器始终保持 Ready，重启次数为零。

## 为什么在 Sealos 上部署 Sync-in？

- **一键文件平台**：通过一个模板创建 Sync-in 服务、数据库、管理员、持久化存储、HTTPS 路由和 App 入口。
- **持久化用户数据**：在 Pod 替换后继续保留文件和数据库状态。
- **实测资源**：采用经过登录、上传、下载、分享和重启验证的资源规格。
- **公网 HTTPS 访问**：使用 Sealos 自动生成的证书和域名，从桌面或移动浏览器访问。
- **安全命名空间网络**：MariaDB 通过 ClusterIP Service 和内部 DNS 通信，数据库端口保持私有。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话查看 StatefulSet、Pod、日志、事件、Service、Ingress 和 PVC。
- **按需扩容**：从工作负载资源卡调整 CPU 与内存，并独立扩展两个卷。
- **数据控制**：文件树和数据库留在命名空间内，同时为用户提供熟悉的协作界面。

## 部署指南

1. 打开 [Sync-in 模板](https://sealos.io/products/app-store/sync-in)，点击 **Deploy Now（立即部署）**。
2. 保留自动生成的应用名称和公网域名。
3. 输入初始管理员登录名和至少四个字符的强密码。
4. 提交部署。典型部署耗时为 2-3 分钟；在 Canvas 中观察两个 StatefulSet、两个 PVC、Service、Ingress 和 App 入口。
5. 等待 Sync-in Pod 和 MariaDB Pod 都显示 `1/1 Running`，两个 PVC 都显示 `Bound`。
6. 打开 `https://<app-host>`，确认显示 Sync-in 登录页。
7. 使用 `admin_login` 和 `admin_password` 登录，确认浏览器进入 `/#/spaces/files/personal`。
8. 确认 `https://<app-host>/healthz/ready` 返回就绪状态。

## 访问与首次登录

访问入口为 `https://<app-host>`，浏览器登录表单提交到 `/api/auth/login`。初始账户的登录名来自 `admin_login`，密码来自 `admin_password`，邮箱自动生成规则为 `<admin_login>@sync-in.com`；实测 `admin` 账户对应 `admin@sync-in.com`。首次启动会创建账户、赋予管理员角色、用登录名生成名字，并把姓氏设置为 `Administrator`。

首次登录步骤：

1. 打开 `https://<app-host>`。
2. 在 **Login** 中输入准确的 `admin_login`。
3. 输入准确的 `admin_password` 并提交。
4. 确认工作区进入 `/#/spaces/files/personal`。
5. 新建文件夹，上传一个小文件并下载，确认文件路径和卷权限。
6. 打开用户菜单，需要第二认证因素时启用 TOTP。
7. 进入管理区域，按组织模型创建用户、用户组或空间。

TOTP 注册在登录后可选启用。模板把 MFA 加密材料保存在 `auth_encryption_key`，请把它与数据库一起备份，并在启用后保持不变。SMTP 尚未配置，邮件通知和邮件找回需要先接入邮件服务器；在此之前，管理员可以通过管理界面维护账户状态。

## 使用 Sync-in

- **个人文件**：在个人空间中上传、下载、重命名、移动、复制、删除、恢复、预览和整理文件。
- **空间**：创建共享工作区、嵌套文件夹、用户组、访客、管理者和细粒度权限。
- **公开链接**：为文件或文件夹设置密码、有效期、下载控制和访问限制。
- **WebDAV**：从兼容的文件管理器或移动应用挂载 Sync-in 工作区。
- **桌面端与 CLI**：让上游客户端连接公网地址，在多个操作系统之间同步文件。
- **搜索**：在账户可访问范围内搜索已索引的文件名和文档内容。
- **文档创建**：从网页界面新建文本、Markdown、OpenDocument、Microsoft 格式和 draw.io 示例文件。
- **协作控制**：围绕共享工作使用评论、活动记录、通知、最近更新和文件锁定。
- **图库与预览**：在浏览器中浏览图片并预览支持的文档。
- **管理功能**：从管理员页面管理用户、用户组、空间、权限、配额和应用设置。

线上验证把文件保存在 `/app/data/users/<login>/files/`，Pod 替换后仍可访问。测试公开链接在无 Sync-in 会话的浏览器中打开，匿名下载的 38 字节文件 SHA-256 与原文件一致。公开分享请使用内置的分享控制；敏感文件应留在成员受限的空间中。

### 存储与传输行为

应用接受最大 `5GB` 的逻辑文件，并使用 `30MB` 客户端分片阈值的可恢复分段上传。Ingress 允许单请求最大 `32m`，为单个分片和请求开销预留空间。浏览器上传、配套客户端和实测 20MiB 二进制文件都通过该路径完成。大型 WebDAV 直接 `PUT` 需要提高 `nginx.ingress.kubernetes.io/proxy-body-size`，或改用支持分片传输的客户端。

托管文件保存在 `/app/data`，元数据、分享、评论、权限和搜索状态保存在 MariaDB。备份时应同时备份应用卷和 MariaDB 数据卷，让恢复后的元数据与文件保持一致。

### 可选集成

- **办公文档编辑器**：部署兼容的 Collabora Online、OnlyOffice 或 Euro-Office 服务，再在挂载环境文件中启用对应适配器和服务地址。
- **Draw.io**：部署 draw.io 服务，在需要托管图表编辑时启用适配器。
- **SMTP**：在启用通知或邮件找回前，补充邮件服务器、端口、发件人和凭据。
- **OCR**：需要索引扫描版 PDF 时，启用上游 OCR 配置并提供所需的 Tesseract 语言数据。
- **桌面发布包托管**：需要由服务端分发桌面安装包时，添加发布资源卷并挂载到 `/app/static/releases`。

修改挂载的 `environment.yaml` 后，需要重启 Sync-in StatefulSet，让服务重新加载配置。

## 扩缩容

模板运行一个 Sync-in 副本和一个 MariaDB 副本。应用使用一个 ReadWriteOnce `/app/data` 卷和一个 Node.js Worker，MariaDB 使用独立的 ReadWriteOnce 数据卷。该布局提供经过验证的单写入部署，备份与恢复路径清晰。

Sync-in 横向扩容需要共享文件存储、共享缓存、协调的 WebSocket 会话和外部数据库路径。当前模板保持一个应用写入副本和一个数据库主节点。扩展到多个应用副本需要明确调整拓扑，例如使用 ReadWriteMany 或对象存储作为主存储、使用 Redis 承载缓存与 WebSocket 状态，并把数据库作为独立服务管理。

纵向扩容可以从各 StatefulSet 的资源卡完成。已验证规格为 Sync-in `200m` CPU 请求、`51Mi` 内存请求、`2` CPU 上限和 `512Mi` 内存上限。大量并发预览或大型办公文档内容索引之前，应优先提高内存；大量并发传输或浏览器会话之前，应提高 CPU。MariaDB 规格为 `50m` CPU 请求、`51Mi` 内存请求、`500m` CPU 上限和 `512Mi` 内存上限；数据库规模、搜索索引或并发增长后，应同步提高这些上限。

两个卷都从 1Gi 起步。文件、版本、预览和回收站增长时扩展 `/app/data`，账户、元数据、评论和全文索引增长时扩展 `/var/lib/mysql`。升级大版本或迁移命名空间之前，应同时为应用卷和数据库卷创建快照。

## 故障排查

### 启动期间页面返回 HTTP 502

Sync-in 入口脚本会等待 MariaDB、执行迁移、创建初始管理员、设置数据权限并启动服务。请检查两个工作负载和应用日志：

```bash
kubectl get pod,statefulset,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 --tail=200
kubectl logs -n <namespace> <app-name>-mariadb-0 --tail=200
```

等待两个 Pod 和 PVC 就绪。启动探针为首次数据库迁移和镜像提取预留五分钟。

### MariaDB 因存储根目录报错退出

Sync-in 需要 MariaDB 11 的排序规则和存储程序能力。原生 MariaDB 配置包含 `--ignore_db_dirs=lost+found`，避免新格式化卷根目录中的 `lost+found` 导致服务拒绝数据目录。自定义 MariaDB StatefulSet 时应保留该参数。

确认数据库 Pod、Service 和数据卷状态：

```bash
kubectl describe pod -n <namespace> <app-name>-mariadb-0
kubectl get service -n <namespace> <app-name>-mariadb
```

### 管理员无法登录

使用部署时提交的准确 `admin_login` 和 `admin_password`。初始化操作只在登录名和派生邮箱都不存在时创建账户。首次启动后修改模板输入不会改变已持久化的管理员。

检查 Pod 环境变量和初始化日志：

```bash
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A2 INIT_ADMIN
kubectl logs -n <namespace> <app-name>-0 | grep -E 'INIT_ADMIN|Administrator|already exists'
```

需要从数据库侧恢复时，先阅读 Sync-in 账户与权限文档并备份数据库，再通过上游 `create-user` 命令创建或更新管理员。

### 上传返回 HTTP 413

Sealos Ingress 把单个请求限制为 `32m`。客户端把文件拆成低于边缘上限的分片后，最大 `5GB` 的逻辑文件可以正常上传。更大的直接请求需要提高 `nginx.ingress.kubernetes.io/proxy-body-size`，并让应用 `maxUploadSize` 不低于边缘上限。

```bash
kubectl get ingress -n <namespace> <app-name> -o yaml | grep proxy-body-size
```

### 重启后文件无法写入

Sync-in Pod 依赖 `fsGroup: 8888` 以及 `PUID`/`PGID` 值 `8888`。检查挂载所有权和卷状态：

```bash
kubectl exec -n <namespace> <app-name>-0 -- sh -c 'id; ls -ld /app/data; ls -lah /app/data | head'
kubectl get pvc -n <namespace> | grep <app-name>
```

保留 `fsGroupChangePolicy: OnRootMismatch`，让 Kubernetes 在卷根所有权变化时修复权限，并在普通 Pod 启动时跳过完整的递归扫描。

### 搜索不到扫描版 PDF 内容

本模板启用文件内容索引，关闭 OCR。文本型 PDF 和受支持的办公格式可以生成索引内容。需要搜索 PDF 内嵌扫描图像时，请启用上游 OCR 配置并提供 Tesseract 语言数据，然后重启 StatefulSet 并等待索引器重新处理相关文件。

### 通知或密码邮件未送达

SMTP 尚未配置。请在挂载环境文件中补充上游的邮件主机、端口、发件人、TLS 和认证设置，重启 Sync-in，并在服务日志中检查 Nodemailer 连接错误。生产环境适配模板时，应把邮件凭据放入 Kubernetes Secret。

### 公网分享打开错误主机或更换域名后失效

规范公网地址由 `SYNCIN_SERVER_PUBLICURL` 和挂载配置中的 `server.publicUrl` 共同控制。Ingress 主机变化后，需要同步更新两处并重启 Sync-in。使用旧主机名生成的链接会继续引用旧地址，直到重新生成分享。

### 获取帮助

- [Sync-in Docker 安装指南](https://sync-in.com/docs/setup-guide/docker)
- [Sync-in 官方文档](https://sync-in.com/docs)
- [Sync-in GitHub Issues](https://github.com/Sync-in/server/issues)
- [Sync-in GitHub Discussions](https://github.com/Sync-in/server/discussions)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Sync-in 服务端采用 [GNU Affero General Public License v3.0 or later](https://github.com/Sync-in/server/blob/v2.7.0/LICENSE)。Sync-in 是注册商标；修改、分发或运营公共服务之前，请阅读上游 [商标政策](https://sync-in.com/trademark)。
