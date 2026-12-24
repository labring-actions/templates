# 在 Sealos 上部署和托管 Youtarr

Youtarr 是自托管的 YouTube DVR，可下载频道和播放列表、维护可搜索的媒体库，并把播放列表和观看状态同步到 Plex、Jellyfin 与 Emby。本 Sealos 模板运行官方 Youtarr v1.97.2 镜像，配套 KubeBlocks MySQL 8.0.30 数据库、四个持久化卷、HTTPS 访问、独立 WebSocket 路由、一次性 setup token 登录以及用于仪表盘和自动化的 API Key。

![Youtarr 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/youtarr/website-screenshot.webp)

## 关于 Youtarr 托管

Youtarr 把 Node.js 服务端、React 管理界面、MySQL 元数据存储和 yt-dlp 下载引擎整合在一个应用容器中。频道、播放列表、视频、下载任务、频道封面、日志和配置都保存在持久化存储中，Plex、Jellyfin 与 Emby 连接在设置页面配置。

本模板创建 1 个应用 StatefulSet、1 个 KubeBlocks MySQL Cluster、1 个数据库初始化 Job、4 个应用卷、1 个 ClusterIP Service、1 个根 HTTP Ingress、1 个独立 `/ws` WebSocket Ingress 和 1 个 Sealos App 入口。应用监听 `3011` 端口，Service 对外提供 `80` 端口，生成的 HTTPS 域名在 Sealos 边缘完成 TLS 终止。

认证默认开启。首次启动会在 `/app/config/setup-token` 和容器日志中生成一次性 setup token；完成初始化向导后，bcrypt 密码哈希保存到 `/app/config/config.json`。会话有效期为 7 天，API Key 为状态仪表盘、浏览器书签工具和单视频下载提供分级访问能力。

## 常见使用场景

- **个人 YouTube 归档**：订阅频道和播放列表，在视频被删除或平台策略变化后仍保留本地媒体库。
- **媒体服务器自动化**：自动下载新视频，并向 Plex、Jellyfin、Emby 发布原生播放列表。
- **观看状态同步**：从媒体服务器导入观看状态，并按评分、时长或可用性筛选后续下载。
- **远程下载**：通过 API Key 从手机快捷指令或浏览器书签工具排队下载单个视频。
- **媒体库监控**：用只读状态 Key 把媒体库总量和活跃下载数展示到 Homarr、LobsterBoard 等仪表盘。
- **私有媒体基础设施**：在独立 Kubernetes 命名空间中运行下载器、元数据库和媒体文件，并获得 HTTPS 与持久化存储。

## Youtarr 托管依赖

模板包含 Youtarr 应用镜像、MySQL 数据库、数据库初始化 Job、持久化卷、Service、两个 Ingress 和 App 入口。你需要在 Sealos 中提供一个可访问外网 HTTPS 的命名空间，用于访问 YouTube 和 GitHub。存储从 5 个 1Gi 卷开始：4 个应用卷和 1 个 MySQL 数据卷。

Pod 通过 `www.youtube.com`、`youtube.com`、`youtu.be` 和 `googlevideo.com` CDN 解析 YouTube 页面与媒体流。yt-dlp 更新检查使用 GitHub Releases，版本徽章查询 Docker Hub。网络策略或代理阻断这些域名时，界面仍可正常使用，下载和更新检查会失败。需要登录的 YouTube 视频可在“设置 -> Cookies”中配置 Cookie。

### 部署依赖

- [Youtarr 官方网站](https://youtarr.com) - 产品概览、功能说明和安装入口
- [Youtarr 官方文档](https://dialmasterorg.github.io/Youtarr/) - 安装、配置、集成和 API 指南
- [Youtarr GitHub 仓库](https://github.com/DialmasterOrg/Youtarr) - 源码、发行版、Issues 和讨论
- [官方安装指南](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/INSTALLATION.md) - Docker 前置条件、首次初始化和升级流程
- [官方 Docker Compose 文件](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docker-compose.yml) - 服务、卷、环境变量和端口参考
- [认证指南](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/AUTHENTICATION.md) - setup token、密码恢复、会话和 API Key
- [配置参考](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/CONFIG.md) - 全部 `config.json` 字段和定时任务选项
- [Youtarr 容器镜像](https://hub.docker.com/r/dialmaster/youtarr) - 发布的标签和镜像元数据
- [Youtarr 故障排查指南](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/TROUBLESHOOTING.md) - 常见下载、数据库和媒体服务器故障

## 实现细节

**架构组件：**

- **Youtarr StatefulSet**：1 个副本和 1 个主容器，运行固定 digest 的 Youtarr v1.97.2 镜像，容器端口为 `3011`。
- **应用容器**：运行 Node.js 服务端、React 界面、yt-dlp 下载引擎、MySQL 客户端、定时任务、WebSocket 服务和 API Key 服务。
- **`wait-for-youtarr-db` 初始化容器**：使用 `mysql:8.0.46-debian`，等待 `youtarr` schema 存在后再启动应用。
- **MySQL Cluster**：KubeBlocks `apecloud-mysql` 8.0.30 集群，1 个副本、1Gi 数据卷、开启监控、`Noop` 切换策略。
- **`mysql-init` Job**：等待 KubeBlocks 凭据 Secret，检查数据库连通性，并以 `utf8mb4` 和 `utf8mb4_unicode_ci` 创建 `youtarr` schema。
- **应用持久化存储**：4 个 1Gi ReadWriteOnce 卷，分别挂载到 `/app/config`、`/app/jobs`、`/app/server/images` 和 `/usr/src/app/data`。
- **Service 与根 Ingress**：ClusterIP Service 将 `80` 端口映射到名为 `http` 的 `3011` 端口。根 Ingress 发布生成的域名，请求体上限 32Mi，读写超时 300 秒。
- **WebSocket Ingress**：独立 `/ws` 路由使用 `WS` 后端协议、HTTP/1.1、关闭代理缓冲，并把读写超时提高到 3600 秒，用于下载进度、定时任务和任务状态推送。
- **Sealos App 入口**：一个启动台和桌面快捷方式，打开生成的公网 HTTPS 地址。
- **安全上下文**：Pod 以 UID/GID `1000` 运行，启用 `RuntimeDefault` seccomp，禁止提权并丢弃全部 Linux capabilities。MySQL 初始化 Job 和初始化容器使用同样的受限配置。

**配置：**

- **镜像**：`dialmaster/youtarr:v1.97.2@sha256:6467cdd6cfb186a539d2c103bc3c0ab7001550af99319dbca904af2cab5954c5`
- **端口**：容器 `3011`，Service `80/tcp`，根 Ingress 提供公网 HTTPS；`/ws` 通过 WebSocket Ingress 路由到同一 Service
- **数据库连接**：`DB_HOST`、`DB_PORT`、`DB_USER`、`DB_PASSWORD` 来自 KubeBlocks 的 `*-mysql-conn-credential` Secret；`DB_NAME=youtarr`
- **认证**：`AUTH_ENABLED=true`；首次启动使用 `/app/config/setup-token` 或容器日志中的一次性 token
- **反向代理信任**：`TRUST_PROXY=1`，Express 从 Sealos 边缘读取转发后的客户端地址
- **下载目录**：`YOUTUBE_OUTPUT_DIR=/usr/src/app/data`，由 `vn-usrvn-srcvn-appvn-data` 卷承载
- **配置卷**：`/app/config` 保存 `config.json`、setup token、滚动日志和运行时设置
- **任务与封面卷**：`/app/jobs` 保存下载任务状态；`/app/server/images` 保存频道和视频封面
- **时区**：`TZ=Asia/Shanghai`；定时任务和日志时间戳使用容器时区
- **健康检查**：startup、readiness、liveness 均请求 `/api/health`；startup 最长 5 分钟，readiness 每 10 秒，liveness 每 20 秒
- **yt-dlp**：镜像内置 yt-dlp `2026.11.23`；可在“设置 -> YT-DLP”更新到当前稳定版，默认每天服务器时间 04:00 检查更新
- **日志**：`LOG_LEVEL=info`；滚动日志位于 `/app/config/logs`，默认每个文件 10MB、保留 5 个旧文件
- **运行用户**：固定 UID/GID `1000`，`fsGroup: 1000`，`fsGroupChangePolicy: OnRootMismatch`
- **外网 HTTPS**：下载和版本检查需要 Pod 能访问 YouTube 页面与媒体、GitHub Releases 以及 Docker Hub

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Youtarr | 100m | 1 | 102Mi | 1024Mi | 4 × 1Gi ReadWriteOnce PVC |
| `wait-for-youtarr-db` 初始化容器 | 50m | 500m | 51Mi | 512Mi | 无 |
| `mysql-init` Job | 50m | 500m | 51Mi | 512Mi | 无 |
| MySQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |

Sealos 线上验证覆盖一次性 setup token 初始化、管理员登录、频道与播放列表、视频、下载和设置页面、创建 API Key、带认证的 `GET /api/status/summary` 返回 HTTP 200、WebSocket 握手返回 HTTP 101 与 `youtarr` 子协议、退出后重新登录、把 yt-dlp 从 `2026.11.23` 手动更新到 `2026.12.06`，以及 Pod 重建后账号、API Key、配置和会话仍然有效。最终 `1` CPU、`1024Mi` 内存档在 60 秒窗口内占用 `76-83Mi` 内存和约 `0.35s` CPU 时间，CFS 节流周期为 0，重启次数为 0。`500m` CPU 档在冷启动期间有 69% 的 CFS 周期被节流，因此模板保留 `1` CPU。`512Mi` 内存档通过了界面验证，`1024Mi` 为真实下载时同一容器内的 ffmpeg 合并步骤留出余量。

## 为什么在 Sealos 上部署 Youtarr？

- **一键应用栈**：通过一个模板创建应用、MySQL 集群、数据库 Job、卷、Service、Ingress 和桌面入口。
- **托管 HTTPS 与 WebSocket 路由**：使用 TLS 域名发布界面，并用独立长超时路由承载下载进度和定时任务推送。
- **持久化媒体库**：Pod 重建后保留视频、频道元数据、下载任务、封面、设置和数据库。
- **Kubernetes 运维**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、事件和资源卡。
- **可预测的存储扩展**：从 1Gi 卷开始，按需分别扩展视频、配置、任务、封面和 MySQL 卷。
- **按量计费容量**：使用较低的 CPU 请求，在并发下载或转封装增加时提高限制。
- **命名空间隔离**：把下载器、媒体文件和元数据库放在独立命名空间中。

## 部署指南

1. 打开 [Youtarr 模板](https://sealos.io/products/app-store/youtarr)，点击 **Deploy Now**。
2. 保留生成的应用名称和公网域名，提交部署。本模板没有凭据输入项，管理员账号在初始化向导中创建。
3. 典型部署耗时 2-3 分钟。首次拉取镜像和 MySQL 集群初始化可能更久。
4. 等待 MySQL Cluster 状态变为 `Running`、`mysql-init` Job 变为 `Completed`、Youtarr Pod 变为 `1/1 Running`。
5. 获取 setup token。在 Sealos 工作负载页面打开 Youtarr Pod 终端并执行 `cat /app/config/setup-token`，或打开 Pod 日志，从 `Youtarr initial setup required` 条目复制 token。
6. 打开公网 HTTPS 地址。首次访问会跳转到 `/setup`，粘贴 64 字符 token，设置 1-32 字符的用户名和 8-64 字符的密码。
7. 初始化完成后在 `/login` 登录。打开 **Channels & Playlists** 添加频道或播放列表，确认 Pod 可访问 YouTube。
8. 可选：打开“设置 -> API Keys & Bookmarklet”，为仪表盘创建只读状态 Key，或为手机快捷指令创建下载 Key。
9. 媒体库接近 1Gi 前，从 StatefulSet 卷声明或 Sealos 卷资源卡扩展 `/usr/src/app/data` 卷。

## 登录与访问

首次访问地址为 `https://<app_host>.<Sealos 域名>/setup`，后续使用 `/login`。Youtarr 通过初始化向导创建管理员账号，唯一的初始密钥是一次性 setup token。

在运行中的 Pod 内读取 token：

```bash
kubectl exec -n <namespace> <app-name>-0 -c <app-name> -- cat /app/config/setup-token
```

初始化未完成时，容器日志也会写入 token。token 被向导消费前，请把日志条目和文件视为敏感信息。文件权限为 `0600`，属主为 UID `1000`，与容器运行用户一致。

在向导中填入 token、1-32 字符的用户名和 8-64 字符的密码。成功后 token 立即失效，bcrypt 密码哈希写入 `/app/config/config.json`。会话有效期为 7 天，保存在浏览器 `localStorage`；使用页头退出按钮结束会话。

忘记密码时可按以下步骤恢复：

1. 在 Pod 内打开 `/app/config/config.json`。
2. 删除 `username` 和 `passwordHash` 字段，保持 JSON 格式有效。
3. 重启 StatefulSet。
4. 再次打开 `/setup`，使用 `/app/config/setup-token` 中的 token 创建新的管理员账号。

API Key 在“设置 -> API Keys & Bookmarklet”管理。只读状态 Key 可通过 `x-api-key` 请求头调用 `GET /api/status/summary`；下载 Key 通过 `POST /api/videos/download` 排队单个视频。Key 只展示一次，以哈希形式保存，每个实例最多 20 个有效 Key。

## 使用 Youtarr

- **Channels & Playlists**：添加频道或播放列表，选择需要下载的标签页和规则，并触发首次扫描。首次拉取元数据需要 Pod 能访问 YouTube。
- **Videos**：浏览、筛选、评分和搜索本地媒体库；打开视频可查看元数据、下载历史和文件。
- **Downloads**：手动排队下载、启动频道或播放列表扫描、暂停队列，并通过 WebSocket 路由查看实时进度。
- **设置 -> Core**：设置下载清晰度、文件名模板、子目录和自动下载行为。
- **设置 -> Scheduling**：用 cron 表达式或预设配置自动下载、观看状态同步、清理、重扫描和 yt-dlp 更新。
- **设置 -> Plex、Jellyfin、Emby**：连接媒体服务器、选择媒体库，并启用原生播放列表同步和观看状态导入。
- **设置 -> API Keys & Bookmarklet**：创建下载 Key、只读状态 Key 和外部访问 Key，用于仪表盘、快捷指令和自动化。

## 存储与数据库

4 个应用卷分别保存不同数据：

- `/app/config`：`config.json`、setup token、滚动日志和运行时设置
- `/app/jobs`：下载任务记录和可恢复的任务元数据
- `/app/server/images`：频道和视频封面
- `/usr/src/app/data`：下载的视频、音频、字幕、缩略图和元数据文件

MySQL Cluster 保存频道、播放列表、视频、下载历史、API Key、会话、定时任务历史和观看状态映射。数据库使用独立的 1Gi 卷，并通过 KubeBlocks 凭据 Secret 连接。

做一致性备份时，先把 Youtarr StatefulSet 缩容到 0，对 4 个应用卷和 MySQL 卷做快照，再恢复为 1 个副本。逻辑数据库导出同样有效：

```bash
kubectl exec -n <namespace> <mysql-pod> -- sh -c \
  'MYSQL_PWD="$MYSQL_PASSWORD" mysqldump -h 127.0.0.1 -u "$MYSQL_USER" youtarr' \
  > youtarr.sql
```

恢复时同时还原数据库和 4 个卷。只有视频文件而缺少数据库会丢失频道、播放列表和下载历史记录；只有数据库而缺少视频卷会指向不存在的文件。

## 扩缩容

模板固定 1 个 Youtarr 副本和 1 个 MySQL 副本。应用使用 ReadWriteOnce 卷和单 MySQL 写入端，横向扩容需要共享媒体文件系统、外部数据库和应用层评估，请保持 StatefulSet 为 1 个副本。

可以在工作负载资源卡中纵向调整。已验证配置为 `100m` CPU 请求、`1` CPU 限制、`102Mi` 内存请求和 `1024Mi` 内存限制。多个下载并发、转封装 4K 流或调度大型媒体库时，可把 CPU 提高到 `2`、内存提高到 `2048Mi`。上游性能指南把 `2` CPU 和 `2g` 内存列为较重安装的调优选项。

每个 PersistentVolumeClaim 都可以从 StatefulSet 卷声明或 Sealos 卷资源卡扩展。视频卷通常最先增长，配置、任务和封面卷增长较慢。定时任务历史、下载历史和大频道目录增长时，再扩展 MySQL 卷。

## 故障排查

### 首次启动出现数据库错误或初始化页面延迟

应用每次启动都会执行迁移，并对临时 schema 错误自动重试。先确认 MySQL Cluster 为 `Running`、`mysql-init` Job 为 `Completed`、Youtarr Pod 已通过 startup 探针。冷启动时首次迁移可能需要几十秒。查看当前状态：

```bash
kubectl get cluster,job,pod -n <namespace>
kubectl logs -n <namespace> statefulset/<app-name> --since=10m
```

### 下载失败并提示 "YouTube did not return this video's details"

Pod 无法加载视频观看页。检查到 YouTube 和 `googlevideo.com` CDN 的外网 HTTPS 访问，并在容器日志中查看具体原因。年龄限制、会员专属或触发机器人校验的视频，可在“设置 -> Cookies”上传有效的 YouTube Cookie 后重试。数据中心 IP 即使 Cookie 有效也可能被校验，可稍后重试或把出口切换到可信网络。

### 日志持续出现 `Failed to fetch Docker Hub version`

版本徽章会查询 Docker Hub，仓库不可达时记录该错误。下载、定时任务和媒体服务器同步继续正常工作。允许 Pod 访问 `registry-1.docker.io` 和 `auth.docker.io`，或在主动限制 Docker Hub 出口时忽略该警告。

### setup token 缺失或已被消费

从 Pod 读取 `/app/config/setup-token`。文件不存在说明初始化已经完成。需要重新初始化时，删除 `/app/config/config.json` 中的 `username` 和 `passwordHash`，重启 StatefulSet，再使用下次启动生成的 token。初始化未完成期间 token 文件会重新创建。

### Pod 重建后 yt-dlp 更新消失

更新会替换容器文件系统内的 `/opt/yt-dlp/yt-dlp`，Kubernetes 在每次 Pod 重建时用镜像内容重新创建该路径。开启“自动更新 yt-dlp”，让每日任务重新应用当前版本；或部署内置所需 yt-dlp 版本的新 Youtarr 镜像。

### 实时进度或定时任务更新中断

应用通过 `/ws` 使用 3600 秒超时和 `WS` 后端协议。修改模板时保留独立的 WebSocket Ingress 及其注解。Sealos 前面的自定义代理需要转发 `Upgrade` 和 `Connection` 请求头，对 `/ws` 关闭缓冲，并允许长连接。会话过期或公网域名变化后刷新页面。

### 存储占满导致下载暂停

检查 `/usr/src/app/data` 的剩余空间和“设置 -> Storage Limits”中的存储限制规则。优先扩展视频卷，再检查“设置 -> Auto Removal”中的清理规则。模板不设置超出卷容量之外的应用级配额。

### 获取帮助

- [Youtarr 官方文档](https://dialmasterorg.github.io/Youtarr/)
- [Youtarr 安装指南](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/INSTALLATION.md)
- [Youtarr 故障排查指南](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/TROUBLESHOOTING.md)
- [Youtarr GitHub Issues](https://github.com/DialmasterOrg/Youtarr/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Youtarr 采用 [ISC License](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/LICENSE.md) 发布。本 Sealos 模板遵循 templates 仓库的许可证。
