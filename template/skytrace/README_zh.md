# 在 Sealos 上部署和托管 Skytrace

Skytrace 是一款自托管的 3D 航班追踪应用，用于展示 ADS-B 实时流量、接收器覆盖、航班历史，并支持基于令牌认证的接收器上传。本 Sealos 模板以固定版本的官方 `v0.1.0` 镜像运行一个 StatefulSet 副本，挂载 `1Gi` ReadWriteOnce `/data` 卷，提供公网 HTTPS Ingress，并要求填写 `receiver_id` 和 `receiver_token`。

![Skytrace 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/skytrace/website-screenshot.webp)

## 关于 Skytrace 托管

该部署会创建一个单副本 Skytrace StatefulSet、一个挂载到 `/data` 的 `1Gi` ReadWriteOnce 声明、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos App 入口。Go 服务在端口 `3000` 提供浏览器界面、`/healthz`、公开读取 API，以及需要认证的 `/api/ingest/readsb` 接收器上传接口。浏览器界面显示 3D 地球、实时航班、呼号和十六进制搜索、目标详情、接收器状态、过滤器、显示设置和配置控制项。

全部持久状态都保存在 `/data`：`/data/skytrace.db` 是 SQLite 数据库，并包含 WAL 与共享内存文件；`/data/airfields` 缓存地图使用的机场和跑道参考数据。`SKYTRACE_RECEIVER_TOKENS` 为空时接收功能处于禁用状态。本模板使用必填的 `receiver_id` 和 `receiver_token` 构造该 JSON 对象，令牌至少包含 32 个 ASCII 字母、数字、连字符或下划线。公开读取 API 和界面没有内置登录，接收器上传必须提供 Bearer 令牌。

2026-12-18 在 Sealos 上的线上验证确认了冷启动零重启、`/healthz` 返回 HTTP `200`、`/api/live` 返回 HTTP `200`、`/` 返回 HTTP `200`、缺少或错误令牌的上传返回 HTTP `401`、有效接收器上传返回 HTTP `200` 并接受一条观测、`/api/live` 和 `/api/aircraft/abc123/history` 显示测试航班，以及浏览器显示接收器、流量列表、目标控制台和设置且无脚本错误。最终模板以干净日志达到 Ready。

## 常见使用场景

- **个人 ADS-B 看板**：把家庭或楼顶 ADS-B 接收器采集的航班显示在共享的 3D 地球上。
- **接收器网络监控**：在一个自托管服务中查看上传活动、在线接收器状态、观测到的航班数量和覆盖范围。
- **航班历史回顾**：按呼号、十六进制地址、应答机编号或来源搜索，并查看历史轨迹、高度、速度和接收器归属。
- **小型航空研究实验环境**：使用轻量的 SQLite 后端和公网 TLS 端点接入本地 ADS-B 数据源。
- **私有接收器上传网关**：保持上传凭据私密，并通过外部访问层允许选定用户查看实时流量和覆盖范围。

## Skytrace 托管依赖

- 能够调度一个 `500m` CPU、`128Mi` 内存上限 StatefulSet 副本的 Sealos 工作区。
- 一个来自 `openebs-backup` StorageClass 的 `1Gi` ReadWriteOnce 卷，挂载到 `/data`。
- Sealos 提供的公网 HTTPS 主机名和通配符证书，用于 TLS 终止。
- 用于接收器上传的必填 `receiver_id` 和 `receiver_token` 输入。
- 支持 WebGL 2 的现代浏览器，用于 3D 地球界面。
- Pod 需要对 OurAirports 发起出站 HTTPS 请求以获取机场和跑道数据，浏览器需要访问 3D 视图使用的地形和地图提供方。
- 至少一个兼容 readsb 的接收器或代理，可向 `/api/ingest/readsb` POST ADS-B 数据。

### 部署依赖

- [Skytrace 官方网站](https://sky.luftaquila.io) - 公开产品体验、实时地图和界面参考。
- [Skytrace GitHub 仓库](https://github.com/luftaquila/skytrace) - 源码、版本历史、问题和项目文档。
- [Skytrace v0.1.0 自托管指南](https://github.com/luftaquila/skytrace/blob/v0.1.0/docs/self-hosting.md) - 官方 Docker 部署、环境变量、健康检查和公开读取安全建议。
- [Skytrace v0.1.0 接收器代理指南](https://github.com/luftaquila/skytrace/blob/v0.1.0/docs/receiver-agent.md) - readsb 上传格式、接收器 ID 规则、令牌要求和代理配置。
- [Skytrace v0.1.0 README](https://github.com/luftaquila/skytrace/blob/v0.1.0/README.md) - 功能概览、架构、开发命令和项目范围。
- [官方 Docker Compose 文件](https://github.com/luftaquila/skytrace/blob/v0.1.0/compose.yml) - 单服务拓扑、端口 `3000`、`/data` 卷和健康检查命令。
- [Skytrace v0.1.0 发布说明](https://github.com/luftaquila/skytrace/releases/tag/v0.1.0) - 版本说明和版本历史。
- [Skytrace GitHub Issues](https://github.com/luftaquila/skytrace/issues) - 上游缺陷报告与支持请求。
- [MIT 许可证](https://github.com/luftaquila/skytrace/blob/v0.1.0/LICENSE) - 上游许可证条款。

## 实现细节

**架构组件：**

- **Template CR（`Template/skytrace`）**：定义中英文元数据、官方网站、GitHub 仓库、图标、截图、`tool` 分类、生成的 `app_name` 与 `app_host`，以及必填的 `receiver_id` 和 `receiver_token` 输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，未设置 `revisionHistoryLimit` 时为 `1`（模板显式设置为 `revisionHistoryLimit: 1`），Launchpad 最小与最大副本注解均为 `1`，保持稳定的 StatefulSet 身份，并包含一个以生成应用名命名的主容器。
- **应用容器（`${{ defaults.app_name }}`）**：运行固定镜像 `ghcr.io/luftaquila/skytrace:v0.1.0@sha256:8c08ecac871af429d5677e421e4bf3ab017d1a904388f68d2b99218060c668f2`，监听 `3000/tcp`，并挂载 `/data` 声明。
- **持久卷声明（`vn-data`）**：一个 `volumeClaimTemplates` 条目向 `openebs-backup` 请求 `1Gi` ReadWriteOnce，并挂载到 `/data`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，将流量转发到容器端口 `3000` 上的命名 `http` 端口。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过受管 TLS Secret 发布 `https://<app-host>.<Sealos 域名>`，启用 HTTPS 重定向、`32m` 请求体上限、`64k` Header 与代理缓冲、300 秒读写超时，以及对脚本、样式、GIF、JPEG 和 PNG 的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：将生成的 HTTPS 地址和 GitHub 托管的 `logo.svg` 链接到 Launchpad、Sealos Desktop 和 Canvas 应用卡片。
- **运行时资源清单**：一个 StatefulSet、一个 Pod、一个 `1Gi` PVC、一个 Service、一个 Ingress 和一个 App 入口。模板不创建初始化容器、Job、Secret、ConfigMap、KubeBlocks 数据库、Redis 或 ObjectStorageBucket。

**配置：**

- **镜像与运行环境**：固定 `ghcr.io/luftaquila/skytrace:v0.1.0@sha256:8c08ecac871af429d5677e421e4bf3ab017d1a904388f68d2b99218060c668f2`，设置 `imagePullPolicy: IfNotPresent`。注入 `PORT=3000`、`SKYTRACE_DB_PATH=/data/skytrace.db` 和 `TZ=UTC`。
- **接收器凭据**：`receiver_id` 为必填项，默认值为 `receiver-01`，必须匹配 1-64 个字符，首字符为字母或数字，后续可包含字母、数字、点、下划线、冒号或连字符。`receiver_token` 为必填项且没有默认值，至少包含 32 个 ASCII 字母、数字、连字符或下划线，请勿包含引号或反斜杠。模板将 `SKYTRACE_RECEIVER_TOKENS` 注入为接收器 ID 到令牌的 JSON 对象。
- **生成地址与副本**：`app_name` 和 `app_host` 默认为 `skytrace-${{ random(8) }}`。App URL 与 Ingress 主机基于 `app_host` 和 `SEALOS_CLOUD_DOMAIN` 生成；StatefulSet 最小与最大副本均固定为 `1`。
- **公开路由与端口**：Service 将端口 `80` 映射到容器端口 `3000`。根 Ingress 将 `/` 路由到界面和后端。健康检查位于 `/healthz`，实时航班与接收器状态位于 `/api/live`，历史数据位于 `/api/aircraft/<hex>/history`，覆盖范围位于 `/api/coverage`，接收器上传使用 `POST /api/ingest/readsb` 并携带 `Authorization: Bearer <token>`。
- **接收器上传行为**：启动时，非空 `SKYTRACE_RECEIVER_TOKENS` 会替换 SQLite 中存储的接收器令牌列表；空 JSON 对象禁用接收功能。上传可以包含可选请求头 `X-Skytrace-Receiver`，成功观测会出现在 `/api/live` 和 `/api/aircraft/<hex>/history`。
- **认证边界**：界面、`/api/live`、历史、覆盖范围、KML 和 SSE 端点默认公开。只有接收器上传需要 Bearer 令牌。上游建议私密部署时添加认证代理；本模板不增加界面认证。
- **持久化布局**：`/data/skytrace.db` 保存 SQLite 状态，包括接收器令牌元数据、航班轨迹、覆盖和保留数据；`/data/airfields` 缓存机场和跑道数据。默认保留轨迹 `90` 天、覆盖 `720` 小时。
- **健康探针**：启动、就绪和存活探针都通过命名 `http` 端口调用 `GET /healthz`。启动探针每 5 秒执行一次，失败阈值为 `60`；就绪探针每 10 秒执行一次，阈值为 `6`；存活探针每 30 秒执行一次，阈值为 `3`。
- **安全上下文**：Pod 以 root 运行，因为 Skytrace 启动时会执行 `chmod 0700 /data`，需要修改挂载卷根目录权限。所有 Linux Capabilities 均已丢弃，禁止提权，`seccompProfile` 为 `RuntimeDefault`，`automountServiceAccountToken` 为 `false`。
- **出站集成**：服务器在缓存缺失或过期时下载 OurAirports 数据。浏览器从配置的地图提供方加载地形、影像和地图样式。这些依赖位于客户端或出站 HTTPS；没有浏览器地图连接时，接收器和健康 API 仍可从 Pod 访问。
- **Ingress 限制**：根 Ingress 允许最大 `32m` 的请求体、最大 `128k` 的 Header 缓冲、最大 `64k` 的代理缓冲，并将上游读写超时设置为 300 秒。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Skytrace StatefulSet | 50m | 500m | 12Mi | 128Mi | 1Gi ReadWriteOnce，挂载到 `/data` |

2026-12-18 在 Sealos 上的线上调优评估了 `500m / 256Mi` 和最终 `500m / 128Mi` 档位，涵盖冷启动、接收器上传、`/healthz`、`/api/live`、历史、覆盖范围、根界面、缺失路由检查和 65 秒稳定窗。最终 `500m / 128Mi` 档位记录到 `0.023` 核峰值、`0%` CFS 节流、`15.4Mi` 内存峰值、零 OOM Kill、零重启，并保持 `1/1` Ready。

## 为什么在 Sealos 上部署 Skytrace？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管航班追踪服务提供计算、存储、HTTPS 和运维层：

- **一键部署**：通过 [Sealos](https://sealos.io) 上的单个模板创建 StatefulSet、`1Gi` 持久卷声明、Service、TLS Ingress 和 App 入口。
- **托管 Kubernetes 基础能力**：使用 Sealos 管理 StatefulSet 滚动更新、PVC 绑定、Service 端点、Ingress TLS 和 Pod 恢复。
- **公网 HTTPS 访问**：获得带证书的主机名，用于地图、读取 API 和需要认证的接收器上传。
- **持久化存储**：保持应用名不变时，SQLite 流量历史、接收器状态和机场缓存可保存在受管卷上并在 Pod 替换后保留。
- **按量使用资源**：从实测的 `50m / 12Mi` 请求和 `500m / 128Mi` 上限起步，随着流量增长提升 CPU、内存或存储。
- **Canvas 与 AI 对话**：在同一个工作区和资源卡片中查看 StatefulSet 状态、Pod、事件、日志、PVC、Service 端点与 Ingress 健康状态。

## 部署指南

1. 打开 [Skytrace 模板](https://sealos.io/products/app-store/skytrace) 并点击 **Deploy Now**。
2. 填写有效的 `receiver_id`（默认 `receiver-01`）和至少 32 个 ASCII 字母、数字、连字符或下划线组成的 `receiver_token`。保留自动生成的应用名和公网主机名，或者自行修改。
3. 提交部署。典型部署耗时 2-3 分钟。
4. 部署完成后打开 Canvas，在镜像拉取和卷绑定期间跟踪 StatefulSet、Pod、`1Gi` PVC、Service、Ingress 和 App 资源。
5. 等待 Pod 显示 `1/1 Running` 且重启次数为零，`vn-data` PVC 显示 `Bound`。
6. 打开应用卡片或自动生成的 `https://<app-host>.<Sealos 域名>/` 地址。
7. 使用 `Authorization: Bearer <receiver_token>` 向 `/api/ingest/readsb` 发送一条兼容 readsb 的上传，然后确认 `/api/live` 和地图显示测试航班。
8. 检查 Pod 日志是否存在持续错误，并在接入生产接收器前为 `/data` 建立备份流程。

## 登录与访问

公网入口为 `https://<app-host>.<Sealos 域名>/`。Skytrace 没有内置用户账号、登录页、默认管理员密码、注册流程或密码找回路径，界面和公开读取 API 会直接打开。

1. 在浏览器中打开 `https://<app-host>.<Sealos 域名>/`。
2. 地图和流量控制台会直接出现，无需登录。如果还没有接收器上传数据，流量列表为空，此时必须通过部署输入配置 `SKYTRACE_RECEIVER_TOKENS`。
3. 配置接收器或代理时，使用部署时填写的 `receiver_id`，例如 `receiver-01`。
4. 将接收器的上传地址配置为 `https://<app-host>.<Sealos 域名>/api/ingest/readsb`，Bearer 令牌配置为准确的 `receiver_token`，接收器 ID 配置为 `receiver_id`。接收器还可以发送 `X-Skytrace-Receiver: <receiver_id>`。
5. 缺少或错误 Bearer 令牌的上传返回 HTTP `401` 和 `{"error":"invalid token","ok":false}`。有效上传返回 HTTP `200`，航班会出现在 `/api/live`、流量列表和 `/api/aircraft/<hex>/history` 中。
6. 请将 `receiver_token` 视为机密。重新部署并更换令牌即可轮换，下次启动会替换 SQLite 中的接收器令牌列表。如需控制公开界面访问，请在外部部署认证代理、VPN 或网络策略。

## 使用 Skytrace

### 实时地图、流量列表和目标控制台

接收器上传数据后，地图会显示航班列表、呼号、十六进制地址、高度、速度和接收器状态。线上验证显示了接收器 `qa-receiver`、流量行 `SKY42`（`32,000 ft` 和 `430 kts`），以及包含气压高度、地速、航迹、应答机编号、接收器数量和目标操作的目标控制台。搜索框接受十六进制地址、呼号、应答机编号或来源。设置显示跟踪航班数、空中和地面数量、数据源总数、接收器状态、过滤器、单位、显示和配置分区。

### 接收器上传

如需手动测试接收器，请使用兼容 readsb 的 JSON 数据并携带配置好的 Bearer 令牌：

```bash
curl -X POST https://<app-host>.<Sealos 域名>/api/ingest/readsb \
  -H "Authorization: Bearer <receiver_token>" \
  -H "Content-Type: application/json" \
  -H "X-Skytrace-Receiver: <receiver_id>" \
  -d '{"receiver":{"id":"<receiver_id>","name":"Sealos Receiver"},"payload":{"now":1760000000,"aircraft":[{"hex":"abc123","flight":"SKY42","lat":37.56,"lon":127.02,"alt_baro":32000,"gs":430,"track":90,"squawk":"1200","seen":0,"seen_pos":0,"type":"adsb_icao"}]}}'
```

响应包含 `ok`、`receiverId`、`batchId`、`acceptedCount` 和 `changedHexes`。已验证的有效上传返回 `acceptedCount: 1` 和 `changedHexes: ["abc123"]`。

### 健康与运行检查

```bash
curl -fsS https://<app-host>.<Sealos 域名>/healthz
curl -fsS https://<app-host>.<Sealos 域名>/api/live
curl -fsS https://<app-host>.<Sealos 域名>/api/coverage
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/api/aircraft/abc123/history
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

健康状态下 `/healthz`、`/api/live`、`/api/coverage` 和界面均返回 HTTP `200`。缺少或错误令牌的接收器上传返回 HTTP `401`，未知 API 路径返回 HTTP `404`。正常启动日志包含 `skytrace listening on :3000`。

## 数据持久化与备份

挂载到 `/data` 的 `1Gi` ReadWriteOnce 声明保存全部持久状态：

- `/data/skytrace.db`、`/data/skytrace.db-wal` 和 `/data/skytrace.db-shm` 保存 SQLite 流量历史、接收器令牌元数据、覆盖数据和保留状态。
- `/data/airfields` 保存用于标签和参考数据的机场与跑道缓存。

如需冷备份，将 StatefulSet 缩容到零或停止写入后归档 `/data`。如果 Pod 必须保持在线，请使用一致性 SQLite 备份。复用相同 `app_name` 会让新 Pod 重新连接现有卷；使用新 `app_name` 部署会创建新的空卷。删除声明前请备份 `/data`，因为数据库包含全部流量历史和接收器状态。

## 扩缩容

本模板有意将 Skytrace 固定为单副本，设置 `spec.replicas: 1`、Launchpad 最小与最大副本注解均为 `1`。应用使用单个 SQLite 数据库和 ReadWriteOnce `/data` 卷，运行多个副本会导致多个 Pod 争用同一数据库和本地卷。请保持单副本并采用纵向扩容，调整 CPU、内存或卷容量。

可使用 Sealos 资源卡片或 `kubectl set resources statefulset/<app-name>`，每次沿 Sealos 资源阶梯调整一档。实测个人低负载基线为 `requests: cpu 50m, memory 12Mi` 和 `limits: cpu 500m, memory 128Mi`。面对更大的接收器流量、更长历史或更长保留周期，可先将内存提升到 `256Mi`，再把 CPU 提升到 `1` 或 `2`，重启 StatefulSet，并重新执行 60 秒稳定性检查，确认零 OOM Kill、零重启。Ingress 上游超时为 300 秒，客户端应对短暂的接收器上传失败进行重试。

## 故障排查

### 接收器上传返回 HTTP 401 或没有航班出现

确认请求使用部署输入中的准确令牌，并携带 `Authorization: Bearer <token>` 请求头。令牌至少需要 32 个 ASCII 字母、数字、连字符或下划线。线上验证中，缺少令牌和错误令牌都返回 HTTP `401` 和 `invalid token`，配置的令牌返回 HTTP `200`。

检查 Pod 环境和日志：

```bash
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.spec.containers[0].env[?(@.name=="SKYTRACE_RECEIVER_TOKENS")].value}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

如果 JSON 为空或格式错误，请使用有效的 `receiver_id` 和 `receiver_token` 重新部署。确认接收器向 `/api/ingest/readsb` POST JSON，并且 `/api/live` 的 `receivers` 中存在配置的接收器 ID。

### 界面可以打开但地图或航班缺失

3D 地球会在浏览器中从外部提供方加载地图和地形，服务器会在缓存缺失或过期时出站下载 OurAirports 数据。请检查浏览器网络错误、WebGL 2 支持、DNS 和集群出站策略。没有出站访问的 Pod 仍可接收上传并提供 `/api/live` 和历史数据。浏览器必须能够访问地图提供方；如果被阻断，请使用允许的网络路径或浏览器代理后刷新页面。

### Pod 被 OOMKilled、反复重启或 `/data` 无法写入

检查 Pod 和上次容器状态：

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
kubectl -n <namespace> get pvc,pv
```

官方镜像以 root 运行，因为启动时会执行 `chmod 0700 /data`。如果自定义模板或 Pod 因 `chmod /data: operation not permitted` 退出，请保留 root 安全上下文。恢复实测基线 `requests: cpu 50m, memory 12Mi` 和 `limits: cpu 500m, memory 128Mi`。当接收器流量或历史增长时，每次提升一个资源阶梯并重复 60 秒稳定性检查。

### PVC 一直处于 Pending 或重新部署后历史丢失

检查声明与 StorageClass：

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc vn-data-<app-name>-0
```

请确认 `openebs-backup` 存在且声明为 `Bound`。StatefulSet 声明名称由 `app_name` 生成；复用相同应用名和命名空间可重新连接已有数据。删除 PVC 会销毁 SQLite 历史和缓存。修改存储设置前请备份 `/data`。

### 获取帮助

请查看 [Skytrace 自托管指南](https://github.com/luftaquila/skytrace/blob/v0.1.0/docs/self-hosting.md)、[接收器代理指南](https://github.com/luftaquila/skytrace/blob/v0.1.0/docs/receiver-agent.md)、[官方网站](https://sky.luftaquila.io) 和 [GitHub Issues](https://github.com/luftaquila/skytrace/issues)。报告问题时，请提供模板名称、镜像摘要、Pod 状态、近期已脱敏日志、PVC 状态、接收器请求状态码和浏览器网络错误。

## 许可证

Skytrace 基于 [MIT 许可证](https://github.com/luftaquila/skytrace/blob/v0.1.0/LICENSE) 发布。重新分发或生产运行本模板前，请审阅上游许可证、所连接的接收器、地图或地形提供方条款，以及流量数据的隐私要求。
