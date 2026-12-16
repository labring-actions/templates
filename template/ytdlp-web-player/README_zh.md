# 在 Sealos 上部署和托管 YT-DLP Web Player

YT-DLP Web Player 是一个自托管浏览器播放器，使用 `yt-dlp` 解析媒体地址，并串流或下载解析后的视频和音频。本 Sealos 模板运行 `v1.3.4` 版本，提供公网 HTTPS 入口、持久化缓存卷、就绪与存活探针，以及面向个人低负载场景的实测资源配置。

![YT-DLP Web Player 网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ytdlp-web-player/website-screenshot.webp)

## 关于托管 YT-DLP Web Player

模板部署一个 StatefulSet，并使用一个 1Gi ReadWriteOnce 卷挂载到 `/app/data`。容器在 `5000` 端口监听，通过根路径 `/` 直接提供播放器，并把媒体元数据、缩略图、直连串流清单和用户请求的下载文件保存到持久化数据目录。

经过验证的配置启用 `DISABLE_TRANSCODING=True`，即上游提供的低资源模式。浏览器播放器可以播放兼容的 HLS 流，`/download` 可以返回用户请求的媒体文件。该模式避免了实时验证中后台转码下载导致的 `512Mi` 内存超限，并使模板保持在 1Gi 持久化卷预算内。

应用没有内置身份认证。任何能够访问公网地址的人都可以提交 `yt-dlp` URL、请求元数据并开始下载。面向不受信任用户开放前，请在部署入口前增加访问控制。

## 常见使用场景

- **个人媒体播放器**：在简洁的浏览器界面中打开支持的视频地址，选择清晰度并直接播放。
- **HLS 播放**：当来源已经提供浏览器兼容的视频和音频码率时，通过播放器播放 HLS 流。
- **单视频下载**：使用 `yt-dlp` 解析地址并把选中的媒体下载到本地设备。
- **播放列表与搜索流程**：使用上游的播放列表和搜索界面浏览多个媒体结果。
- **私有媒体控制台**：在 Sealos 管理的 HTTPS 域名后，用独立 Kubernetes 卷保存元数据缓存和下载文件。

## 托管 YT-DLP Web Player 的依赖

- 一个至少提供 `2` CPU、`512Mi` 内存和 `1Gi` 持久化存储的 Sealos 工作空间。
- 到所提交媒体站点的出站 HTTPS 连接。Sealos 线上测试成功访问了 MDN 媒体地址和 Mux HLS 流。
- 对 `pypi.org` 和 GitHub 的出站 HTTPS 连接，用于检查 `yt-dlp` 更新并解析部分站点需要的 JavaScript 挑战。
- 支持 HLS 和 HTML5 视频的现代浏览器。
- 不需要外部数据库、Redis 缓存、消息队列或对象存储桶。

### 部署依赖

- [YT-DLP Web Player 仓库](https://github.com/Matszwe02/ytdlp_web_player) - 应用源码、版本说明和使用文档。
- [YT-DLP Web Player Docker 镜像](https://hub.docker.com/r/matszwe02/ytdlp_web_player) - 本模板使用的官方容器镜像。
- [运行环境变量参考](https://github.com/Matszwe02/ytdlp_web_player/blob/v1.3.4/src/example.env) - 支持的环境变量和默认值。
- [Docker 安装指南](https://github.com/Matszwe02/ytdlp_web_player#docker) - 官方 Docker 与 Docker Compose 命令。
- [yt-dlp 项目](https://github.com/yt-dlp/yt-dlp) - 应用使用的提取和下载引擎。
- [YT-DLP Web Player 问题跟踪](https://github.com/Matszwe02/ytdlp_web_player/issues) - 上游缺陷和兼容性说明。

## 实现细节

**架构组件：**

- **Template CR（`Template/ytdlp-web-player`）**：定义模板标题、仓库、描述、图标、截图、中英文 README 链接、生成的 `app_name` 与 `app_host` 默认值，以及公开应用商店元数据。模板不提供用户输入项。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个应用副本，设置 `revisionHistoryLimit: 1`、固定的 `1` 到 `1` Launchpad 副本范围，并让 `serviceName` 与应用 Service 保持一致。Pod 禁用 ServiceAccount Token 挂载，使用 `RuntimeDefault` seccomp，禁用提权并丢弃全部 Linux capabilities。
- **YT-DLP Web Player 容器（`${{ defaults.app_name }}`）**：运行按摘要固定的 `docker.io/matszwe02/ytdlp_web_player:v1.3.4` 镜像，在命名端口 `http` 的 `5000/tcp` 上监听，并提供浏览器播放器、元数据 API、直连媒体路由和下载路由。
- **持久化缓存卷（`vn-appvn-data`）**：一个 1Gi ReadWriteOnce 卷声明模板，带 `path: /app/data` 注解并挂载到 `/app/data`。它保存按 URL 区分的元数据、缩略图、直连串流清单、生成的预览图和用户请求的下载文件。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露名为 `http` 的 `80/tcp`，转发到容器端口 `5000/tcp`。`app` 与 `cloud.sealos.io/app-deploy-manager` 标签与 StatefulSet 和选择器保持一致。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app-host>.<Sealos 域名>`，使用托管 TLS、HTTP 到 HTTPS 重定向、32Mi 请求体上限、64k 缓冲区、关闭代理缓冲、HTTP/1.1 上游传输、300 秒读写超时，并为常见静态资源扩展名缓存 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：从 Launchpad 和 Sealos Desktop 应用视图打开生成的 HTTPS 根地址。
- **运行时资源清单**：模板渲染一个 Template CR、一个 StatefulSet、一个 1Gi 卷声明、一个 Service、一个 Ingress 和一个 App 入口。模板不创建数据库、缓存、Job、CronJob、边车、Secret、ConfigMap 或对象存储桶。

**配置：**

- **镜像与端口**：`docker.io/matszwe02/ytdlp_web_player:v1.3.4@sha256:dc47131d0ddf65bfd2761e34d24bb914164ab0b01b9185f4a0f87b1df124fce1`，使用 `imagePullPolicy: IfNotPresent`、容器端口 `5000` 和 `PORT=5000`。
- **公开路由**：根路径在 `https://<app-host>.<Sealos 域名>/` 提供播放器。`/watch?url=<encoded-url>` 渲染播放页面，`/info?url=<encoded-url>` 返回元数据和可用格式，`/download?url=<encoded-url>` 返回请求的媒体文件。
- **验证过的播放模式**：`DISABLE_TRANSCODING=True` 选择上游低资源模式。浏览器可以播放兼容的 HLS 流，`/download` 可以返回请求的媒体文件；在已验证的 `2` CPU / `512Mi` 配置中，实时转码及其后台来源下载保持关闭。
- **公网地址行为**：`PUBLISH_WITH_CLOUDFLARE=False` 使应用继续使用 Sealos 管理的 HTTPS Ingress，上游的临时 Cloudflare 隧道路径保持关闭。
- **时区与存储**：`TZ=Asia/Shanghai`、`DATA_PATH=/app/data`，一个 1Gi ReadWriteOnce 卷挂载到 `/app/data`。镜像使用默认的一小时 `MAX_VIDEO_AGE` 策略清理不活跃的 URL 缓存。
- **生成的部署字段**：Sealos 使用八位随机后缀生成 `app_name` 与 `app_host`。模板不提供覆盖输入项。
- **健康探针**：启动、就绪和存活探针都请求 `5000` 端口上的 `GET /`。启动探针周期为 5 秒、超时 5 秒、失败阈值 `60`；就绪探针为 10 秒、5 秒和阈值 `6`；存活探针为 30 秒、5 秒和阈值 `3`。
- **运行时用户与安全上下文**：镜像使用默认的 `root` 用户，挂载的数据目录由 root 写入。工作负载保留 `RuntimeDefault` seccomp、`allowPrivilegeEscalation: false`、全部 capabilities 丢弃，以及禁用 ServiceAccount Token。
- **启动与更新**：镜像包含 `yt-dlp`、Deno 和 FFmpeg。本模板关闭转码后，后台更新器仍会向 PyPI 检查新版 `yt-dlp`，并通过 GitHub 组件解析 JavaScript 挑战。
- **无内置认证**：部署没有登录页面、默认账号、注册流程或密码找回机制。访问控制需要由 Ingress、身份感知代理或私有网络提供。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| YT-DLP Web Player | 200m | 2 | 51Mi | 512Mi | `/app/data` 1Gi |

Sealos 于 2026-12-17 进行了线上验证。第一轮使用上游默认转码模式：处理一个 10 分钟 HLS 来源时，后台任务耗尽 `512Mi` 内存并触发 `OOMKilled` 重启。最终模板采用官方低资源模式 `DISABLE_TRANSCODING=True`，使用 `200m` CPU / `51Mi` 内存请求和 `2` CPU / `512Mi` 内存限制。冷启动替换 Pod 后，最终配置的 `/` 与 `/info` 均返回 HTTP `200`，下载接口返回 `video/mp4` 和 `1,128,375` 字节，缺失静态资源返回 HTTP `404`，可访问的 Mux HLS 流播放超过 `10` 秒。140.8 秒采样记录到 `1.04` 核峰值（限制的 `52%`）、`6/1391` 个 CFS 限流周期（`0.43%`）、`380.5Mi` 内存峰值、零 OOM、零重启，启动完成后没有就绪状态波动。

## 为什么在 Sealos 上部署 YT-DLP Web Player？

- **一键浏览器播放器**：通过一个 Sealos 模板创建 StatefulSet、持久化缓存、Service、Ingress 和 App 入口。
- **托管 HTTPS 访问**：获得公网域名和证书，无需额外配置反向代理或临时 Cloudflare 隧道。
- **持久化元数据与下载**：Pod 替换后仍可通过 `/app/data` 卷保留 URL 缓存和请求文件。
- **实测低负载配置**：以 `200m` CPU、`51Mi` 内存请求和 `2` CPU、`512Mi` 内存限制运行 HLS 播放和媒体下载。
- **Kubernetes 运维能力**：在 Sealos Canvas 中查看 Pod、日志、PVC 使用量、探针、事件和资源卡。
- **按量计费资源**：随着使用量变化，通过 Sealos 资源控制调整 CPU、内存和存储。
- **Canvas 与 AI 对话**：在同一个 Sealos 工作空间中查看工作负载状态并获取运维建议。

## 部署指南

1. 打开 [YT-DLP Web Player 模板](https://sealos.io/products/app-store/ytdlp-web-player)，点击 **立即部署**。
2. 保留生成的 `app_name` 与 `app_host`，确认 `1Gi` 数据卷，然后提交部署。模板不需要额外的账号或数据库输入。
3. 典型部署在 2-3 分钟内完成。首次拉取镜像可能更久；部署后打开 Canvas，查看 StatefulSet、Pod、PVC、Service、Ingress 和 App 入口。
4. 等待 Pod 显示 `1/1 Running`、`vn-appvn-data` PVC 显示 `Bound`，并确认重启次数保持为 0。
5. 检查容器日志，确认出现 `Uvicorn running on http://0.0.0.0:5000` 并成功启动播放器。首次 `yt-dlp` 更新检查需要访问 PyPI。
6. 打开 App 卡片或生成的 HTTPS 根地址，在首页输入框中粘贴支持的媒体页面地址或可访问的 HLS 清单并提交。
7. 等待播放页面解析标题和清晰度，开始播放并确认进度前进、浏览器没有视频错误。
8. 使用下载操作或调用 `/download?url=<encoded-url>`，确认所选文件以媒体内容类型下载。
9. 播放和下载后检查 Pod 日志，确认零重启、零 OOM，再删除临时 URL、下载文件和不再使用的测试部署。

## 访问与登录

访问入口为 `https://<app-host>.<Sealos 域名>/`。YT-DLP Web Player 没有登录页面、默认账号或首用户注册流程。所有能够访问公网地址的访客都可以使用播放器。

首次使用步骤：

1. 打开 Sealos App 链接或生成的 HTTPS 根地址。
2. 在输入框中粘贴支持的媒体 URL 或 HLS 清单并提交。
3. 在播放器中选择可用清晰度、开始播放，并确认标题和时长显示在播放页面。
4. 使用下载按钮或 `/download?url=<encoded-url>` 把媒体文件保存到本地设备。
5. 确认 `/info?url=<encoded-url>` 返回包含 `disable_transcoding: true` 的 JSON。

应用没有用户账号，因此也不存在内置密码找回路径。私有使用时，请通过认证代理或私有网络限制 Ingress 访问。应用会尽量阻止对本地网络地址的请求，该保护属于尽力而为。公网开放前，请阅读上游安全说明。

## 使用 YT-DLP Web Player

首页接受直连媒体地址、受支持的站点地址、HLS 清单或 `yt-dlp` 支持的搜索词。提交后，应用会打开 `/watch`、解析元数据，并在浏览器播放器中列出可用清晰度。

使用元数据接口查看应用解析结果：

```bash
BASE=https://<your-app-host>
MEDIA_URL='https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'

curl -sS --get --data-urlencode "url=$MEDIA_URL" "$BASE/info"
```

对于验证使用的 MDN 样本，`/info` 返回 HTTP `200`，标题为 `flower`，包含一个视频格式、一个视频来源和一个音频来源。`/download?url=<encoded-url>` 返回 HTTP `200`、`video/mp4` 和 `1,128,375` 字节。容器在 `/` 提供浏览器播放器，在 `/watch` 渲染提交的 URL，并对未知静态资源返回 `404`。

实时浏览器测试使用 Mux HLS 样本 `https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8`。播放器解析到 720p 码率，显示时长 `634.58` 秒，并在没有浏览器视频错误的情况下播放超过 `10` 秒。这验证了最终模板配置下的 HLS 串流流程。

上游镜像还提供播放列表、搜索、缩略图、直播、浏览器扩展接管等能力，具体说明见项目文档。本模板验证覆盖浏览器入口、元数据解析、HLS 播放、MP4 下载、持久化和缺失路由行为。需要外部站点登录或站点 Cookie 的功能需要额外配置。

默认模板关闭实时转码，以保持 `512Mi` 内存限制和 1Gi 卷预算。提供浏览器兼容 HLS 的来源可以直接使用该配置，直连媒体文件可以通过 `/download` 获取。需要 FFmpeg 转换的来源需要自定义部署，同时启用转码、增加内存和存储。

## 存储与缓存行为

StatefulSet 将 `vn-appvn-data` 这个 1Gi ReadWriteOnce 卷挂载到 `/app/data`。应用在该路径下创建按 URL 区分的目录，保存元数据、缩略图、直连串流清单、预览图和用户请求的媒体下载文件。删除该卷会清除缓存，应用需要重新解析对应 URL。

上游镜像使用 `MAX_VIDEO_AGE` 定期删除不活跃的 URL 目录，默认值为 `3600` 秒。用户下载和较长视频可能超过 1Gi 卷容量。请在 Canvas 中监控 PVC 使用量，删除不再需要的下载文件，或使用支持卷扩展的存储类扩容。

镜像升级时保持 `/app/data` 不变，可以保留常用元数据和直连清单。备份时只需复制需要的 URL 元数据和下载文件；缓存可以从来源地址重新生成。

## 扩缩容

本模板固定运行一个副本，因为应用把按 URL 区分的缓存和下载写入一个 ReadWriteOnce 卷，并在容器内维护进程级下载工作器。模板把 Launchpad 最小和最大副本数都固定为 `1`，并让 `serviceName`、Service 和 Ingress 指向同一个 StatefulSet。横向扩展需要共享的外部缓存与下载架构，本模板不提供该架构。

通过 StatefulSet 资源卡纵向调整资源。已验证配置使用 `200m` CPU、`51Mi` 内存请求和 `2` CPU、`512Mi` 内存限制。播放和下载检查期间实测峰值为 `1.04` 个 CPU 核和 `380.5Mi` 内存；并发用户或更重的提取任务可以按 Sealos 资源阶梯逐档提高。每次修改后都执行一次全新滚动，并重复 HLS 播放、MP4 下载、`/info`、缺失路由、日志、OOM 和 60 秒稳定性检查。

初始数据卷为 1Gi。用户下载量增加或缓存保留时间延长时，可以扩展卷，或通过应用流程删除不需要的文件。在自定义部署中启用转码前，请先增加内存和存储；默认模板配置关闭了该后台流程。

## 故障排查

### Pod 显示 `OOMKilled` 或持续重启

检查 Pod 事件、容器状态、cgroup 计数器和日志：

```bash
kubectl get pod,pvc,svc,ingress -n <namespace> | grep <app-name>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300
```

验证过的模板设置 `DISABLE_TRANSCODING=True`，内存限制为 `512Mi`。开启实时转码后，后台 HLS 下载工作器在线上测试中耗尽了该限制。使用当前模板时保持低资源模式。自定义转码部署需要增加内存、CPU 和存储，然后执行全新滚动并重复播放与 OOM 检查。

### 媒体站点解析失败或返回网络错误

Pod 需要访问来源站点的出站 HTTPS、用于 `yt-dlp` 更新的 PyPI，以及用于 JavaScript 挑战组件的 GitHub。Sealos 线上测试中，YouTube 与 Vimeo 连接重置，Bilibili 返回 HTTP `412`，archive.org 超时，MDN 和 Mux 地址正常。请在集群内确认 Pod 可以访问来源，查看容器日志中的 `yt-dlp` 信息，并选择部署网络可达的来源。

### 页面可以打开，但普通 MP4 地址无法播放

通用文件地址解析后可能缺少宽度和高度元数据，上游播放器因此可能选择不适合的清晰度或需要转换。只需保存文件时使用 `/download?url=<encoded-url>`；也可以使用提供分辨率和串流元数据的受支持媒体页面或 HLS 清单。先运行 `/info` 检查解析出的标题、格式、来源和 `disable_transcoding` 值。

### 播放继续进行，但日志显示 `/external` 错误

上游直连 HLS 路径在浏览器请求相邻分片时可能产生瞬时代理错误。线上测试中，播放超过 `10` 秒，Pod 保持 Ready 且零重启；停止播放后，日志恢复稳定空闲状态。可以刷新播放器、从最低清晰度开始，并在提供方分片地址不稳定时确认 `/download` 仍然可用。

### 1Gi 数据卷已满

用户下载和较长视频可能占满唯一的 1Gi 卷。通过 Canvas 或 Kubernetes 检查使用量，删除不再需要的下载文件，并让上游一小时缓存保留策略清理不活跃 URL 目录。持续处理大文件时，请使用支持扩展的存储类扩容 `vn-appvn-data`，或用更大的持久卷配置重新部署。

### `yt-dlp` 显示旧版本或更新失败

镜像在启动时以及之后每 24 小时检查 PyPI。更新失败时，镜像内置版本继续运行。请确认 Pod 可以访问 `pypi.org` 和 GitHub，检查日志中的 `Downloading latest yt-dlp`、`yt-dlp downloaded` 或警告，并在恢复网络后重启 Pod。

### 获取帮助

- [YT-DLP Web Player 部署与配置](https://github.com/Matszwe02/ytdlp_web_player#configuration)
- [YT-DLP Web Player Docker 说明](https://github.com/Matszwe02/ytdlp_web_player#docker)
- [YT-DLP Web Player 问题跟踪](https://github.com/Matszwe02/ytdlp_web_player/issues)
- [yt-dlp 支持文档](https://github.com/yt-dlp/yt-dlp/wiki)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

YT-DLP Web Player 使用 [GNU General Public License v2.0](https://github.com/Matszwe02/ytdlp_web_player/blob/v1.3.4/LICENSE) 发布。重新分发或修改应用前，请查看上游许可证以及 `yt-dlp`、FFmpeg、Deno 和其他内置运行时组件的许可证。
