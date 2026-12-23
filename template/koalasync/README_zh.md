# 在 Sealos 上部署和托管 KoalaSync

KoalaSync 是一款极简、注重隐私的 Socket.IO 视频同步中继服务器，配合 KoalaSync 浏览器扩展可同步 YouTube、Twitch、Netflix、Emby、Jellyfin 及任意 HTML5 `<video>` 视频播放。本 Sealos 模板部署固定摘要的 `ghcr.io/shik3i/koalasync:v1.0.2` 中继服务，零持久化运行、自动生成 `SERVER_SALT` 与 `ADMIN_METRICS_TOKEN`，并配置根 HTTP 与 `/socket.io` 专用 WebSocket 双 Ingress。

![KoalaSync 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/koalasync/website-screenshot.webp)

## 关于 KoalaSync 托管

KoalaSync 由无依赖浏览器扩展（Chrome、Firefox、Edge）和基于内存的 Node.js Socket.IO 中继服务器组成。所有房间仅存在于内存中，无数据库、无账号、无磁盘会话记录。自建中继可为朋友与社区提供私有的远程观影基础设施，并自主控制房间数和人数上限。

本模板固定 `ghcr.io/shik3i/koalasync:v1.0.2@sha256:0f5db2db80da80a8c83f1b9aca1abf73f118fc5eed48e6f766ed49fa2c41a72c`（Node 20），在同一公网域名下配置两个 TLS Ingress：根路径 HTTP Ingress 返回 `/`（`{"status":"online","service":"KoalaSync Relay"}`），专用 WebSocket Ingress 将 `/socket.io` 以 `backend-protocol: WS` 和 3600 秒读写超时代理至后端。模板默认自动生成 `SERVER_SALT` 与 `ADMIN_METRICS_TOKEN`，避免使用仓库公开默认盐值。

2026-12-24 在 Sealos 命名空间 `ns-pt2kqczm` 的线上验证确认了干净启动日志（`KoalaSync Relay running on port 3000`）、`/` 返回 HTTP `200`（`{"status":"online","service":"KoalaSync Relay"}`）、缺失路径返回 `404`、`wss://<app-host>.<Sealos 域名>/socket.io/?EIO=4&transport=websocket` 握手成功并返回 Engine.IO `0{"sid":...}`，以及在调优后的 `2` CPU / `128Mi` 规格下零 CFS 节流（`13.9MiB` 内存、零 OOM、零重启）。

## 常见使用场景

- **私有远程观影房间**：通过自有中继与朋友同步 YouTube、Twitch、Netflix、Emby 或 Jellyfin 的播放、暂停和进度。
- **零持久化隐私保护**：房间状态仅存内存，密码经盐值哈希，无日志落盘。
- **自托管媒体库搭档**：配合自建 Jellyfin 或 Emby，把 KoalaSync 扩展指向你的 Sealos 域名。
- **多端剧集同步**：通过房主、协管与邀请链接协调追剧节奏。

## KoalaSync 托管依赖

- 支持单副本 Deployment、一个 ClusterIP Service 以及两个 TLS Ingress（根 HTTP 与 `/socket.io` WebSocket）的 Sealos 命名空间。
- 从 Chrome 应用商店、Firefox 附加组件、Edge 扩展商店或 [GitHub Releases](https://github.com/Shik3i/KoalaSync/releases) 安装 KoalaSync 浏览器扩展。

### 部署依赖

- [KoalaSync 官方网站](https://sync.koalastuff.net) — 产品介绍、扩展商店入口与帮助中心。
- [KoalaSync GitHub 仓库](https://github.com/Shik3i/KoalaSync) — 源码、扩展包、中继文档与 Issue。
- [官方服务端 README](https://github.com/Shik3i/KoalaSync/blob/main/server/README.md) — 中继环境变量与自托管说明。
- [MIT 许可证](https://github.com/Shik3i/KoalaSync/blob/main/LICENSE) — 上游开源许可证。
- [Sealos 文档](https://sealos.io/docs) — 应用商店、Canvas、Kubernetes、网络与资源指南。

## 实现细节

**架构组件：**

- **Template CR（`Template/koalasync`）**：声明元数据、官网、仓库地址、图标、截图、README 链接、`tool` 分类，以及自动生成的 `app_name`、`app_host`、`server_salt` 与 `admin_metrics_token`。
- **Deployment（`${{ defaults.app_name }}`）**：单副本无状态部署（`minReplicas: "1"`、`maxReplicas: "1"`、`revisionHistoryLimit: 1`、`automountServiceAccountToken: false`）。
- **中继容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/shik3i/koalasync:v1.0.2@sha256:0f5db2db80da80a8c83f1b9aca1abf73f118fc5eed48e6f766ed49fa2c41a72c`，监听 `3000` 端口。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：将 `80` 端口转发至容器 `3000` 端口（`http`）。
- **根路径 HTTP TLS Ingress（`${{ defaults.app_name }}`）**：通过 HTTPS 暴露 `GET /`（`{"status":"online","service":"KoalaSync Relay"}`）。
- **WebSocket TLS Ingress（`${{ defaults.app_name }}-ws`）**：将 `/socket.io` 以 `backend-protocol: WS` 及 3600 秒读写超时路由至后端。
- **应用入口（`${{ defaults.app_name }}`）**：在 Sealos 桌面中指向 `https://<app-host>.<Sealos 域名>`。

**配置：**

- **镜像与标签**：`ghcr.io/shik3i/koalasync:v1.0.2@sha256:0f5db2db80da80a8c83f1b9aca1abf73f118fc5eed48e6f766ed49fa2c41a72c`，设置 `imagePullPolicy: IfNotPresent`。
- **端口与路由**：容器端口 `3000` 映射至 Service `80`。`GET /` 返回 `200 {"status":"online","service":"KoalaSync Relay"}`；缺失路径返回 `404`；`WSS /socket.io/?EIO=4&transport=websocket` 升级并返回 Engine.IO `0{"sid":...}`。
- **自动生成密钥**：`SERVER_SALT`（`${{ random(48) }}`）用于哈希房间密码；`ADMIN_METRICS_TOKEN`（`${{ random(48) }}`）用于保护新版可选管理指标端点。
- **中继限制与开关**：`PORT=3000`、`MIN_VERSION=1.0.0`、`MAX_ROOMS=1000`、`MAX_PEERS_PER_ROOM=25`、`DEBUG_LOGGING=0`。
- **持久化与健康探针**：零持久化（无 PVC）。由于 `v1.0.2` 在 `/` 而非 `/health` 返回在线状态 JSON，启动、就绪与存活探针均探测 `GET /`。
- **首次启动行为**：不到 2 秒即可启动完成并接受 Socket.IO WebSocket 连接，无数据库迁移或初始化向导。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | --- |
| KoalaSync 中继容器（`${{ defaults.app_name }}`） | 200m | 2 | 12Mi | 128Mi | 无状态（纯内存） |

2026-12-24 在 `ns-pt2kqczm` 的线上调优显示，`200m / 256Mi` 节流 `28/53`（`52.8%`），`1 / 128Mi` 节流 `3/27`（`11.1%`）。升至 `2` CPU / `128Mi` 内存（请求 `200m / 12Mi`）后记录到 `0/17` 节流周期、`13.9MiB` 内存占用、零 OOM、零重启。

## 为什么在 Sealos 上部署 KoalaSync？

- **一键部署 WebSocket 中继**：同时创建 Node.js 中继、Service、HTTP Ingress 与 3600 秒 WebSocket Ingress。
- **Kubernetes 基础能力**：在 Canvas 或 `kubectl` 中原生查看 Pod 状态、日志与 Ingress 路由。
- **按量使用资源**：仅 `12Mi` 内存请求，并留足实测 `2` CPU / `128Mi` 突发余量。
- **零持久化隐私**：无数据库或磁盘历史记录观影活动。
- **公网 HTTPS 与 WSS**：自动 TLS 证书让浏览器扩展可立即安全连接。
- **Canvas 运维**：直观调整 `MAX_ROOMS`、`MAX_PEERS_PER_ROOM` 与 `MIN_VERSION`。
- **Sealos AI 对话**：使用内置助手核查 Pod 事件与 WebSocket Ingress 状态。
- **资源卡片**：在控制台直接调整算力规格。

## 部署指南

1. 打开 [KoalaSync 模板](https://sealos.io/products/app-store/koalasync) 并点击 **Deploy Now**。
2. 保留或自定义 `app_name` 与 `app_host`。部署通常在 2-3 分钟内完成。
3. 打开 Canvas，确认 Deployment 为 `1/1 Ready` 且重启次数为 0，两个 Ingress 均已就绪。
4. 检查中继在线状态：

```bash
curl -sS "https://<app-host>.<Sealos 域名>/"
```

预期返回 `{"status":"online","service":"KoalaSync Relay"}`。
5. 在 KoalaSync 浏览器扩展中打开 **Settings**，填入 `https://<app-host>.<Sealos 域名>` 作为自定义中继地址，创建房间并分享邀请链接。
6. 验证完成后删除测试 Instance。

## 访问与认证

KoalaSync 是无界面的中继后端，无网页登录页、无账号体系、无默认密码。访问控制通过浏览器扩展内的可选房间密码（使用自动生成的 `SERVER_SALT` 哈希）与邀请链接实现。在 Canvas 中轮换 `SERVER_SALT` 可重置房间密码哈希，重启 Pod 即可清空全部内存房间。

## 使用 KoalaSync

- **连接浏览器扩展**：在扩展的自定义服务器设置中填写 `https://<app-host>.<Sealos 域名>`。
- **创建与加入房间**：通过扩展生成邀请链接，好友点击即可自动接入你的 Sealos 中继。
- **调整房间容量**：随在线人数增长在 Canvas 中调整 `MAX_ROOMS` 与 `MAX_PEERS_PER_ROOM`。

## 扩缩容

请保持 KoalaSync 为 `1` 副本（`replicas: 1`、`minReplicas: "1"`、`maxReplicas: "1"`）。活跃房间和成员均保存在进程内存中且未接入 Redis 适配器，多副本会隔离房间并导致无法同步。

请在 Canvas 的 Deployment 资源卡片上纵向扩缩容。当前实测基线为请求 `200m / 12Mi`、上限 `2` CPU / `128Mi`（空载 `13.9MiB`）。若需承载数百个并发房间，建议升至 `256Mi` 内存。

## 故障排查

### 启动探针请求 `/health` 返回 404

**现象：** 把探针改成 `/health` 后 Pod 停留在 `0/1` 并报 HTTP `404`。

**原因与处理：** 已发布的 `ghcr.io/shik3i/koalasync:v1.0.2` 仅在 `/` 返回在线状态 JSON，请保持所有健康探针指向 `GET /`。

### 浏览器扩展无法建立 WebSocket 连接

**现象：** `GET /` 返回 `200`，但扩展创建或加入房间失败。

**原因与处理：** 检查 `-ws` Ingress 是否已配置 `/socket.io`、`nginx.ingress.kubernetes.io/backend-protocol: WS` 及 3600 秒读写超时，并确保扩展中的服务器地址以 `https://` 开头且不带尾随子路径。

上游缺陷反馈请提交至 [Shik3i/KoalaSync Issues](https://github.com/Shik3i/KoalaSync/issues)。平台问题请参阅 [Sealos 文档](https://sealos.io/docs)。

## 许可证

KoalaSync 采用 [MIT](https://github.com/Shik3i/KoalaSync/blob/main/LICENSE) 许可证。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
