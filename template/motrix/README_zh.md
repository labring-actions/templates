# 在 Sealos 上部署和托管 Motrix

Motrix 是一款功能完备的开源下载管理器，将现代 Web 界面与定制版 `aria2` 引擎结合，支持 HTTP、BitTorrent 与磁力链接下载。本 Sealos 模板以单副本非 root StatefulSet 部署锁定摘要的 `motrixapp/motrix-server` 镜像，为状态数据与下载文件配置独立持久化卷，内置 WebSocket 事件路由与自动生成的访问令牌。

![Motrix 官方英文网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/motrix/website-screenshot.webp)

## 关于 Motrix 托管

部署会创建一个以非 root UID/GID `1000`（`node`）运行的单副本 StatefulSet，镜像为 `docker.io/motrixapp/motrix-server:2.7.2`（支持 `linux/amd64` 与 `linux/arm64`），并挂载两个 `1Gi` ReadWriteOnce 卷至 `/data` 与 `/downloads`，同时创建映射 `80 -> 8080`（`http`）与 `16801`（`mdxp`）的 ClusterIP Service、主站 HTTPS Ingress、`/rpc/events` WebSocket Ingress 以及 Sealos 应用入口。首次启动时自动生成的 24 位 `MOTRIX_OPERATOR_TOKEN` 用于保护 Web 界面与 RPC 接口。

在 Sealos 线上实测调优中，`500m` 与 `1` CPU 档位在冷启动阶段分别出现 `24.0%` 与 `27.9%` 的 CFS 限流（超过 `10%` 阈值），因此将上限调整为 `2` CPU / `128Mi` 内存。在该档位下，冷启动与两次真实 HTTP 下载（`https://example.com/` 与 `https://www.iana.org/domains/reserved`）均顺利完成，60 秒稳定窗口累计 CFS 限流仅为 `1/236`（`0.42%`），内存占用 `86.8MiB`（`91062272` 字节），零 OOM、零重启，`/healthz` 返回 HTTP `200`，未认证请求 `/api/diagnostics` 返回 HTTP `401`，Pod 重启后已下载文件与 SQLite 数据库全部保留。

## 常见使用场景

- **集中式 HTTP 下载中心**：通过浏览器使用 Motrix Web 界面排队管理大文件下载，并持久保存到 `/downloads`。
- **面向远程代理与 CLI 的无头下载器**：使用 `MOTRIX_OPERATOR_TOKEN` 调用 RPC 接口，或通过集群内部 MDXP 监听端口配对兼容客户端。
- **可扩展插件工作流**：安装 `.moext` 插件并将插件配置、日志及加密密钥箱持久保存在 `/data`。
- **替代纯桌面端下载器**：在 Kubernetes 上持续运行下载历史、配置与引擎状态，并由 Sealos 自动提供 HTTPS 访问。

## Motrix 托管依赖

- 可调度单个 StatefulSet（上限 `2` CPU / `128Mi`）并支持在 `openebs-backup` 上申请两个 `1Gi` ReadWriteOnce 卷的 Sealos 工作空间。
- 集群需具备访问目标下载 URL 的出站 HTTP/HTTPS 网络能力（若需在设置中可选安装 FFmpeg，还需访问 GitHub Releases）。
- 若需从集群外部访问内部 MDXP 监听端口（`16801/tcp`），需自行配置额外反向代理或隧道。

### 部署依赖

- [Motrix 官方网站](https://motrix.app) - 产品概览、功能介绍与文档。
- [Motrix GitHub 仓库](https://github.com/agalwood/Motrix) - 源代码、发行版与容器构建文件。
- [Docker Server 部署文档](https://github.com/agalwood/Motrix/blob/v2.7.2/docs/docker-server.md) - 官方关于 `8080`/`16801` 端口、卷、`MOTRIX_OPERATOR_TOKEN` 与故障排查的说明。
- [官方 Docker Compose 文件](https://github.com/agalwood/Motrix/blob/v2.7.2/compose.named-volumes.yaml) - `v2.7.2` 命名卷部署参考。
- [Motrix GitHub 问题反馈](https://github.com/agalwood/Motrix/issues) - 上游 Bug 反馈与社区支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/motrix`）**：声明元数据、图标、截图、README 链接、`tool` 与 `storage` 分类，以及自动生成的 `app_name`、`app_host` 和 24 位 `operator_token`。
- **StatefulSet（`${{ defaults.app_name }}`）**：单副本非 root 工作负载（`runAsUser: 1000`、`runAsGroup: 1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`terminationGracePeriodSeconds: 120`），镜像为 `docker.io/motrixapp/motrix-server:2.7.2@sha256:3e6cb9b6b24f39bd1b5cce32e75ae78c441d607674c2acf3a7a8dd5e73964ea5`。
- **持久化卷（`vn-data`、`vn-downloads`）**：两个基于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷，分别挂载至 `/data`（保存 SQLite 数据库 `motrix.db` 与 `aria2.db`、`aria2.conf`、`aria2.session`、`settings.json`、`secrets.lockbox`、插件以及临时目录 `/data/tmp`）与 `/downloads`。
- **Service（`${{ defaults.app_name }}`）**：ClusterIP Service，将 `80/tcp` 映射至容器端口 `8080`（`http`），并将 `16801/tcp` 映射至容器端口 `16801`（`mdxp`）。
- **主 HTTP Ingress（`${{ defaults.app_name }}`）**：TLS 终止的 HTTPS Ingress，将 `/` 转发至端口 `80`，配置 `32m` 请求体上限与 `300s` 代理超时。
- **WebSocket Ingress（`${{ defaults.app_name }}-ws`）**：二级 TLS Ingress，将 `/rpc/events` 转发至端口 `80`，配置 `backend-protocol: WS` 与 `3600s` 读写超时以保障实时事件流。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：在 Launchpad 与 Canvas 中打开 `https://<app_host>.<Sealos 域名>`。

**配置：**

- **镜像与端口**：`docker.io/motrixapp/motrix-server:2.7.2@sha256:3e6cb9b6b24f39bd1b5cce32e75ae78c441d607674c2acf3a7a8dd5e73964ea5`，Web UI/API 监听 `8080/tcp`（`PORT=8080`），集群内部 MDXP 监听 `16801/tcp`（`MOTRIX_MDXP_HOST=0.0.0.0`、`MOTRIX_MDXP_PORT=16801`）。
- **公网地址与来源校验**：`MOTRIX_PUBLIC_URL=https://<app_host>.<Sealos 域名>` 与生成的 HTTPS 域名保持一致，确保浏览器 Origin 校验放行 `/rpc/events` WebSocket 连接与配对链接。
- **存储路径**：`MOTRIX_DATA_DIR=/data`、`MOTRIX_TEMP_DIR=/data/tmp`、`MOTRIX_PLUGIN_DIR=/data/plugins`、`MOTRIX_DEFAULT_SAVE_DIR=/downloads`、`MOTRIX_ALLOWED_SAVE_DIRS=/downloads`。
- **安全与令牌**：`MOTRIX_OPERATOR_TOKEN` 接收自动生成的 24 位 `defaults.operator_token`；`MOTRIX_ARIA2_RPC_LISTEN_ALL=false` 使原生 aria2 RPC（`16800`）仅监听容器回环；默认保持 `MOTRIX_REMOTE_EXTENSION_ENABLED=false` 与 `MOTRIX_ALLOW_INSECURE_OPERATOR_HTTP=false`；`MOTRIX_TORRENT_BODY_LIMIT_MIB=8` 限制种子 JSON 请求体大小。
- **时区与健康探针**：`TZ=Asia/Shanghai`。启动探针（`5s`、`failureThreshold: 30`）、就绪探针（`10s`）与存活探针（`30s`）请求 `http` 端口的 `GET /healthz`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Motrix StatefulSet | 200m | 2 | 12Mi | 128Mi | 1Gi RWO `/data` + 1Gi RWO `/downloads` |

在 `2` CPU / `128Mi` 档位下实测 cgroup 统计：冷启动限流 `1/89`（`1.12%`，内存 `63.3MiB`），两次 HTTP 下载后限流 `1/121`（`0.83%`，内存 `86.1MiB`），60 秒稳定窗口后累计限流 `1/236`（`0.42%`，内存 `86.8MiB`，累计限流时长 `12ms`），零 OOM、零重启。

## 为什么在 Sealos 上部署 Motrix？

- **一键部署**：通过单个 [Sealos](https://sealos.io) 模板完成持久化存储、HTTPS 域名、WebSocket 事件路由与随机访问令牌配置。
- **Kubernetes 底座**：以受限非 root StatefulSet（`UID 1000`、`RuntimeDefault` seccomp、丢弃全部 Linux 能力）运行，内置健康探针与 `120s` 优雅停机。
- **按量付费资源**：仅请求 `200m` CPU 与 `12Mi` 内存，同时在 Canvas 中保留弹性升至 `2` CPU / `128Mi` 的突发余量。
- **持久化存储**：将小体积 SQLite 状态数据（`/data`）与下载载荷（`/downloads`）分离到两个独立的 ReadWriteOnce 卷上。

## 部署指南

1. 打开 [Motrix 模板](https://sealos.io/products/app-store/motrix) 并点击 **Deploy Now**。
2. 确认自动生成的应用名与公网域名并提交部署，无需手动填写机密参数。
3. 镜像拉取完成后，典型部署耗时约 2-3 分钟。等待 StatefulSet 达到 `1/1 Running` 与 `0` 次重启，并确认 `vn-data` 与 `vn-downloads` 状态均为 `Bound`。
4. 在 Canvas 的 StatefulSet 详情中读取自动生成的 `MOTRIX_OPERATOR_TOKEN` 环境变量。
5. 打开公网 HTTPS 地址或应用卡片，将 `MOTRIX_OPERATOR_TOKEN` 粘贴到 **Access password** 输入框并点击 **Sign in**。
6. 确认 **Dashboard** 显示 `ENGINE: Ready (aria2 v1.37.0)` 后即可开始添加 HTTP、种子或磁力链接任务。

## 登录与访问

Motrix Server 在根路径（`/`）强制要求令牌认证，显示仅包含单个 **Access password** 输入框（`input[name="operator-token"]`）的 **Sign in to Motrix** 表单，无独立用户名或自助注册流程。

1. 打开 Sealos Canvas，选择 Motrix StatefulSet，复制 `MOTRIX_OPERATOR_TOKEN` 的值。
2. 打开 `https://<app_host>.<Sealos 域名>/`。
3. 将 `MOTRIX_OPERATOR_TOKEN` 粘贴至 **Access password**，点击 **Sign in**。
4. 如需通过 API/RPC 编程访问，携带请求头 `Authorization: Bearer <MOTRIX_OPERATOR_TOKEN>`（已通过 `GET /rpc/auth/status` 验证返回 `{"authed":true,"mode":"bearer","tokenSource":"env",...}`）。未认证请求 `/api/diagnostics` 返回 HTTP `401`。
5. 由于 `MOTRIX_OPERATOR_TOKEN` 由环境变量注入，其优先级高于 `/data/operator-token`。如需找回或轮换凭据，直接在 Canvas 中查看或修改 `MOTRIX_OPERATOR_TOKEN` 并等待 StatefulSet 滚动更新。

## 使用 Motrix

### 仪表盘与下载任务

登录后左侧边栏提供 **Dashboard**、**Downloads**、**Trackers**、**Plugins**、**Notifications** 与 **Settings**。点击 **New task**（或调用 `POST /rpc/command/command%3AcreateTask`，请求体 `{"args":[{"type":"http","uris":["https://..."],"saveDir":"/downloads"}]}`）即可创建下载任务。完成的文件会写入容器内的 `/downloads`。

### 可选媒体工具与插件

官方镜像默认不包含 FFmpeg。如需合并 HLS/DASH 流或运行依赖 FFmpeg 的插件，打开 **Settings -> Integration -> Media Tools** 点击 **Install FFmpeg**（需具备访问 GitHub Releases 的出站 HTTPS 网络，安装结果保存在 `/data/binaries/ffmpeg-verified`）。

## 存储与持久化

Motrix 使用两个基于 `openebs-backup` 的独立 `1Gi` ReadWriteOnce 卷：

- `/data`（`vn-data`）：保存 `motrix.db`、`aria2.db`、`aria2.conf`、`aria2.session`、`settings.json`、`tracker.json`、`secrets.lockbox`、用户插件与 `/data/tmp`。
- `/downloads`（`vn-downloads`）：保存进行中及已完成的下载文件。

经 Pod 重启实测验证，两个已下载文件（`/downloads/download`，`577` 字节；`/downloads/reserved`，`8673` 字节）与 SQLite 状态文件（`/data/aria2.db`、`/data/motrix.db`、`/data/secrets.lockbox`）均在容器重建后完整保留。

## 扩缩容

Motrix Server 在 `ReadWriteOnce` 卷上读写 SQLite 数据库（`motrix.db` 与 `aria2.db`）并托管单个 `aria2c` 进程，因此本模板将副本数固定为 `1`（`minReplicas: 1`、`maxReplicas: 1`），不支持多副本水平扩容。

面对大文件下载或并发 BitTorrent/媒体任务时，可按以下方式扩容：

- 在 Canvas 中按 Sealos 资源阶梯纵向提高 CPU 与内存上限（例如大种子解析或媒体工具导致内存升高时，可从 `128Mi` 升至 `256Mi/512Mi`，CPU 可升至 `3` 核）。
- 下载超过 `1Gi` 的文件前，在 Sealos 中提前扩大 `/downloads` 持久卷容量。

## 故障排查

### 登录失败或 API 请求返回 `401`

请核对是否从 Canvas 的 StatefulSet 环境变量中完整复制了 `MOTRIX_OPERATOR_TOKEN`。环境变量令牌会覆盖 `/data/operator-token`，旧文件令牌将被忽略。同一来源 IP 每分钟失败 20 次后会触发临时限流，需等待 1 分钟后重试。

### 实时事件退回 5 秒一次的 HTTP 轮询

确认浏览器访问的 HTTPS 域名与 `MOTRIX_PUBLIC_URL` 完全一致，且二级 WebSocket Ingress（`<app_name>-ws`，转发 `/rpc/events`）处于正常状态并设置了 `backend-protocol: WS`。域名不匹配会导致日志出现 `operator event connection rejected`。

### 启动探针失败或下载目录报 `EACCES` 权限错误

容器以 UID/GID `1000`（`node`）运行。确认 Pod 保留了 `fsGroup: 1000` 与 `fsGroupChangePolicy: OnRootMismatch`，以确保 `/data` 与 `/downloads` 可写。不要切换为 root 用户或添加 `emptyDir` 挂载。

### 获取帮助

- [Motrix Docker Server 文档](https://github.com/agalwood/Motrix/blob/v2.7.2/docs/docker-server.md)
- [Motrix GitHub 问题反馈](https://github.com/agalwood/Motrix/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Motrix 采用 MIT 许可证（`MIT`），详见 [Motrix LICENSE 文件](https://github.com/agalwood/Motrix/blob/main/LICENSE)（第三方组件声明见 `THIRD_PARTY_NOTICES.md`）。本 Sealos 模板遵循 `templates` 仓库的许可证。
