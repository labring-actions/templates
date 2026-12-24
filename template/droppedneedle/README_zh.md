# 在 Sealos 上部署和托管 DroppedNeedle

DroppedNeedle 是一个自托管的音乐请求、下载编排、媒体库管理与播放服务，可检索 MusicBrainz，通过你自有的 slskd、SABnzbd、NZBGet、Deemix 或插件下载源获取音乐，并通过 Web 播放器及 Subsonic、Jellyfin 兼容应用提供播放。本 Sealos 模板以单副本 StatefulSet 运行 DroppedNeedle v3.4.0，配置五个持久卷、公网 HTTPS、首次启动管理员初始化，以及用于后台更新的服务器推送事件。

![DroppedNeedle 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/droppedneedle/website-screenshot.webp)

## 关于 DroppedNeedle 托管

DroppedNeedle 为个人、家庭或小型社区提供私有的音乐请求与整理工作区。用户可以搜索 MusicBrainz 目录，请求整张专辑或单曲，复核候选结果，并通过自有下载客户端完成下载。服务会校验文件，结合 MusicBrainz 与 AcoustID 识别曲目，可选执行媒体库管理预览，发现新发行内容，并在浏览器或兼容的移动端、桌面端播放器中播放音乐。

本模板将摘要固定的官方 DroppedNeedle v3.4.0 容器部署为一个 StatefulSet、一个 ClusterIP Service、一个根路径 TLS Ingress、一个 Sealos App 入口和五个 1Gi ReadWriteOnce 持久卷。DroppedNeedle 监听 HTTP 端口 `8688`，通过 `https://<app-host>.<Sealos 域名>` 提供 Web UI 与 API，并把 SQLite 数据库、备份、封面缓存、加密密钥、插件、投放导入暂存文件与媒体库保存在持久存储中。模板不创建外部数据库、Redis、消息代理或对象存储桶。

下载客户端与媒体服务器由你单独运行，并在 Web UI 中连接。线上验证将 `/data/music` 配置为媒体库目录，上传 WAV 文件并执行增量扫描，确认识别出一张专辑、一位艺人和一首曲目。实际请求还依赖你自有的 slskd、SABnzbd、NZBGet 或 Deemix 实例，以及对元数据和封面提供方的出站 HTTPS 访问。

## 常见使用场景

- **个人音乐请求工作台**：搜索 MusicBrainz、请求专辑或曲目，并在单一私有面板中跟踪下载。
- **自托管媒体库整理**：扫描已有音乐，通过 MusicBrainz 与 AcoustID 识别发行版本，预览标签与封面修改，并复核不确定的匹配。
- **多用户媒体库**：为家庭成员或朋友分配 Admin、Trusted 或 User 角色，使用审批队列和共享播放列表。
- **移动端与大屏播放**：向 Symfonium、Finamp、Feishin、Jellyify、Manet、Music Assistant 等应用提供 OpenSubsonic 与 Jellyfin 兼容端点。
- **私有发现与收听**：生成每周精选、每日混合、电台、播放列表、歌词、听歌记录和播放历史，并将媒体库保留在自己的服务器上。

## DroppedNeedle 托管依赖

模板包含全部 DroppedNeedle 应用组件：一个 StatefulSet、一个应用容器、一个 ClusterIP Service、一个 TLS Ingress、一个 Sealos App 入口，以及分别挂载到 `/app/config`、`/app/cache`、`/app/plugins`、`/app/imports` 与 `/data` 的五个 1Gi ReadWriteOnce 存储声明。部署、管理员初始化、本地媒体库扫描和浏览器播放无需外部数据库、缓存、消息代理、对象存储桶或 SMTP 提供方。

下载请求需要一个由你运行并在 **Settings → Download Client** 中连接的外部下载客户端：slskd、搭配 Newznab 索引器或 Prowlarr 的 SABnzbd 或 NZBGet、Deemix，或已安装的插件。容器需要出站 HTTPS 访问 MusicBrainz、Cover Art Archive、ListenBrainz、AcoustID 及可选元数据提供方，以完成目录检索、匹配、封面和发现功能。线上验证中，部分提供方出现临时超时并写入日志，同时本地媒体库扫描与应用其余功能保持可用。

### 部署依赖

- [DroppedNeedle 官网](https://droppedneedle.com/) - 官方产品网站、功能概览与部署入口
- [DroppedNeedle GitHub 仓库](https://github.com/DroppedNeedle/DroppedNeedle) - 源码、发布版本、问题跟踪与文档
- [DroppedNeedle v3.4.0 快速开始](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/README.md#quick-start) - 官方 Docker Compose、首次运行、媒体库与客户端连接指南
- [官方 Docker Compose 示例](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docker-compose.example.yml) - 推荐端口、卷、环境变量与可选 slskd sidecar
- [官方 Dockerfile](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/Dockerfile) - 上游镜像构建、暴露端口与内置运行时
- [Docker Hub 镜像](https://hub.docker.com/r/droppedneedle/droppedneedle) - 已发布的 `droppedneedle/droppedneedle` 镜像与标签
- [配置指南](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/configuration.md) - 环境变量、持久化目录、权限与设置位置
- [下载客户端指南](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/download-clients.md) - slskd、SABnzbd、NZBGet、Deemix 与投放导入
- [账号与登录指南](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/accounts-and-sign-in.md) - 角色、首管理员初始化、恢复码、OIDC 与应用密码
- [连接音乐应用](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/connect-your-app.md) - OpenSubsonic 与 Jellyfin 兼容服务器地址及应用密码
- [反向代理与安全](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/reverse-proxy-and-security.md) - 可信代理、公开地址、HSTS 与内容安全策略
- [备份与恢复](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/backups-and-restore.md) - 应用内备份、恢复命令与加密密钥
- [故障排查指南](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/troubleshooting.md) - 下载、反向代理、磁盘空间、登录与启动问题
- [DroppedNeedle GitHub Issues](https://github.com/DroppedNeedle/DroppedNeedle/issues) - 上游问题反馈与支持
- [Sealos 文档](https://sealos.io/docs) - Kubernetes、网络、持久化存储、Canvas 与资源管理指南

## 实现细节

**架构组件：**

- **DroppedNeedle StatefulSet（`${{ defaults.app_name }}`）**：单副本，`revisionHistoryLimit: 1`，`serviceName: ${{ defaults.app_name }}`，Launchpad 最小与最大副本注解固定为 `1`。Pod 关闭 ServiceAccount 令牌挂载，使用 `fsGroup: 1000` 与 `OnRootMismatch`，启用 `RuntimeDefault` seccomp，并挂载全部五个存储声明。
- **应用容器（`${{ defaults.app_name }}`）**：以非 root UID/GID `1000:1000` 运行摘要固定的官方 DroppedNeedle v3.4.0 镜像，监听 `8688/tcp`，执行数据库迁移与后台任务，提供 Web UI 与 API，运行本地扫描，并通过 `/api/v3/events/stream` 推送实时更新。容器使用 `GET /health` 完成 startup、readiness 与 liveness 检查。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service，暴露 `80/tcp` 并转发到容器的 `http` 端口（`8688/tcp`）。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，将 HTTP 重定向到 HTTPS，把 `/` 路由到应用 Service，允许最大 `32m` 请求体，设置 64k 客户端与代理缓冲区及扩大的请求头缓冲区，关闭代理缓冲，使用 HTTP/1.1 上游代理，配置 300 秒读写超时，并为常见图片与脚本资源配置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：一个 `app.sealos.io/v1` 链接，可从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **持久卷 `vn-appvn-config`**：位于 `openebs-backup` 的 1Gi ReadWriteOnce PVC，挂载到 `/app/config`。它保存用于封装已存密钥的 `data_enc.key`。
- **持久卷 `vn-appvn-cache`**：位于 `openebs-backup` 的 1Gi ReadWriteOnce PVC，挂载到 `/app/cache`。它保存 `library.db`、数据库备份、撤销副本、封面艺术、元数据缓存与提供的 Web UI。
- **持久卷 `vn-appvn-plugins`**：位于 `openebs-backup` 的 1Gi ReadWriteOnce PVC，挂载到 `/app/plugins`。它在 Pod 替换后保留已安装插件。
- **持久卷 `vn-appvn-imports`**：位于 `openebs-backup` 的 1Gi ReadWriteOnce PVC，挂载到 `/app/imports`。它暂存等待匹配的上传文件。
- **持久卷 `vn-data`**：位于 `openebs-backup` 的 1Gi ReadWriteOnce PVC，挂载到 `/data`。它保存共享媒体父目录，包括已验证的媒体库目录 `/data/music` 和配置的 slskd 完成目录 `/data/slskd/complete`。

**配置：**

- **镜像**：`docker.io/droppedneedle/droppedneedle:v3.4.0@sha256:1c49c2fffedd530b65535983c063623347306093637f248334389d7b5c112fa9`，固定为 DroppedNeedle v3.4.0。
- **生成的默认值**：`app_name` 与 `app_host` 使用 `droppedneedle-<random>` 模式，可在部署时修改。
- **模板输入**：无。首个管理员、媒体库目录、下载客户端、角色和应用设置均在部署后通过应用界面配置。
- **公开与内部 URL**：公网入口为 `https://<app_host>.<Sealos 域名>`，由 `app_host` 与 Sealos 域名生成并写入 App 入口。容器绑定 `0.0.0.0:8688`；Service 在集群内部暴露端口 `80`；根路径 Ingress 终止 TLS 并转发 HTTP、API 与 SSE 流量。
- **运行时设置**：`TZ=Asia/Shanghai`、`PUID=1000`、`PGID=1000`、`UMASK=027`、`PORT=8688`、`BIND_HOST=0.0.0.0`、`TRUSTED_PROXY_IPS=*`、`LOG_LEVEL=INFO` 与 `SLSKD_DOWNLOADS_PATH=/data/slskd/complete`。
- **持久化与首次启动行为**：DroppedNeedle 在 `/app/config` 创建 `data_enc.key`，在 `/app/cache/library.db` 初始化 SQLite，执行数据库迁移，并从 `/app/cache/static` 提供 Web UI。线上验证确认启动日志记录了迁移完成与 `serving the web UI root=/app/cache/static`。
- **健康探针**：startup、readiness 与 liveness 探针均调用端口 `8688` 上的 `GET /health`。startup 每 5 秒检查一次并允许连续失败 60 次，readiness 每 10 秒检查一次并允许连续失败 6 次，liveness 每 30 秒检查一次并允许连续失败 3 次。
- **安全上下文**：Pod 以非 root UID/GID `1000:1000` 运行，设置 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`automountServiceAccountToken: false`，禁用权限提升并移除全部 Linux capabilities。
- **管理员初始化**：全新实例的 `/api/v3/auth/setup/status` 返回 `{"setup_required":true,"code_required":false}`，并通过 `/setup` 创建首个管理员。初始化完成后状态变为 `setup_required: false`，再次访问 `/setup` 会跳转到 `/login`。模板不预置默认管理员凭据。
- **实时更新与反向代理行为**：打开的标签页与 `/api/v3/events/stream` 保持长连接，用于接收正在播放、扫描进度与下载更新。Ingress 关闭代理缓冲，使用 HTTP/1.1 与 300 秒超时。线上验证确认已认证响应返回 HTTP `200`、`text/event-stream`、`x-accel-buffering: no`，并收到 `stream.hello`、`downloads.changed` 与 `activity.changed` 事件。
- **下载与发现集成**：DroppedNeedle 通过 HTTP API 连接 slskd，并支持 SABnzbd、NZBGet、Deemix、Newznab 索引器、Prowlarr、插件与投放导入。目录搜索、识别、封面、歌词与发现功能使用 MusicBrainz、Cover Art Archive、ListenBrainz、AcoustID 等出站 HTTPS 提供方，也可选接入 Plex、Jellyfin、Navidrome、Last.fm、Spotify、YouTube、Ticketmaster 与 Skiddle。
- **媒体库行为**：已验证的媒体库根目录 `/data/music` 以 `Sealos Music` 标签保存；上传的 16KB WAV 文件经增量扫描识别为一张专辑、一位艺人和一首曲目，格式检测为 WAV。除非用户预览并明确应用媒体库管理规则，DroppedNeedle 不会重命名或重新标记已有文件。
- **反向代理信任**：`TRUSTED_PROXY_IPS=*` 信任 Sealos Ingress 层提供的浏览器 Host 与转发协议头。若在 Sealos Ingress 之前再部署一层反向代理，请保留 `Host`、`X-Forwarded-Proto`，并为 `/api/v3/events/stream` 关闭响应缓冲。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| DroppedNeedle 应用容器 | 100m | 1 | 12Mi | 128Mi | `/app/config` 使用 1Gi，`/app/cache` 使用 1Gi，`/app/plugins` 使用 1Gi，`/app/imports` 使用 1Gi，`/data` 使用 1Gi |

2026-12-16 的 Sealos 线上验证覆盖了冷启动、首管理员初始化、退出与重新登录、媒体库目录配置、WAV 增量扫描、保存设置、已认证 SSE 流和 72 秒稳定窗口。`500m / 128Mi` 档位在 OOM 为 0、内存约 `106Mi` 的情况下完成了全部流程，但累计 CFS 节流周期为 `13/81`（`16.0%`），超过 10% 的 CPU 验收门槛。最终 `1 / 128Mi` 限制搭配 `100m / 12Mi` 请求，在容器启动约 2 秒后进入 Ready，累计 CFS 节流周期为 `5/459`（`1.09%`），cgroup 内存峰值约 `106Mi`，重启与 OOM 均为 0。

## 为什么在 Sealos 上部署 DroppedNeedle？

- **一键部署完整栈**：通过一个模板创建 StatefulSet、Service、TLS Ingress、App 入口与五个持久卷。
- **托管公网 HTTPS**：获得 Sealos 主机名与证书，为浏览器播放器、API 和长连接 SSE 更新做好准备。
- **持久化自托管状态**：在 Kubernetes 持久卷上保留加密密钥、SQLite 数据库、备份、插件、导入文件和媒体库。
- **Kubernetes 原生运维**：在 Sealos Canvas 中检查 StatefulSet、Pod、Service、Ingress 与 PVC。
- **按需使用资源**：随着媒体库和用户数量增长，通过资源卡调整 CPU、内存与存储。
- **安全导向的默认配置**：使用摘要固定镜像、非 root 运行、移除 capabilities、禁用权限提升、启用 seccomp、关闭 ServiceAccount 令牌挂载，并由平台管理 TLS。
- **Canvas 与 AI 对话**：在 Sealos 工作区中查看容器健康、日志、资源用量、SSE 行为与存储占用。
- **可移植的音乐生态**：将同一媒体库提供给 Web 播放器、桌面应用、移动端 Subsonic 客户端、Jellyfin 应用和家庭自动化音乐服务器。

## 部署指南

1. 打开 [DroppedNeedle 模板](https://sealos.io/products/app-store/droppedneedle) 并点击 **Deploy Now**（立即部署）。
2. 保留自动生成的 `app_name` 与 `app_host`，或填写有效替代值。本模板无需额外输入，直接提交部署。
3. 典型部署在 2-3 分钟内完成；首次镜像拉取可能更久。部署后打开 Canvas 查看 StatefulSet、Pod、PVC、Service、Ingress 与容器日志。
4. 等待 Pod 显示 `1/1 Running`、五个 PVC 均显示 `Bound`，并确认重启次数保持为 0。打开 `https://<app-host>.<Sealos 域名>`，确认 DroppedNeedle 进入管理员初始化页面。
5. 在 `/setup` 创建首个管理员，设置至少八位的强密码，然后完成或跳过引导检查清单。
6. 退出登录并在 `/login` 重新登录以确认凭据有效。在 **Settings → Users** 添加其他用户，并分配 Admin、Trusted 或 User 角色。
7. 打开 **Settings → Library**，添加 `/data/music` 媒体库目录并点击 **Scan for changes**。若目录为空，请先上传或放入音频文件。
8. 打开 **Settings → Download Client**，连接外部 slskd、SABnzbd、NZBGet 或 Deemix 服务，然后点击 **Test connection** 并保存。
9. 在依赖该部署管理正式媒体库前，通过 Canvas 检查容器日志、资源卡、SSE 连通性与 PVC 用量。

## 登录与首次访问

公网入口为 `https://<app-host>.<Sealos 域名>`。全新部署没有预置账号，首位访问者在 `/setup` 创建管理员，该账号获得 Admin 角色。线上验证使用此流程完成管理员创建、引导流程、媒体库目录配置、设置保存、退出登录及通过 `/login` 重新登录。

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>/setup`。
2. 设置管理员用户名和至少八位的密码，然后提交表单。
3. 完成或跳过引导清单；该清单会检查常见本地客户端路径与已挂载的媒体库目录。
4. 打开 **Settings → Library**，添加 `/data/music`，然后执行 **Scan for changes**。
5. 从账号菜单退出登录，并在 `/login` 重新登录以验证凭据。
6. 在 **Settings → Users** 添加其他用户。Admin 管理设置并审批 User 请求；Trusted 用户管理内容整理与投放导入；User 提交需等待审批的请求。

管理员可在 **Settings → Users** 为其他账号生成一次性密码恢复码。恢复码有效期为 15 分钟，在登录页的 **Forgot password?** 中输入。

若没有管理员能够登录，请停止服务，并针对相同的 `/app/config` 与 `/app/cache` 卷运行上游恢复工具，例如：

```bash
droppedneedle-tool recovery-code --list-admins
droppedneedle-tool recovery-code <username>
```

该命令在 DroppedNeedle 运行期间会拒绝执行。在 Kubernetes 中，可先将 StatefulSet 缩容至 0，使用相同镜像与 PVC 启动临时 Pod 执行命令，随后将 StatefulSet 恢复为 1 个副本。生成的恢复码有效期为 15 分钟，仅可使用一次，并在 `/login` 的 **Forgot password?** 中使用。任何能访问数据卷的人都能执行该命令，请像保护凭据一样保护 `/app/config` 与 `/app/cache`。

## 使用 DroppedNeedle

- **配置下载客户端**：打开 **Settings → Download Client**，添加外部 slskd、SABnzbd、NZBGet 或 Deemix 实例。保存前点击 **Test connection**。模板不包含下载客户端容器。
- **建立媒体库**：在 **Settings → Library** 添加 `/data/music`，放入音频文件并点击 **Scan for changes**。已验证的增量扫描将 WAV 文件识别为一张专辑、一位艺人和一首曲目。
- **请求音乐**：在顶部搜索栏检索目录，打开艺人或专辑并选择 **Request**。已批准的下载会显示在 Downloads 页面，并通过 `/api/v3/events/stream` 实时更新。
- **管理标签与封面**：打开 **Settings → Library** 配置 Library Management 规则，预览文件与标签变更，并在复核后应用或撤销。
- **发现与播放**：使用 Home、Discover、媒体库浏览、播放列表、Daily Mixes、电台与队列播放器。即使外部推荐提供方暂时超时，已登录用户仍可使用播放与媒体库统计功能。
- **使用外部播放器**：在 **Settings → Connect Apps** 开启 OpenSubsonic 与 Jellyfin 兼容 API，在 **Profile → Connect Apps** 创建应用密码，并在播放器中输入 `https://<app-host>.<Sealos 域名>/subsonic` 或 `/jellyfin`。
- **健康与 API 检查**：`GET /health` 返回 HTTP `200`。匿名访问 `GET /api/v3/library/stats` 与 `/api/v3/events/stream` 返回 HTTP `401`；不存在的 API 路由返回 HTTP `404`。已认证 SSE 返回 `text/event-stream` 与 `x-accel-buffering: no`。
- **备份与恢复**：打开 **Settings → Backups** 使用应用内备份控制，并一起保留 `/app/config/data_enc.key`、`/app/cache/backups` 与 `/data`。读取备份数据库必须使用对应的加密密钥。

## 扩缩容

请将 DroppedNeedle StatefulSet 保持在单个副本。应用使用位于 `/app/cache/library.db` 的单个 SQLite 数据库以及五个 ReadWriteOnce 卷（`/app/config`、`/app/cache`、`/app/plugins`、`/app/imports` 与 `/data`），多个副本无法安全共享同一持久状态。Launchpad 的最小与最大副本注解固定为 `1`，与该拓扑保持一致。

通过容器资源卡进行纵向扩容，并保持数值符合 Sealos 资源阶梯。经过验证的配置为请求 `100m / 12Mi`、限制 `1 / 128Mi`。`500m` CPU 限制可完成功能流程且 OOM 为 0，但累计 CFS 节流达到 `16.0%`；`1` 核将节流降至 `1.09%`，内存峰值约 `106Mi`。调整资源后，请重新执行冷启动、登录、扫描与至少 60 秒稳定检查，并观察 `kubectl top`、`/sys/fs/cgroup/cpu.stat`、OOM 事件与重启次数。

随着媒体库、封面缓存和备份增长，请先扩展 1Gi 的 `vn-data` 存储声明，再按需扩展 `vn-appvn-cache`。只有当插件数量较多或待处理上传文件较大时，才需要扩大 plugins 与 imports 声明；`vn-appvn-config` 只保存小型加密密钥。存储类需要支持卷扩容，也可以创建更大的替代存储声明，并在切换 StatefulSet 前恢复数据。

## 故障排查

### 保存操作返回 `403 Origin not allowed` 或登录 Cookie 异常

DroppedNeedle 只接受来自它所认为的公开地址的写操作。Sealos Ingress 会提供浏览器 Host 与转发协议头，模板设置 `TRUSTED_PROXY_IPS=*` 以信任这些请求头。若增加额外反向代理或会改写、隐藏 HTTPS 的自定义域名，请保留 `Host` 与 `X-Forwarded-Proto`。保存仍被拒绝时，打开 **Settings → Security → Public address** 并输入浏览器地址栏中的精确地址，例如 `https://<app-host>.<Sealos 域名>`。若所有写操作都被拒绝而无法在 UI 中保存，请停止服务，针对相同卷运行 `droppedneedle-tool public-address https://<app-host>.<Sealos 域名>`，然后重启。

### 实时更新停止，刷新页面后才恢复

Web UI 与 `/api/v3/events/stream` 保持一条长连接。模板 Ingress 关闭代理缓冲，使用 HTTP/1.1，并配置 300 秒读写超时。请检查 Service、Ingress 与 Pod，再检查已认证流和日志：

```bash
kubectl get pod,service,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> --tail=200
curl -i -N --max-time 5 'https://<app-host>.<Sealos 域名>/api/v3/events/stream'
```

匿名请求返回 HTTP `401`。已登录浏览器会收到 HTTP `200`、`text/event-stream`、`x-accel-buffering: no` 与初始流事件。若在 Sealos 之前增加自定义代理，请为该路由关闭响应缓冲与压缩，并保留长连接 HTTP/1.1。

### Pod 重启、发生 OOM，或日志提示磁盘空间不足

初始 `500m / 128Mi` 档位完成了全部测试操作且 OOM 为 0，但超过了 10% 的 CFS 节流门槛。经过验证的配置使用 `1` 核与 `128Mi` 内存，请求为 `100m / 12Mi`。请检查实时用量、终止原因、CPU 节流与内存事件：

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> --previous --tail=200
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

DroppedNeedle 每五分钟检查数据、缓存、导入和媒体库目录的剩余空间。由于模板中每个存储声明起始容量为 1Gi，线上验证记录了低空间警告；请随着媒体库与备份增长扩展 `vn-data` 与 `vn-appvn-cache`。数据库需要位于本地持久文件系统上，并支持 SQLite 锁定、`fsync` 与原子替换。

### MusicBrainz、封面或发现请求超时

DroppedNeedle 使用出站 HTTPS 完成目录检索、专辑匹配、封面、歌词、听歌记录与发现功能。线上验证中，部分提供方出现临时超时，同时 `/health`、登录、本地扫描、设置与 SSE 保持正常。请从 Pod 检查连通性并查看 Diagnostics：

```bash
kubectl exec -n <namespace> <app-pod> -- curl -I --max-time 10 https://musicbrainz.org/
kubectl logs -n <namespace> <app-pod> --tail=200 | grep -i -E 'timeout|provider|musicbrainz'
```

打开 **Settings → Diagnostics** 查看近期提供方失败与后台任务。外部提供方不可达时，已有本地媒体库、播放与自定义下载客户端仍可使用。仅在高频使用 MusicBrainz 且需要自定义联系地址时配置 `CONTACT_EMAIL`。

### 下载客户端已完成，但文件没有进入媒体库

DroppedNeedle 默认把文件整理到 `/data/music`，并从 `/data/slskd/complete` 读取已完成下载。在 **Settings → Download Client** 中核对客户端 URL、API 密钥和下载路径，并点击 **Test connection**；确认客户端把完成文件写到 Pod 可访问的位置。slskd 至少需要共享一个目录，Soulseek 会限制不共享内容的客户端。检查日志中的路径或权限错误：

```bash
kubectl logs -n <namespace> <app-pod> --tail=200 | grep -i -E 'slskd|download|import|permission'
kubectl exec -n <namespace> <app-pod> -- ls -la /data/music /data/slskd/complete
```

请保持 `PUID=1000`、`PGID=1000` 与 `fsGroup: 1000` 和卷所有者一致。如自定义部署修改了路径，请恢复经过验证的路径值。

### 管理员无法访问或服务拒绝启动

在 `/login` 使用 **Forgot password?**，并输入在 **Settings → Users** 生成或通过 `droppedneedle-tool recovery-code <username>` 生成的一次性恢复码。若没有管理员能够登录，请将 StatefulSet 缩容至 0，使用相同镜像以及 `/app/config`、`/app/cache` 声明启动临时 Pod 运行恢复工具，记录恢复码后再恢复为 1 个副本。恢复码在 15 分钟后过期且仅可使用一次。

若 Pod 因加密密钥错误而停止，请确认 `/app/config/data_enc.key` 存在并与 `/app/cache/library.db` 属于同一数据库。扫描 `/app/plugins` 时日志出现的 `lost+found` 属于文件系统目录项，不会影响已安装插件清单。

### 获取帮助

- [DroppedNeedle 故障排查指南](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/troubleshooting.md)
- [DroppedNeedle 配置参考](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/configuration.md)
- [DroppedNeedle GitHub Issues](https://github.com/DroppedNeedle/DroppedNeedle/issues)
- [DroppedNeedle Discord](https://discord.gg/B5suDg7gu2)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

DroppedNeedle 采用 [GNU Affero General Public License v3.0](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/LICENSE) 许可。官方容器镜像包含以 LGPL 许可的 FFmpeg，以及 Rust crates、声音分析模型与 Web UI 依赖包；镜像内的 `/usr/share/doc/droppedneedle/` 与 `/usr/share/doc/ffmpeg/` 提供许可证声明与上游源码信息。修改、再分发或通过网络提供该服务前，请阅读完整上游许可证。
