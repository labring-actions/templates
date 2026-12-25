# 在 Sealos 上部署和托管 StormDesk

StormDesk 是一款开源自托管天气看板，支持十天预报规划、小时级预报、雷达回放、气象告警与本地 SQLite 历史归档。此 Sealos 模板以无桌面（headless）模式部署 StormDesk v4.14.2，配备 `/data` 持久化存储、非 root 安全运行与配对码保护机制。

![StormDesk 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/stormdesk/website-screenshot.webp)

## 关于托管 StormDesk

StormDesk（原 WeatherDesk）在 `8088` 端口运行轻量级 Rust HTTP 服务并内置完整前端页面，无需外部数据库或 Node.js 运行时。即使没有硬件气象站，也可以直接输入城市或邮编查看十天预报和雷达图；同时支持通过云端 API 或上传接入 WeatherFlow Tempest、Ecowitt、Ambient Weather、Davis WeatherLink Live 与 WeeWX 等气象站。

本模板运行单副本 StatefulSet，使用摘要固定的 `ghcr.io/d4vid87/stormdesk:v4.14.2` 镜像，直接以非 root 用户 `stormdesk`（`UID/GID 1000`）执行 `/usr/local/bin/stormdesk --headless`，启用 `RuntimeDefault` seccomp 并移除全部 Linux Capabilities。`1Gi` ReadWriteOnce 持久卷挂载至 `/data`，用于保存 `config.json`（配对设备哈希与配置）和 `stormdesk.db`（SQLite 历史观测归档）。

## 常见使用场景

- **个人天气规划台**：通过公网 HTTPS 查看任意城市或邮编的十天预报、模型温差、紫外线、风速与逐小时天气。
- **平板与墙面看板**：在浏览器中以只读访客模式打开 **Wall display** 或轻量版 `/lite/`，适合常亮显示屏。
- **气象站历史归档**：对接 Tempest、Ecowitt 或 Ambient Weather 云端 API，将观测数据持续写入 SQLite 并支持 CSV 导入与质检。
- **雷达与告警中心**：在一个自托管页面中集中查看 HookEcho NEXRAD 雷达、官方天气预警与 Webhook / MQTT 告警规则。

## StormDesk 托管依赖

本模板自包含 StormDesk StatefulSet（内置前端资源与 SQLite 的 Rust 单二进制）、一块 `1Gi` 持久卷声明模板、ClusterIP Service、HTTPS Ingress 与 Sealos App 入口，无需外部数据库。个人气象站 API Token 可在设备配对后进入 **Settings** 配置。

### 部署依赖

- [StormDesk 官网](https://mystormdesk.com/) - 产品介绍、在线预览与兼容性说明
- [StormDesk GitHub 仓库](https://github.com/d4vid87/stormdesk) - 上游源代码、Dockerfile 与发布记录
- [StormDesk 技术参考](https://github.com/d4vid87/stormdesk/blob/main/docs/technical-reference.md) - 无桌面模式、归档管理、告警规则与配对说明
- [StormDesk 数据源配置](https://github.com/d4vid87/stormdesk/blob/main/docs/provider-setup.md) - 支持的气象站与可选预报源文档

## 实现细节

**架构组件：**

- **StormDesk StatefulSet**：单副本运行 `ghcr.io/d4vid87/stormdesk:v4.14.2@sha256:a622a1af452e20577b0b2d6a164771a81ae8e962864c789db1c2c73e08800737`，执行 `/usr/local/bin/stormdesk --headless` 并监听 `8088` 端口，提供内置 Web UI、`/lite/`、`/config-public`、配对接口与 REST/SSE 接口。
- **数据卷（`vn-data`）**：`1Gi` ReadWriteOnce 持久卷挂载至 `/data`，保存 `config.json`（访问哈希、已配对编辑设备与设置）及 `stormdesk.db`（含 WAL/SHM 文件）。
- **Service**：ClusterIP Service，将 `8088` 端口转发到容器 `http`（`8088`）端口。
- **Ingress**：Sealos 托管的 HTTPS 入口，启用 TLS 终止、`32m` 请求体上限与 `300` 秒读写超时。
- **App 入口**：从 Sealos 桌面直接打开 StormDesk 看板。

**配置：**

- **镜像**：`ghcr.io/d4vid87/stormdesk:v4.14.2@sha256:a622a1af452e20577b0b2d6a164771a81ae8e962864c789db1c2c73e08800737`（支持 `linux/amd64` 与 `linux/arm64`）
- **容器端口**：`8088`（`http`；UDP `50222` 仅用于局域网广播，云端 Kubernetes 部署中省略）
- **运行环境**：`TZ`（可通过可选输入 `timezone` 配置，默认 `UTC`）、`WD_DATA_DIR=/data`
- **持久化**：`/data` 挂载 `1Gi` ReadWriteOnce 持久卷
- **健康探针**：对 `http`（`8088`）端口根路径 `/` 配置启动、就绪与存活 HTTP 探针
- **访问与认证行为**：根路径 `/` 默认以只读 **Viewer mode** 打开（`GET /config-public` 返回脱敏配置 `200`；未配对访问 `GET /config` 返回 `401`）；修改设置需通过容器内回环接口 `POST http://127.0.0.1:8088/pair/start` 签发 6 位配对码完成配对
- **运行用户**：非 root 用户 `UID 1000` / `GID 1000`（`stormdesk`），配合 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault` 与 `capabilities.drop: [ALL]`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| StormDesk | 50m | 500m | 12Mi | 128Mi | 1Gi |

在 Sealos Cloud 线上实测通过了冷启动、`/config` 未授权 `401` 拦截、`/api/does-not-exist-qa-404` 缺失路由 `404`、容器回环签发配对码并在浏览器解锁 **Settings**、Weather/Radar/History 切换、Pod 重建后保留 `/data/config.json` 中已配对设备 `Sealos QA`，以及 60 秒稳定性观察（内存约 `6.0Mi` / `6,340,608` 字节、累计 CFS 限流 `1/71 = 1.41%`、0 次 OOM、0 次重启）。

## 为什么在 Sealos 上部署 StormDesk？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将容器部署、公网访问、持久化存储与运维统一在同一界面。在 Sealos 上部署 StormDesk 可获得：

- **一键部署**：无需自行编译 Rust 源码或维护反向代理，快速上线自托管天气看板。
- **按量计费**：常驻仅需 `500m / 128Mi` 最小档位，闲置成本极低。
- **自动 HTTPS 与安全分享**：通过自动签发的 TLS 证书对外提供只读 Viewer 看板与受控编辑入口。
- **持久化 SQLite 存储**：重启或升级后完整保留配对设备、配置与气象站历史归档。
- **Canvas 与 AI 对话运维**：在 Sealos Canvas 或 AI 对话中直接打开容器终端签发配对码、查看日志并调整资源与存储。

## 部署指南

1. 打开 [StormDesk 模板](https://sealos.cn/products/app-store/stormdesk)，点击 **立即部署**（Deploy Now）。
2. 确认自动生成的应用名称、公网域名、可选 `timezone` 输入（默认 `UTC`）与默认规格（`500m` CPU / `128Mi` 内存、`1Gi` `/data` 持久卷），开始部署。
3. 等待 2-3 分钟完成部署，随后在 Sealos Canvas 中查看 StatefulSet 运行状态与公网 HTTPS 地址。
4. 打开公网地址即可在只读 Viewer 模式下浏览 **Weather**、**Radar**、**History** 与 **Wall display**；如需修改设置请按下方步骤完成配对。

## 登录与访问

StormDesk 通过容器回环签发的 6 位配对码区分只读 **Viewer mode** 与可编辑 **Editor** 权限（无默认账号密码，也不提供公开注册）：

1. 在 **Sealos Canvas** 打开 StormDesk Pod 终端（或使用 `sealos-cli app exec`），执行以下命令签发 10 分钟有效的 6 位配对码：
   ```bash
   bash -c "exec 3<>/dev/tcp/127.0.0.1/8088; printf 'POST /pair/start HTTP/1.0\r\nHost: 127.0.0.1:8088\r\nContent-Length: 0\r\n\r\n' >&3; cat <&3"
   ```
   接口返回 `{"code":"<6位数字>","expires":<unix时间戳>}`。
2. 访问 `https://<app_host>.<domain>`，在页面顶部的 **Pair this device** 栏填写：
   - **StormDesk host address**：`https://<app_host>.<domain>`
   - **Pairing code**：上一步获取的 6 位配对码
   - **Device name**：自定义设备名称（例如 `My Laptop`）
3. 点击 **Pair**。浏览器会保存编辑令牌，**Viewer mode** 提示消失并出现 **Settings** 按钮，同时弹出 **Welcome to StormDesk** 向导用于选择城市/邮编或接入气象站。
4. **未授权响应**：未配对访问 `GET /config` 等私有接口返回 HTTP `401`；`GET /config-public` 返回脱敏配置（`200`）。
5. **找回与撤销**：如设备令牌丢失，重新进入 Pod 终端签发配对码即可再次配对；如需吊销旧设备，可编辑 `/data/config.json` 中 `/_access/editors` 并重启 StatefulSet。

## 扩缩容

由于 SQLite 数据库（`/data/stormdesk.db`）和 `/data` 上的 `1Gi` `ReadWriteOnce` 持久卷均为单写资源，StormDesk 需保持 `1` 个副本运行。日常内存仅约 `6Mi`；若导入多年 CSV 归档或高频并发访问历史与雷达图表，可在 Sealos Canvas 资源卡片中将规格纵向调整至 `1` 核 CPU / `256Mi-512Mi` 内存，并在存储面板按需扩容 `/data` 持久卷。

## 故障排查

### 无法修改设置或点击 Pair 返回 HTTP 401

`/pair/claim` 仅接受 10 分钟内通过容器回环 `POST http://127.0.0.1:8088/pair/start` 签发的有效 6 位配对码，并对错误尝试做来源限流（`429`）。请在 Pod 终端重新生成配对码，并确认地址栏填写了完整的 `https://<app_host>.<domain>`。

### 局域网 Tempest UDP 广播无法到达云端容器

Kubernetes Ingress 仅对外暴露 `8088` HTTP/HTTPS 端口，本地 Tempest 集线器发出的 UDP `50222` 广播无法穿过公网到达云端。请完成配对后在 **Settings** 中改用云端 API Token/Station ID（或 HTTP 上传接口）接入 Tempest、Ecowitt 或 Ambient Weather。

### 获取帮助

- [StormDesk 技术参考文档](https://github.com/d4vid87/stormdesk/blob/main/docs/technical-reference.md)
- [StormDesk GitHub Issues](https://github.com/d4vid87/stormdesk/issues)

## 许可证

本 Sealos 模板遵循模板仓库许可证发布。上游 StormDesk 采用 MIT 许可证开源。
