# 在 Sealos 上部署和托管 Soundsible

Soundsible 是一款自托管音乐服务，提供目录搜索、本地音乐库发现、播放列表、收藏、歌词、播客、Auto DJ 混音和多用户账号。本 Sealos 模板以单个 StatefulSet 副本运行官方固定版本 `0.51.0` 镜像，挂载五个 `1Gi` ReadWriteOnce 卷，通过 `/player/` 提供公网 HTTPS 访问，并要求填写 `admin_username` 和 `admin_password` 输入。

![Soundsible 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/soundsible/website-screenshot.webp)

## 关于托管 Soundsible

模板创建一个 Soundsible StatefulSet、一个 `bootstrap-owner-password` 初始化容器、五个位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 声明、一个 ClusterIP Service、一个 TLS Ingress、一个 ConfigMap 和一个 Sealos App 入口。Python 与 FFmpeg 应用监听 `5005` 端口，在同一个容器中提供 `/player/`、`/api/*`、健康端点和内置 Web 播放器，App 入口直接打开 `/player/`。

全部运行时状态保存在五个持久卷声明中：`/config` 保存配置、账号、会话、每用户音乐库和播放列表；`/data` 保存队列、导入任务、遥测和保留的封面资源；`/cache` 保存可重建的媒体与预览缓存；`/logs` 挂载运行时日志目录；`/music` 保存本地音乐库。镜像内置 Auto DJ 模型、FFmpeg 和编译后的 Web 播放器，模板无需外部数据库、Redis、消息队列或 ObjectStorageBucket。

Sealos 线上验证确认了首次启动引导、登录、错误密码拒绝、认证后的音乐库访问、发现设置读写、播放列表创建、密码修改与恢复、账号管理、Pod 替换后的持久化，以及主容器日志保持干净。验证期间，集群未能完成到 YouTube 的出站 HTTPS 请求：YouTube 搜索路由返回 HTTP `500`，错误为 `ConnectionResetError(104, 'Connection reset by peer')`；本地登录、音乐库、播放列表、设置和持久化仍保持正常。

## 常见使用场景

- **跨设备个人音乐中心**：通过公网 HTTPS 地址，在手机、桌面端或浏览器中串流自托管音乐库。
- **本地收藏与播放列表管理**：将播放列表、收藏、收听历史和发现偏好保存在持久存储上。
- **家庭与小团队共享收听**：在同一个共享音乐集合上创建独立的管理员与成员账号，各自保留音乐库、播放列表和队列。
- **私有实验环境媒体服务器**：使用单副本紧凑 StatefulSet 和本地音乐存储运行服务，无需外部数据库依赖。
- **集中化音乐发现与导入**：结合本地 `/music` 收藏使用播放器的发现和导入工具；音乐获取功能依赖公网出站连接。

## Soundsible 托管依赖

- 一个能够调度单个 StatefulSet 副本的 Sealos 工作区，配置 `2` CPU 和 `128Mi` 内存上限，并为五个卷声明提供 `1Gi` 持久存储。
- 五个位于 `openebs-backup` StorageClass 的 `1Gi` ReadWriteOnce 声明，分别挂载到 `/config`、`/data`、`/cache`、`/logs` 和 `/music`。
- 由 Sealos 提供并用于 TLS 终结的公网 HTTPS 主机名与通配符证书。
- 用于初始管理员账号的必填输入 `admin_username` 和 `admin_password`；`admin_password` 必须为非空值。
- 支持 JavaScript 的现代浏览器，用于打开 `/player/`。
- Pod 到 YouTube 的出站 HTTPS 访问，用于搜索和音频获取；到 Deezer 与 MusicBrainz 的访问用于元数据；到 LRCLIB 与 lrc.red 的访问用于歌词；到 Apple 的访问用于播客搜索。受地区限制或限流的 YouTube 请求可能还需要 yt-dlp Cookies 或出站代理。

### 部署依赖

- [Soundsible 官方网站](https://arzuparreta.github.io/soundsible.github.io/) - 产品概览、截图、下载入口与文档导航。
- [Soundsible GitHub 仓库](https://github.com/Arzuparreta/soundsible) - 源码、发布历史、Issue 与项目文档。
- [Soundsible v0.51.0 README](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/README.md) - 功能概览、隐私边界与上游外部服务清单。
- [官方 Docker 指南](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/docs/DOCKER.md) - 已发布 GHCR 镜像、五个命名卷、健康端点和容器运行说明。
- [官方配置指南](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/docs/CONFIGURATION.md) - 运行时变量、存储后端、账号、会话与数据路径。
- [官方 FAQ](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/docs/FAQ.md) - 常见运维问题与部署指导。
- [官方 Docker Compose 文件](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/compose.yaml) - 已发布镜像、`5005` 端口、五个卷、健康检查与基础环境变量。
- [官方 Dockerfile](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/Dockerfile) - Python 3.13 运行时、FFmpeg、UID/GID `1000`、Auto DJ 模型与编译后的 Web 资源。
- [Soundsible v0.51.0 发布页](https://github.com/Arzuparreta/soundsible/releases/tag/v0.51.0) - 发布说明与版本历史。
- [Soundsible GitHub Issues](https://github.com/Arzuparreta/soundsible/issues) - 上游缺陷报告与支持请求。
- [MIT 许可证](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/LICENSE) - 上游许可条款。

## 实现细节

**架构组件：**

- **Template CR（`Template/soundsible`）**：定义中英文元数据、官方网站、GitHub 仓库、图标、截图、`tool` 分类、自动生成的 `app_name` 与 `app_host`，以及必填输入 `admin_username` 和 `admin_password`。
- **ConfigMap（`${{ defaults.app_name }}`）**：保存 `owner-password.py` 启动脚本，并以只读方式挂载到初始化容器的 `/bootstrap/owner-password.py`。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `revisionHistoryLimit: 1`，Launchpad 最小与最大副本注解均为 `1`，保留稳定 StatefulSet 身份、实测资源注解，以及一个以生成应用名命名的主容器。
- **首次启动初始化容器（`bootstrap-owner-password`）**：运行固定摘要的应用镜像，设置 `PYTHONPATH=/app`，挂载 `/config` 与 `/data`，调用 `ensure_multiuser_layout()`，并将初始无密码 `owner` 管理员转换为输入的 `admin_username` 与 `admin_password`。后续运行不会覆盖已保存账号。
- **应用容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/arzuparreta/soundsible:0.51.0@sha256:ba62697034df1257f0000016703c3d3e0c635e7e216fc9ee5afd9cc3aff71ede`，监听 `5005/tcp` 的命名 `http` 端口，提供 Web 播放器与 API，并挂载全部五个持久路径。
- **持久卷声明（`vn-config`、`vn-data`、`vn-cache`、`vn-logs`、`vn-music`）**：每个 `volumeClaimTemplates` 条目向 `openebs-backup` 请求 `1Gi` ReadWriteOnce，分别挂载到 `/config`、`/data`、`/cache`、`/logs` 和 `/music`；StatefulSet 会为每次部署创建五个声明。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，转发到容器端口 `5005` 上的命名 `http` 端口。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过托管 TLS Secret 发布 `https://<app-host>.<Sealos 域名>`，启用 HTTPS 重定向、`32m` 请求体上限、`64k` 请求头与代理缓冲区、300 秒读写超时，并为脚本、样式、GIF、JPEG 和 PNG 设置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：将 `https://<app-host>.<Sealos 域名>/player/` 和 GitHub 托管的 `logo.png` 链接到 Launchpad、Sealos Desktop 和 Canvas 应用卡片。
- **运行时资源清单**：一个 StatefulSet、一个 Pod、五个 `1Gi` PVC、一个 ConfigMap、一个 Service、一个 Ingress 和一个 App 入口。模板不创建 Job、Secret、KubeBlocks 集群、Redis、数据库工作负载或 ObjectStorageBucket。

**配置：**

- **镜像与环境变量**：固定 `ghcr.io/arzuparreta/soundsible:0.51.0@sha256:ba62697034df1257f0000016703c3d3e0c635e7e216fc9ee5afd9cc3aff71ede`，设置 `imagePullPolicy: IfNotPresent`。将 `SOUNDSIBLE_HTTPS_URL`、`SOUNDSIBLE_ALLOWED_ORIGINS` 和 `SOUNDSIBLE_SOCKET_CORS_ORIGINS` 设置为生成的 HTTPS 源，并设置 `SOUNDSIBLE_YT_SEARCH_SOURCE=youtube`、`SOUNDSIBLE_PREVIEW_CACHE_MB=2048` 和 `SOUNDSIBLE_COMMUNITY_DISABLED=false`。容器未设置 `TZ`。
- **初始管理员输入**：`admin_username` 必填，接受 2-32 个字母、数字、点、连字符或下划线，并以字母或数字开头。`admin_password` 必填且必须非空。首次启动时，初始化容器将唯一的无密码 `owner` 管理员改名为 `admin_username` 并设置 `admin_password`。该账号拥有密码后，引导条件不再满足，后续修改输入不会覆盖已保存凭据。
- **生成地址与副本**：`app_name` 与 `app_host` 默认为 `soundsible-${{ random(8) }}`。App URL 与 Ingress 主机基于 `app_host` 和 `SEALOS_CLOUD_DOMAIN` 生成；StatefulSet 最小与最大副本均固定为 `1`。
- **首次启动存储模式**：上游容器跳过原生 setup 向导，首次启动时写入 `/config/config.json`，其中 `provider: local`、`endpoint: /music`、`watch_folders: [/music]`、`cache_location: /cache`、`cache_max_size_gb: 50`、`quality_preference: high`。原生 setup 页面提供本地磁盘、NAS、Cloudflare R2 与 Backblaze B2，通用 S3 provider 接口尚未实现；本模板不预置对象存储桶，使用五个持久卷声明。
- **持久化布局**：`/config` 保存 `config.json`、`instance.db` 及 WAL 文件、`loudness.sqlite3`、`music_dir.json`、`output_dir`，以及每用户账号、音乐库和播放列表。`/data` 保存队列、导入任务、遥测和封面资源；`/cache` 保存封面、预览和 DJ 分析缓存；`/logs` 是挂载的日志目录；`/music` 保存导入或下载的音频与本地音乐库元数据。
- **认证与会话**：登录成功后设置 90 天有效的 HttpOnly `sb_session` Cookie，服务端会话哈希保存在 `/config/instance.db`。未认证的 `GET /api/library` 返回 HTTP `401`；错误密码返回 HTTP `401`；正确登录返回 HTTP `200`；未知 API 路由返回 HTTP `404`。模板未设置 `SOUNDSIBLE_ADMIN_TOKEN`，浏览器认证使用多用户会话 Cookie。
- **改密与账号 API**：`POST /api/auth/password` 要求已登录用户提供当前密码，当前密码错误时返回 HTTP `403`，改密成功会撤销其他会话并下发新的会话 Cookie。管理员通过 `GET|POST /api/users`、`PATCH|DELETE /api/users/<id>`、`POST /api/users/<id>/password`、会话接口以及 `/api/invites` 下的邀请链接管理账号。
- **健康探针**：启动、就绪和存活探针都通过命名 `http` 端口调用 `GET /api/health`。启动探针每 5 秒执行一次，失败阈值为 `60`；就绪探针每 10 秒执行一次，阈值为 `6`；存活探针每 30 秒执行一次，阈值为 `3`。
- **安全上下文**：Pod 以非 root UID/GID/fsGroup `1000` 运行，启用 `fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`allowPrivilegeEscalation: false`，丢弃全部 Linux Capabilities，并设置 `automountServiceAccountToken: false`。初始化容器与主容器都应用受限安全上下文。
- **出站集成**：YouTube 提供搜索与音频获取，Deezer 和 MusicBrainz 提供元数据，LRCLIB 和 lrc.red 提供歌词，Apple 提供播客搜索。在 Sealos 线上验证中，Pod 访问 YouTube 失败并记录 `ConnectionResetError(104, 'Connection reset by peer')`，搜索路由返回 HTTP `500`。本地音乐库、播放列表、设置、登录和持久化在该出站请求失败时仍可正常使用。
- **缓存与社区开关**：`SOUNDSIBLE_PREVIEW_CACHE_MB=2048` 设置预览缓存预算，`SOUNDSIBLE_COMMUNITY_DISABLED=false` 保持上游服务器的社区端点可用。Scrobbling 与 Live Rooms 在未通过应用配置前保持关闭。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Soundsible StatefulSet | 200m | 2 | 12Mi | 128Mi | 5 × 1Gi ReadWriteOnce |
| `bootstrap-owner-password` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 使用 `/config` 与 `/data` 声明 |

2026-12-18 在 Sealos 上的线上调优中，`500m / 128Mi` 因 `0.5243` 核采样峰值与 `20.93%` CFS 节流被淘汰；`1 / 128Mi` 因 `0.9861` 核峰值超过 70% CPU 余量上限被淘汰。最终选择带 `200m / 12Mi` 请求的 `2 / 128Mi`，完成了冷启动、登录、音乐库与发现设置读写、播放列表创建与删除、缺失路由检查以及 71 秒稳定窗，记录到 `1.0151` 核采样峰值（上限的 `50.8%`）、`0%` CFS 节流、`90.78Mi` 内存峰值、零 OOM Kill 和零重启。初始化容器以 `500m / 128Mi` 上限和 `50m / 12Mi` 请求通过冷启动执行。

## 为什么在 Sealos 上部署 Soundsible？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统。它为自托管个人音乐服务提供计算、存储、HTTPS 和运维层：

- **一键部署**：通过 [Sealos](https://sealos.io) 上的单个模板创建 StatefulSet、五个持久卷声明、ConfigMap、Service、TLS Ingress 和 App 入口。
- **托管 Kubernetes 基础能力**：使用 Sealos 管理 StatefulSet 滚动更新、PVC 绑定、Service 端点、Ingress TLS 和 Pod 恢复。
- **公网 HTTPS 访问**：获得带证书的主机名，用于播放器、API 和实时连接，无需自行维护独立 Ingress 控制器。
- **持久化存储**：保持应用名不变时，配置、账号、播放列表、缓存、日志和本地音乐可保存在受管卷上并在 Pod 替换后保留。
- **按量使用资源**：从实测的 `200m / 12Mi` 请求和 `2 / 128Mi` 上限起步，随着音乐库增长提升 CPU、内存或单个卷声明容量。
- **Canvas 与 AI 对话**：在同一个工作区和资源卡片中查看 StatefulSet 状态、Pod、事件、日志、PVC、Service 端点与 Ingress 健康状态。

## 部署指南

1. 打开 [Soundsible 模板](https://sealos.io/products/app-store/soundsible) 并点击 **Deploy Now**。
2. 填写必填的 `admin_username`（2-32 个字母、数字、点、连字符或下划线，并以字母或数字开头）和非空的 `admin_password`。保留自动生成的应用名与公网主机名，或自行指定。
3. 提交部署。典型部署耗时 2-3 分钟。
4. 部署完成后打开 Canvas，在镜像拉取和卷绑定期间跟踪 StatefulSet、`bootstrap-owner-password` 初始化容器、Pod、五个 PVC、ConfigMap、Service、Ingress 和 App 资源。
5. 等待初始化容器完成、Pod 显示 `1/1 Running` 且重启次数为零，并确认五个 PVC 均显示 `Bound`。
6. 打开应用卡片或自动生成的 `https://<app-host>.<Sealos 域名>/player/` 地址。
7. 在 `/player/` 使用部署时填写的 `admin_username` 和 `admin_password` 登录。
8. 确认 Home、Discover、Playlists、Settings 和 Account 正常加载，创建一个播放列表验证写入，检查 Pod 日志是否存在持续错误，并为 `/config`、`/data` 和 `/music` 建立备份流程。

## 登录与访问

公网入口为 `https://<app-host>.<Sealos 域名>/player/`。模板没有固定默认用户名或密码。首次启动时，`bootstrap-owner-password` 将应用创建的唯一无密码 `owner` 账号替换为部署时填写的用户名和密码。

1. 打开 `https://<app-host>.<Sealos 域名>/player/`。
2. 输入部署时指定的 `admin_username` 与 `admin_password`，然后选择 **Sign in**。
3. 凭据错误时停留在登录页并返回 HTTP `401`。登录成功后设置 90 天有效的 HttpOnly `sb_session` Cookie，并以管理员身份进入播放器。
4. 打开 **Settings → Account** 可修改账号名称、用户名或密码，也可管理其他用户。修改密码需要提供当前密码；当前密码错误时返回 HTTP `403`，修改成功会撤销其他会话并下发新的 Cookie。
5. 首次启动引导只在唯一的 `owner` 账号尚无密码时生效。首次成功启动后，修改 `admin_username` 或 `admin_password` 不会改变已保存的账号。

使用 **Settings → Account → People** 管理账号。管理员可以点击 **Add someone**、**Create invite link**（单次有效，有效期 7 天）、**Set password**、**Enable**、**Disable** 和 **Delete**。从 **People** 重置其他用户密码会使用户在所有设备退出登录；删除账号会移除该用户的音乐库、播放列表和历史，同时保留 `/music` 下的共享音频文件。

如果忘记管理员密码，可通过上游账号命令行工具重置。在默认 `128Mi` 内存上限下，在运行中的 Pod 内启动额外 Python 进程会触发 `OOMKilled`（退出码 `137`），因此请先将内存上限临时提升到 `256Mi`，执行命令后再恢复为 `128Mi`：

```bash
kubectl -n <namespace> patch statefulset <app-name> --type=strategic -p '{"spec":{"template":{"spec":{"containers":[{"name":"<app-name>","resources":{"limits":{"memory":"256Mi"}}}]}}}}'
kubectl -n <namespace> rollout status statefulset/<app-name>
kubectl -n <namespace> exec -it statefulset/<app-name> -- \
  python -c 'from shared.identity.users_cli import main; import sys; raise SystemExit(main(sys.argv[1:]))' \
  passwd <username>
kubectl -n <namespace> patch statefulset <app-name> --type=strategic -p '{"spec":{"template":{"spec":{"containers":[{"name":"<app-name>","resources":{"limits":{"memory":"128Mi"}}}]}}}}'
```

省略 `--password` 时，命令会两次提示输入新密码。自动化场景可在用户名后传入 `--password '<new-password>'`，并避免将密码写入 Shell 历史。账号命令行工具已在 `256Mi` 上限下验证 `list`、`create`、`passwd` 和 `delete`。

## 使用 Soundsible

### 音乐库、发现与播放列表

登录后，播放器打开 **Home**，导航中提供 **Discover**、**Library**、**Playlists**、**Podcasts**、**Live**、**Downloads**、**Settings** 和 **Account**。线上验证打开了 Home、Discover、Playlists、Settings 和 Account，读取并更新发现设置，创建播放列表 `Sealos QA Mix`，重启 Pod 后确认账号、登录状态和播放列表均保留。上游界面还提供 Spotify 与 Apple Music 音乐库导入文档；线上验证覆盖了本地播放列表创建、设置与持久化。

容器在首次启动时会自动将 `/music` 配置为本地音乐库 provider。若需导入已有收藏，可通过 Kubernetes 存储访问将支持的音频文件放入 `/music`，然后在界面中执行音乐库扫描。播放列表、收藏、账号设置和音乐库索引保存在 `/config`，`/music` 保存共享音频文件。

### 外部音乐服务

Soundsible 使用 YouTube 进行目录搜索和音频获取，使用 Deezer 与 MusicBrainz 获取元数据，使用 LRCLIB 与 lrc.red 获取歌词，使用 Apple 进行播客搜索。Pod 必须能够解析这些主机并完成出站 HTTPS 请求。在 Sealos 验证环境中，搜索 `Daft Punk` 的 YouTube 请求返回 HTTP `500`，错误为 `ConnectionResetError(104, 'Connection reset by peer')`，Pod 日志记录了该出站失败。本地登录、音乐库读取、播放列表、发现设置和持久化仍保持正常。如果集群阻止或重置某个服务商，请配置允许的出站代理，或在管理员设置中按上游支持方式提供 yt-dlp Cookies。

### 健康与运行检查

```bash
curl -fsS https://<app-host>.<Sealos 域名>/api/health
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/api/library
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/api/definitely-missing
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress,configmap
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

Pod 就绪时，`/api/health` 返回 HTTP `200`，包含 `status: healthy`、`ffmpeg.available: true` 和版本 `0.51.0`。未认证的 `GET /api/library` 返回 `401`，未知 API 路径返回 `404`，这些响应属于正常行为。健康启动日志包含 `SOUNDSIBLE ONLINE`、`API: Core services initialized successfully`，以及 `/api/health` 返回 `200` 的请求记录。若出现持续 Traceback、获取音乐时的出站连接重置、OOM Kill 或重启，应进一步排查。

## 数据持久化与备份

| 声明 | 挂载点 | 保存的数据 | 备份优先级 |
| --- | --- | --- | --- |
| `vn-config` | `/config` | `config.json`、`instance.db` 及 WAL 文件、账号、会话、每用户音乐库、播放列表、收藏、`loudness.sqlite3`、`music_dir.json`、`output_dir` | 关键 |
| `vn-data` | `/data` | 下载与导入队列、任务、遥测、保留的封面资源和封面索引 | 重要 |
| `vn-cache` | `/cache` | 封面、预览、媒体缓存和 DJ 分析缓存 | 可重建 |
| `vn-logs` | `/logs` | 应用报告运行时日志的目录 | 可选 |
| `vn-music` | `/music` | 导入与下载的音频、本地音乐库元数据、临时文件和共享曲目 | 保存唯一音频副本时属于关键数据 |

每个声明向 `openebs-backup` 请求 `1Gi` ReadWriteOnce。删除 StatefulSet Pod 会保留声明；删除声明或使用新的 `app_name` 部署会创建全新的空实例。在同一命名空间复用相同 `app_name` 会重新连接已有声明。

为获得一致备份，请先暂停写入，或对 `/config`、`/data` 和 `/music` 同步执行存储卷快照。直接复制运行中的 SQLite 数据库可能遗漏 `instance.db-wal` 中的事务；归档 `/config` 前应停止应用写入或使用一致的 SQLite 备份。当 `/music` 保存唯一的上传或下载音频副本时，请单独备份。`/config` 可能包含密码哈希、会话哈希和第三方集成凭据，请将备份视为敏感数据。

## 扩缩容

本模板通过 `spec.replicas: 1` 和匹配的 Launchpad 最小/最大副本注解，将 Soundsible 固定为单副本。应用在 `/config` 下使用 SQLite 数据库，并挂载五个 ReadWriteOnce 卷，其中 `/music` 为共享音乐库；运行多个 Pod 会造成账号状态分裂并竞争本地存储。请保持单副本并采用纵向扩容，调整 CPU、内存或 PVC 容量。

可通过 Sealos 资源卡片或 `kubectl set resources` 调整 StatefulSet，每次沿 Sealos 资源阶梯调整一档。实测低负载基线为 `requests: cpu 200m, memory 12Mi` 和 `limits: cpu 2, memory 128Mi`。`500m / 128Mi` 档位记录到 `20.93%` CFS 节流，`1 / 128Mi` 档位峰值为 `0.9861` 核，超过 70% CPU 余量目标；最终选用的 `2 / 128Mi` 档位通过 71 秒稳定窗，记录 `0%` 节流、`90.78Mi` 内存峰值、零 OOM Kill 和零重启。面对高并发访问、大型音乐库导入或临时命令行管理，可将内存提升到 `256Mi` 或更高，再执行 60 秒稳定性检查并确认零 OOM Kill 和零重启。

五个声明均从 `1Gi` 起步。保存大型本地收藏时优先扩展 `/music`；账号、播放列表和数据库增长时扩展 `/config`；导入任务或保留的封面资源累积时扩展 `/data`。停止应用后可以清空 `/cache`，因为封面、预览和 DJ 分析缓存可重新生成。扩展声明前请先备份，并确认 `openebs-backup` 是否支持在线卷扩容；否则请将备份恢复到更大的声明。

## 故障排查

### 登录失败或管理员密码丢失

确认用户名和密码与部署输入一致。初始化容器只在唯一的 `owner` 账号尚无密码时应用输入；后续修改模板输入不会改变数据库凭据。如果存在其他管理员账号，请打开 **Settings → Account → People** 并使用 **Set password**。对于 owner 账号，请临时将内存上限提升到 `256Mi`，运行 **登录与访问** 中的账号命令行工具，然后恢复 `128Mi` 并重新登录。错误密码返回 HTTP `401`；修改密码时当前密码错误返回 HTTP `403`。

### YouTube 搜索或音频获取返回 HTTP 500

Pod 需要具备到 YouTube 的出站 HTTPS 访问能力。2026-12-18 验证期间，Sealos Pod 记录了 `ConnectionResetError(104, 'Connection reset by peer')`，YouTube 搜索返回 HTTP `500`。请检查集群出站策略、DNS、代理配置和上游服务可用性：

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
kubectl -n <namespace> exec statefulset/<app-name> -- \
  python -c "import urllib.request; print(urllib.request.urlopen('https://www.youtube.com/', timeout=10).status)"
```

该命令会创建第二个 Python 进程，需要使用前述临时 `256Mi` 内存上限。如果出站访问被阻止，请允许所需主机或配置代理；本地登录、播放列表、设置和已下载音乐仍可离线使用。

### Pod 被 OOMKilled、反复重启或出现 CPU 节流

检查 Pod 事件和上次容器状态：

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

恢复实测基线 `requests: cpu 200m, memory 12Mi` 与 `limits: cpu 2, memory 128Mi`。在 `128Mi` 上限下，额外启动 Python 命令行进程会触发 `OOMKilled`；进行命令行操作时请临时使用 `256Mi`，完成后恢复 `128Mi`。较低的 CPU 上限会在冷启动阶段产生明显节流，基线配置应保留 `2` CPU。未来负载需要更多余量时，每次提升一档并重复 60 秒稳定性窗口。

### 大文件上传失败或请求超时

Ingress 设置 `proxy-body-size: 32m` 与 300 秒读写超时。超过 `32m` 的浏览器或 API 上传会被代理拒绝。请减小文件体积，通过 Kubernetes 存储访问将大型音频直接放入 `/music` 声明，或有意提升 `nginx.ingress.kubernetes.io/proxy-body-size` 并确保内存充足后重试。公网暴露播放器时请保持 Ingress TLS 重定向开启。

### 修改主机名后播放器资源或实时更新失败

模板将 `SOUNDSIBLE_HTTPS_URL`、`SOUNDSIBLE_ALLOWED_ORIGINS` 和 `SOUNDSIBLE_SOCKET_CORS_ORIGINS` 设置为生成的 HTTPS 源，使浏览器 API 与 Socket.IO 连接能够通过 CORS 检查。如果手动修改主机名或 Ingress，请将三个环境变量全部更新为新的 HTTPS 源，重启 StatefulSet，并确认 `/api/health`、`/player/` 和发现更新加载时没有 CORS 错误。

### PVC 持续 Pending 或重新部署后数据消失

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc vn-config-<app-name>-0
```

确认 `openebs-backup` 存在且五个声明均为 `Bound`。Pod 以 UID/GID/fsGroup `1000` 运行；自定义安全设置时请保持该身份，使 `/config`、`/data`、`/cache`、`/logs` 和 `/music` 保持可写。更改 `app_name` 会创建一组新的空声明；在同一命名空间复用相同 `app_name` 可重新连接已有数据。仅在完成并验证备份后删除声明。

### 获取帮助

请查看 [官方网站](https://arzuparreta.github.io/soundsible.github.io/)、[v0.51.0 README](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/README.md)、[Docker 指南](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/docs/DOCKER.md)、[配置指南](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/docs/CONFIGURATION.md) 和 [GitHub Issues](https://github.com/Arzuparreta/soundsible/issues)。报告问题时，请提供模板名称、镜像摘要、Pod 状态、近期已脱敏日志、PVC 状态、准确的失败路由，以及集群到 YouTube 和其他出站服务的连通性结果。

## 许可证

Soundsible 基于 [MIT License](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/LICENSE) 发布，版权归 2026 Arzuparreta 所有。重新分发或在生产环境使用本模板前，请审阅上游许可证以及所连接的外部媒体服务、导入来源或代理的条款。
