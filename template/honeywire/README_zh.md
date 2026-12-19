# 在 Sealos 上部署和托管 HoneyWire

HoneyWire 是开源网络欺骗与 Canary 平台，用于集中管理分布式诱饵传感器、关联高价值入侵事件，并通过 Vue 控制台呈现分析结果。本 Sealos 模板以单副本 StatefulSet 运行固定版本 `v2.1.0` Hub 镜像，提供持久化 SQLite 存储卷、公网 HTTPS 入口、WebSocket 实时更新以及首次访问 Master Password 初始化流程。

![HoneyWire 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/honeywire/website-screenshot.webp)

## 关于 HoneyWire 托管

本部署会创建单个单副本 HoneyWire StatefulSet、一个主容器、一个基于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、两个 TLS Ingress 和一个 Sealos App 入口。Hub 监听 `8080` 端口，并在同一个容器内提供内置 Vue 控制台、认证接口、Agent API 和控制台 WebSocket。运行状态以 WAL 模式保存在 `/data/honeywire.db` 的 SQLite 数据库中。本模板不创建外部 PostgreSQL、Redis、消息队列、对象存储桶、初始化容器、边车容器、Job、ConfigMap 或 Secret。

镜像基于 `gcr.io/distroless/static-debian12:nonroot`，以 UID/GID `65532:65532` 运行，使用只读根文件系统、移除全部 Linux capabilities、禁用 ServiceAccount token 挂载、启用 `RuntimeDefault` seccomp，并设置 `fsGroupChangePolicy: OnRootMismatch`。根路径 Ingress 发布控制台和常规 API；独立的 `-ws` Ingress 发布 `/api/v2/ws`，配置 WebSocket 协议处理和 3600 秒读写超时。`HW_ENV=production` 为 `hw_auth` Cookie 启用 `HttpOnly`、`Secure` 和 `SameSite=Strict`，`HW_TRUST_PROXY=true` 保留转发后的客户端 IP，用于登录限速和审计日志。HoneyWire 传感器运行在独立的 Linux 主机 Docker 环境中，并通过每个节点专属的 API Key 连接 Hub；Hub 不会在其 Pod 内启动传感器容器。

2026-12-19 的 Sealos 线上验证完成了全新 Hub 的 **Initialize Sentinel** 初始化，使用 Master Password 登录，创建节点 `Sealos QA Node`，安装官方传感器 `hw-sensor-tcp-tarpit`（TCP Tarpit / Credential Trap），通过专用 Ingress 将 `/api/v2/ws` 升级为 HTTP `101`，从 `/api/v2/heartbeat` 收到 `200 {"status":"alive"}`，并通过 `/api/v2/event` 写入事件获得 `200 {"status":"success"}`。控制台显示 `1 Unread`、`Event Volume 1`、`Active Threat Queue` 和 `Fleet Uptime 100.00%`。未认证的 `GET /api/v2/nodes` 返回 HTTP `401`，错误密码返回 HTTP `401 {"error":"Invalid Password"}`，未知 API 路由返回 HTTP `404`，公开的 `GET /api/v2/version` 返回 HTTP `200 {"version":"2.1.0"}`。删除 Pod 后，StatefulSet 自动重建 Pod，初始化状态、节点 API Key、已安装传感器和事件历史均保留；由于浏览器会话保存在进程内存中，重新访问时需要再次登录。最终 `50m / 12Mi` 请求与 `500m / 128Mi` 上限配置通过 75.47 秒采样窗口，共 49 个样本，CPU 峰值 `0.006` 核，内存峰值 `7.0MiB`，零 OOM、零重启。

## 常见使用场景

- **内部网络欺骗防御**：在敏感网段部署蜜罐服务和诱饵陷阱，使未授权访问产生高置信度告警。
- **Canary Token 与陷阱监控**：检测对敏感文件的异常读取、对关闭端口的探测或针对诱饵服务的扫描行为。
- **横向移动早期预警**：关联多个节点和传感器的事件，识别攻击者在不同主机之间的探索活动。
- **安全运营告警联动**：将事件推送到 Discord、Slack、Ntfy 或 Gotify，并通过 RFC5424 Syslog 发送到 Splunk、Elastic、Wazuh、Vector 等 SIEM。
- **自定义与社区传感器**：使用任意语言实现 HoneyWire Event Standard，并通过节点 API Key 向 Hub 发送事件。
- **实验环境验证与演练**：在上线前使用官方传感器和 `honeywire firedrill` 验证检测链路与告警路径。

## HoneyWire 托管依赖

- 可调度单个 StatefulSet 副本的 Sealos 工作区，配置已验证的 `500m` CPU / `128Mi` 内存上限和 `50m` CPU / `12Mi` 内存请求。
- 一个基于 `openebs-backup` 的 `1Gi` ReadWriteOnce 持久化卷，挂载到 `/data`，用于保存 `/data/honeywire.db` 及其 SQLite WAL 文件。无需外部数据库、缓存或对象存储服务。
- 支持 WebSocket 的现代浏览器，用于访问控制台和接收实时事件更新。
- 支持 WebSocket 升级的公网 HTTPS 主机名。模板 Ingress 提供托管 TLS、HTTP 到 HTTPS 重定向、`32m` 请求体上限、64k 请求头与代理缓冲区、HTTP/1.1 代理、流式响应关闭缓冲、300 秒根路径代理超时以及 3600 秒 WebSocket 超时。
- 部署真实 HoneyWire 传感器时，至少需要一台独立的 Linux Docker 主机。传感器需能通过出站 HTTPS 访问公网 Hub 地址，并可监听配置的诱饵端口，例如 TCP Tarpit 使用的 TCP `2222`。
- Hub 需要出站 HTTPS 访问公共传感器清单仓库（`raw.githubusercontent.com`）以检查目录和更新，并访问已配置的 Webhook 或 Syslog 目标。验证期间 Hub 记录过一次瞬时清单拉取告警，控制台、API 和 WebSocket 在此期间保持正常。
- 模板不提供预置管理员、默认密码、用户名或部署时凭据输入。首位访问者通过 **Initialize Sentinel** 页面设置 Master Password。

### 部署相关链接

- [HoneyWire 官网](https://honeywire.dev/)：产品介绍、功能概览与部署定位。
- [HoneyWire GitHub 仓库](https://github.com/andreicscs/HoneyWire)：Hub、传感器、SDK、Setup Wizard 源码与问题追踪。
- [HoneyWire 运维指南](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/operations.md)：节点创建、传感器部署、同步、更新与下线流程。
- [HoneyWire Hub API 参考](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/architecture/hub/backend/API.md)：认证、节点、传感器、配置与事件接口契约。
- [HoneyWire 事件数据契约](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/architecture/dataContracts.md)：官方与自定义传感器的 Universal Event Standard 载荷格式。
- [官方 Docker Compose 文件](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Hub/docker-compose.yml)：`v2.1.0` 上游 Hub 容器、卷、权限与环境变量定义。
- [官方 Hub Dockerfile](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Hub/Dockerfile)：Vue、Go 与 distroless 多阶段镜像构建定义。
- [HoneyWire Hub 容器镜像包](https://github.com/andreicscs/HoneyWire/pkgs/container/honeywire-hub)：本模板使用的已发布 GHCR 镜像。
- [HoneyWire Hub v2.1.0 发布页](https://github.com/andreicscs/HoneyWire/releases/tag/hub/v2.1.0)：与固定镜像摘要对应的版本。
- [HoneyWire GitHub 问题追踪](https://github.com/andreicscs/HoneyWire/issues) 与 [讨论区](https://github.com/andreicscs/HoneyWire/discussions)：上游支持、缺陷报告与路线图讨论。

## 实现细节

**架构组件：**

- **Template CR（`Template/honeywire`）**：定义 HoneyWire 标题、官网、GitHub 仓库、中英文描述、SVG 图标、官网截图、README 链接、`monitor` 与 `tool` 分类，以及自动生成的 `app_name` 和 `app_host` 默认值。模板不声明用户输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：固定运行一个副本，`revisionHistoryLimit: 1`，`serviceName` 与生成的应用名一致，Launchpad 最小和最大副本注解均为 `1`。Pod 禁用 ServiceAccount token 挂载，设置 `terminationGracePeriodSeconds: 30`，使用 `RuntimeDefault` seccomp，并以 UID/GID `65532:65532`、`fsGroup: 65532` 和 `fsGroupChangePolicy: OnRootMismatch` 运行。
- **HoneyWire Hub 主容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/andreicscs/honeywire-hub:v2.1.0@sha256:13ac0c0204c68cfc8b06e11351aed8a90095de16db1e2f8db7aabc99da9755cb`，使用 `imagePullPolicy: IfNotPresent`、`allowPrivilegeEscalation: false`、只读根文件系统并移除全部 Linux capabilities。它在命名端口 `http` 的 `8080/tcp` 上提供内置 Vue 界面和 API。启动日志显示数据库从 schema `0` 迁移到 `2`，并启动 Updater、SIEM、WebSocket、Auth、Notify、Node、StateMonitor 与 Retention 后台工作协程。
- **持久化数据卷（`vn-data`）**：`volumeClaimTemplates` 条目请求 `1Gi` ReadWriteOnce 卷，使用 `openebs-backup`，挂载到 `/data`，运行时 PVC 名称为 `vn-data-<app_name>-0`。SQLite 数据库 `/data/honeywire.db` 及其 WAL 文件保存初始化状态、bcrypt Master Password 哈希、Hub 地址、节点与节点 API Key、已安装传感器定义和环境变量、心跳、事件、通知设置、SIEM 配置及保留策略。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 以命名端口 `http` 暴露 `80/tcp`，转发到容器端口 `8080/tcp`，带有匹配的 `app` 与 `cloud.sealos.io/app-deploy-manager` 标签。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过托管通配符 TLS Secret 发布 `https://<app_host>.<Sealos 域名>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体上限、64k 请求与代理缓冲区、HTTP/1.1 代理、关闭代理缓冲、300 秒读写超时，以及 JS、CSS、GIF、JPEG 与 PNG 资源的 30 天缓存规则。它将前缀 `/` 路由到 Service。
- **WebSocket Ingress（`${{ defaults.app_name }}-ws`）**：为同一 HTTPS 主机发布前缀 `/api/v2/ws`，配置 `nginx.ingress.kubernetes.io/backend-protocol: WS`、`proxy-read-timeout: '3600'`、`proxy-send-timeout: '3600'`、`32m` 请求体上限和 HTTP 到 HTTPS 重定向。独立路由确保长时间控制台 WebSocket 升级保持连接，同时不影响根路径 Ingress 超时。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：名为 `HoneyWire` 的 `link` App 从 Launchpad、Sealos Desktop 和 Canvas 打开生成的 HTTPS 根地址。
- **运行资源清单**：一个 Template CR、一个包含单个容器的 StatefulSet、一个 `1Gi` ReadWriteOnce PVC、一个 ClusterIP Service、两个 TLS Ingress 和一个 App 入口。传感器容器、通知接收端与 SIEM 采集端属于外部集成，由运维方在本模板之外创建和管理。

**配置：**

- **镜像与监听端口**：`ghcr.io/andreicscs/honeywire-hub:v2.1.0@sha256:13ac0c0204c68cfc8b06e11351aed8a90095de16db1e2f8db7aabc99da9755cb`，`imagePullPolicy: IfNotPresent`。`HW_PORT=8080` 将 Hub 绑定到容器端口 `8080`（命名端口 `http`）；Service 将端口 `80` 映射到该命名端口。
- **公网主机与 TLS**：Ingress 主机为 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，使用 `secretName: ${{ SEALOS_CERT_SECRET_NAME }}`。App 入口打开 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。默认值为应用名与主机标签生成 `honeywire-${{ random(8) }}`。模板不声明 `spec.inputs`。
- **代理与运行时环境变量**：`HW_ENV=production` 为控制台 Cookie 启用 `Secure` 属性，`HW_TRUST_PROXY=true` 信任 Sealos 转发头，使登录限速和审计日志获取真实客户端 IP，`TZ=Asia/Shanghai` 将容器日志时间设置为中国标准时间，`HW_DB_PATH=/data/honeywire.db` 将 SQLite 放在持久化卷上。`HW_DASHBOARD_PASSWORD` 保持未设置，因此首次初始化界面可用。
- **首次初始化与凭据来源**：全新数据库在公网 HTTPS 地址显示 **Initialize Sentinel** 页面。访问者设置 Master Password，确认预填的 Hub Endpoint URL（通常是传感器可访问的公网 HTTPS 地址），然后点击 **Initialize Hub**。浏览器调用 `POST /api/v2/setup`，服务端保存 Master Password 的 bcrypt 哈希与 Hub 地址、标记初始化完成，并返回登录页面。初始化前 `GET /api/v2/setup/status` 返回 `{"requiresSetup":true}`，完成后返回 `{"requiresSetup":false}`。初始化完成后再次调用 `POST /api/v2/setup` 返回 HTTP `403`（`already_setup`）；自定义部署中设置 `HW_DASHBOARD_PASSWORD` 会锁定初始化流程并强制使用固定控制台密码。
- **控制台认证与会话**：登录没有用户名字段。`POST /login` 接收 `{"password":"<master-password>"}`，返回 HTTP `200 {"status":"ok"}`，并设置 `hw_auth` Cookie，属性包括 `Path=/`、`Max-Age=2592000`（30 天）、`HttpOnly`、`Secure` 和 `SameSite=Strict`。会话保存在进程内存中，替换 Pod 会使已有浏览器 Cookie 失效，需要重新登录。未携带有效 Cookie 访问受保护 API 返回 HTTP `401 Unauthorized`；错误密码返回 HTTP `401 {"error":"Invalid Password"}`；同一客户端 IP 连续 10 次失败会触发 HTTP `429`，锁定 15 分钟。未知 API 路由返回 HTTP `404 page not found`，公开的 `GET /api/v2/version` 返回 HTTP `200 {"version":"2.1.0"}`。
- **节点与 Agent 认证**：在界面或通过 `POST /api/v2/nodes` 创建节点后，Hub 生成唯一 `nodeId` 与以 `hw_key_` 为前缀的 `apiKey`。Agent 路由使用 `Authorization: Bearer <node-key>` 认证。携带 `{"sensorId":"hw-sensor-tcp-tarpit"}` 调用 `POST /api/v2/heartbeat` 返回 HTTP `200 {"status":"alive"}`，并将传感器和节点标记为在线；验证中省略 `sensorId` 返回 HTTP `400 {"error":"sensorId is required"}`。`POST /api/v2/event` 接收 Universal Event Standard 字段 `sensorId`、`timestamp`、`eventTrigger`、`severity`、`source`、`target` 与 `details`，返回 HTTP `200 {"status":"success"}`。缺失或无效节点 Key 返回 HTTP `401`。
- **WebSocket 更新**：已认证会话连接 `wss://<app-host>.<Sealos 域名>/api/v2/ws`。线上验证通过 `-ws` Ingress 完成 HTTP `101 Switching Protocols` 升级。消息使用 `{"type":"<MESSAGE_TYPE>","payload":{...}}` 信封格式，事件类型包括 `NEW_EVENT`、`NEW_SENSOR`、`SENSOR_HEARTBEAT`、`NODE_SYNCED`、`SILENCE_SENSOR` 与 `SYNC_CHARTS`。
- **健康探针与安全上下文**：启动、就绪和存活探针均调用命名端口 `http` 上公开的 `GET /api/v2/version`。启动探针每 5 秒执行一次，超时 3 秒，失败阈值 `120`；就绪探针每 10 秒执行一次，超时 3 秒，失败阈值 `3`；存活探针每 20 秒执行一次，超时 5 秒，失败阈值 `3`。容器以 `65532:65532` 非 root 运行，移除全部 capabilities，禁止提权，保持根文件系统只读，禁用 ServiceAccount token 挂载，并使用 `RuntimeDefault` seccomp。
- **告警、SIEM 与保留策略**：控制台 Settings 页面可配置 Discord、Slack、Ntfy 或 Gotify Webhook 通知、System Armed 开关、TCP/UDP RFC5424 Syslog 转发、传感器清单 URL 覆盖、来源白名单以及自动归档和清理周期。全部设置保存在 SQLite 中，Notify、SIEM 等后台工作协程读取持久化配置生效。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| HoneyWire Hub 主容器 | 50m | 500m | 12Mi | 128Mi | 基于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷，挂载到 `/data` |

2026-12-19 的线上调优从 `50m` CPU / `25Mi` 内存请求和 `500m` CPU / `256Mi` 内存上限起步，在观测到实际占用很低后降低为最终的 `50m / 12Mi` 请求与 `500m / 128Mi` 上限。最终配置持续采样 75.47 秒，采集 49 个 Pod 状态样本和 49 个有效 `metrics.k8s.io` 指标样本，期间覆盖控制台登录、HTML 与 JavaScript 资源加载、已认证 API 轮询、节点心跳和 8 次事件写入。全部指标样本均处于 Ready，CPU 峰值 `0.006` 核，内存峰值 `7.0MiB`，采样窗口内零 OOMKilled 状态、零重启。镜像为 distroless 且集群 RBAC 限制 `nodes/proxy`，因此本次采样无法读取 CFS 限流计数。

## 为什么在 Sealos 上部署 HoneyWire？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，为私有网络欺骗与早期预警中枢提供计算、存储、网络与运维能力：

- **一键部署**：在 [Sealos](https://sealos.io) 上通过单个模板创建 StatefulSet、持久化卷、Service、根路径 Ingress、WebSocket Ingress 和 App 入口。
- **托管 Kubernetes 基础**：在 Canvas 中查看 StatefulSet、Pod、PVC、事件、日志、Service 与 Ingress，同时将 Hub 隔离在单个 distroless Pod 中。
- **持久化 SQLite 状态**：通过 ReadWriteOnce 卷在 Pod 替换和重新部署后保留初始化状态、节点 Key、已安装传感器与事件历史。
- **自动公网 HTTPS 与 WebSocket 路由**：通过 TLS Ingress 获得带证书的主机名和安全 Cookie，并通过独立的 `/api/v2/ws` 路由支持长连接实时更新。
- **按量付费的小型运行足迹**：从实测的 `50m / 12Mi` 请求配置起步，为轻量 Go 与 SQLite 服务配置已验证的 `500m / 128Mi` 上限。
- **Canvas、AI 对话与资源卡片**：随着节点、传感器和事件量增长，查看资源压力、检查 Hub 日志，并交互式调整 CPU、内存或存储。

## 部署指南

1. 打开 [HoneyWire 模板](https://sealos.io/products/app-store/honeywire) 并点击 **Deploy Now（立即部署）**。
2. 确认生成的应用名和公网主机，保持默认值并提交部署。模板无需填写用户输入。
3. 镜像可用时，典型部署会在 2-3 分钟内完成。在 Canvas 中查看 StatefulSet、Pod、PVC、Service、两个 Ingress 与 App 入口。
4. 等待 Pod 显示 `1/1 Running` 且重启次数为零，确认 PVC `vn-data-<app-name>-0` 处于 `Bound`。检查启动日志，确认数据库初始化、schema 版本 `2`、后台工作协程启动以及 `Server listening on port 8080`。
5. 打开生成的 HTTPS 地址或点击 HoneyWire 应用卡片。首次访问时完成 **Initialize Sentinel**：输入强 Master Password，确认 Hub Endpoint URL 与传感器将访问的公网 HTTPS 地址一致，然后点击 **Initialize Hub**。
6. 在登录页面使用 Master Password 登录。确认控制台加载完成且无未读事件，并确认 `GET /api/v2/setup/status` 返回 `{"requiresSetup":false}`。
7. 打开 **Fleet Management**，创建节点（例如 `Sealos QA Node`），复制生成的节点 API Key 与安装命令。添加官方传感器（例如 `hw-sensor-tcp-tarpit`，即 TCP Tarpit / Credential Trap），并配置诱饵端口、Banner、严重级别与模式。
8. 使用提供的 Setup Wizard 命令在目标 Linux 主机上部署并同步传感器，执行 `honeywire apply`；也可以直接使用已认证心跳和事件 API 验证 Hub 链路。确认节点显示在线，事件出现在控制台队列中。
9. 在浏览器中打开控制台，确认通过 `-ws` Ingress 的 `/api/v2/ws` 实时更新成功。验证负向路径：未认证 `GET /api/v2/nodes` 返回 `401`，错误密码返回 `401`，未知 API 路由返回 `404`。
10. 删除 Pod 或重建 StatefulSet 副本，确认初始化状态、节点 Key、传感器和事件仍从 PVC 读取；由于控制台会话保存在内存中，需要重新登录。清理测试节点、传感器、事件或部署前先备份数据卷。

## 登录与首次初始化

公网入口为 `https://<app-host>.<Sealos 域名>/`。HoneyWire 不提供预置管理员账号、默认密码、演示登录或模板凭据输入。首位访问者完成初始化并持有 Master Password；后续所有控制台登录都使用该密码。

1. 打开公网 HTTPS 地址。当 `/data/honeywire.db` 尚未完成初始化时，`GET /api/v2/setup/status` 返回 `requiresSetup: true`，界面显示 **Initialize Sentinel**。
2. 输入唯一的 Master Password。确认预填的 **Hub Endpoint URL** 为公网 HTTPS 入口（`https://<app-host>.<Sealos 域名>`），因为传感器通过该地址访问 Hub，然后点击 **Initialize Hub**。
3. 界面提交 `POST /api/v2/setup`，携带密码与 Hub 地址。Hub 在 SQLite 中保存 bcrypt 哈希与初始化标记，然后切换到登录页面。Master Password 是唯一的控制台凭据。
4. 在 `/login` 输入 Master Password 并提交 `POST /login`。Hub 返回 HTTP `200 {"status":"ok"}`，并设置带有 `HttpOnly`、`Secure`、`SameSite=Strict`、`Path=/` 和 30 天 `Max-Age` 的 `hw_auth` Cookie。
5. 后续访问使用 `/login`。受保护接口对缺少有效会话 Cookie 的请求返回 HTTP `401 Unauthorized`。Pod 替换会清空内存会话，重启后需重新登录，而持久化初始化状态和 Master Password 哈希仍然有效。
6. 初始化完成后再次调用 `POST /api/v2/setup` 返回 HTTP `403`。应用不提供自助邮件密码重置。登录状态下可在 Settings 修改密码；密码丢失时，可从已知正常的 PVC 备份恢复 `/data/honeywire.db`，或在自定义部署中设置 `HW_DASHBOARD_PASSWORD` 以强制使用运维方指定的密码并锁定界面初始化与改密功能。
7. Hub 按客户端 IP 限制失败登录：连续 10 次失败会触发 HTTP `429` 并锁定 15 分钟。在 Sealos Ingress 后保持 `HW_TRUST_PROXY=true`，使不同客户端 IP 分别计数。Master Password 与节点 API Key 均应按敏感凭据管理。

## 使用 HoneyWire

### 控制台与事件分析

登录后，侧边栏包含 **Dashboard**、**Fleet Management** 和 **Settings**。Dashboard 显示 Events Velocity、Events Recorded、Severity Distribution、Fleet Uptime、未读计数和 Active Threat Queue。线上验证中，来自 `203.0.113.10`、目标为 TCP `2222` 端口 SSH 诱饵的事件产生了 `1 Unread`、`Event Volume 1`、Active Threat Queue 条目、`High` 严重级别以及 `Fleet Uptime 100.00%`。可在事件视图将事件标记为已读或归档，或通过 `/api/v2/events/export` 导出事件。

### 节点、传感器与 Setup Wizard

打开 **Fleet Management** 并点击 **Add Node** 创建节点记录。Hub 显示节点 API Key（`hw_key_...`）与 HoneyWire Setup Wizard 安装命令。在目标节点安装传感器后，在主机上执行 `honeywire apply` 对齐期望状态；`honeywire discover` 可扫描主机并推荐传感器，`honeywire firedrill` 可发送模拟事件测试链路。官方传感器套件包括 TCP Tarpit、Web Router Decoy、File Canary（FIM）、ICMP Canary 和 Network Scan Detector。

线上验证中，节点 `Sealos QA Node` 安装了传感器 `hw-sensor-tcp-tarpit`，环境变量为 `HW_DECOY_PORTS=2222`、`HW_TARPIT_MODE=hold`、`HW_TARPIT_BANNER=SSH-2.0-OpenSSH_8.2p1\r\n`、`HW_SEVERITY=high`、`HW_TEST_MODE=false` 与 `HW_HUB_ENDPOINT=https://<app-host>.<Sealos 域名>`。Hub 分配了 `desiredRevision=rev_5703ebe2`。安装或编辑传感器后，节点会标记为待同步配置，直到传感器应用该 revision。传感器进程在外部 Linux 主机上运行；本模板仅部署 Hub。

### Agent 与自定义传感器 API

官方传感器和自定义脚本使用 `Authorization: Bearer` 携带节点 API Key 认证。以下路由均使用公网 HTTPS 主机：

```bash
BASE=https://<app-host>.<Sealos domain>
NODE_KEY=<hw_key_from_node>

curl -fsS "$BASE/api/v2/version"
curl -fsS -H "Authorization: Bearer $NODE_KEY" \
  -H "Content-Type: application/json" \
  -X POST "$BASE/api/v2/heartbeat" \
  -d '{"sensorId":"hw-sensor-tcp-tarpit"}'
curl -fsS -H "Authorization: Bearer $NODE_KEY" \
  -H "Content-Type: application/json" \
  -X POST "$BASE/api/v2/event" \
  -d '{"sensorId":"hw-sensor-tcp-tarpit","timestamp":"2026-12-19T07:10:42Z","eventTrigger":"SSH Probe","severity":"high","source":"203.0.113.10","target":"SSH Decoy","details":{"port":2222}}'
```

`GET /api/v2/version` 返回 `{"version":"2.1.0"}`。`POST /api/v2/heartbeat` 返回 `{"status":"alive"}`，并更新传感器与节点状态。`POST /api/v2/event` 返回 `{"status":"success"}`，事件会加入控制台和 WebSocket 流。验证中缺少 `sensorId` 的请求返回 HTTP `400 {"error":"sensorId is required"}`，无效节点 Key 返回 HTTP `401`。其他 Agent 路由包括 `/api/v2/nodes/me`、`/api/v2/offline` 和 `/api/v2/manifests`。

### WebSocket 实时更新

控制台页面使用 `hw_auth` Cookie 连接 `wss://<app-host>.<Sealos 域名>/api/v2/ws`。独立的 `-ws` Ingress 处理升级并将读写超时保持为 3600 秒，根路径 Ingress 处理 SPA 与 REST API。线上验证确认返回 HTTP `101 Switching Protocols` 以及有效的 `Sec-WebSocket-Accept` 头。消息使用 `{"type":"<MESSAGE_TYPE>","payload":{...}}` 信封格式，示例类型包括 `NEW_EVENT`、`NEW_SENSOR`、`SENSOR_HEARTBEAT`、`NODE_SYNCED`、`SILENCE_SENSOR` 与 `SYNC_CHARTS`。

### 告警、SIEM 转发与保留策略

打开 **Settings** 配置 Discord、Slack、Ntfy 或 Gotify 通知 Webhook，选择触发通知的事件类型，并在维护或授权扫描期间切换 System Armed 开关。同一页面可配置 TCP 或 UDP 的 RFC5424 Syslog 转发，用于 Splunk、Elastic、Wazuh、Vector 等采集端，还可设置来源白名单以及自动归档和清理周期。Hub 将所有设置保存在 SQLite 中，由 Notify、SIEM、Updater 和 Retention 工作协程在运行时应用。外部服务需可从 Pod 通过集群网络访问。

## 存储与持久化

`vn-data` 卷声明在 `openebs-backup` 上提供 `1Gi` ReadWriteOnce 存储并挂载到 `/data`，运行时 PVC 名称为 `vn-data-<app-name>-0`。SQLite 以 WAL 模式创建 `/data/honeywire.db`，`/data` 中配套的 WAL 与共享内存文件属于同一数据集。数据库保存初始化状态、Master Password 哈希、Hub 地址、节点与 API Key、传感器定义和环境变量、心跳、事件、通知与 SIEM 设置以及保留策略。

线上验证中，删除 Pod `honeywire-...-0` 后 StatefulSet 自动重建 Pod；`GET /api/v2/setup/status` 仍返回 `{"requiresSetup":false}`，Master Password 仍可认证，节点 `node-6eb5e6e8` 仍包含 `hw-sensor-tcp-tarpit`，已写入事件仍保留在 24 小时摘要中。由于会话保存在内存中，原有浏览器会话失效，需要重新登录。

删除 StatefulSet 或 Pod 会保留 StatefulSet 创建的 PVC；删除 PVC 会永久清除数据库。备份时，可将 StatefulSet 缩容到零或使用卷快照，然后从一个一致时间点复制 `/data/honeywire.db` 及 WAL 文件。扩容时，可在 StorageClass 支持卷扩展时调整 PVC 大小，或在工作负载停止时创建更大的卷并复制数据。持续监控 `/data` 使用量，并随事件增长通过控制台或 API 归档、导出或清理旧事件。默认 `1Gi` 卷满足初始使用；事件量较大的部署应在写满前扩大存储。

## 扩缩容

本模板通过 `spec.replicas: 1`、匹配的 `serviceName` 以及 Launchpad 最小和最大副本注解 `1` 将 StatefulSet 固定为单副本。多个副本无法安全共享 ReadWriteOnce SQLite 数据库、内存会话表、WebSocket 状态和进程内工作协程。需要更多容量或隔离时，可部署具有独立卷和主机名的多个 HoneyWire Hub 实例，再将不同传感器组指向对应的 Hub 地址。

可在 Canvas 的资源卡片中或通过 `kubectl set resources statefulset/<app-name>` 进行纵向扩容，每次调整一个资源档位。已验证基线为 `50m` CPU / `12Mi` 内存请求与 `500m` CPU / `128Mi` 内存上限；线上监控在登录、资源加载、心跳通信和事件写入期间峰值为 `0.006` 核与 `7.0MiB`。每次调整后，都应重新执行冷启动、首次初始化或登录验证、节点心跳、事件写入、控制台与 WebSocket 检查、日志检查、OOM 与重启检查，以及 60 秒或更长的稳定性采样。

存储随事件、心跳与审计历史增长。在 Settings 中配置自动归档和清理周期，清理前先导出事件，并监控 `/data` 使用量。StorageClass 支持时扩展 `1Gi` 卷，或在工作负载停止时迁移到更大的 PVC。模板不提供水平 Pod 自动扩缩器。

## 故障排查

### Initialize Sentinel 重复出现或初始化被拒绝

如果初始化后再次出现初始化页面，请确认 PVC `vn-data-<app-name>-0` 处于 `Bound`、已挂载到 `/data`，且 UID/GID `65532` 可写。确认 `HW_DB_PATH=/data/honeywire.db`，并检查容器日志中是否完成迁移并输出 `Server listening on port 8080`。初始化完成后，`GET /api/v2/setup/status` 返回 `{"requiresSetup":false}`，再次调用 `POST /api/v2/setup` 返回 HTTP `403`（`already_setup`）。自定义设置 `HW_DASHBOARD_PASSWORD` 也会锁定初始化。

```bash
kubectl -n <namespace> get pvc
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
curl -fsS https://<app-host>.<Sealos domain>/api/v2/setup/status
```

如果数据库丢失并希望重新开始，可恢复 PVC 备份，或明确删除 PVC 后重新初始化。控制台 Danger Zone 还提供出厂重置功能，需输入当前 Master Password，并会清空事件、传感器、心跳和配置。

### 登录返回 401 或 429，或重启后控制台退出登录

HoneyWire 登录仅接受 Master Password。错误凭据返回 HTTP `401 {"error":"Invalid Password"}`。会话保存在进程内存中，Pod 替换会使已有 `hw_auth` Cookie 失效，需使用同一个 Master Password 重新登录。Cookie 带 `Secure` 属性，请使用 HTTPS Ingress 地址。同一客户端 IP 连续 10 次失败会触发 HTTP `429` 并锁定 15 分钟，可等待锁定结束、更正密码或更换源 IP。保持 `HW_TRUST_PROXY=true`，使 Sealos 转发头提供真实客户端 IP。

```bash
curl -i -X POST https://<app-host>.<Sealos domain>/login \
  -H 'Content-Type: application/json' \
  -d '{"password":"<master-password>"}'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

应用没有邮件密码重置流程。登录状态下可在 Settings 修改密码，也可从备份恢复 `/data/honeywire.db`，或在自定义部署中设置 `HW_DASHBOARD_PASSWORD` 以强制使用已知密码并锁定界面改密功能。

### 控制台可打开，但 WebSocket 实时更新失败

确认两个 Ingress 均存在：根路径 Ingress 路由 `/`，`-ws` Ingress 路由 `/api/v2/ws`，并配置 `backend-protocol: WS` 以及 3600 秒读写超时。使用 HTTPS 主机名，确保 `Secure` 的 `hw_auth` Cookie 会随请求发送。手动升级请求应返回 HTTP `101 Switching Protocols`，连接随后保持打开直到关闭。

```bash
kubectl -n <namespace> get ingress
kubectl -n <namespace> describe ingress <app-name>-ws
curl -i --http1.1 -b '<hw_auth-cookie>' \
  -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' \
  -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
  --max-time 5 https://<app-host>.<Sealos domain>/api/v2/ws
```

如果 Hub 前方的代理强制缓冲或设置较短读超时，长时间控制台流会断开。保持模板提供的 `-ws` Ingress 注解，并检查 Pod 日志中的 WebSocket 工作协程错误。

### 节点一直离线或事件未入库

确认传感器使用 `Authorization: Bearer <hw_key_...>`，且 `sensorId` 已注册到该节点。`/api/v2/heartbeat` 或 `/api/v2/event` 省略 `sensorId` 会返回 HTTP `400 {"error":"sensorId is required"}`。无效节点 Key 返回 HTTP `401`，未注册传感器返回 HTTP `404`。检查 `GET /api/v2/nodes` 中的 `lastHeartbeat` 以及 Events 摘要。

```bash
curl -fsS -H "Authorization: Bearer $NODE_KEY" \
  -H 'Content-Type: application/json' \
  -X POST https://<app-host>.<Sealos domain>/api/v2/heartbeat \
  -d '{"sensorId":"hw-sensor-tcp-tarpit"}'
curl -fsS -H "Authorization: Bearer $NODE_KEY" \
  https://<app-host>.<Sealos domain>/api/v2/nodes/me
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

Hub Pod 不托管传感器容器。请在独立 Linux Docker 主机上部署传感器，确保出站 HTTPS 可达 Hub、诱饵端口可访问，在 Fleet Management 中安装传感器，并在配置变更后执行 `honeywire apply`。尚未同步时，节点会显示 `hasPendingConfig` 与 `desiredRevision`。

### 传感器清单或更新检查记录清单拉取告警

Updater 工作协程启动时会从 `raw.githubusercontent.com` 拉取公共传感器清单。验证期间曾出现一次瞬时 `unexpected EOF` 告警，Hub 在此期间保持健康。如果清单持续拉取失败，请检查 Pod 的出站 HTTPS 与 DNS、重试手动更新检查，或在 Settings 中配置可访问的清单仓库 URL。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -i -E 'registry|updater|warning|error'
```

### Pod 重启、数据丢失或无法启动

确认 PVC 处于 `Bound` 并挂载到 `/data`，`HW_DB_PATH` 指向 `/data` 内路径，且保留 `fsGroup: 65532` 与 UID/GID `65532`，使 SQLite 可写入数据库和 WAL 文件。根文件系统为只读，写入 `/data` 之外的路径会按设计失败。检查 `GET /api/v2/version` 探针状态，并查看 Pod 事件与上一次日志中的 OOM 或卷错误。

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].state}'
kubectl -n <namespace> logs <pod-name> -c <app-name> --previous
```

如果事件量或节点数量增长后出现内存压力，在 Canvas 中将内存上限提升一个档位后重新测量。避免对同一个 ReadWriteOnce SQLite 卷运行多个副本。

### 获取帮助

- [HoneyWire 运维指南](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/operations.md)
- [HoneyWire Hub API 参考](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/architecture/hub/backend/API.md)
- [HoneyWire 事件数据契约](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/architecture/dataContracts.md)
- [HoneyWire GitHub 问题追踪](https://github.com/andreicscs/HoneyWire/issues)
- [HoneyWire GitHub 讨论区](https://github.com/andreicscs/HoneyWire/discussions)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

HoneyWire 采用 [GNU Affero General Public License v3.0](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/LICENSE)（`AGPL-3.0`）。上游仓库及 GitHub 许可证元数据均声明 `AGPL-3.0`；将 Hub 作为网络服务运行需要履行 AGPL 的源码提供义务。第三方依赖与外部集成分别遵循各自许可证。重新分发镜像或作为网络服务提供前，请审阅仓库许可证与依赖声明。本 Sealos 模板遵循 templates 仓库许可证。
