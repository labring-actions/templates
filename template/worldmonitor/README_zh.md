# 在 Sealos 上部署和托管 World Monitor

World Monitor 是自托管的实时全球情报仪表盘，聚合地缘政治、冲突、航运、市场、航空、网络威胁、气候事件和国家级风险数据。本 Sealos 模板运行官方 World Monitor 2.11.11 技术栈，包含 Web 仪表盘、AIS 中继、Redis REST 代理、KubeBlocks Redis、持久化缓存、公网 HTTPS 入口和实测资源规格。

![World Monitor 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/worldmonitor/website-screenshot.webp)

## 关于 World Monitor 托管

World Monitor 由 TypeScript 浏览器仪表盘、本地 API sidecar、后台中继、Redis 兼容缓存和大量公开情报源组成。仪表盘在同一个界面中提供 3D 与 WebGL 地图、新闻与 OSINT 流、市场面板、海上活动、冲突追踪、国家级风险视图、实时媒体和 Mission 预设。

本模板创建 3 个应用 Deployment、3 个 ClusterIP Service、1 个 KubeBlocks Redis 7.2.7 集群及 Redis Sentinel、Redis REST 代理、根路径 HTTPS Ingress 和 Sealos App 入口。应用、中继和代理通过内部 DNS 名称通信。Redis 使用两个 1Gi ReadWriteOnce 卷保存共享缓存、匿名会话支撑数据、预置 feed 数据、中继输出和限流状态。

官方自托管镜像直接开放免费仪表盘，并关闭账户登录。本模板同时关闭 desktop key 的 Pro 转发，使公网入口保持为完整、独立运行的免费情报仪表盘。运营者可以通过 Deployment 环境变量添加可选第三方数据源密钥，无需修改公网路由。

## 常见使用场景

- **地缘政治监控**：在同一张实时地图上追踪冲突、抗议、军事活动、人员流离、国家风险和外交动态。
- **航运与航空态势**：查看航运咽喉、船舶信号、飞机活动、机场状况和交通中断。
- **市场与宏观分析**：把股票、外汇、大宗商品、加密资产、利率和经济指标与世界事件放在同一视图中分析。
- **新闻与研究工作流**：利用来源可追溯的 feed、地图图层、区域视图和 Mission 预设调查突发事件。
- **值班与态势中心**：在公网或受访问控制的 HTTPS 地址上展示共享态势仪表盘。
- **个人情报档案**：把 feed 与中继缓存保存在持久化存储中，Pod 替换后继续使用。

## World Monitor 托管依赖

模板提供 World Monitor 应用、AIS 中继、Redis REST 代理、KubeBlocks Redis 与 Sentinel 组件、密钥注入、持久化卷、Service、HTTPS Ingress、App 入口和健康探针。你需要在 Sealos 中准备一个命名空间，容量覆盖 5 个 Pod、声明限制合计约 `2.5` CPU 与 `1.7Gi` 内存，以及 `2Gi` 持久化存储。

World Monitor 需要出站 HTTPS 和 WebSocket 访问公开数据源、新闻 feed、地图资源和可选市场或海事服务。核心公开数据和多个仪表盘面板无需凭证即可使用。可选 API key 可以解锁更多 feed 或提高提供商限额。应用以 Docker 模式运行，浏览器会话采用匿名模式，免费仪表盘无需外部账户或权益服务。

### 部署依赖

- [World Monitor GitHub 仓库](https://github.com/koala73/worldmonitor) - 源码、功能目录、架构、发行版和问题追踪
- [World Monitor 官方网站](https://www.worldmonitor.app/) - 托管仪表盘、产品文档和在线功能参考
- [World Monitor 自托管指南](https://github.com/koala73/worldmonitor/blob/main/SELF_HOSTING.md) - 必需密钥、Docker 架构、Pro key 行为、数据预置和提供商密钥
- [官方应用 Dockerfile](https://github.com/koala73/worldmonitor/blob/main/Dockerfile) - 多阶段构建的 Web 仪表盘与 API sidecar 镜像
- [官方中继 Dockerfile](https://github.com/koala73/worldmonitor/blob/main/Dockerfile.relay) - AIS 与后台中继镜像
- [官方 Redis REST 代理 Dockerfile](https://github.com/koala73/worldmonitor/blob/main/docker/Dockerfile.redis-rest) - Upstash 兼容代理镜像
- [官方 Docker Compose 拓扑](https://github.com/koala73/worldmonitor/blob/main/docker-compose.yml) - 仪表盘、Redis、Sentinel 兼容代理和中继参考栈
- [环境变量参考](https://github.com/koala73/worldmonitor/blob/main/.env.example) - 必需密钥、数据源 key、LLM 设置和中继配置
- [World Monitor 数据源指南](https://www.worldmonitor.app/docs/data-sources) - 提供商目录、feed 新鲜度、许可证和采集方法
- [World Monitor 容器包](https://github.com/koala73/worldmonitor/pkgs/container/worldmonitor-selfhosted) - 已发布 GHCR 应用镜像
- [World Monitor GitHub Issues](https://github.com/koala73/worldmonitor/issues) - 上游支持和已知问题
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维指南

## 实现细节

**架构组件：**

- **World Monitor Deployment**：1 个应用 Pod，包含主 `worldmonitor` 容器和 1 个 `wait-for-redis` initContainer。
- **Web 仪表盘与 API sidecar**：官方镜像通过 nginx 在 `8080` 端口提供界面和本地 API；内部 sidecar 监听 `46123`。
- **AIS 中继 Deployment**：1 个中继容器和 1 个 Redis initContainer；连接海事、市场、冲突和新闻提供商，并通过 ClusterIP Service 调用应用。
- **Redis REST 代理 Deployment**：1 个 Upstash 兼容 HTTP 代理容器和 1 个 Redis initContainer；在命名空间内暴露 `8080`，使用自动生成的 bearer token。
- **KubeBlocks Redis 集群**：1 个 `redis` 组件和 1 个 `redis-sentinel` 组件，版本为 `7.2.7`；两者使用 `openebs-backup` 存储和模板生成的数据库密码。
- **应用 ConfigMap**：保存主仪表盘使用的内部 Redis REST URL。
- **AIS 中继 ConfigMap**：保存中继使用的内部 Redis REST URL。
- **3 个 ClusterIP Service**：把仪表盘 `80` 端口路由到容器 `8080`，把中继 `3004` 端口路由到命名端口，把代理 `8080` 端口路由到代理容器。
- **根 Ingress**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，配置 `32m` 请求体上限、64k 代理缓冲区、300 秒读写超时和静态资源 30 天缓存。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源，可从 Sealos Desktop 和 Launchpad 打开生成的 HTTPS 地址。
- **Redis 卷**：Redis 主节点和 Sentinel 各使用 1 个 1Gi `ReadWriteOnce` 声明。
- **运行时安全**：Pod 关闭 ServiceAccount token 自动挂载；每个 Redis initContainer 以 UID/GID `999` 运行，移除全部 capability 并关闭权限提升。

**配置：**

- **仪表盘镜像**：`ghcr.io/koala73/worldmonitor-selfhosted:2.11.11`
- **中继镜像**：`ghcr.io/koala73/worldmonitor-ais-relay@sha256:9a2c7eea804c101899db3c2c2f7f3cd268155a4fc7e028b294c5ffe266a0c5b6`
- **Redis REST 镜像**：`ghcr.io/koala73/worldmonitor-redis-rest@sha256:d48b2d043847656a455c7af84499c4c47cebf87db00f5d51a046e7c7102cdb05`
- **Redis 服务**：KubeBlocks `redis-7.2.7`，使用 `redis-7` 与 `redis-sentinel-7` 组件定义。
- **端口**：仪表盘 `8080/tcp`、AIS 中继 `3004/tcp`、Redis REST 代理 `8080/tcp`；仅仪表盘通过 Ingress 对外开放。
- **公网 URL**：`WORLDMONITOR_PUBLIC_HTTPS=1` 把 Sealos 边缘后的自托管会话路径标记为 HTTPS。
- **会话密钥**：`WM_SESSION_SECRET` 默认生成 64 字符值，用于签名匿名 `wms_` 浏览器会话。
- **中继安全**：`RELAY_SHARED_SECRET` 验证仪表盘到中继的调用；`WORLDMONITOR_RELAY_KEY` 允许中继读取本实例的 API 路由。
- **Redis 安全**：`REDIS_TOKEN` 保护 REST 代理，KubeBlocks 自动生成的账户 Secret 提供 Redis AUTH 密码。
- **连接 URL**：两个 ConfigMap 均指向 `http://<app>-redis-rest.<namespace>.svc.cluster.local:8080`；中继配置为 `http://<app>-ais-relay.<namespace>.svc.cluster.local:3004`。
- **本地 API 模式**：`LOCAL_API_MODE=docker` 和 `LOCAL_API_CLOUD_FALLBACK=false` 让 API 处理留在自托管栈内部。
- **认证模式**：官方 Docker 镜像关闭账户登录；访客获得匿名会话，直接打开免费仪表盘。
- **Pro 转发**：`WORLDMONITOR_SELFHOST_RELAY=off` 关闭 desktop key 转发和 Pro 面板设置入口。
- **可选提供商密钥**：Deployment 预留 `LLM_API_URL`、`LLM_API_KEY`、`LLM_MODEL`、`OPENROUTER_API_KEY`、`AISSTREAM_API_KEY`、`FINNHUB_API_KEY`、`ALPHA_VANTAGE_API_KEY`、`EIA_API_KEY`、`FRED_API_KEY`、`ACLED_EMAIL`、`ACLED_PASSWORD`、`ACLED_ACCESS_TOKEN`、`NASA_FIRMS_API_KEY`、`CLOUDFLARE_API_TOKEN`、`AVIATIONSTACK_API` 和 `TRAVELPAYOUTS_API_TOKEN`。
- **MCP 与 REST 运营密钥**：`WORLDMONITOR_VALID_KEYS` 默认为空，可手工填入以启用内置运营 API。
- **持久化**：Redis 在 `openebs-backup` 上使用两个 1Gi ReadWriteOnce 声明；仪表盘和中继容器不保留本地可写状态。
- **健康检查**：仪表盘 startup 探针请求 `/api/wm-session`，readiness 和 liveness 请求 `/api/sidecar-health`；中继和代理使用 TCP 探针。
- **中继刷新**：`MARKET_YAHOO_REFRESH_INTERVAL_MS=900000` 每 15 分钟刷新中继市场缓存。
- **Ingress 限制**：公网路由接受最大 `32m` 请求体，并使用 64k 请求头与代理缓冲区。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| World Monitor 容器 | 50m | 500m | 25Mi | 256Mi | - |
| World Monitor `wait-for-redis` initContainer | 50m | 500m | 12Mi | 128Mi | - |
| AIS 中继容器 | 50m | 500m | 25Mi | 256Mi | - |
| AIS 中继 `wait-for-redis` initContainer | 50m | 500m | 12Mi | 128Mi | - |
| Redis REST 代理容器 | 50m | 500m | 12Mi | 128Mi | - |
| Redis REST `wait-for-redis` initContainer | 50m | 500m | 12Mi | 128Mi | - |
| KubeBlocks Redis 主节点 | 50m | 500m | 51Mi | 512Mi | `/data` 1Gi |
| KubeBlocks Redis Sentinel | 50m | 500m | 51Mi | 512Mi | `/data` 1Gi |
| Redis 主节点 PVC | - | - | - | - | 1Gi |
| Redis Sentinel PVC | - | - | - | - | 1Gi |

Sealos 线上验证从公网仪表盘返回 HTTP 200，加载地图与 Mission 预设，打开 Breaking World News，生成匿名 `wms_` 会话，并从新闻和市场 API 获得数据。5 个 Pod 全部进入 Ready，重启次数为 0。预热完成后，仪表盘约使用 `1m` CPU 与 `184Mi` 内存，AIS 中继约使用 `5m` 与 `51Mi`，Redis REST 代理约使用 `1m` 与 `25Mi`。

## 为什么在 Sealos 上部署 World Monitor？

- **一键创建情报技术栈**：用 1 个模板创建仪表盘、AIS 中继、Redis REST 代理、受管 Redis 拓扑、持久化缓存、HTTPS 路由和 App 入口。
- **持久化共享缓存**：把 Redis feed、中继和限流数据保存在托管卷中，Pod 替换后继续使用。
- **公网 HTTPS 访问**：通过自动生成的 Sealos 证书和域名，从桌面、值班大屏或移动浏览器访问。
- **实测资源规格**：采用覆盖仪表盘、地图、市场、新闻和会话流程的验证档位。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话查看 Deployment、Pod、日志、Service、Redis 组件、卷和资源卡片。
- **按量使用容量**：从工作负载资源卡片调整 CPU 与内存，并独立扩展两个 Redis 卷。
- **命名空间隔离**：把缓存数据、自动生成密钥和可选提供商凭证放在独立命名空间中。

## 部署指南

1. 打开 [World Monitor 模板](https://sealos.io/products/app-store/worldmonitor)，点击 **Deploy Now**。
2. 保留自动生成的应用名和公网 host。模板无需填写输入值。
3. 提交部署。典型部署在 2-3 分钟内完成；部署后打开 Canvas 观察 3 个 Deployment、Redis 集群、2 个 PVC、Service、Ingress 和 App 入口。
4. 等待 World Monitor、AIS 中继和 Redis REST 代理 Pod 显示 `1/1 Running`，Redis 主节点显示 `3/3 Running`，Sentinel Pod 显示 `2/2 Running`。
5. 确认两个 Redis 卷声明均为 `Bound`。
6. 打开 `https://<app-host>`。仪表盘直接加载，不出现登录页。
7. 确认 `https://<app-host>/api/sidecar-health` 返回 `{"status":"ok","mode":"docker","port":46123}`。
8. 把可选提供商 key 添加到 World Monitor 或 AIS 中继 Deployment 的环境变量，并重启对应 Pod。

## 访问与首次使用

入口为 `https://<app-host>`。官方自托管镜像没有用户名、密码、首次用户注册或默认管理员账户。任何能访问该 URL 的访客都会获得匿名会话，并直接打开免费仪表盘。

首次使用：

1. 打开公网 URL，等待 30-60 秒完成地图、首次会话和初始 feed 刷新。
2. 确认顶部栏显示当前区域、时间范围和图层控制。
3. 打开图层选择器，启用或关闭冲突、军事、基础设施、市场、海事、气候或网络图层。
4. 选择 Mission 预设，加载针对突发事件、航运咽喉、市场波动或国家风险的聚焦工作区。
5. 打开 **Breaking World News** 和一个市场或国家面板，确认 feed 已加载。
6. 在浏览器设置面板中切换区域、投影、可视化密度和界面支持的语言选项。

模板发布的是公网仪表盘。信息或使用方式需要保护时，请为 Ingress 增加访问认证，把 Service 放到受访问控制的反向代理后，或限制网络访问。

### Pro 面板与账户

World Monitor 托管版 Pro 面板在启用 desktop key 转发的部署中使用付费 desktop key。本模板设置 `WORLDMONITOR_SELFHOST_RELAY=off`，免费仪表盘保持完整自托管，desktop key 的设置入口关闭。发布版 Docker 镜像未构建托管 Clerk 配置，因此账户登录保持关闭。

## 使用 World Monitor

- **全球地图**：在 3D 地球与平面 WebGL 地图之间切换，调整区域、时间范围并组合可用图层。
- **Mission 预设**：加载面向危机监控、航运咽喉、金融风险、国家不稳定或区域分析的现成工作区。
- **Breaking World News**：查看当前头条和来源可追溯的事件流。
- **国家风险**：查看受支持国家的不稳定评分、风险区间和近期变化。
- **市场**：查看股票、大宗商品、加密资产、外汇、利率和宏观指标。
- **海事态势**：配置 AISStream key 后，查看船舶流、港口、咽喉和中断事件。
- **健康与会话 API**：使用 `GET /api/sidecar-health` 检查本地 sidecar，使用 `POST /api/wm-session` 获取签名的匿名浏览器会话。
- **运营 API**：填入 `WORLDMONITOR_VALID_KEYS`，通过 `X-WorldMonitor-Key` 认证内置 MCP 和 REST 运营路由。
- **可选数据 key**：在 Sealos 中编辑工作负载环境变量，保存 key，并重启对应 Deployment，让提供商在下一次刷新时生效。

模板使用应用镜像的内部 feed 刷新与中继的计划市场刷新。上游宿主机 seed 脚本属于可选外部流程；实时仪表盘和中继会在启动后继续加载公开 feed。

## 扩缩容

模板为每个应用工作负载运行 1 个副本，并运行 1 个 Redis 主节点和 1 个 Sentinel。验证拓扑采用 1 条仪表盘写入路径、1 个中继和 1 个 Redis REST 代理。仪表盘水平扩展需要先测试匿名会话 Cookie、中继并发、Redis 连接处理和 Ingress 行为；该拓扑不在当前模板范围内。

纵向扩容通过各 Deployment 资源卡片完成。验证配置使用 `50m` CPU 请求、`500m` CPU 限制、`25Mi` 应用与中继内存请求和 `256Mi` 内存限制。启用更多并行 feed、大型数据面板或多个浏览器大屏前，请提高仪表盘或中继内存。提高发布并发或请求体大小时，请提高代理内存。

Redis 和 Sentinel 各自从 1Gi ReadWriteOnce 卷起步。缓存规模和历史增长后，通过 KubeBlocks 存储控制扩展两个卷。大版本升级、拓扑变更或命名空间迁移前，请备份 Redis 集群。

## 故障排查

### Pod 停留在 `Init` 并等待 Redis

3 个应用 Deployment 会在启动前等待 KubeBlocks Redis 主节点。检查集群、Pod、账户 Secret 和 initContainer 日志：

```bash
kubectl get cluster,pod,secret -n <namespace> | grep <app-name>-redis
kubectl logs -n <namespace> <app-name>-0 -c wait-for-redis --tail=100
kubectl get pods -n <namespace> -l app.kubernetes.io/instance=<app-name>-redis
```

等待 Redis 主节点和 Sentinel Pod 进入 Ready。确认 `<app-name>-redis-redis-account-default` Secret 存在，并确认服务 host 为 `<app-name>-redis-redis-redis.<namespace>.svc.cluster.local`。

### Redis REST 代理在 `80` 端口记录 `EACCES`

官方代理镜像以非 root 用户运行，在 Kubernetes 中无法绑定特权端口。模板设置 `PORT=8080`，并同步容器端口、Service、探针和 ConfigMap URL。修改 Deployment 时请保留 `8080` 端口，或在受控镜像变体中授予低端口所需 capability。

### 仪表盘一直停留在 startup 探针阶段

startup 探针调用 `POST /api/wm-session` 预热匿名会话路径。检查应用日志，并确认 `WM_SESSION_SECRET` 至少包含 32 个字符：

```bash
kubectl logs -n <namespace> <deployment-pod> -c <app-name> --tail=200
kubectl get deployment -n <namespace> <app-name> -o yaml | grep -A2 WM_SESSION_SECRET
curl -X POST https://<app-host>/api/wm-session
```

成功响应包含 `{"ok":true,...}` 和签名的 `wms_` token。轮换密钥需要计划重启，已有浏览器会话会失效。

### Feed 面板或地图图层为空

多个提供商需要可选凭证，部分公开提供商会对云出口限流。把 [自托管指南](https://github.com/koala73/worldmonitor/blob/main/SELF_HOSTING.md#-api-keys) 中对应的 key 添加到 World Monitor 或 AIS 中继 Deployment，重启 Pod，并检查对应提供商的日志。key 已存在时，请检查命名空间出口、DNS 和提供商状态。

### Pro 面板或账户登录不可用

发布版 Docker 镜像关闭登录，本模板同时设置 `WORLDMONITOR_SELFHOST_RELAY=off`。免费仪表盘、公开 feed、匿名会话路由和本地配置的运营路由保持可用。带托管身份与完整权益后台的自定义构建不在模板当前测试范围内。

### 启动后公网路由返回 HTTP 502

确认所有应用与 Redis Pod 已 Ready，再检查 Service 和 Ingress：

```bash
kubectl get pods,services,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <deployment-pod> -c <app-name> --tail=200
curl -v https://<app-host>/api/sidecar-health
```

首次启动包含镜像拉取、Redis 初始化和 sidecar 预热。请在 5 分钟启动窗口后重试。确认 Ingress 后端指向 `<app-name>` Service 的 `80` 端口。

### 获取帮助

- [World Monitor 自托管指南](https://github.com/koala73/worldmonitor/blob/main/SELF_HOSTING.md)
- [World Monitor 文档](https://www.worldmonitor.app/docs/documentation)
- [World Monitor 数据源](https://www.worldmonitor.app/docs/data-sources)
- [World Monitor GitHub Issues](https://github.com/koala73/worldmonitor/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

World Monitor 源码使用 [GNU Affero General Public License v3.0](https://github.com/koala73/worldmonitor/blob/main/LICENSE) 授权。项目名称和字标用于识别官方托管站点；修改、分发或运营公网实例前，请阅读上游许可证与商标政策。
