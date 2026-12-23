# 在 Sealos 上部署和托管 PrintGuard

PrintGuard 是一款开源、可自托管的 3D 打印故障检测中心，使用内置 LiteRT 模型在本地监控打印机摄像头，集成 MediaMTX 视频流、快照告警、沙箱 JavaScript 插件与 MCP。本 Sealos 模板将 PrintGuard `3.1.1` 与 Caddy `2` HTTP Basic Auth 反向代理（`auth-proxy`）及挂载在 `/data` 的 `1Gi` `ReadWriteOnce` 持久化卷一同部署。

![PrintGuard GitHub 仓库首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/printguard/website-screenshot.webp)

## 关于 PrintGuard 托管

PrintGuard 将 Web 仪表盘、FastAPI 引擎、LiteRT CPU 检测模型、MCP 服务与 MediaMTX（`v1.22.1`）打包进单个容器，无需外部数据库。上游镜像故意不内置用户登录功能，建议在公网暴露 `8000` 端口前前置身份认证层。

本模板部署一个包含两个容器（共享 Pod 网络命名空间）的 StatefulSet：

- **PrintGuard（`${{ defaults.app_name }}`）**：在 `8000` 端口运行 CPU 检测中心，设置 `PRINTGUARD_CAMERAS=off`（云端容器无直连 USB 摄像头）、`DATA_DIR=/data`，并将 `PRINTGUARD_ORIGINS` 绑定为 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，使 Host、Origin、WebSocket 与 CSP 校验放行公网 HTTPS 域名。
- **认证代理（`auth-proxy`）**：使用 `caddy:2-alpine` 监听 `8080` 端口，启动时在内存中通过 `caddy hash-password` 对 `admin_password` 生成哈希（不落盘）。通过 ConfigMap 挂载的 Caddyfile 使用互斥 `handle` 块放行 `/api/health`（附带 `Host: 127.0.0.1:8000` 供 kubelet 健康检查），其余所有路径统一强制 HTTP Basic Auth（`admin_username` / `admin_password`）。

Service 仅将 `80` 端口转发至 `auth-proxy`（`8080`），因此未认证的公网访问（仪表盘、REST API、HLS 视频流、WebSocket 与 MCP）均返回 `HTTP 401`，内部 MediaMTX 端口（`8554`、`1935`、`8888`、`9997`）不对外暴露。

## 常见使用场景

- **远程 3D 打印故障监控**：拉取可达的 RTSP 或 HTTP 摄像头画面，通过公网 HTTPS 浏览器实时查看打印状态。
- **自动快照告警与 Webhook**：在 **Settings** 中配置通知渠道，当检测异常概率达到阈值时及时推送快照告警。
- **多打印机集中看板**：在同一受保护工作台内管理摄像头、打印机、监控任务与打印文件记录，状态持久化于 `/data/state.json`。
- **AI 助手与插件扩展**：按需启用沙箱 JavaScript 插件，或通过带认证的域名接入 MCP 客户端。

## PrintGuard 托管依赖

### 部署依赖

- [PrintGuard GitHub 仓库](https://github.com/oliverbravery/PrintGuard)
- [PrintGuard 安全部署指南](https://github.com/oliverbravery/PrintGuard/blob/main/docs/deployment.md)
- [PrintGuard Docker Compose 参考](https://github.com/oliverbravery/PrintGuard/blob/main/docker-compose.yaml)
- [PrintGuard 摄像头配置指南](https://github.com/oliverbravery/PrintGuard/blob/main/docs/cameras.md)

## 实现细节

**架构组件：**

- **StatefulSet（`${{ defaults.app_name }}`）**：单副本 Pod，内含 `printguard`（`3.1.1`，内部端口 `8000`）与 `auth-proxy`（`caddy:2-alpine`，对外服务端口 `8080`）。
- **ConfigMap（`${{ defaults.app_name }}`）**：保存 Caddyfile，挂载至 `/etc/caddy/Caddyfile`（`subPath: vn-etcvn-caddyvn-caddyfile`）。
- **持久化存储卷（`vn-data`）**：挂载于 `/data` 的 `1Gi` `ReadWriteOnce` PVC，保存 `state.json` 与 `prints/`。
- **Service（`${{ defaults.app_name }}`）**：`ClusterIP` 服务，将端口 `80` 仅映射至 `auth-proxy` 的 `http`（`8080`）端口。
- **Ingress（`${{ defaults.app_name }}`）**：公网 HTTPS Ingress，自动托管 TLS 证书，请求体上限 `32m`，超时 `300s`。
- **App CR（`${{ defaults.app_name }}`）**：在 Sealos 工作台注册指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 的应用卡片。

**配置：**

- **镜像**：`ghcr.io/oliverbravery/printguard:3.1.1@sha256:ffb581cf5dd75be8845d26efa4f43daf0c1fd2984dc76486519e681fbad51141`（支持 `amd64` 与 `arm64`，压缩体积约 308 MB）与 `docker.io/library/caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0`（`IfNotPresent`）。
- **输入参数**：`admin_username`（可选，默认 `admin`）与 `admin_password`（必填），用于配置 Caddy HTTP Basic Auth 代理。
- **环境变量**：`PORT=8000`、`DATA_DIR=/data`、`PRINTGUARD_CAMERAS=off`、`PRINTGUARD_ORIGINS=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **健康探针**：PrintGuard 在端口 `8000` 上携带 `Host: 127.0.0.1:8000` 探测 `GET /api/health`（`startupProbe` `180s` 预算、`readinessProbe` 与 `livenessProbe`）；`auth-proxy` 在端口 `8080` 上探测 `GET /api/health`（免认证转发给 PrintGuard），存活探针使用 `tcpSocket: 8080`。
- **持久化**：`/data`（`1Gi` `ReadWriteOnce`）。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| PrintGuard（`${{ defaults.app_name }}`） | 100m | 1 | 51Mi | 512Mi | `1Gi` ReadWriteOnce 挂载至 `/data`（`ephemeral-storage` `256Mi` / `1Gi`） |
| 认证代理（`auth-proxy`） | 50m | 500m | 12Mi | 128Mi | 无 |

Sealos 线上实测（2026-12-23）：`printguard` 在 `1 CPU / 512Mi`（请求 `100m / 51Mi`）下稳态内存 `196.9-198.3MiB`，启动时 LiteRT 测速产生 `35/402`（`8.7%`）CFS 节流（`274` 到 `402` 周期期间新增节流 `0` 次），零 OOMKilled、零重启。`auth-proxy`（`500m / 128Mi`）内存 `11.8-11.9MiB`，启动 bcrypt 哈希产生 `80/154` 节流（10 秒稳态复测新增节流 `0` 次），零 OOMKilled、零重启。

## 为什么在 Sealos 上部署 PrintGuard？

- **默认公网认证防护**：无需额外部署网关，开箱即通过 Caddy HTTP Basic Auth 保护无登录功能的 PrintGuard 控制台。
- **零外部数据库依赖**：全部配置与快照保存在单个 `1Gi` `ReadWriteOnce` 卷上，资源占用精简且备份方便。
- **一键 HTTPS**：自动签发 TLS 证书，满足浏览器预览摄像头实时流与 WebSocket 的安全要求。
- **按需弹性计费**：从实测最低稳定档位（主容器 `1 CPU / 512Mi` + 代理 `500m / 128Mi`）起步，按监控路数按需扩容。
- **持久化存储**：Pod 重建后完整保留摄像头、打印机、监控任务、告警规则与插件配置。
- **Kubernetes 可观测性**：在隔离命名空间内同时查看 PrintGuard/MediaMTX 与 Caddy 容器日志。
- **Canvas 可视化运维**：直接在控制台轮换 `admin_password`、重启服务或调整资源上限。
- **Sealos AI 对话**：排障时直接让内置助手检查模型测速日志、探针与代理状态。

## 部署指南

1. 打开 [PrintGuard 模板页面](https://sealos.io/products/app-store/printguard)，点击 **Deploy Now**（立即部署）。
2. 填写强密码 `admin_password`（必填）和可选用户名 `admin_username`（默认 `admin`）。镜像拉取、MediaMTX 启动、LiteRT 模型测速与 Caddy 初始化通常在 2-3 分钟内完成。
3. 打开 Sealos Canvas，确认 `${{ defaults.app_name }}` 显示 `2/2` 容器就绪（`printguard` 与 `auth-proxy`），PVC `vn-data-<app-name>-0` 为 `Bound`。
4. 点击 **PrintGuard** 应用卡片（或访问 `https://<app-host>.<Sealos domain>`），在浏览器弹窗中输入认证凭据即可进入控制台。

## 首次登录与配置

- **访问入口**：`https://<app-host>.<Sealos domain>`
- **凭据来源**：上游 PrintGuard 无内置登录，模板通过 `auth-proxy` 边车强制 HTTP Basic Auth，使用部署时填写的 `admin_username`（默认 `admin`）与必填 `admin_password`。
- **首登步骤**：
  1. 在浏览器打开公网地址，在弹出的认证对话框输入 `admin_username` 与 `admin_password`。
  2. 进入 **Monitors**（`#/`）页面后可按 5 步初始化清单完成配置。
  3. 依次访问 **Prints**（`#/prints`）、**Cameras**（`#/cameras`）、**Printers**（`#/printers`）与 **Settings**（`#/settings`），接入可访问的摄像头流与打印机。
- **轮换密码**：在 Sealos Canvas 中修改 `auth-proxy` 容器的 `ADMIN_PASSWORD` 环境变量并重启 Pod，Caddy 会在启动时于内存中重新生成哈希。
- **预期未鉴权响应**：未携带凭据或密码错误访问 `GET /` 返回 `HTTP 401`；`GET /api/health` 返回 `HTTP 200 {"ok":true,"version":"3.1.1"}`；携带正确凭据访问 `GET /` 返回 `HTTP 200`；缺失路径或静态资源返回 `HTTP 404`。

## 扩缩容

PrintGuard 以 **1 副本** StatefulSet 运行，因为状态保存在 `ReadWriteOnce` 卷上的 `/data/state.json`，且检测循环与 MediaMTX 位于同一进程内，请保持副本数为 1。

如需同时监控多路活跃摄像头，可在 Sealos Canvas 中上调 PrintGuard 容器的 CPU 与内存限制（LiteRT 会在启动时自动对 CPU 线程测速，实测测试节点 2 线程达 `94.5 fps`）；若录制文件或打印库超出 `1Gi`，可在线扩容 `/data` PVC，既有数据会完整保留。

## 故障排查

### 浏览器返回提示 `PRINTGUARD_ORIGINS` 的 `HTTP 403`

- **现象**：通过自定义域名访问 PrintGuard 时收到 `HTTP 403`。
- **处理**：在 PrintGuard 容器的 `PRINTGUARD_ORIGINS` 环境变量中以逗号追加完整的自定义域名（含 `https://`）并重启 Pod。

### 修改 Caddyfile 后 `/api/health` 返回 `HTTP 401`

- **现象**：`auth-proxy` 的 `8080` 端口就绪探针失败并提示 `HTTP 401`。
- **处理**：Caddy 中 `basic_auth` 的指令优先级高于裸 `reverse_proxy`，请确保 `/api/health` 与默认转发位于互斥的 `handle { ... }` 块内。

### 启动日志出现 `update check failed: GitHub returned 403`

- **现象**：启动日志打印一条 GitHub 更新检查返回 `403` 的警告。
- **处理**：共享出口 IP 触发 GitHub 匿名 API 限流所致，属于无害提示，不影响检测、视频流、告警与界面功能。

### 官方支持

- [PrintGuard 官方文档](https://github.com/oliverbravery/PrintGuard/tree/main/docs)
- [PrintGuard GitHub Issues](https://github.com/oliverbravery/PrintGuard/issues)

## 许可证

PrintGuard 基于 [GNU 通用公共许可证 v2.0（GPL-2.0）](https://github.com/oliverbravery/PrintGuard/blob/main/LICENSE.md) 开源发布。
