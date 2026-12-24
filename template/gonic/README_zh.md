# 在 Sealos 上部署和托管 Gonic

Gonic 是一款用 Go 编写的轻量自托管音乐流媒体服务器。它实现 Subsonic API，扫描本地音乐库，使用镜像内置的 ffmpeg 实时转码，并提供精简的 Web 管理后台。本 Sealos 模板运行 Gonic 0.23.0，为应用数据和音乐分别挂载 1Gi 持久卷，并提供托管 HTTPS 访问。

![Gonic Web 管理后台](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/gonic/website-screenshot.webp)

## 关于 Gonic 托管

Gonic 以一个 StatefulSet 运行，包含一个 Go 容器和一个短时 BusyBox 初始化任务。服务监听 `4747` 端口，SQLite 数据库、封面、转码缓存、播放列表和播客数据保存在 `/data`，音频文件从 `/music` 读取。初始化任务会在服务启动前以容器用户身份创建缓存、播放列表和播客目录。

首次启动会创建上游默认凭据为 `admin` / `admin` 的管理员账号。Web 后台负责用户、扫描、播放列表、播客、Last.fm 集成和转码设置；Subsonic 客户端使用同一个 HTTPS 域名和各自的用户名密码。

实测中 Pod 零重启达到 Ready，成功索引一张单曲测试专辑，Subsonic 的 `ping` 和 `getIndexes` 接口均返回正常，删除并重建 Pod 后音乐库保持完整。空闲资源占用约为 `1m` CPU 和 `33Mi` 内存。

## 常见使用场景

- **个人音乐流媒体**：维护私有音乐库，通过 Subsonic API 在手机、平板和桌面客户端上播放。
- **Subsonic 客户端后端**：让 Airsonic Refix、Amperfy、Symfonium、DSub、Jamstash、Strawberry 等兼容客户端连接同一个服务器。
- **家庭共享曲库**：为不同成员创建独立 Gonic 用户，各自保留播放列表和转码偏好。
- **格式转换**：为带宽受限的客户端输出 MP3，同时在库中保留 FLAC 母版。
- **播客与播放列表中心**：把播客订阅和 M3U 播放列表与音乐收藏放在一起管理。

## Gonic 托管依赖

- 一个至少具备 256Mi 内存和 2Gi 持久存储（两个卷合计）的 Sealos 工作空间。
- 复制到 `/music` 卷的音频文件，按每张专辑一个目录组织。
- 用于播放的 Subsonic 兼容客户端；镜像内置的 Web 后台用于管理。
- 无需外部数据库、Redis、对象存储或消息队列。

### 部署依赖

- [Gonic GitHub 仓库](https://github.com/sentriz/gonic) - 源码、版本发布和功能列表
- [Gonic Docker Hub 镜像](https://hub.docker.com/r/sentriz/gonic) - 本模板使用的官方镜像
- [Gonic 安装 Wiki](https://github.com/sentriz/gonic/wiki/installation) - Docker 运行示例和配置说明
- [Subsonic API 文档](https://www.subsonic.org/pages/api.jsp) - 兼容客户端使用的协议参考
- [ffmpeg](https://ffmpeg.org/) - 镜像内置的转码引擎
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **Gonic StatefulSet**：单副本，运行 Go 服务和 Web 后台，监听 `4747` 端口，Subsonic 接口位于 `/rest`。
- **prepare-data 初始化容器**：BusyBox 任务，每次启动前创建 `/data/cache`、`/data/playlists` 和 `/data/podcasts`。
- **数据卷**：1Gi 卷挂载到 `/data`，保存 `gonic.db`、封面、转码缓存、播放列表和播客文件。
- **音乐卷**：1Gi 卷挂载到 `/music`，保存音频库；扫描时排除 `lost+found` 目录。
- **Service**：ClusterIP 的 `80` 端口转发到 Gonic HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，请求体上限 32Mi，代理超时 300 秒，静态资源缓存 30 天。
- **App 入口**：打开 Gonic 根路径，自动跳转到 `/admin/home` 管理后台。

**配置：**

- **镜像**：`sentriz/gonic:v0.23.0`，内置 ffmpeg 8.1.2 和 mpv
- **HTTP 端口**：`4747`
- **音乐路径**：`/music`
- **数据库**：`/data/gonic.db`
- **缓存路径**：`/data/cache`
- **播放列表路径**：`/data/playlists`
- **播客路径**：`/data/podcasts`
- **启动扫描**：`GONIC_SCAN_AT_START_ENABLED=true`
- **文件监听**：`GONIC_SCAN_WATCHER_ENABLED=true`
- **排除路径**：`GONIC_EXCLUDE_PATTERN=lost\+found`
- **转码缓存**：`GONIC_TRANSCODE_CACHE_SIZE=512`（MB）
- **时区**：`TZ=Asia/Shanghai`
- **初始管理员**：`admin` / `admin`，在 `/admin/change_password?user=admin` 页面修改
- **健康检查**：`GET /ping`，用于启动、就绪和存活探针
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/`
- **安全上下文**：以 UID `1000`、GID `1000` 运行，移除全部 Linux capabilities，禁用权限提升，并启用 `RuntimeDefault` seccomp 配置

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gonic | 50m | 500m | 25Mi | 256Mi | 1Gi + 1Gi |
| prepare-data（初始化） | 50m | 500m | 12Mi | 128Mi | - |

以上为实测配置。Pod 零重启达到 Ready，默认管理员可以登录，一个测试 MP3 生成了 1 张专辑、1 位艺术家和 1 首曲目，Subsonic 的两个接口均返回 `status: ok`，删除 Pod 后数据库和音乐仍然保留。空闲资源占用约为 `1m` CPU 和 `33Mi` 内存。

## 为什么在 Sealos 上部署 Gonic？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个界面提供 Gonic 所需的计算、存储、网络和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、两个持久卷、Service、Ingress 和 App 入口。
- **独立存储**：音乐库放在单独卷上，数据库维护不影响音频文件。
- **自动 HTTPS**：分配托管公网域名和 TLS 证书，手机和桌面客户端可直接连接。
- **资源可控**：随着曲库和听众增长，在资源卡片中调整 CPU 和内存。
- **数据持久**：数据库和音乐都保存在持久卷上，Pod 重启和更新后仍然保留。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看日志、事件和资源使用情况。

## 部署指南

1. 打开 [Gonic 模板](https://sealos.io/products/app-store/gonic)，点击 **Deploy Now**。
2. 确认自动生成的应用名称，使用默认资源配置部署。
3. 等待 2-3 分钟，直到 Pod 就绪且 HTTPS 证书签发完成。
4. 打开 App 卡片进入管理后台。
5. 使用 `admin` / `admin` 登录，并立即修改密码。

### 首次登录

Gonic 首次启动会使用上游默认的 `admin` / `admin` 创建管理员账号。登录后点击管理首页的 **change password** 链接，或直接打开 `/admin/change_password?user=admin`，在对公网开放前设置强密码。

Gonic 不提供邮件找回密码。管理员密码丢失时，把 StatefulSet 缩容到零，备份并删除 `/data/gonic.db`，然后重新启动：Gonic 会重建数据库和默认 `admin` 账号，下一次扫描会重建音乐库元数据。`/data/playlists` 下的播放列表文件仍保留在卷上。

### 添加音乐

把音频文件复制到 `/music` 卷。运行中的 Pod 可以使用 `kubectl cp ./Album <pod>:/music/`；大批量导入时，建议把音乐 PVC 挂载到临时辅助 Pod 再复制文件。每张专辑单独一个目录，同一专辑的所有曲目放在同一目录，这是 Gonic 的目录和专辑视图要求。

上传后打开管理后台，点击 **scan (i)** 执行增量扫描。统计面板会显示已索引的目录、专辑、艺术家、专辑艺术家和曲目数量。文件监听器也会自动发现新文件。

### 连接 Subsonic 客户端

服务器地址填写部署得到的 HTTPS 域名，例如 `https://gonic-xxxxxxxx.sealoshzh.site`，用户名和密码使用 Gonic 账号。多数客户端会自动追加 `/rest`；原始 API 地址为 `https://<host>/rest/ping.view`。支持新认证方式的客户端可以使用 salt 和 token；用户名密码认证同样可用。

## 使用 Gonic

`/admin/home` 管理后台展示音乐库统计、最近扫描记录和当前服务版本。在同一页面可以启动增量或全量扫描、管理用户、编辑播放列表、配置播客、设置 Last.fm API Key，以及调整每个用户的显示偏好。

转码由镜像内的 ffmpeg 执行，结果缓存在 `/data/cache`，受 512 MB 转码缓存设置约束。多个用户可以各自选择不同码率，缓存由所有客户端共享。镜像包含 mpv，支持 jukebox 服务端播放；本模板保持关闭，需要时设置 `GONIC_JUKEBOX_ENABLED=true` 启用。

## 扩缩容

Gonic 使用单个 SQLite 数据库，两个卷都是 ReadWriteOnce，因此模板固定运行一个副本。大规模扫描或转码压力较高时，纵向提高 CPU 限制；多客户端并发播放时提高内存限制。在 Deployment 资源卡片中调整资源配置，Pod 会用新值重启。

音乐卷按 App Store 存储策略从 1Gi 起步。曲库超出容量时，在支持卷扩容的存储类上通过卷面板提高 `vn-music` PVC 的请求容量，或清理不再使用的文件来控制占用。转码缓存与数据库共享 `/data`，大量转码期间需要关注剩余空间。调整存储前先创建卷快照。

## 故障排查

### 管理后台拒绝 `admin` / `admin`

默认密码只在后台修改之前有效。当前密码未知时，停止 StatefulSet，备份并删除 `/data/gonic.db`，再重新启动即可恢复默认账号。下一次扫描会重建音乐库元数据，`/music` 上的音频文件不受影响。

### 上传文件后音乐库仍为空

确认文件位于 `/music` 内，并遵守专辑目录规则：同一专辑的曲目放在同一目录，每张专辑单独一个目录。在管理后台点击 **scan (i)**，同时查看 Pod 输出中的扫描日志。卷挂载路径错误或音频标签无法读取时，文件存在也会得到空索引。

### Web 后台启动前 Pod 崩溃

先查看初始化容器日志：`kubectl logs <pod> -c prepare-data`。该任务需要能够创建 `/data/cache`、`/data/playlists` 和 `/data/podcasts`。只读卷、磁盘已满或卷属主不匹配时，初始化任务之后的 Gonic 进程会失败，主容器日志会出现 `permission denied` 或磁盘空间错误。

### 某首曲目转码失败

镜像已内置 ffmpeg，失败通常来自源文件或目标输出格式。查看 Gonic 日志中的 ffmpeg 命令和错误行，在本地确认文件可以播放，再换一个客户端码率重试。达到 512 MB 缓存上限时，清理 `/data/cache` 中的旧文件可以释放空间。

### 音乐卷空间不足

模板为 `/music` 请求 1Gi。通过卷面板扩容 `vn-music` PVC，然后在 Pod 内确认文件系统容量已更新。同时保持 `/data` 上的转码缓存有余量；即使音乐卷还有空间，数据卷写满也会让扫描和数据库写入停止。

### 获取帮助

- [Gonic Wiki](https://github.com/sentriz/gonic/wiki)
- [Gonic GitHub Issues](https://github.com/sentriz/gonic/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Gonic 采用 [GNU General Public License v3.0](https://github.com/sentriz/gonic/blob/master/LICENSE)。本模板是独立部署定义，与 Gonic 项目无隶属关系，也未获得其背书。本 Sealos 模板遵循 templates 仓库许可证。
