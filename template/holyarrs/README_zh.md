# 在 Sealos 上部署和托管 HolyArrs

HolyArrs 是一款自托管媒体管理应用，把探索、资源请求、媒体库文件夹、下载、字幕、日历和通知集中在一个界面中。本 Sealos 模板运行官方 HolyArrs 1.3.32 镜像，提供持久化配置卷、媒体卷、自动生成的 HTTPS 域名和桌面 App 入口。

![HolyArrs 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/holyarrs/website-screenshot.webp)

## 关于在 Sealos 上托管 HolyArrs

HolyArrs 用流媒体风格的界面展示电影、剧集、音乐、人物和发行信息。所有者可以在同一个界面中添加片库、设置质量规则、连接下载器、添加索引器、邀请其他成员并审核资源请求。内置元数据服务提供海报、简介、评分、预告片和播出日期，无需配置 TMDB 或 TVDB API Key。

模板运行一个 StatefulSet 和一个应用容器，容器监听 `6262` 端口。`/config` 挂载 1Gi 持久卷，保存 SQLite 数据库、设置、加密主密钥、备份和日志；`/media` 挂载另一份 1Gi 持久卷，提供电影、剧集、音乐和下载目录。`prepare-media` 初始化容器在应用启动前创建 `/media/movies`、`/media/tv`、`/media/music` 和 `/media/downloads`。

公网 HTTPS Ingress 发布自动生成的 Sealos 域名，`HOLYARRS_ALLOWED_HOSTS` 同时信任这个主机名，确保首次创建所有者和后续保存操作可以正常完成。第一位访问者创建所有者账号，应用没有默认用户名或密码。qBittorrent、SABnzbd、Prowlarr、Jackett、Plex、Jellyfin、Emby 等服务独立运行，通过 HolyArrs 的设置页面连接。

## 常见使用场景

- **个人媒体库**：浏览元数据、添加电影和剧集，用一个目录管理家庭片库。
- **家庭资源请求**：邀请家庭成员提交资源请求，由所有者审批后加入片库。
- **发布自动化**：连接外部下载器和 Torznab 或 Newznab 来源，再按质量、大小和语言规则处理发布资源。
- **字幕管理**：选择字幕语言，并把匹配的字幕文件保存在媒体文件旁边。
- **媒体服务整合**：用一个界面统一 Sonarr、Radarr、Lidarr、Prowlarr、Bazarr 和 Seerr 的登录与操作，同时继续使用现有下载器和媒体服务器。
- **私有运维**：把配置、元数据、备份、API Key 和媒体目录保存在独立 Kubernetes 命名空间中。

## HolyArrs 托管依赖

模板创建 HolyArrs StatefulSet、应用容器、`prepare-media` 初始化容器、1Gi `/config` 卷、1Gi `/media` 卷、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。应用镜像包含 Web 服务、SQLite、元数据客户端、请求工作流和后台调度器。播放与下载依赖部署后连接的外部媒体服务器和下载器。

### 部署依赖

- [HolyArrs 官方网站](https://holyarrs.com/) - 产品介绍、截图、路线图和版本说明
- [HolyArrs GitHub 仓库](https://github.com/HolyArrs/HolyArrs) - 源码、发行版、问题跟踪和安全策略
- [官方 Docker 指南](https://github.com/HolyArrs/HolyArrs/blob/1.3.32/README.md#usage) - Docker Compose、Docker CLI、端口、卷和环境变量
- [HolyArrs 首次运行指南](https://docs.holyarrs.com/start/first-run/) - 所有者创建、初始化步骤、文件夹、下载器和来源
- [HolyArrs 环境变量](https://docs.holyarrs.com/reference/env-vars/) - Allowed Hosts、Trusted Proxies、URL Base 和高级运行设置
- [HolyArrs 备份指南](https://docs.holyarrs.com/run/backups/) - 备份下载、恢复行为和主密钥处理
- [HolyArrs Docker Hub 镜像](https://hub.docker.com/r/holyarrs/holyarrs) - 已发布的 amd64、arm64 和 armv7 镜像
- [HolyArrs 社区](https://community.holyarrs.com/) - 部署问题、建议和社区支持

## 实现细节

**架构组件：**

- **HolyArrs StatefulSet**：一个副本，运行固定镜像摘要的官方镜像，容器端口为 `6262`。
- **应用容器**：运行 Web 界面、认证、SQLite 数据库、片库索引、请求工作流、元数据客户端、调度器和 API。
- **`prepare-media` 初始化容器**：运行 `busybox:1.37.0`，在 `/media` 下创建电影、剧集、音乐和下载目录。
- **配置卷**：1Gi ReadWriteOnce 持久卷挂载到 `/config`，保存数据库、设置、`holyarrs.key`、备份、日志和插件状态。
- **媒体卷**：1Gi ReadWriteOnce 持久卷挂载到 `/media`，生成的目录为 `/media/movies`、`/media/tv`、`/media/music` 和 `/media/downloads`。
- **Service 与 Ingress**：ClusterIP Service 把 `80` 端口转发到名为 `http` 的容器端口；Ingress 发布自动生成的域名，启用 TLS 跳转、32Mi 请求体、64k 缓冲区和 300 秒代理超时。
- **Sealos App 入口**：桌面快捷方式，打开自动生成的公网 HTTPS 地址。
- **安全上下文**：Pod 以 UID/GID `1000` 运行，启用 `RuntimeDefault` seccomp，关闭权限提升并丢弃全部 Linux capabilities。

**配置：**

- **镜像**：`holyarrs/holyarrs:1.3.32@sha256:6c5d4023a10fb912c842db07a0d9bc023e8b307081eedc10177dd4ec5bf27181`
- **容器端口**：`6262`；`HOLYARRS_PORT=6262`；Service 监听 `80`，转发到命名为 `http` 的端口
- **时区**：`TZ=Asia/Shanghai`
- **运行身份**：`PUID=1000` 和 `PGID=1000`；镜像识别容器已经以 `1000:1000` 运行
- **Allowed Host**：`HOLYARRS_ALLOWED_HOSTS=<app_host>.<Sealos 域名>`；值与 Ingress 主机名一致，浏览器写入和首次所有者创建依赖这份配置
- **配置持久化**：`/config`，1Gi ReadWriteOnce；数据库、设置、主密钥、备份和日志在 Pod 重建后保留
- **媒体持久化**：`/media`，1Gi ReadWriteOnce；片库和下载路径在 Pod 重建后保留
- **健康检查**：启动、就绪和存活探针访问 `/healthz`；启动探针每 5 秒重试，最多 60 次，就绪探针每 5 秒检查，存活探针每 20 秒检查
- **内存模式**：镜像根据容器内存限制启用低内存模式，并以 192Mi 工作集为目标；最终 `256Mi` 限制为页面加载和元数据刷新保留余量
- **首次启动**：第一位访问者创建所有者账号并登录，随后完成或跳过初始化向导；应用没有预置密码
- **启动准备**：初始化容器创建媒体目录，使设置页的文件夹选择器可以接受 `/media/movies`、`/media/tv`、`/media/music` 和 `/media/downloads`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| HolyArrs | 50m | 500m | 25Mi | 256Mi | `/config` 1Gi PVC 和 `/media` 1Gi PVC |
| `prepare-media` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 共享 `/media` PVC |

Sealos 线上验证覆盖首次所有者创建、Explore、Requests、Movies 与 TV shows 片库页面、Settings、创建 `/media/movies` 与 `/media/tv`、把剧集 `信号` 加入片库、60 秒稳定性窗口，以及 Pod 重建后所有者会话、两个文件夹设置和片库条目全部保留。CPU 峰值 `230m`，内存峰值 `103Mi`，主容器保持零重启。`128Mi` 内存档位也已实测，内存达到 `111Mi` 且 CPU 达到 `426m`，因此最终配置保留 `256Mi`。

## 为什么在 Sealos 上部署 HolyArrs？

- **一键创建完整栈**：用一个模板创建应用、配置卷、媒体卷、启动准备、Service、HTTPS Ingress 和桌面入口。
- **托管 HTTPS**：直接获得公网 TLS 主机名，无需维护证书或反向代理流程。
- **持久化状态**：账号、设置、主密钥、备份、片库元数据和媒体目录在 Pod 重建后继续保留。
- **自动信任主机名**：从 Sealos 域名派生公网主机名并传给 HolyArrs，首次初始化可以通过 Ingress 正常完成。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话中查看 Pod、日志、卷、资源卡片和事件。
- **命名空间隔离**：把应用和配置保存在独立命名空间中，同时连接外部下载器与媒体服务器。
- **按量付费容量**：从实测的 `500m/256Mi` 配置起步，随着片库增长提高 CPU、内存或两份卷的容量。

## 部署指南

1. 打开 [HolyArrs 模板](https://sealos.io/products/app-store/holyarrs)，点击 **立即部署**。
2. 保留生成的应用名称和域名。模板没有额外部署输入。
3. 提交部署。典型部署在 2-3 分钟内完成；首次拉取镜像可能更久。
4. StatefulSet 进入 Ready 后，打开公网 HTTPS 地址。
5. 在首个页面创建所有者账号，填写名称和至少 8 位的密码。应用没有默认凭据。
6. 登录并完成初始化向导，或者选择 **Skip setup for now**。向导可以从 Sonarr、Radarr、Lidarr、Prowlarr、Bazarr、Seerr、Overseerr、qBittorrent 或 SABnzbd 导入设置。
7. 打开 **Settings > Library folders**，为 Movies 添加 `/media/movies`，为 Shows 添加 `/media/tv`；需要音乐时添加 `/media/music`。
8. 在 Settings 中连接下载器和 Torznab 或 Newznab 来源，然后从 Explore 添加一部作品，确认它出现在 Library 中。
9. 从 **Settings > Backups** 下载主密钥包，并把 `holyarrs.key` 保存在集群之外。

## 登录与访问

公网入口为 `https://<app_host>.<Sealos 域名>`。应用没有默认凭据；全新实例的第一位访问者创建所有者账号，名称和密码均为必填，密码至少 8 位。创建成功后该访问者成为所有者，可以完成初始化、邀请成员、连接下载器和来源并管理片库。

模板通过 `HOLYARRS_ALLOWED_HOSTS` 传入自动生成的公网主机名，浏览器写入和首次所有者创建都在这个主机名上完成。添加自定义域名时，把精确主机名加入同一个环境变量并重启 StatefulSet。缺少 Allowed Host 时，浏览器会返回 `403`，响应中会列出被拒绝的主机名。

从账号菜单退出登录。所有者可以在 **My account** 修改密码。密码丢失时，在 Pod 内运行内置恢复命令：

```bash
kubectl exec -it -n <namespace> <app-name>-0 -- /holyarrs reset-owner
```

命令会要求输入新的所有者名称和密码，并注销所有会话。镜像没有 Shell，可以直接调用 `/holyarrs`。重置会移除全部 API Key，完成后需要重新创建。

## 使用 HolyArrs

- **Explore**：浏览精选作品、分类、热门发行和类型列表；元数据服务提供海报、简介、评分和预告片。
- **Library**：添加电影或剧集，选择片库文件夹和质量规则，在 Movies 与 TV shows 页面跟踪缺失剧集和升级状态。
- **Requests**：受邀成员可以请求作品，所有者或管理员负责批准或拒绝；所有者添加的作品直接进入片库。
- **Downloads**：连接 qBittorrent、Transmission、Deluge、rTorrent、aria2、SABnzbd 或 NZBGet，并在一个表格中查看活动任务。
- **Sources**：连接 Prowlarr、Jackett 或任意 Torznab、Newznab 索引器，再设置大小、质量、语言和偏好规则。
- **Subtitles**：选择字幕语言，并把匹配的字幕文件保存在片库视频旁边。
- **日历与通知**：跟踪播出日期，通过 Discord、邮件、Telegram、ntfy、Gotify、Pushover 或 Webhook 发送通知。
- **导入**：从受支持的迁移应用复制作品、文件夹、质量配置、索引器、下载客户端和请求历史，原应用继续独立运行。

## 媒体存储与集成

模板提供一份 1Gi `/media` 起步卷，初始化容器在其中创建四个目录。保存正式媒体收藏前，请从 StatefulSet 卷声明或 Sealos 卷资源卡片扩容。下载目录和片库目录使用同一个文件系统时，导入可以通过硬链接完成，减少完整复制带来的空间占用。

应用容器不包含下载器或媒体服务器。请部署并连接 qBittorrent、SABnzbd 等受支持的下载器，并使用 Plex、Jellyfin、Emby 或 Silo 播放。HolyArrs 负责搜索、请求、导入、命名和片库状态；下载器负责传输文件，媒体服务器负责索引与播放。

`/config` 卷保存 SQLite 数据库、设置、日志和备份。`holyarrs.key` 位于这个卷中，用于加密已保存的密码和 API Key。备份不包含主密钥，请从 **Settings > Backups** 下载密钥包并单独保存。主密钥丢失后，已加密凭据无法恢复；`/config` 丢失后，所有者账号、设置、片库元数据和备份历史也会一并丢失。

## 扩缩容

模板固定一个 StatefulSet 副本，并把 Sealos 最小和最大副本数都设为 `1`。SQLite 与 ReadWriteOnce 卷采用单写入模型，多副本会同时打开同一组数据库文件，因此受支持的扩缩容路径是纵向调整：页面加载、元数据刷新、导入或多个用户增加负载时，在 StatefulSet 资源卡片上提高 CPU 和内存。

实测配置使用 `500m` CPU 和 `256Mi` 内存，60 秒采样峰值为 `230m` 和 `103Mi`，为元数据页面与片库更新保留了 CPU 余量。`128Mi` 内存档位达到 `111Mi`，并把 CPU 推到 `426m`，因此这个工作负载至少保留 `256Mi`。启用多个插件或导入较大片库时，可以把内存限制提高到 `512Mi`。

`/config` 和 `/media` 两份卷均为 1Gi，可以分别扩容。配置卷增长较慢；媒体卷应按实际片库和下载缓存规划容量。更大的媒体收藏可以在 StatefulSet 中增加 PersistentVolumeClaim 挂载，同时保留两份起步卷用于配置和初始目录。

## 故障排查

### 首次初始化返回 HTTP 403

响应会列出被拒绝的主机名。确认 `HOLYARRS_ALLOWED_HOSTS` 包含精确的公网主机名，并且与 Ingress 主机名一致。该值使用仅含主机名的形式 `<app_host>.<Sealos 域名>`，不包含协议和端口。修改自定义域名后，重启 StatefulSet 并重试浏览器操作。

### 所有者账号已被其他访问者创建

全新实例的第一位访问者会成为所有者。发生这种情况时，在 Pod 内运行 `/holyarrs reset-owner` 替换账号并注销所有会话：

```bash
kubectl exec -it -n <namespace> <app-name>-0 -- /holyarrs reset-owner
```

完成重置后立即创建目标所有者账号，并在初始化完成前限制公网地址的访问范围。

### Add to Library 提示没有可用文件夹

打开 **Settings > Library folders**，为对应作品类型添加文件夹。Movies 使用 `/media/movies`，Shows 使用 `/media/tv`，Music 使用 `/media/music`。确认 `/media` PVC 已 Bound，`prepare-media` 初始化容器已完成。文件夹必须先存在于容器内，HolyArrs 才会接受该路径。

### 作品一直停留在 Missing 或找不到剧集

HolyArrs 需要下载器和至少一个 Source 才能搜索资源。打开 **Settings > Downloads**，连接 qBittorrent、SABnzbd 或其他受支持的客户端；打开 **Settings > Sources**，添加 Prowlarr、Jackett 或 Torznab、Newznab 索引器。确认 Pod 可以访问外部服务，并核对 API Key。

### 媒体卷容量不足

起步 `/media` 卷为 1Gi。请从 StatefulSet 卷配置或 Sealos 卷卡片扩容，文件系统没有自动刷新时重启 Pod。正式媒体库通常需要数十到数百 GB，请在添加作品前按片库和下载缓存规划容量。

### 已保存的密码或 API Key 失效

`holyarrs.key` 负责加密已保存凭据，并且不包含在备份中。把原始密钥文件恢复到 `/config`，然后重启 Pod。主密钥丢失时，需要重新填写受影响的下载器、索引器、通知和媒体服务器凭据。请从 **Settings > Backups** 下载密钥包并单独保管。

### Pod 因内存不足被终止

应用在一个容器中运行 Web 服务、元数据缓存、调度器和 SQLite。实测 `256Mi` 档位峰值为 `103Mi`；更低的内存档位提高了 CPU 压力。把内存限制保持在 `256Mi`，较大片库或大量插件场景提高到 `512Mi`。修改 CPU 前先检查容器重启次数和最近一次终止原因。

### 重新部署后公网主机名发生变化

模板从生成的 `app_host` 派生 Ingress 主机名、App URL 和 `HOLYARRS_ALLOWED_HOSTS`。使用自定义域名时，请同步修改这三处配置。配置不一致会导致保存时主机名被拒绝、App 快捷方式指向错误地址或 TLS 主机名错误。

### 获取帮助

- [HolyArrs 首次运行指南](https://docs.holyarrs.com/start/first-run/)
- [HolyArrs 故障排查](https://docs.holyarrs.com/help/troubleshooting/)
- [HolyArrs 环境变量](https://docs.holyarrs.com/reference/env-vars/)
- [HolyArrs GitHub Issues](https://github.com/HolyArrs/HolyArrs/issues)
- [HolyArrs 社区](https://community.holyarrs.com/)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

HolyArrs 使用 [GNU Affero General Public License v3.0](https://github.com/HolyArrs/HolyArrs/blob/main/LICENSE) 许可证。本 Sealos 模板使用 templates 仓库许可证。
