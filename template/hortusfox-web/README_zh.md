# 在 Sealos 上部署和托管 HortusFox

HortusFox 是一个自托管的协作式植物管理系统，支持位置、植物、养护任务、笔记、照片、日志、库存、日历和团队聊天。本 Sealos 模板运行 HortusFox 6.4 与 KubeBlocks MySQL 8.0.30，挂载七个持久化数据卷，创建初始管理员账户，并提供公网 HTTPS 地址。

![HortusFox 网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/hortusfox-web/website-screenshot.webp)

## 关于 HortusFox 托管

HortusFox 按位置组织植物，并把每株植物的养护历史、附件、照片、任务和笔记保存在对应植物下。工作区还提供库存、搜索、养护日历、群聊、主题、二维码、活动日志、REST API 和工作区备份。

本模板运行一个 HortusFox StatefulSet 和一个 KubeBlocks MySQL 集群。初始化 Job 创建 `hortusfox` 数据库，应用等待 MySQL 就绪，在首次启动时执行官方数据库迁移和初始数据命令，随后通过 Apache 提供 `80` 端口服务。ClusterIP Service、HTTPS Ingress、TLS 证书和 Sealos App 入口共同发布生成的公网域名。

部署表单提供初始管理员邮箱和密码。六个 ReadWriteOnce 卷分别保存上传图片、附件、日志、备份、主题和迁移文件，MySQL 数据卷保存账户与植物记录。模板已通过首次登录、位置与植物创建、笔记、任务、照片上传、退出后重新登录以及完整 Pod 替换验证。

## 常见使用场景

- **家庭植物收藏**：按房间、阳台、花园和温室记录室内外植物。
- **协作养护**：为家庭成员或小团队提供一个共享工作区，共同处理浇水、施肥、换盆和任务交接。
- **植物日志**：在每株植物旁保存照片、笔记、养护日志、附件、健康观察和购买信息。
- **养护计划**：通过任务系统和日历安排周期养护，并在仪表盘查看逾期工作。
- **私密植物数据**：把植物记录、照片、聊天和备份保存在独立的 Sealos 命名空间中。
- **收藏库存**：把花盆、土壤、工具、肥料等用品与植物养护历史一起管理。

## HortusFox 托管依赖

部署需要一个能够调度约 1.5 CPU、1.5Gi 容器内存上限和 7Gi 持久化存储的 Sealos 工作空间。集群从 `ghcr.io` 拉取应用镜像，并使用 KubeBlocks 提供的 MySQL 镜像。模板创建 StatefulSet、MySQL Cluster、数据库初始化 Job、ConfigMap、Service、HTTPS Ingress、六个应用数据卷、一个 MySQL 数据卷和 Sealos App 入口。

HortusFox 使用 MySQL 兼容数据库和一组本地文件。用户上传的图片与附件保存在应用数据卷，生成的工作区备份保存在备份卷，MySQL 保存关系型工作区数据。完整恢复需要保留全部七个数据卷。

### 部署依赖

- [HortusFox 官网](https://www.hortusfox.com/) - 产品概览、截图、主题和下载入口
- [HortusFox 官方文档](https://www.hortusfox.com/documentation) - 安装、配置、功能、API 和维护指南
- [HortusFox 常见问题](https://www.hortusfox.com/faq) - 常见安装与使用问题
- [HortusFox 支持](https://www.hortusfox.com/support) - 官方支持入口
- [GitHub 仓库](https://github.com/danielbrendel/hortusfox-web) - 源代码、发布版本、问题跟踪和手册
- [Docker Compose 参考](https://github.com/danielbrendel/hortusfox-web/blob/main/docker-compose.yml) - 官方应用、数据库和数据卷布局
- [环境变量参考](https://github.com/danielbrendel/hortusfox-web/blob/main/.env.example) - 数据库、会话、SMTP、日志和应用配置
- [容器镜像](https://github.com/danielbrendel/hortusfox-web/pkgs/container/hortusfox-web) - 官方 `ghcr.io/danielbrendel/hortusfox-web` 镜像
- [Sealos 应用商店](https://sealos.io/products/app-store/hortusfox-web) - 一键部署入口

## 实现细节

**架构组件：**

- **HortusFox StatefulSet**：一个副本运行 `ghcr.io/danielbrendel/hortusfox-web:v6.4`，在容器 `80` 端口提供 Apache、PHP 8.3、应用代码和启动包装脚本。
- **启动包装脚本**：ConfigMap 挂载的 `/etc/hortusfox/startup.sh` 使用 `APP_DEBUG=true` 运行官方入口脚本，完成数据库迁移和首次启动初始化，随后把 `/var/www/html/.env` 写为 `APP_DEBUG=false`，关闭 PHP 错误显示，并 `exec` 启动 `apache2-foreground`。
- **MySQL 客户端配置**：ConfigMap 挂载的 `/etc/mysql/conf.d/99-hortusfox-client.cnf` 设置 `ssl-verify-server-cert=0`，让内置 MySQL 客户端能够连接 KubeBlocks 的自签名 TLS 端点。
- **KubeBlocks MySQL 集群**：使用 `ac-mysql-8.0.30-1`，单副本、1Gi 数据卷、自动生成的连接凭据，以及 KubeBlocks 管理的 Service。
- **数据库初始化 Job**：`mysql:8.0.30` 等待 MySQL 端点就绪，创建字符集为 `utf8mb4`、排序规则为 `utf8mb4_unicode_ci` 的 `hortusfox` 数据库，然后成功退出。
- **应用数据卷**：六个 1Gi ReadWriteOnce 卷分别挂载到 `/var/www/html/public/img`、`/var/www/html/public/attachments`、`/var/www/html/app/logs`、`/var/www/html/public/backup`、`/var/www/html/public/themes` 和 `/var/www/html/app/migrations`。
- **Service**：ClusterIP Service 的 `80` 端口转发到 StatefulSet 名为 `http` 的端口。
- **Ingress**：为生成的域名提供根路径 HTTPS 访问，设置 `32m` 请求体上限、64KiB 请求与代理缓冲区、300 秒代理读写超时和 30 天静态资源缓存。
- **App 入口**：Sealos 桌面链接到生成的 HortusFox 登录页面。
- **账户模型**：当数据库中没有管理员时，部署输入创建第一个管理员。管理员可以在 `/admin` 创建和管理其他用户。

**配置：**

- **镜像**：`ghcr.io/danielbrendel/hortusfox-web:v6.4`，固定到摘要 `sha256:bea58ac1f2884d672277ad2444de372b0a5032ef827bdc51d2b368285dbdb4dd`
- **端口**：容器与 Service `80`，公网 HTTPS Ingress `443`
- **管理员输入**：`APP_ADMIN_EMAIL` 默认 `admin@example.com`；`APP_ADMIN_PASSWORD` 默认生成 16 位随机值。两个字段均为必填，并在首次启动初始化时读取。
- **工作区与语言**：`APP_WORKSPACE=HortusFox`、`APP_LANG=en`、`APP_TIMEZONE=UTC`
- **数据库连接**：主机、端口、用户名和密码来自 `<app>-mysql-conn-credential`；`DB_DATABASE=hortusfox`、`DB_CHARSET=utf8mb4`
- **首次启动**：包装脚本以调试模式调用官方入口脚本，让 Asatru CLI 执行 `migrate:fresh`、创建设置档案、创建首个管理员、写入默认日历类别和植物属性，并生成 AquaShell 配置文件。后续启动通过 MySQL 行检查执行升级，并跳过已有设置和管理员。
- **生产运行**：包装脚本在 Apache 启动前写入 `APP_DEBUG=false` 和 `display_errors=Off`；切换后，PHP CLI 会提示命令行工具仅在调试模式下可用。
- **持久化**：六个 1Gi 应用卷加一个 1Gi MySQL 卷，共 7Gi
- **健康检查**：启动、就绪和存活探针调用命名端口 `http` 上的 `/`；启动窗口允许 600 秒完成数据库就绪和迁移。
- **运行安全**：`fsGroup: 33` 与 `OnRootMismatch`、`RuntimeDefault` seccomp 配置，并禁用服务账号令牌。启动包装脚本以 UID `0` 完成时区配置、文件所有权、ConfigMap 准备和 Apache 启动；Apache 以 `www-data` 提供请求。
- **输入行为**：管理员凭据只在没有管理员账户时使用。部署输入变更后，已有账户保留数据库中的邮箱和密码哈希。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| HortusFox | 50m | 500m | 102Mi | 1024Mi | 六个卷共 6Gi |
| KubeBlocks MySQL | 50m | 500m | 51Mi | 512Mi | 1Gi 数据 |
| MySQL 初始化 Job | 50m | 500m | 12Mi | 128Mi | 无 |

全新实例达到 `1/1 Ready`，容器重启次数为 0，完成数据库迁移、设置档案和首个管理员创建，并正常提供登录页面。测试流程创建了位置、植物、笔记、任务和上传照片，替换 Pod 后全部记录保留，并使用部署凭据重新登录成功。替换后的应用容器实测约 `13m` CPU 和 `60Mi` 内存；MySQL 容器实测约 `10m` CPU 和 `163Mi` 内存。

## 为什么在 Sealos 上部署 HortusFox？

Sealos 把 HortusFox 应用、MySQL 数据库、初始化 Job、持久化数据卷、Service、HTTPS Ingress、TLS 证书和 App 入口组合成一个可直接部署的模板。工作空间提供 Kubernetes 调度、Pod 替换、Canvas 资源卡片、按量计费的 CPU 和内存，以及跨 Pod 保留的持久化存储。应用商店入口实现一键部署，生成的 HTTPS 域名可直接用于浏览器、手机、二维码扫描和集成。

## 部署指南

1. 打开 [HortusFox 应用模板](https://sealos.io/products/app-store/hortusfox-web)，点击 **Deploy Now**。
2. 设置管理员邮箱和密码，并在提交部署前记录两个值。
3. 保留生成的应用名称和公网域名，确认资源配额并提交部署。首次启动通常需要 2-3 分钟，用于 MySQL 启动、数据库创建和迁移执行。
4. 打开生成的 HTTPS 地址。登录页面位于 `/auth`。
5. 使用 `APP_ADMIN_EMAIL` 和 `APP_ADMIN_PASSWORD` 登录。
6. 打开 **Admin area → Locations**，创建至少一个启用的位置，并填写 `Living room`、`Garden` 或 `Greenhouse` 等易识别名称。
7. 使用 **Add Plant** 创建第一株植物，选择所属位置，并打开植物详情页。
8. 在植物详情页添加笔记、任务、照片、附件、日志和养护日期。返回仪表盘查看即将到期的任务和工作区动态。

### 登录与用户管理

公网域名打开 HortusFox，并跳转到 `/auth`。首次登录使用部署表单中的管理员邮箱和密码。管理后台位于 `/admin`，包含环境、媒体、用户、位置、认证、属性、日历、邮件、主题、备份、天气、API 和系统信息等页签。

打开 **Admin area → Users**，为家庭成员或协作者创建账户。每个用户都可以在个人资料页面更新资料和密码。需要使用邮件重置密码或接收任务通知时，先在 **Admin area → Mail** 配置 SMTP，然后使用 `/auth` 页面上的 **Restore password** 入口。

部署输入在工作区没有管理员时创建初始管理员。提交部署前请记录生成的密码；后续修改 `APP_ADMIN_PASSWORD` 会保留数据库中的现有密码哈希。最后一名管理员无法登录时，命名空间运维人员可以通过更新 `UserModel` 表中对应的密码哈希恢复访问。

### 使用 HortusFox

- **Locations**：创建房间、花园、温室和其他植物摆放位置。每株植物属于一个位置。
- **Plants**：添加名称、学名、养护属性、照片、标签、笔记、附件和二维码。
- **Tasks**：安排一次性或周期养护，设置截止日期，并在植物页面或任务视图标记完成。
- **Calendar**：在工作区日历中记录养护事件和提醒。
- **Inventory**：记录花盆、土壤、工具、肥料等用品及其数量与说明。
- **Search and history**：跨工作区查找植物，并按植物、位置或时间查看活动。
- **Chat**：使用工作区共享聊天进行养护协作和快速记录。
- **Themes and media**：通过主题调整工作区外观，并在管理区管理 Logo、横幅、背景和通知声音。
- **API**：在 **Admin area → API** 创建工作区 API Key，用于自定义集成。

### 数据、备份与恢复

MySQL 数据卷保存应用数据库，包括用户、位置、植物、任务、笔记、设置、聊天和日志。六个应用数据卷保存数据库之外的文件：

- `/var/www/html/public/img` 保存上传图片，包括植物照片。
- `/var/www/html/public/attachments` 保存上传的植物附件。
- `/var/www/html/app/logs` 保存应用日志。
- `/var/www/html/public/backup` 保存管理区生成的工作区备份。
- `/var/www/html/public/themes` 保存内置主题和导入主题。
- `/var/www/html/app/migrations` 保存从镜像复制出的迁移文件。

使用卷快照或逻辑导出创建 MySQL 备份，并把六个应用数据卷作为一个整体备份。完整恢复时，把 MySQL 和六个数据卷恢复到同一个应用名称，让 StatefulSet 重新连接原有路径。管理区的 **Backup** 页签可以导出工作区数据，并配置自动备份；灾难恢复还需要外部 MySQL 和卷备份。

## 扩缩容

本模板按单个 HortusFox 副本运行。应用把文件保存在 ReadWriteOnce 数据卷上，并使用 MySQL 作为单写入者，多个应用副本会共享 Web 会话并在各自本地文件上运行。本模板支持的扩展路径是纵向调整：照片处理、用户数量或流量增加时，在实例资源视图中提高应用 CPU 或内存限制；数据库查询和并发会话增加时，提高 MySQL 资源。

默认分配提供 7Gi 持久化存储。图片、附件或备份增长时扩展六个应用数据卷；数据库及二进制日志需要更多空间时扩展 MySQL 数据卷。存储扩容或实例迁移前先完成备份，并在使用本地数据卷期间保持一个活动应用副本。

## 故障排查

### Pod 日志反复出现 `Waiting for database to be available`

检查 KubeBlocks MySQL Cluster、Pod、Service 和持久化数据卷声明，然后检查应用使用的连接 Secret。应用在迁移前会等待 MySQL 端点。保留挂载的 `/etc/mysql/conf.d/99-hortusfox-client.cnf`，因为 KubeBlocks 提供自签名服务器证书，MySQL 客户端需要接受该证书。

### 数据库初始化 Job 失败

检查 Job 日志，确认 MySQL 端点已经就绪，并确认生成的连接 Secret 包含 `host`、`port`、`username` 和 `password`。该 Job 最多重试六次，等待 MySQL 的时间为 180 秒。数据库存在后，已完成的 Job 可能在五分钟后过期并从默认资源列表消失。

### 登录页拒绝部署凭据

使用最初的 `APP_ADMIN_EMAIL` 和 `APP_ADMIN_PASSWORD`。模板只在 `UserModel` 中没有管理员账户时创建管理员，后续输入修改会保留已有密码哈希。已有管理员能够登录时，在 **Admin area → Users** 创建替代账户。最后一名管理员无法登录时，从具备 MySQL 访问权限的命名空间终端更新 `UserModel` 表中对应的密码哈希。

### 密码重置邮件未送达

使用 **Restore password** 前，先在 **Admin area → Mail** 配置 SMTP 主机、端口、发件人、用户名、密码和加密方式。模板以占位 SMTP 值启动，管理区的邮件测试按钮可以最快验证连接。

### 照片或附件上传返回 413

Ingress 接受最大 `32m` 的请求体。更大的文件需要在实例网络配置中提高 `nginx.ingress.kubernetes.io/proxy-body-size`，并确认应用容器可以写入 `/var/www/html/public/img` 和 `/var/www/html/public/attachments`。

### 升级后应用返回错误页面

查看 `/var/www/html/app/logs` 中的应用日志和 Pod 日志。启动包装脚本会在每次重启时执行官方迁移与升级流程，然后恢复生产错误显示配置。重试 Pod 前，请确认 MySQL Cluster、PVC 绑定和当前镜像摘要。

### 获取帮助

- [HortusFox 官方文档](https://www.hortusfox.com/documentation)
- [HortusFox 常见问题](https://www.hortusfox.com/faq)
- [HortusFox 支持](https://www.hortusfox.com/support)
- [HortusFox GitHub Issues](https://github.com/danielbrendel/hortusfox-web/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

HortusFox 使用 [MIT 许可证](https://github.com/danielbrendel/hortusfox-web/blob/main/LICENSE)。本 Sealos 模板遵循 templates 仓库的许可证。
