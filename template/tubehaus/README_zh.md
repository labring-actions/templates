# 在 Sealos 上部署和托管 TubeHaus

TubeHaus 是一款私有自托管 YouTube 客户端，无谷歌账号、无广告、无追踪。本 Sealos 模板以单副本 StatefulSet 同容器组部署摘要固定的 `2.10.0` `tubehaus-web`（Caddy + 前端 SPA）与 `tubehaus`（Python/yt-dlp/deno 后端），启用官方 `HT_WARP=0` 无特权模式（无需 `NET_ADMIN`），采用回环健康探针、持久化 `/data` 与 `/caddy-data` 存储卷以及 HTTPS Ingress 路由。

![TubeHaus 英文官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/tubehaus/website-screenshot.webp)

## 关于 TubeHaus 托管

部署会创建一个单副本 StatefulSet，同 Pod 运行 `tubehaus-web:2.10.0`（在 TCP `8080` 托管静态页面并反代 API 与视频流）和 `tubehaus:2.10.0`（在回环 `127.0.0.1:3010` 提供后端接口，设置 `HT_WARP=0`）。两块 `1Gi` `openebs-backup` ReadWriteOnce 卷分别挂载至 `/data`（保存 `config.json`、`session.key`、`users.json`、deno 缓存与下载文件）和 `/caddy-data`（`XDG_DATA_HOME`）。整个应用无需独立数据库。

Sealos 线上实测通过回环 `exec` 探针（`curl -fsS http://127.0.0.1:3010/api/p/health`）验证就绪，在首启向导中输入 `tubehaus` 日志打印的 6 位设置码，完成「只有我」模式及管理员账号创建后，已登录请求 `/api/p/auth/check` 返回 HTTP `204`，未登录 HTML 访问 `/` 返回 `302` 跳转 `/login` 且 `/api/p/auth/check` 返回 `401`，`/data` 正常落盘 `config.json`、`session.key` 与 `users.json`。稳定运行 60 秒后，`tubehaus` 内存为 `120.3MiB`（`126,103,552` 字节）、`1` CPU 下 CFS 限流 `10/111`（`9.01%`），`tubehaus-web` 内存为 `66.2MiB`（`69,423,104` 字节）、`500m` 下限流 `2/60`（`3.33%`）。

## 常见使用场景

- **个人私有 YouTube 客户端**：免谷歌账号、免追踪地管理订阅、观看历史、Shorts、播放列表与音乐。
- **家庭多账号服务器**：在初始化向导中选择「家庭」模式，为每位成员提供独立的订阅与历史记录。
- **公开浏览器媒体库实例**：切换为「所有人（公开服务器）」模式，由访客各自在浏览器端保存媒体库。
- **移动端与电视端后端**：将原生 TubeHaus Android、iOS/iPadOS、TV 和桌面客户端连接到你的 Sealos HTTPS 地址。

## TubeHaus 托管依赖

- 一个可调度单副本 StatefulSet（`tubehaus-web` `500m/256Mi`、`tubehaus` `1` CPU / `256Mi`）并提供两块 `1Gi` `openebs-backup` ReadWriteOnce 卷的 Sealos 工作空间。
- 若需检索、播放 YouTube 视频及预热 SABR 令牌，需集群所在区域具备访问 YouTube 的出网链路。

### 部署依赖

- [TubeHaus 官方网站](https://biolend83.github.io/tubehaus/) - 产品介绍、客户端下载与配置文档。
- [TubeHaus GitHub 仓库](https://github.com/biolend83/tubehaus) - 源码、发行版本与镜像构建。
- [TubeHaus Compose 参考](https://github.com/biolend83/tubehaus/blob/v2.10.0/docker-compose.yml) - 上游服务拓扑与环境变量定义。

## 实现细节

### 架构组件

- **StatefulSet（`${{ defaults.app_name }}`）**：同 Pod 部署 `tubehaus-web:2.10.0`（Caddy 代理与 Web UI，端口 `8080`）和 `tubehaus:2.10.0`（后端 API，`127.0.0.1:3010`）。
- **持久化卷（`openebs-backup`，`ReadWriteOnce`）**：`1Gi` 挂载至 `/data`（`vn-data`）存储应用状态，`1Gi` 挂载至 `/caddy-data`（`vn-caddyvn-data`）存储 Caddy 数据。
- **Service（`${{ defaults.app_name }}`）**：ClusterIP 将 `80` 端口转发至容器 `8080` 端口（`http`）。
- **Ingress（`${{ defaults.app_name }}`）**：托管 TLS HTTPS 入口 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，配置 `32m` 请求体上限与 `300s` 超时。
- **App（`${{ defaults.app_name }}`）**：Sealos 桌面卡片，打开 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。

### 配置

- **镜像**：`ghcr.io/biolend83/tubehaus-web:2.10.0@sha256:7c535999d7391dbab90e8516a3bf847d44c64bf3c7bfb601fcbbd49bf16ab4e4` 与 `ghcr.io/biolend83/tubehaus:2.10.0@sha256:49668bd2e873251b250235ff301bd543591e205a4e6b87da457872211d8bdea6`。
- **Caddy 前端**：`TUBEHAUS_SITE=:8080`、`TUBEHAUS_SERVER=127.0.0.1:3010`、`TUBEHAUS_AUTH=auto`、`TUBEHAUS_TRUSTED_PROXIES=private_ranges` 与 `XDG_DATA_HOME=/caddy-data`。
- **后端服务**：`HT_WARP=0`（跳过 Cloudflare WARP 与 `NET_ADMIN`）、`HT_BIND=127.0.0.1`、`HT_PORT=3010`、`HT_SITE=${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`、`HT_PUBLIC_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`、`HT_STATE=/data`、`HT_DOWNLOAD_DIR=/data/dl`、`HT_VID_PREFETCH=4`、`HT_LINK_PREVIEWS=1` 与 `TZ=Asia/Shanghai`。
- **健康探针**：`tubehaus-web` 使用 `http`（`8080`）TCP 探测；`tubehaus` 使用回环 `exec` 探针执行 `curl -fsS http://127.0.0.1:3010/api/p/health`，保证 `3010` 仅监听回环地址。

### 资源分配

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | --- | --- | --- | --- | --- |
| Web/Caddy（`${{ defaults.app_name }}`） | `50m` | `500m` | `25Mi` | `256Mi` | `1Gi` `/caddy-data`（`openebs-backup`） |
| TubeHaus 后端（`tubehaus`） | `100m` | `1` | `25Mi` | `256Mi` | `1Gi` `/data`（`openebs-backup`） |

Sealos 线上实测 `tubehaus` 内存为 `120.3MiB`、`1` CPU 下 CFS 限流 `10/111`（`9.01%`），`tubehaus-web` 内存为 `66.2MiB`、`500m` 下限流 `2/60`（`3.33%`），零 OOM、零重启。

## 为什么在 Sealos 上部署 TubeHaus？

- **一键部署**：单个 [Sealos](https://sealos.io) 模板即可拉起完整前后端、HTTPS 与持久化存储卷。
- **零额外特权**：采用官方应用商店推荐的 `HT_WARP=0` 模式，无需 `NET_ADMIN` 即可稳定运行。
- **回环隔离后端**：将 `3010` API 端口限定在 `127.0.0.1`，通过回环 `exec` 探针完成健康检测。
- **轻量按需计费**：双容器合计请求仅 `150m` CPU 与 `50Mi` 内存。

## 部署指南

1. 打开 [TubeHaus 模板页](https://sealos.io/products/app-store/tubehaus) 并点击 **Deploy Now**（立即部署）。
2. 镜像拉取完成后等待 2-3 分钟，确认 StatefulSet 为 `1/1 Running`（`0` 次重启）且两块 `openebs-backup` PVC 均为 `Bound`。
3. 在 Sealos 应用管理打开实例详情，查看 `tubehaus` 容器日志并复制 6 位 `TubeHaus setup code`。
4. 在浏览器打开生成的公网 HTTPS 地址进入一次性设置向导（`/y/server.html`）。
5. 填入 6 位设置码，选择使用模式（**只有我**、**家庭**、**所有人**或**不登录**），填写用户名（`3-24` 位小写字母、数字或 `_`）与密码（至少 `8` 位），提交后即可进入首页。

## 访问与安全

TubeHaus 首次启动时会在 `tubehaus` 容器日志中打印一次性 6 位设置码。完成账号模式（只有我/家庭）初始化后，`TUBEHAUS_AUTH=auto` 会通过 Caddy `forward_auth` 调用 `/api/p/auth/check` 鉴权：未登录浏览器访问重定向 `302` 至 `/login`，未登录 API 请求返回 `401`。Service 与 Ingress 仅对外暴露 `8080` 端口，`3010` 始终绑定在 `127.0.0.1`。

## 使用 TubeHaus

### 使用模式与客户端连接

- **使用模式切换**：初始化完成后可在 **设置 → 服务器设置** 中调整模式。
- **客户端连接**：原生 TubeHaus 手机、桌面与 TV 客户端可直接填入 `https://<app_host>.<Sealos domain>`。
- **离线缓存目录**：离线保存的视频位于持久化卷 `/data` 下的 `/data/dl` 目录。

## 存储与持久化

所有配置、会话、账号与缓存均保存在 `/data`（`config.json`、`session.key`、`users.json`、`deno/` 与 `sabr/`），Caddy 运行数据保存在 `/caddy-data`。由于 Caddy `@page` 规则校验 `Accept: *text/html*`，不带该请求头的 `curl /` 会返回 HTTP `404`，浏览器访问返回 HTTP `200`。

## 扩缩容

由于 `/data` 与 `/caddy-data` 使用 `ReadWriteOnce` 卷且状态保存在本地 JSON 文件中，本模板固定为单副本（`minReplicas: 1`、`maxReplicas: 1`）。

若需启用 Whisper 实时字幕、流预读（`HT_READAHEAD`）或大体积离线下载：

- 将 `tubehaus` 内存从 `256Mi` 上调至 `1024Mi` 及以上（CPU 同步上调至 `2`）。
- 按下载留存需求将 `/data` 存储卷扩容至 `1Gi` 以上。

## 故障排查

### 日志提示 `sabr` 预热 `fetch failed`

杭州区域实测因无法直连 YouTube，启动日志出现 `sabr` 令牌与播放器预热 `fetch failed`。若所在集群区域无法直连 YouTube，请在 `tubehaus` 容器环境变量中设置 `HT_PROXY`（格式 `host:port`）。

### `curl https://<domain>/` 返回 HTTP `404`

Caddy 仅对包含 `Accept: text/html` 的请求返回前端页面。健康检测请访问 `/api/p/health`（HTTP `200`），或用 `curl -H 'Accept: text/html'` 测试根路径。

### 获取帮助

- [TubeHaus 官方文档](https://biolend83.github.io/tubehaus/)
- [TubeHaus GitHub Issues](https://github.com/biolend83/tubehaus/issues)
- [Sealos 官方文档](https://sealos.io/docs)

## 许可证

TubeHaus 基于 [AGPL-3.0 许可证](https://github.com/biolend83/tubehaus/blob/main/LICENSE) 发布。
