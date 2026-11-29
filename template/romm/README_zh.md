# 在 Sealos 上部署和托管 RomM

RomM 是自托管 ROM 管理器，可以扫描游戏库、补充元数据、组织收藏集，并在浏览器中运行受支持的主机游戏。本 Sealos 模板运行 RomM 5.4.1，配套 PostgreSQL 16.4、内置 Valkey 缓存、持久存储和托管 HTTPS 端点。

![RomM 仪表盘](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/romm/website-screenshot.webp)

## 关于托管 RomM

RomM 为个人游戏库提供统一界面。它可以识别平台和 ROM 文件、从启用的元数据源获取封面和资料、记录游玩会话与存档、管理收藏集，并为兼容系统启动浏览器模拟器。内置 Valkey 保存缓存和后台任务数据，PostgreSQL 保存用户、平台、游戏、元数据、收藏集、设备和活动记录。

本模板创建一个 RomM StatefulSet 和一个 KubeBlocks PostgreSQL Cluster。RomM 监听 `8080` 端口，Service 和 Ingress 通过托管 HTTPS 域名发布 Web 界面。两个 1Gi 数据卷分别持久化 `/romm` 和 `/redis-data`，PostgreSQL 使用第三个 1Gi 数据卷。RomM 的资源请求为 `800m` CPU 和 `204Mi` 内存，上限为 `8` CPU 和 `2048Mi`；数据库使用 Sealos 标准的 `500m / 512Mi` 配置。

首次访问会进入 RomM 的三步设置向导。选择需要创建的平台、设置首个管理员账号，并检查启用的元数据源。`ROMM_AUTH_SECRET_KEY` 在部署时生成，并在 Pod 重启后保持不变，因此会话、加密配置和通知密钥可以继续使用。

## 常见使用场景

- **统一游戏库**：按平台扫描 ROM 目录，集中管理游戏、文件、封面、手册、存档和截图。
- **浏览器内游玩**：在平台和文件格式支持时使用内置的 EmulatorJS、Ruffle、js-dos、PICO-8、EasyRPG 和 PSX 运行时。
- **组织收藏**：创建普通收藏集和智能收藏集，标记收藏，并向其他用户展示选定内容。
- **家庭共享**：添加用户和权限组，避免共享管理员账号。
- **保存游戏状态**：将存档、即时存档、截图和元数据保存在持久卷中。
- **查看游玩活动**：从仪表盘查看最近添加、游玩会话、成就和游戏库统计。

## 托管 RomM 的依赖

模板包含 RomM、PostgreSQL Cluster、数据库凭据 Secret、两个应用数据卷、内置 Valkey、Service、HTTPS Ingress 和 App 入口。设置和管理需要浏览器访问。ROM 下载、元数据查询和远程封面获取可能需要集群具备访问对应服务的出网能力，具体取决于启用的元数据源和模拟器选项。

### 部署依赖

- [RomM 官网](https://romm.app) - 产品介绍和托管方案
- [RomM 文档](https://docs.romm.app) - 安装、目录结构、元数据和使用指南
- [RomM 代码仓库](https://github.com/rommapp/romm) - 源代码、发布说明和 issue 跟踪
- [RomM 容器镜像](https://hub.docker.com/r/rommapp/romm) - 模板使用的官方镜像
- [RomM 目录结构](https://docs.romm.app/latest/Getting-Started/Folder-Structure/) - 平台和游戏目录约定
- [KubeBlocks 文档](https://kubeblocks.io/docs) - PostgreSQL 运维和备份
- [Sealos 文档](https://sealos.io/docs) - 平台概念、存储、网络和运维手册

## 实现细节

**架构组件：**

- **RomM StatefulSet**：单副本运行 `rommapp/romm:5.4.1`，监听 `8080` 端口，在同一受管容器内运行 Web 服务、数据库迁移、库监听器、调度器和后台工作进程。
- **PostgreSQL Cluster**：KubeBlocks PostgreSQL 16.4，单副本，1Gi 数据卷和自动生成的凭据。
- **数据库连接**：RomM 从 KubeBlocks 的 `-pg-conn-credential` Secret 读取主机、端口、用户名和密码，并使用 `postgresql` 驱动。
- **内置 Valkey**：官方镜像在 `6379` 端口运行本地缓存，状态保存在 `/redis-data` 数据卷。
- **持久游戏库**：`/romm` 保存游戏库、资源、素材、配置和上传缓存。
- **初始化容器**：等待 PostgreSQL 可用后，RomM 开始执行迁移并启动受管运行时。
- **Service 和 Ingress**：ClusterIP 的 `80` 端口转发到 `8080`，提供托管 TLS、32Mi 请求体上限和 300 秒代理超时。
- **App 入口**：打开 RomM 仪表盘，新安装会进入设置向导。

**配置：**

- **镜像**：`rommapp/romm:5.4.1`
- **容器端口**：`8080`
- **数据库**：PostgreSQL 16.4，数据库名 `postgres`
- **数据库存储**：1Gi ReadWriteOnce 数据卷
- **应用存储**：`/romm` 和 `/redis-data` 各 1Gi
- **认证密钥**：由 `defaults.auth_secret` 生成
- **公网基础地址**：使用生成的 HTTPS 域名
- **扫描工作进程**：`2`
- **Web 服务并发**：`4`
- **时区**：`Asia/Shanghai`
- **内置播放器**：镜像包含 EmulatorJS、Ruffle、js-dos、PICO-8、EasyRPG 和 PSX 运行时
- **安全上下文**：以 UID 和 GID `1000` 运行，移除全部 Linux capabilities，禁止权限提升，并启用 `RuntimeDefault` seccomp 配置
- **健康检查**：`GET /api/heartbeat`

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| RomM | 800m | 8 | 204Mi | 2048Mi | 2Gi |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |

最终配置完成冷启动时，CFS 节流周期占比为 `3.5%`。在 60 秒页面操作窗口中，Web 服务、调度器、监听器和队列工作进程运行时，内存约为 `1.07Gi`。模板从最终文件重新部署后，Pod 保持就绪且重启次数为零。

## 为什么在 Sealos 上部署 RomM？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，通过一个界面为 RomM 提供计算、数据库、存储、网络和运维能力：

- **一键部署**：从一个模板创建 RomM、PostgreSQL、凭据、存储、Service、HTTPS Ingress 和 App 入口。
- **托管数据库**：通过 KubeBlocks 运行 PostgreSQL，提供自动生成凭据和持久数据卷。
- **托管 HTTPS**：通过 TLS 端点发布仪表盘和 API，无需单独配置反向代理。
- **持久游戏库**：在 Pod 重启后保留游戏文件、封面、存档、配置和缓存数据。
- **资源控制**：随着游戏库增长，调整应用和数据库的 CPU、内存与存储。
- **运维可见性**：通过 Canvas 或 Sealos AI 对话查看 Pod、日志、事件和资源使用。

## 部署指南

1. 打开 [RomM 模板](https://sealos.io/products/app-store/romm)，点击 **Deploy Now**。
2. 检查生成的应用名称和 HTTPS 域名，然后部署模板。
3. 等待 2-3 分钟，让 PostgreSQL、数据库迁移、StatefulSet、Service、Ingress 和 TLS 证书就绪。
4. 打开生成的 HTTPS 地址，首个访问者会进入 `/setup`。
5. 在平台步骤中选择要创建的系统，目录结构为 `roms/{platform}/{game}`，然后继续。
6. 使用用户名、可选邮箱和强密码创建首个管理员。
7. 检查元数据源并完成向导。
8. 在 `/login` 登录，上传 ROM，或者把文件放入游戏库目录后运行扫描。

### 首次登录与管理员创建

用户表为空时，RomM 通过设置向导创建首个管理员。必填字段为用户名、密码和确认密码，邮箱可选。完成向导前请保存这些凭据。后续访问使用 `/login`，已经存在管理员后，设置页面不再允许匿名修改。

生成的 `ROMM_AUTH_SECRET_KEY` 用于签发会话并保护加密配置。通过保留已部署 Instance 的 defaults 来维持该值。修改密钥会使现有会话失效，并导致部分加密的通知配置无法读取。

### 上传和扫描游戏

在首页使用 **Upload games** 通过浏览器上传文件，或者通过 `/romm` 数据卷放入游戏文件后使用 **Run scan**。RomM 使用 `roms/{platform}/{game}` 目录结构。通过 API 上传或磁盘发现的文件需要先在 RomM 中存在对应平台，才能归入该平台。

Ingress 接受最大 `32Mi` 的请求体。RomM 会在浏览器中把更大的文件拆分为分片，超大上传仍会受浏览器内存和客户端网络条件限制。Service 和 Ingress 为每个请求使用 300 秒读写超时。

## 使用 RomM

**Home** 展示最近添加、随机推荐、周年纪念、游戏库统计、平台和收藏集。**Platforms** 按系统组织游戏，并提供扫描和平台设置。**Collections** 保存用户创建的收藏集和智能筛选。**Search** 跨游戏库搜索标题。

游戏详情页展示文件、元数据、封面、手册、笔记、存档、即时存档、截图和兼容播放器。管理员可以编辑元数据、锁定元数据源字段、重新扫描游戏并管理平台目录。账号菜单可以进入个人资料和管理设置。

元数据源可以通过环境变量在部署时配置，也可以稍后在 RomM 设置中管理。本模板默认启用 Libretro 元数据。IGDB、ScreenScraper、MobyGames、SteamGridDB、RetroAchievements、Hasheous 等其他来源需要各自的凭据和出网访问。

## 备份与持久化

RomM 游戏库和配置保存在 `/romm`，内置 Valkey 缓存保存在 `/redis-data`。PostgreSQL 保存关系型游戏目录、用户、收藏集、权限、设备和活动记录。模板为每个路径分配 1Gi 数据卷，需要托管更大的 ROM 库时请追加存储。

可以使用 `-pg-conn-credential` Secret 或工作空间的 KubeBlocks 备份能力备份 PostgreSQL。请同时备份 `/romm` 和数据库，确保文件路径与目录记录一致。带有 `Delete` 终止策略的 PostgreSQL Cluster 被删除时，数据库卷也会被删除。

## 扩缩容

扫描大型游戏库、生成封面或同时运行多个浏览器播放器时，优先增加内存。已验证的 `2048Mi` 上限可以处理小型游戏库和常规管理操作。大型收藏集可以提高至 `4096Mi` 或更高，SSD 数据卷可以改善扫描和元数据性能。

官方镜像在一个容器内运行多个受管进程，因此优先采用纵向扩容。需要提高 Web 并发时，同时增加 `WEB_SERVER_CONCURRENCY` 和内存；扫描与仪表盘操作重叠时，再提高 CPU 上限。游戏目录增长后，单独扩展 PostgreSQL 的 CPU、内存、连接数和存储。

## 故障排查

### 浏览器一直停留在设置向导

确认当前没有管理员，并确认 `/api/heartbeat` 返回 `SHOW_SETUP_WIZARD: true`。设置接口需要可写的 `/romm` 数据卷和可达的 PostgreSQL。如果之前的尝试已经创建管理员，请使用 `/login` 和保存的凭据登录。

### Pod 停留在 `Init` 或报告数据库错误

检查 PostgreSQL Cluster 状态和 `-pg-conn-credential` Secret。`wait-for-postgres` 初始化容器需要可访问的主机和端口。先查看 PostgreSQL 日志和 RomM 迁移日志，再调整凭据。

### 仪表盘返回 HTTP 502 或 503

RomM 会在 Web 服务就绪前执行数据库迁移并启动多个受管进程。等待启动探针完成，然后检查日志中的迁移失败、OOM 退出或数据卷权限错误。新节点上的镜像冷拉取可能需要数分钟。

### 上传返回 HTTP 413

Ingress 上限为 `32Mi`，后端对每个分片的限制为 `64Mi`。大文件可以使用浏览器的分片上传流程，或拆分为更小的分片。确认上游代理没有设置更小的请求体限制。

### 扫描后游戏库仍为空

确认平台目录存在，并确认游戏文件符合 `roms/{platform}/{game}` 结构。检查平台的文件系统 slug 和扫描任务结果。RomM 会把未识别文件与不可读取文件分开报告。

### 元数据源调用失败

元数据源需要各自的凭据和出网访问。打开对应的 heartbeat 或系统设置，确认密钥有效后重试扫描。限流或临时故障只会影响该元数据源，游戏库其他部分仍然可用。

### 删除部署后数据消失

游戏库、缓存和数据库卷分别属于 StatefulSet 和 PostgreSQL Cluster。删除或重建 Instance 前，请保留数据卷和数据库凭据。模板的 `Delete` 终止策略会在 Cluster 删除时移除数据库。

### Pod 因 `OOMKilled` 重启

已验证配置在 `2048Mi` 上限下内存约为 `1.07Gi`。大型扫描、元数据突发请求和多个播放器会提高内存占用。把内存上限提高到 `4096Mi` 或下一档可用资源，然后重新执行操作。

### 获取帮助

- [RomM 文档](https://docs.romm.app/)
- [RomM GitHub issues](https://github.com/rommapp/romm/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

RomM 基于 [GNU Affero General Public License v3.0](https://github.com/rommapp/romm/blob/master/LICENSE)发布。本 Sealos 模板是一个独立部署定义，使用 templates 仓库的许可证分发。
