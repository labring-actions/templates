# 在 Sealos 上部署和托管 Music Assistant

Music Assistant 是一个开源音乐库管理器，在一个 Web 界面中整合流媒体音乐源、本地媒体、收音机、播客和网络播放器。本 Sealos 模板运行 Music Assistant Server `2.10.14`，配套 1Gi 持久化数据卷、公网 HTTPS 访问、健康检查和内置浏览器播放器。

![Music Assistant 电台页面](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/music-assistant/website-screenshot.webp)

## 托管 Music Assistant

Music Assistant 将接入的音乐服务汇集成一个媒体库，并通过统一的队列、搜索、浏览和播放体验呈现。服务器负责音乐源认证、元数据、封面、电台、播放队列、DSP 设置和播放器注册，因此适合持续运行。

本模板运行一个 Music Assistant StatefulSet，Web 服务监听 `8095` 端口，流媒体服务监听 `8097` 端口。Service 在集群内发布两个端口，Ingress 通过 HTTPS 暴露 Web 界面。1Gi ReadWriteOnce 卷挂载到 `/data`，保存数据库、认证记录、音乐源配置、播放器注册、封面和缓存，并在 Pod 替换后继续提供这些数据。

普通桌面或移动浏览器可以直接访问 Web 界面，浏览器播放器可以播放电台和音乐，无需额外音箱。AirPlay、Chromecast、DLNA 和 Sonos 等网络播放器需要与 Music Assistant 之间具备网络可达性和组播发现能力；使用这些协议时，应让工作区与播放器处于可互相访问的网络路径。

## 常见使用场景

- **统一音乐库**：在一个可搜索界面中整合流媒体服务、网络电台、播客和本地音乐。
- **全屋音频控制**：从同一个播放队列控制兼容的网络播放器。
- **网络电台中心**：浏览电台、保存收藏，并通过浏览器或已连接播放器收听。
- **家庭自动化音频**：为自动化、语音播报和 Home Assistant 集成提供常驻播放服务器。
- **私有媒体工作区**：在自有托管实例中保存播放历史、音乐源设置和播放器偏好。

## Music Assistant 托管依赖

- 一个 Sealos 工作区，并为 Music Assistant 服务器准备 1Gi 持久化存储。
- 可访问 `ghcr.io` 下载服务器镜像，并可访问所启用的外部音乐或电台服务。
- 一个支持音频播放的现代浏览器，用于内置 Web 播放器。
- 使用 AirPlay、Chromecast、DLNA、Sonos 等播放器时，工作区与本地音箱之间需要网络可达性和组播发现能力。
- 使用订阅音乐服务时，需要对应的服务账号或凭据。

### 部署依赖

- [Music Assistant 官网](https://music-assistant.io/) - 产品介绍、文档与支持资源
- [Music Assistant 安装指南](https://music-assistant.io/installation/) - 容器、网络与首次启动要求
- [首次运行认证指南](https://music-assistant.io/first-run/) - 管理员设置与密码恢复限制
- [播放器支持概览](https://music-assistant.io/player-support/) - 支持的音箱与播放器协议
- [网络常见问题](https://music-assistant.io/faq/networking/) - 发现、组播与播放器连通性说明
- [Music Assistant 服务器仓库](https://github.com/music-assistant/server) - 源代码与开发文档
- [Music Assistant 2.10.14 版本](https://github.com/music-assistant/server/releases/tag/2.10.14) - 当前镜像的发布说明
- [Music Assistant 支持](https://github.com/music-assistant/support/issues) - 问题追踪与社区支持
- [Sealos 文档](https://sealos.io/docs) - 平台概念、存储、网络与运维指南

## 实现细节

**架构组件：**

- **Music Assistant StatefulSet**：一个服务器容器运行 `ghcr.io/music-assistant/server:2.10.14`，在 `8095` 端口提供 Web UI，在 `8097` 端口处理播放流。
- **持久化应用卷**：名为 `vn-data` 的 1Gi ReadWriteOnce 卷挂载到 `/data`，保存数据库、认证数据、音乐源配置、播放器状态、封面和缓存。
- **Service**：ClusterIP 端口 `80` 转发到 `8095`；端口 `8097` 发布流媒体服务，供集群网络内的播放器和客户端访问。
- **Ingress**：根 HTTPS Ingress 将生成的 Sealos 域名路由到 Web Service，允许最大 32 MB 请求体，并为媒体操作设置较长的代理超时。
- **App 入口**：在 Sealos 仪表盘中创建生成的公网 HTTPS 地址快捷入口。
- **健康检查**：启动、就绪和存活探针请求 `8095` 端口的 `/`，Web 服务响应后 Pod 进入就绪状态。
- **运行时安全**：Pod 以 UID/GID `1000` 运行，启用 `runAsNonRoot`、`fsGroup`、`RuntimeDefault` seccomp，关闭权限提升并丢弃全部 Linux capability。

**配置：**

- **镜像**：`ghcr.io/music-assistant/server:2.10.14`
- **Web 端口**：`8095`，名称为 `http`；公网 Ingress 通过 Service 端口 `80` 路由到该端口。
- **流媒体端口**：`8097`，名称为 `stream`；Service 将其发布给可访问集群网络的播放器和客户端。
- **持久化路径**：`/data`，由 1Gi ReadWriteOnce 卷提供。
- **时区**：`Asia/Shanghai`
- **日志级别**：`info`
- **认证**：首次启动会打开管理员设置窗口，填写的用户名和密码保存在持久化数据卷中。
- **应用地址**：生成的 `app_host` 与 `SEALOS_CLOUD_DOMAIN` 组成 Ingress 和 App 入口使用的公网 HTTPS 地址。
- **初始内容**：创建管理员账号后，在设置中添加音乐源和播放器。
- **本地媒体**：本模板默认不挂载外部媒体目录。可在 UI 中添加流媒体音乐源和电台服务，或为本地文件扩展媒体卷。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Music Assistant 服务器 | 200m | 2 | 204Mi | 2048Mi | 1Gi |

最终部署达到 `1/1` Ready，重启次数为零。首次运行管理员设置、音乐源加载、电台浏览、浏览器播放、退出后重新登录以及 Pod 重启均已通过验证。管理员账号、音乐源配置和 Web 播放器注册在重启后继续可用，电台也能恢复播放。

## 为什么在 Sealos 上部署 Music Assistant？

- **一键媒体服务器**：通过一个模板部署应用、持久化卷、HTTPS 路由和 App 入口。
- **持久保存媒体状态**：认证信息、音乐源、播放器注册、封面和设置在重启后继续保留。
- **内置浏览器播放**：无需额外音箱，即可通过 Web 播放器开始收听。
- **Kubernetes 运维能力**：在 Sealos Canvas 中查看日志、健康状态、CPU、内存和存储。
- **资源可调**：从经过验证的配置起步，随着音乐源和媒体库增长调整 CPU、内存或存储。
- **按量付费容量**：根据音乐库规模和活跃播放器数量配置资源。

## 部署指南

1. 打开 [Music Assistant 模板](https://sealos.io/products/app-store/music-assistant)，点击 **Deploy Now**。
2. 保留生成的应用名称和域名，确认 CPU、内存和 1Gi 存储配置，然后开始部署。
3. 等待 2-3 分钟，直到 StatefulSet、持久化卷、Service、Ingress 和 TLS 证书就绪。
4. 打开生成的 HTTPS 地址。全新安装会显示首次运行窗口，要求创建管理员用户名和密码。
5. 登录后打开 **Settings > Music Sources**，添加音乐源，例如 ABC Radio Network、Radio Browser、Spotify 或受支持的本地媒体源。
6. 打开 **Settings > Player Providers**，确认 **Web (Chrome on Mac)** 或其他浏览器播放器可用。
7. 浏览到 **Radio**，选择电台并点击播放按钮。
8. 队列开始后，在底部播放器选择器中选择 Web 播放器。
9. 刷新页面，并退出后重新登录，确认管理员账号工作正常。
10. 需要验证持久化时，从 Sealos Canvas 重启 Pod，确认音乐源、设置和播放器注册继续存在。

### 登录与访问

公网地址打开 Music Assistant Web 界面。首次启动时，在设置窗口创建管理员用户名和密码。请妥善保存密码：Music Assistant 上游文档说明初始管理员密码无法恢复。

使用侧边栏底部的账号菜单退出登录，再使用同一管理员凭据登录。对于一次性测试实例，可按上游恢复流程停止服务器、删除 `/data/auth.db`，然后重新完成首次运行设置；使用该流程前先备份数据卷。

## 使用 Music Assistant

在 **Settings > Music Sources** 中添加音乐源。每个音乐源都有自己的登录或配置流程，凭据保存在持久化数据卷中。音乐源同步完成后，可以通过 **Discover**、**Artists**、**Albums**、**Tracks**、**Playlists** 和 **Radio** 浏览合并后的媒体库。

在 **Settings > Player Providers** 中添加网络播放器。内置 Web 播放器会出现在右下角的播放器选择器中。开始播放前选择该播放器，然后使用页面底部的队列、音量和正在播放控件。

## 扩缩容

本模板运行单副本 StatefulSet，因为 SQLite 数据和播放器注册共用同一个 ReadWriteOnce 卷。浏览器播放、电台和私有音乐库场景继续使用单副本配置。

音乐源同步、封面处理或音频分析使 Pod 接近 `2048Mi` 时，提高内存限制。媒体库扫描或并发串流造成持续限流时，提高 CPU 限制。数据库、封面缓存或音乐源媒体超出当前容量后，可从 Sealos 资源卡扩展 1Gi 卷。

运行多个 Music Assistant 服务器副本需要共享应用状态和协调的播放器发现机制。当前模板采用已验证的单副本配置，并通过纵向扩展资源满足增长需求。

## 故障排查

### 电台无法播放

打开电台页面，检查右下角选择的播放器。没有外部音箱时选择 Web 播放器。查看 Music Assistant 日志中的音乐源认证、流连接或上游 HTTP 错误。部分电台和订阅音乐源还要求集群具备对应的出网访问能力。

### Web 播放器没有声音

点击电台或歌曲的播放按钮，选择 **Web**，并确认浏览器标签页未静音。切换到另一个电台，可区分音乐源问题与浏览器音频问题。Ingress 在 `8095` 端口发布 Web 界面；流端口 `8097` 通过集群 Service 提供给具备网络访问能力的客户端。

### 找不到 AirPlay、Chromecast 或 DLNA 播放器

Music Assistant 通过组播和直接网络访问发现播放器。让 Sealos 工作区与音箱处于可互相访问的网络路径，然后重启服务器并重新扫描播放器。非 root 容器无法绑定特权 PTP 端口时，AirPlay 计时会使用 NTP。无法发现音箱时，浏览器播放仍可正常使用。

### Pod 内存不足

音乐源同步、封面处理和音频分析会让内存接近 `2048Mi` 限制。可从 Sealos 资源卡提高内存限制。Smart Fades 和其他音频分析功能适合使用更大的内存配置。

### 忘记管理员密码

Music Assistant 上游文档说明初始密码无法恢复。先备份 `/data` 卷，停止服务器，删除 `/data/auth.db`，再重新完成首次运行设置。该操作会重置认证数据；需要保留现有媒体库和音乐源配置时，请保留数据卷。

### 获取帮助

- [Music Assistant 安装指南](https://music-assistant.io/installation/)
- [Music Assistant 首次运行指南](https://music-assistant.io/first-run/)
- [Music Assistant 网络常见问题](https://music-assistant.io/faq/networking/)
- [Music Assistant 支持问题](https://github.com/music-assistant/support/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Music Assistant Server 使用 [Apache License 2.0](https://github.com/music-assistant/server/blob/dev/LICENSE)。本 Sealos 模板是独立部署定义，按 templates 仓库的模板许可证分发。
