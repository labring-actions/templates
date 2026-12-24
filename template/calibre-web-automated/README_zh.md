# 在 Sealos 上部署和托管 Calibre-Web Automated

Calibre-Web Automated 是自托管的电子书库管理工具，在 Calibre-Web 界面之上提供自动导入、格式转换、元数据同步、重复检测、阅读统计、OPDS 以及 Kobo 和 KOReader 同步能力。本 Sealos 模板以单个 StatefulSet 运行 `v4.0.8` 版本，并使用三个 1Gi ReadWriteOnce 数据卷分别保存配置、Calibre 书库和自动导入队列。

![Calibre-Web Automated 深色书库与已导入测试书籍](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/calibre-web-automated/website-screenshot.webp)

## 托管 Calibre-Web Automated 简介

Calibre-Web Automated 以熟悉的 Calibre-Web 书籍网格为入口，并在后台增加围绕 Calibre 工具链的自动化服务。放入导入目录的新文件会经过检查、修复、按配置转换和书库导入，随后可用于浏览、下载、搜索、OPDS 客户端和兼容电子书阅读器。

官方 `crocodilestick/calibre-web-automated:v4.0.8` 镜像在容器端口 `8083` 提供 Web 界面，并在容器启动时安装 Calibre `9.1.0`。镜像提供 Linux `amd64` 和 `arm64` 版本。首次部署需要数分钟，因为压缩镜像约 600MB，启动过程还会准备 Calibre 二进制、数据库和后台监听服务。

本模板将 `/config`、`/calibre-library` 和 `/cwa-book-ingest` 放在三个独立持久卷中。Web 应用、导入监听、元数据检测、转换任务和自动压缩服务共享一个 Pod。Sealos 提供 ClusterIP Service、托管 HTTPS Ingress 和指向公网地址的 App 卡片。

## 常见使用场景

- **个人电子书库**：通过桌面或移动浏览器浏览、搜索、下载和阅读私有藏书。
- **自动书库导入**：将完成的下载文件放入 `/cwa-book-ingest`，由 CWA 修复、转换并导入。
- **格式统一**：将支持的源文件转换为 EPUB、MOBI、AZW3、KEPUB 或 PDF，默认目标为 EPUB。
- **电子书阅读器访问**：发布 OPDS 目录、使用 Kobo 同步，或安装内置 KOReader 进度同步插件。
- **元数据维护**：在 Web 界面编辑封面和书籍信息，并将变更同步到实际电子书文件。
- **家庭或小团队共享**：在单个托管部署中创建多个用户并配置权限。

## 托管 Calibre-Web Automated 的依赖

- 具备至少 3Gi 持久化存储的 Sealos 工作区，用于三个应用数据卷。
- 用于访问书库、管理员设置和首次修改密码的浏览器。
- 从 Docker Hub 拉取约 600MB 多架构镜像的网络连接。
- CWA 检查 GitHub 版本或获取可选元数据时所需的出网 HTTPS 连接。
- 启用 Send-to-eReader 或账号邮件流程时所需的 SMTP 设置。
- 在转移到 `/cwa-book-ingest` 之前已经完整下载的电子书文件；未完成文件可能产生重复导入或损坏的导入结果。

### 部署相关链接

- [Calibre-Web Automated 代码仓库](https://github.com/crocodilestick/Calibre-Web-Automated)：源码、问题跟踪、发布和功能文档
- [Calibre-Web Automated Wiki](https://github.com/crocodilestick/Calibre-Web-Automated/wiki)：安装、设置和运维指南
- [Calibre-Web Automated v4.0.8 发布](https://github.com/crocodilestick/Calibre-Web-Automated/releases/tag/v4.0.8)：当前部署版本的发布说明
- [Docker Compose 参考](https://github.com/crocodilestick/Calibre-Web-Automated/blob/v4.0.8/docker-compose.yml)：端口、卷和环境变量
- [Docker Hub 镜像](https://hub.docker.com/r/crocodilestick/calibre-web-automated)：发布标签和支持架构
- [Calibre-Web 上游仓库](https://github.com/janeczku/calibre-web)：CWA 使用的 Web 界面和书库基础
- [Sealos 文档](https://sealos.io/docs)：平台概念、存储、网络和运维

## 实现细节

**架构组件：**

- **Calibre-Web Automated StatefulSet**：单副本运行 `crocodilestick/calibre-web-automated:v4.0.8`，容器端口 `8083`，在同一个 Pod 中运行 Web 应用、导入监听、元数据检测、转换工具、进程恢复和计划维护。
- **配置卷**：名为 `vn-config` 的 1Gi ReadWriteOnce 卷，挂载到 `/config`，保存 Calibre-Web 设置、用户、日志、备份、处理前文件备份和 CWA 数据库。
- **书库卷**：名为 `vn-calibrevn-library` 的 1Gi ReadWriteOnce 卷，挂载到 `/calibre-library`，保存 Calibre `metadata.db`、书籍目录、封面和格式文件。
- **导入卷**：名为 `vn-cwavn-bookvn-ingest` 的 1Gi ReadWriteOnce 卷，挂载到 `/cwa-book-ingest`，监听完整文件并在处理完成后移除。
- **Service**：ClusterIP 端口 `80` 转发到名为 `http` 的容器端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，64k 客户端与代理缓冲区，300 秒代理超时，静态资源缓存 30 天。
- **App 入口**：打开生成的 HTTPS 地址，未认证访问会进入 `/login`。
- **健康检查**：启动、就绪和存活探针请求 `GET /login`。
- **运行安全**：Pod 使用 `RuntimeDefault` seccomp 配置、`fsGroup: 1000` 和禁用 Service Account Token；上游 LinuxServer 初始化流程先准备目录权限，随后应用进程以 UID/GID `1000` 的 `abc` 用户运行。

**配置：**

- **镜像**：`crocodilestick/calibre-web-automated:v4.0.8`
- **Calibre 版本**：`9.1.0`，在容器启动时安装并校验。
- **容器端口**：`8083`，由 `CWA_PORT_OVERRIDE=8083` 配置。
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **初始管理员**：用户名为 `admin`，密码为 `admin123`，来自官方镜像。首次登录后应立即修改密码。
- **运行身份**：`PUID=1000`、`PGID=1000`；应用和后台服务使用 `abc` 账号。
- **时区**：`TZ=Asia/Shanghai`。
- **SQLite 模式**：`NETWORK_SHARE_MODE=false`，本地块存储继续启用 WAL。
- **持久化**：`/config`、`/calibre-library` 和 `/cwa-book-ingest` 使用三个独立 1Gi ReadWriteOnce 卷。
- **自动导入**：支持 28 种文件类型，包括 EPUB、MOBI、AZW3、PDF、CBZ、CBR、DOCX、RTF、TXTZ、HTML 和 DJVU。处理后的导入文件会自动离开队列。
- **自动转换**：默认启用，目标格式为 EPUB；支持 EPUB、MOBI、AZW3、KEPUB 和 PDF。
- **界面主题**：上游启动迁移会在 `app.db` 中启用 `caliBlur (Dark)` 主题。
- **健康检查**：启动探针允许 300 秒；就绪和存活探针要求 `/login` 正常响应。
- **首次启动行为**：CWA 创建 `app.db`、准备 Calibre 书库、安装 Calibre、启动监听服务并应用默认 CWA 设置。
- **架构**：Docker Hub 为 `v4.0.8` 发布 Linux `amd64` 和 `arm64` 镜像。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Calibre-Web Automated | 200m | 2 | 51Mi | 512Mi | 3 x 1Gi |

在线部署已进入 `1/1 Ready`，重启次数为零。最终配置完成了 42 秒的 Pod 替换、两次 RTF 到 EPUB 转换、一轮 60 秒认证页面导航和一次书库重建，并保留管理员密码修改和已导入书籍。转换期间内存峰值约 381Mi，导航期间稳定在约 301Mi。2 CPU 上限将冷启动 CFS 节流保持在 0.7%；更低的 `500m` 和 `1` CPU 档位在启动阶段超过了 10% 节流阈值。

## 为什么在 Sealos 上部署 Calibre-Web Automated？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，在一个部署流程中组合应用、存储、HTTPS 入口和运维界面：

- **一键部署**：通过单个模板创建 StatefulSet、三个持久卷、Service、HTTPS Ingress 和 App 入口。
- **持久化书库**：Calibre 书库、应用配置和导入队列可在 Pod 替换和升级后保留。
- **公网 HTTPS**：通过带自动证书的 Sealos 托管域名发布书库和 OPDS 目录。
- **Kubernetes 运维**：通过 Canvas 或 Sealos AI 对话查看 Pod、日志、事件、就绪状态和存储。
- **资源控制**：随着书库增长，在资源卡片中调整 CPU、内存和数据卷容量。
- **按量使用**：从已验证的 2 CPU、512Mi 配置开始，在批量导入或并发用户增加时按需扩展。

## 部署指南

1. 打开 [Calibre-Web Automated 模板](https://sealos.io/products/app-store/calibre-web-automated) 并点击 **Deploy Now**。
2. 保留自动生成的应用名称和公网域名，确认三个 1Gi 数据卷，然后提交部署。
3. 等待 2-3 分钟，直到 StatefulSet、PersistentVolumeClaim、Service、Ingress 和 TLS 证书就绪。首次下载镜像和安装 Calibre 时可能需要更长时间。
4. 打开 App 卡片，在 `/login` 使用用户名 `admin` 和密码 `admin123` 登录。
5. 打开用户菜单，编辑 `admin` 账号，设置强密码并保存。
6. 打开 **Admin → CWA Settings**，确认目标格式、转换规则、导入行为和重复文件处理策略。
7. 通过 Web 上传控件添加 EPUB，或从 Pod Shell 将完整电子书转移到 `/cwa-book-ingest`，然后确认书籍出现在 **Books** 中。

### 登录与访问

公网入口为 `/`，未认证访问会进入 `/login`。初始凭据为 `admin` / `admin123`。部署完成后应立即通过 **Admin → Users → admin** 修改密码；该初始值由上游镜像提供，在管理员修改前一直有效。

管理员可以创建用户、分配下载、上传、编辑、删除和查看权限，并从管理界面重置其他用户密码。请妥善保存管理员密码。启用 Send-to-eReader 或邮件流程前，应先配置 SMTP。

OPDS 目录位于 `/opds`，KOReader 同步页面位于 `/kosync`，管理仪表板位于 `/admin/view`。电子书阅读器客户端可以使用公网 HTTPS 域名访问 OPDS。

## 使用 Calibre-Web Automated

**Books** 按所选布局显示已导入书库。使用搜索栏、高级搜索、作者、系列、分类、语言、评分和文件格式视图浏览大型藏书。模板会应用默认深色主题。

**Upload** 操作通过 Web 界面添加书籍。需要自动导入时，使用 `kubectl cp` 将完整文件复制到 `/cwa-book-ingest`；导入服务会检测文件、执行 EPUB 修复、按需转换、导入书库，并从队列中移除文件。已完成导入需要手动重试时，可使用导航栏中的 **Refresh Library**。

**Admin → CWA Settings** 控制导入行为、目标格式、忽略格式、转换策略、元数据同步、EPUB 修复、重复检测、备份和自动压缩计划。默认目标格式为 EPUB。模板测试中将 RTF 文件放入导入目录，并在 Calibre 书库中生成了可读取的 EPUB 条目。

**Books List** 支持批量编辑和删除。书籍详情页提供格式下载、浏览器内阅读、元数据编辑、封面替换和 Send-to-eReader 操作。OPDS 客户端和 KOReader 可以使用同一套部署账号。

## 数据与持久化

- `/config` 包含 `app.db`、用户设置、CWA 日志、`processed_books`、备份和服务状态。
- `/calibre-library` 包含 `metadata.db` 以及全部书籍目录、封面和格式文件。
- `/cwa-book-ingest` 是处理队列，CWA 导入完成后文件会离开该目录。

三个路径分别使用 ReadWriteOnce 数据卷，并在同一 Sealos Instance 内跨 Pod 删除、重启和镜像更新保留。删除 Instance 会同时移除 StatefulSet 和 PVC，并清除全部用户账号和书籍。

需要一致的文件系统备份时，先停止 StatefulSet，复制 `/config` 和 `/calibre-library`，再重新启动。两个卷应一起保留，因为 Web 应用数据库会引用 Calibre 书库。默认 1Gi 书库卷适合小型藏书；书籍、封面和额外格式增加后，可从 Sealos 存储卡片扩展容量。

Sealos 块存储可能在卷根目录创建 `lost+found`。请保留该目录。模板将导入数据与书库数据放在不同卷中，因为 CWA 要求配置目录、书库目录和导入目录彼此独立。

## 扩缩容

Calibre-Web Automated 以单副本运行。SQLite 数据库、Calibre 书库元数据、导入监听、元数据变更处理和 ReadWriteOnce 数据卷都依赖一个活跃写入进程。多个副本可能导致重复导入或数据库损坏。

可在 StatefulSet 资源卡片中纵向扩容。已验证配置使用 `2` CPU 和 `512Mi` 内存；多个并发转换或超大型书库可提高内存，批量导入期间持续出现 CFS 节流时可提高 CPU。书库增长时优先扩展 `/calibre-library`，并检查 `/config/processed_books` 中保留的转换备份。

不同书库、家庭或租户应部署独立实例。每个实例拥有自己的三个数据卷、管理员账号、导入队列和公网域名。

## 故障排查

### 默认管理员密码仍可登录

官方镜像会创建用户 `admin`，密码为 `admin123`。部署完成后立即在 **Admin → Users** 中编辑账号。新密码应妥善保存；模板不会自动轮换该密码。

### 文件一直留在导入目录

确认文件在移动到 `/cwa-book-ingest` 前已经完整下载。未完成文件可能重试或重复导入。文件应可被 UID `1000` 读取；建议使用 `kubectl cp` 传输完整文件，然后检查导入服务日志，并在需要时点击导航栏中的 **Refresh Library**。

### 启动期间公网页面返回 HTTP 502

容器需要修复目录权限、创建数据库、安装 Calibre 并启动多个后台服务。启动探针允许 5 分钟。确认三个 PVC 均为 `Bound`、Pod 已 Ready，并检查 `GET /login` 是否正常响应。网络较慢时，首次镜像拉取还会增加数分钟。

### 书库报告权限错误

模板保持 `PUID=1000`、`PGID=1000` 与 `fsGroup: 1000` 一致。自定义 StatefulSet 时应保留这些值，并确认文件由兼容进程复制或上传。修改所有权设置后应重启 Pod。

### 格式转换没有完成

在 CWA 日志中检查源格式和目标格式，确认文件类型受支持，并确认 `/calibre-library` 与 `/config` 有足够空间。`.acsm` 格式需要额外的 Calibre 插件，本模板未安装该插件。

### 书库卷空间不足

默认书库卷为 1Gi。可在 Sealos 存储卡片中扩展 `/calibre-library`、删除不需要的重复格式，或将更大的书库迁移到更大数据卷。应保留 `/config` 空间用于转换备份和服务数据库。

### 界面始终以深色模式打开

CWA 在启动时会对 `app.db` 应用一次性深色主题迁移。这是模板的预期行为。启动完成后可在用户主题偏好中切换界面主题。

### 获取帮助

- [Calibre-Web Automated Wiki](https://github.com/crocodilestick/Calibre-Web-Automated/wiki)
- [GitHub Issues](https://github.com/crocodilestick/Calibre-Web-Automated/issues)
- [Docker Compose 参考](https://github.com/crocodilestick/Calibre-Web-Automated/blob/v4.0.8/docker-compose.yml)
- [Calibre-Web 上游 Wiki](https://github.com/janeczku/calibre-web/wiki)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Calibre-Web Automated 采用 [GNU General Public License v3.0](https://github.com/crocodilestick/Calibre-Web-Automated/blob/v4.0.8/LICENSE)。本 Sealos 模板是独立部署定义，遵循 templates 仓库许可证。
