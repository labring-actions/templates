# 在 Sealos 上部署和托管 C³ CELERITY

C³ CELERITY 是一个面向 Hysteria 2 与 Xray VLESS 代理服务器的自托管 Web 控制面板，涵盖 SSH 节点初始化、级联路由、订阅、用户分组、流量控制、REST API 与 MCP 访问，以及基于 MongoDB 的持久化。

![C³ CELERITY 官网首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/celerity-panel/website-screenshot.webp)

## 关于 C³ CELERITY 托管

此 Sealos 模板部署固定版本的 `clickdevtech/hysteria-panel:1.6.33` 控制面板，同时创建一个单副本 KubeBlocks MongoDB `8.0.4` Cluster 和一个由 Redis 与 Sentinel 各一个副本组成、采用复制拓扑的 KubeBlocks Redis `7.2.7` Cluster。模板创建一个应用 StatefulSet、两套数据库 RBAC、两个 KubeBlocks Cluster、一个 ClusterIP Service、两个 TLS Ingress、一个 App 入口，以及 `openebs-backup` 上的五个 `1Gi` ReadWriteOnce 持久化卷。

公网根路径 `/` 是 CELERITY 设计的伪装 Nginx 欢迎页，控制面板位于 `/panel`。首次访问 `/panel` 会重定向至 `/panel/login`，当 MongoDB 数据库中尚无管理员时显示首个管理员初始化表单。初始化完成后，面板会进入 `/panel/wizard`，可以配置节点或跳过向导后进入主控制台。模板不预置管理员账号，也不提供自动密码恢复。

2026-12-20 的线上验证确认了部署、`/health` 返回 HTTP `200`、首个管理员初始化、登录、退出、重新登录、Dashboard、Nodes、Groups、Users 与 Settings 页面、节点/分组/用户创建、API Key 与 MCP Key 生成、认证 REST 与 MCP 调用、Pod 替换后 MongoDB 数据持久化、稳定运行日志，以及线上资源完整清理。

## 常见使用场景

- **统一运营 Hysteria 2 与 Xray VLESS**：在一个自托管控制面板中管理代理节点、路由级联、用户与订阅。
- **隐私优先的基础设施控制**：将节点清单、用户记录、订阅数据、API Key 与运维配置保存在自有 Kubernetes 命名空间内。
- **自动化节点纳管**：通过 SSH 工作流初始化新代理节点，并将其归入分组以用于订阅分发与流量规则。
- **API 自动化与 AI 工具集成**：通过 Bearer 认证的 REST 端点集成节点、用户、分组与统计数据，或让 MCP 客户端连接面板的 JSON-RPC 端点。
- **多租户代理管理**：区分用户与分组，签发独立凭据，并为周期性订阅与流量管理流程保留持久化记录。

## C³ CELERITY 托管依赖

- 一个能够调度一个 StatefulSet、两个 KubeBlocks 数据库 Cluster 以及五个 `1Gi` ReadWriteOnce 持久化卷的 Sealos 工作区，资源请求与上限见[资源分配](#资源分配)。
- 在 `openebs-backup` 上提供五个 `1Gi` 持久化卷：应用 `/app/data`、应用 `/app/backups`、MongoDB `data`、Redis `data` 与 Redis Sentinel `data`。
- 一个自动生成的公网 HTTPS 域名，支持 TLS 终止和两条 Ingress 路径：用于 Web UI 与 REST API 的 `/`，以及带延长代理超时的 WebSocket 路径 `/ws`。
- 控制面板能够出站访问运维方加入的 Hysteria 2 与 Xray 节点，用于初始化、健康检查、统计数据采集与订阅管理。
- 由运维方管理的五个持久化卷备份。MongoDB 保存控制面板核心状态，应用卷保存应用数据与备份，Redis/Sentinel 提供面板使用的缓存与复制拓扑。
- 首个管理员凭据与 TOTP 决策。用户名至少 3 个字符，密码至少 6 个字符；首次初始化时可以可选启用 TOTP。

### 部署依赖

- [C³ CELERITY 官网](https://celerity.help/) — 产品概览与项目入口。
- [C³ CELERITY GitHub 仓库](https://github.com/ClickDevTech/CELERITY-panel) — 源代码、发布版本、Issue 与项目文档。
- [C³ CELERITY v1.6.33 README](https://github.com/ClickDevTech/CELERITY-panel/blob/v1.6.33/README.md) — 上游功能、配置与部署参考。
- [官方 Docker Compose 文件](https://github.com/ClickDevTech/CELERITY-panel/blob/v1.6.33/docker-compose.hub.yml) — 固定版本 `hysteria-panel:1.6.33` 镜像以及 MongoDB、Redis 拓扑。
- [CELERITY-panel GitHub Issues](https://github.com/ClickDevTech/CELERITY-panel/issues) — 上游问题反馈与支持。
- [C³ CELERITY MIT 许可证](https://github.com/ClickDevTech/CELERITY-panel/blob/v1.6.33/LICENSE) — 项目许可证全文。

## 实现细节

**架构组件：**

- **Template CR（`Template/celerity-panel`）**：声明 `C³ CELERITY` 标题、官网 `https://celerity.help`、GitHub 仓库、作者 `ClickDevTech`、中英文描述、Logo、官网截图、中英文 README 链接、`dev-ops` 与 `tool` 分类、自动生成的 `app_name` 与 `app_host` 默认值，以及自动生成的 `encryption_key` 与 `session_secret` 默认值。模板不定义面向用户的输入。
- **MongoDB RBAC 与 Cluster（`${{ defaults.app_name }}-mongo`）**：创建一个命名空间级 ServiceAccount、Role 与 RoleBinding，以及一个 `apps.kubeblocks.io/v1alpha1` 类型的 Cluster，使用 `componentDef: mongodb` 与 `serviceVersion: 8.0.4`。`mongodb` 组件运行一个副本，启用优先 Pod 反亲和、`SharedNode` 租户策略与 `terminationPolicy: Delete`，并在 `openebs-backup` 上声明一个 `1Gi` ReadWriteOnce `data` 持久化卷。
- **Redis RBAC 与 Cluster（`${{ defaults.app_name }}-redis`）**：创建一个命名空间级 ServiceAccount、Role 与 RoleBinding，以及一个使用 `clusterDefinitionRef: redis`、`topology: replication` 与 `terminationPolicy: Delete` 的 `apps.kubeblocks.io/v1alpha1` Cluster。该 Cluster 声明一个 `redis` 组件（`componentDef: redis-7`、`serviceVersion: 7.2.7`、`switchPolicy.type: Noop`、`enabledLogs: [running]`）和一个 `redis-sentinel` 组件（`componentDef: redis-sentinel-7`、`serviceVersion: 7.2.7`）。两个组件各运行一个副本，并在 `openebs-backup` 上各自拥有独立的 `1Gi` ReadWriteOnce `data` 持久化卷。
- **应用 StatefulSet（`${{ defaults.app_name }}`）**：以加固方式运行一个 `clickdevtech/hysteria-panel:1.6.33@sha256:27d3e34038d5ffe1606e2bad2e3f5eedf4fa407398bcfd4de04fe2eb719b8f61` 副本，配置 `imagePullPolicy: IfNotPresent`、`revisionHistoryLimit: 1`、`automountServiceAccountToken: false`、`allowPrivilegeEscalation: false`、丢弃全部 Linux Capability，并启用 `RuntimeDefault` seccomp。容器监听命名端口 `http`（`3000`），将 StatefulSet 的两个卷模板分别挂载到 `/app/data` 与 `/app/backups`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 将端口 `80` 映射到 StatefulSet 的 `http` 端口（`3000`），供两个 Ingress 使用。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：将 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 的 `/` 转发到应用 Service，强制 TLS 跳转，使用 `${{ SEALOS_CERT_SECRET_NAME }}`，允许 `32m` 请求体，设置 300 秒代理超时，并为静态图片添加缓存响应头。
- **WebSocket TLS Ingress（`${{ defaults.app_name }}-ws`）**：在同一生成域名上，将 `/ws` 以 `backend-protocol: WS`、TLS 跳转、共享证书 Secret 与 3600 秒代理读写超时转发到应用 Service。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建一个 `link` 类型、名称为 `C³ CELERITY`、`displayType: normal` 的 App，使用生成的 HTTPS URL，使模板出现在 Launchpad、Desktop 与 Canvas。
- **持久化卷与运行时清单**：StatefulSet 的卷模板创建挂载到 `/app/data` 的 `vn-appvn-data` 与挂载到 `/app/backups` 的 `vn-appvn-backups`；MongoDB、Redis 与 Redis Sentinel 各自创建一个 `data` 持久化卷。完整模板包含一个 Template、两个 ServiceAccount、两个 Role、两个 RoleBinding、两个 KubeBlocks Cluster、一个 StatefulSet、五个 `1Gi` ReadWriteOnce 持久化卷、一个 Service、两个 Ingress 与一个 App 入口。

**配置：**

- **固定镜像与端口**：`clickdevtech/hysteria-panel:1.6.33@sha256:27d3e34038d5ffe1606e2bad2e3f5eedf4fa407398bcfd4de04fe2eb719b8f61` 监听 HTTP 端口 `3000`；`/health` 是启动、就绪与存活探针路径，`/panel` 是管理界面入口。
- **生成名称与公网 URL**：`app_name` 与 `app_host` 默认值为 `celerity-panel-${{ random(8) }}`。`PANEL_DOMAIN`、两个 Ingress 主机、TLS 主机与 Sealos App URL 均解析为 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。
- **生成密钥**：`encryption_key` 与 `session_secret` 在 `spec.defaults` 中生成 64 位小写十六进制值。StatefulSet 将其注入为 `ENCRYPTION_KEY` 与 `SESSION_SECRET`，并设置 `SESSION_COOKIE_SECURE=true`。
- **应用环境变量**：`NODE_ENV=production`、`TZ=Asia/Shanghai`、`USE_CADDY=true`、`PORT=3000`、`ACME_EMAIL=admin@example.com`、`LOG_LEVEL=info` 与 `SYNC_INTERVAL=2` 配置运行时。`ACME_EMAIL` 是模板默认值，运维方可根据自身策略修改为真实联系地址。
- **MongoDB 连接**：应用从 KubeBlocks 生成的 Secret `${{ defaults.app_name }}-mongo-mongodb-account-root` 读取 `username` 与 `password`，并构造 `MONGO_URI`：`mongodb://$(MONGO_USER):$(MONGO_PASSWORD)@${{ defaults.app_name }}-mongo-mongodb.${{ SEALOS_NAMESPACE }}.svc:27017/hysteria?authSource=admin`。`hysteria` 数据库持久化保存用户、节点、分组、设置以及 API/MCP Key。
- **Redis 连接**：应用从 `${{ defaults.app_name }}-redis-redis-account-default` 读取 `username` 与 `password`，连接 `${{ defaults.app_name }}-redis-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local:6379`，并为数据库 `0` 构造 `REDIS_URL`。
- **健康探针与启动**：启动探针每 5 秒调用 `GET /health`，超时 5 秒，失败阈值 `60`；就绪探针每 10 秒执行，阈值 `6`；存活探针每 30 秒执行，阈值 `3`。该配置允许面板等待数据库与缓存完成初始启动，同时保持稳定运行时的健康检测。
- **认证与首次启动流程**：CELERITY 没有默认管理员。首次访问 `/panel` 会重定向到 `/panel/login` 并提供首个管理员初始化表单。用户名至少 3 个字符，密码至少 6 个字符，TOTP 注册可选。后续登录使用 `/panel/login`；初始化成功后进入 `/panel/wizard`，运维方可配置节点或直接跳过进入 `/panel`。
- **公网与内部路由**：`/` 提供设计的伪装 Nginx 页面；`/panel` 提供控制面板；`/health` 提供健康端点；`/api/*` 提供认证 REST 端点；`/api/mcp` 接受认证 JSON-RPC 请求；`/ws` 通过 WebSocket Ingress 发布。应用 Service 与 KubeBlocks 数据库 Service 保持在集群内部。
- **持久化路径**：`vn-appvn-data` 是 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷，挂载到 `/app/data`；`vn-appvn-backups` 是另一个 `1Gi` 卷，挂载到 `/app/backups`；MongoDB、Redis 与 Redis Sentinel 各自在 `openebs-backup` 上使用一个 `1Gi` `data` 卷。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 应用 StatefulSet（`${{ defaults.app_name }}`） | 200m | 2 | 12Mi | 128Mi | `openebs-backup` 上两个 `1Gi` ReadWriteOnce 卷，挂载到 `/app/data` 与 `/app/backups` |
| KubeBlocks MongoDB `8.0.4` `mongodb` 组件 | 50m | 500m | 51Mi | 512Mi | 通过 `data` 使用 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷 |
| KubeBlocks Redis `7.2.7` `redis` 组件 | 50m | 500m | 51Mi | 512Mi | 通过 `data` 使用 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷 |
| KubeBlocks Redis `7.2.7` `redis-sentinel` 组件 | 50m | 500m | 51Mi | 512Mi | 通过 `data` 使用 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷 |

资源调优阶段排除了应用容器的 `500m` CPU 上限，因为冷启动峰值达到 `0.4628` 核，未能保留 70% 余量；也排除了 `1` CPU / `256Mi`，因为峰值达到 `0.9674` 核。最终 `2` CPU / `128Mi` 应用配置记录到 `1.1285` 核冷启动峰值、`69.89Mi` 内存峰值、`0/455` 个 CFS 限流周期、零 OOM、零重启与零就绪抖动；覆盖冷启动、登录、CRUD/API/MCP 活动、Pod 替换与最后 60 秒稳定窗口，该窗口 CPU 峰值为 `0.0803` 核。

## 为什么在 Sealos 上部署 C³ CELERITY？

Sealos 将 Kubernetes 工作负载、KubeBlocks 数据库、持久化存储、公网 HTTPS 与可视化运维工作区整合在一条部署流程中，便于运行 CELERITY：

- **一键部署**：通过一个 Sealos 模板同时创建控制面板、MongoDB、Redis、Sentinel、持久化卷、Service、Ingress 与 App 入口。
- **自托管持久化**：将 MongoDB 控制面板记录与应用数据保存在自有命名空间的 `openebs-backup` 持久化卷中，并直接管理备份。
- **托管 Kubernetes 运维**：在 Canvas 中使用 Kubernetes 原生能力查看 StatefulSet、KubeBlocks Cluster、Pod、Service、Ingress、Secret 与 PVC。
- **公网 HTTPS 与 WebSocket 路由**：获得自动生成的 HTTPS 域名，分别提供 `/` 与 `/ws` 路由、TLS 终止、请求体限制与长连接 WebSocket 超时。
- **按量付费资源**：从实测的 CPU 与内存请求起步，在 Canvas 中观察实际使用量，并随节点数量或管理流量增长调整资源卡片。
- **Canvas、AI 对话框与资源卡片**：在同一个工作区中操作、观察与调优部署，同时查看日志、拓扑与资源健康状况。
- **开源控制权**：在自有基础设施上运行采用 MIT 许可证的面板，并连接自选的代理节点以及 API/MCP 客户端。

## 部署指南

1. 打开 [C³ CELERITY 模板](https://sealos.io/products/app-store/celerity-panel) 并点击 **Deploy Now**。
2. 保留自动生成的 `app_name` 与 `app_host`（也可自定义），然后提交部署。拉取固定镜像、形成 MongoDB 与 Redis/Sentinel Cluster、绑定五个持久化卷并使面板 Ready 通常在 2-3 分钟内完成。
3. 打开 Canvas，确认应用 StatefulSet 为 `1/1 Running` 且零重启、MongoDB 与 Redis KubeBlocks Cluster 正在运行、五个 PVC 均为 `Bound`、两个 Ingress 存在且 App 入口已创建。
4. 在打开面板前验证 Service、健康端点与生成的数据库连接：

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc,cluster | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> --tail=160
curl -fsS https://<app-host>.<Sealos 域名>/health
```

健康响应报告 `status: ok`，并显示 Redis 缓存已连接。应用日志在 Redis 就绪后会从初始缓存连接重试转为 `[Redis] Connected`。

5. 打开 `https://<app-host>.<Sealos 域名>/panel`。首次访问会重定向到 `/panel/login` 并显示首个管理员初始化表单。
6. 使用至少 3 个字符的用户名与至少 6 个字符的密码创建首个管理员，可选启用 TOTP，然后提交表单。
7. 完成或跳过 `/panel/wizard`，确认 Dashboard 打开并显示实时统计。在 Nodes 中添加节点、在 Groups 中组织节点、创建用户，并在需要自动化时从 Settings 签发 API 与 MCP Key。
8. 在分享控制面板之前，将管理员凭据保存在密码管理器中，并为五个持久化卷配置备份。CELERITY 不提供自动密码恢复，请妥善保留凭据与数据库备份。

## 登录与首次启动

CELERITY 在首次初始化请求时创建首个管理员。模板不包含默认用户名、默认密码或预置账号。

1. 打开 `https://<app-host>.<Sealos 域名>/panel`。`/` 显示伪装 Nginx 页面；`/panel` 是真正的控制面板，会将匿名访问者重定向到 `/panel/login`。
2. 在空数据库上使用首个管理员表单设置至少 3 个字符的用户名和至少 6 个字符的密码。初始化时可启用 TOTP。
3. 提交表单创建管理员。CELERITY 随后进入 `/panel/wizard`；可以配置初始节点或跳过向导。
4. 使用管理员凭据在 `/panel/login` 登录。面板支持退出与重新登录，线上验证确认了这两种流程。
5. 安全保存管理员密码。初始化页面明确提示 CELERITY 不提供自动恢复。若管理员凭据丢失，请恢复 MongoDB 备份，或部署使用全新数据库的实例并重新创建管理员后再继续运维。
6. 在 **Settings -> Security** 中签发自动化凭据：为 Bearer 认证的 REST 调用创建 API Key，为发往 `/api/mcp` 的 JSON-RPC 请求创建 MCP Key。

## 使用 C³ CELERITY

### Dashboard、节点、分组与用户

线上验证在创建管理员后打开了 Dashboard、Nodes、Groups、Users 与 Settings，创建了测试节点、测试分组与测试用户，随后替换应用 Pod，并确认节点、分组、用户与已签发的 API Key 在 MongoDB 中保持可用。

- **Nodes**：跟踪 Hysteria 2 与 Xray VLESS 节点及其连接和统计状态。向导与 Nodes 页面支持添加初始节点；面板按配置的同步间隔持续采集节点统计。
- **Groups**：将节点与用户组织为可复用分组，用于订阅与访问策略。
- **Users**：创建独立用户记录，用于订阅与流量管理工作流。
- **Settings**：查看面板配置，并在 **Settings -> Security** 中生成或管理 API 与 MCP Key。

### REST API

在已登录面板中创建 API Key，然后将其作为 Bearer Token 发送：

```bash
curl -fsS -H 'Authorization: Bearer <api-key>' \
  https://<app-host>.<Sealos 域名>/api/users
```

线上验证确认，使用生成的 API Key 访问 `GET /api/users`、`GET /api/nodes` 与 `GET /api/stats` 均返回 HTTP `200`。未认证访问 `/api/users` 返回 HTTP `401`。面板还提供 `POST /api/auth`：有效用户凭据返回 `{"ok":true}`，错误密码返回 `{"ok":false}`。

### MCP 端点

在 **Settings -> Security** 中生成 MCP Key，并向 `POST /api/mcp` 发送 JSON-RPC 请求：

```bash
curl -fsS -X POST https://<app-host>.<Sealos 域名>/api/mcp \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <mcp-key>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

线上验证确认 `tools/list` 返回 10 个工具，其中包括 `health_check`。请将 API Key 与 MCP Key 分别用于对应端点，并避免出现在公开 URL 与日志中。

### 健康端点、路由与预期伪装页

- `/health` 返回 HTTP `200`、`status: ok`，并报告 Redis 缓存已连接。
- `/` 返回面板设计的伪装 Nginx 欢迎页。实际应用入口为 `/panel` 与 `/panel/login`。
- `/api/*` 与 `/api/mcp` 强制认证；匿名 API 访问返回 HTTP `401`。
- 不存在的静态资源返回 HTTP `404`。
- `/ws` 通过专用 WebSocket Ingress 路由，并配置 3600 秒代理超时。

## 存储与持久化

部署在 `openebs-backup` 上使用五个 `1Gi` ReadWriteOnce 卷，总计 `5Gi`：

- **应用数据（`vn-appvn-data-<app-name>-0`）**：挂载到 `/app/data`，保存应用运行时数据。
- **应用备份（`vn-appvn-backups-<app-name>-0`）**：挂载到 `/app/backups`，保存面板管理的备份文件。
- **MongoDB（`data-<app-name>-mongo-mongodb-0`）**：在 `hysteria` 数据库中保存用户、节点、分组、设置、API Key、MCP Key 与其他控制面板记录。
- **Redis（`data-<app-name>-redis-redis-0`）**：单副本 Redis 的持久化数据卷。
- **Redis Sentinel（`data-<app-name>-redis-sentinel-0`）**：单副本 Sentinel 的持久化数据卷。

线上验证替换了应用 Pod，并确认测试节点、分组、用户与 API Key 保持持久化。删除 Instance 会移除 StatefulSet 与 KubeBlocks Cluster，并一并删除派生 PVC。请保留五个持久化卷以构成一致恢复集，并在恢复后同时检查 MongoDB 记录与 `/app/data`、`/app/backups` 内容。

## 扩缩容

此模板将所有工作负载固定为一个副本：应用 StatefulSet 使用 `replicas: 1`，`minReplicas` 与 `maxReplicas` 也均为 `1`；MongoDB 运行一个 `mongodb` 副本；Redis 复制 Cluster 运行一个 `redis` 副本与一个 `redis-sentinel` 副本。模板不包含 HorizontalPodAutoscaler。只有在验证共享存储协调、会话行为与单例主节点假设后，才应增加应用 StatefulSet 副本；需要隔离的代理控制面板时，请部署另一个模板实例。

可以通过 Canvas 资源卡片，或更新 StatefulSet、KubeBlocks Cluster 资源并滚动受影响 Pod 来纵向扩容。已验证的起始配置为：应用请求 `200m` CPU / `12Mi` 内存、上限 `2` CPU / `128Mi` 内存；MongoDB、Redis 与 Sentinel 请求 `50m` CPU / `51Mi` 内存、上限 `500m` CPU / `512Mi` 内存。每次只调整一个维度，并重复冷启动、登录、CRUD、API/MCP、Pod 替换与 60 秒稳定性采样，同时观察 OOM 事件、重启、就绪抖动与 CFS 限流。

每个持久化卷均从 `1Gi` 起步。当节点历史、用户数量、备份或缓存数据增长时，只有在 `openebs-backup` 支持卷扩展的情况下才直接扩展对应卷；否则请执行一致性备份，通过新的模板版本或实例创建更大持久化卷并恢复数据。请为 MongoDB 与 `/app/backups` 卷保留足够空间，以容纳数据库增长与定时备份。

## 故障排查

### `/` 显示普通 Nginx 欢迎页

根页面是 CELERITY 设计的伪装响应。请打开 `/panel` 或 `/panel/login` 进入实际控制面板。

```bash
curl -fsS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/health
curl -fsS -I https://<app-host>.<Sealos 域名>/panel
kubectl -n <namespace> get statefulset,svc,ingress | grep <app-name>
```

`/health` 应返回 `200`，StatefulSet 应为 Ready，两个 Ingress 均应解析到应用 Service。若面板仍无法加载，请检查 StatefulSet 日志，并确认生成域名与 `PANEL_DOMAIN` 一致。

### 首个管理员初始化或面板登录失败

确认用户名至少包含 3 个字符，密码至少包含 6 个字符。在全新数据库上，`/panel` 应显示初始化表单；管理员存在后，`/panel` 会重定向到 `/panel/login`，初始化表单不再可用。

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=240 | grep -i -E 'auth|login|mongo|session|error'
kubectl -n <namespace> get secret <app-name>-mongo-mongodb-account-root <app-name>-redis-redis-account-default
kubectl -n <namespace> get cluster,pod,pvc | grep <app-name>
```

CELERITY 不提供自动密码恢复。请妥善保留原始管理员凭据与 MongoDB 备份。若密码丢失，请将 MongoDB 恢复至已知良好状态，或部署使用全新存储的干净实例并重新创建管理员。

### 启动日志出现短暂的 Redis 连接错误

冷启动期间，面板可能在 Redis 与 Sentinel 完成预热前暂时记录 `connect EPERM` 或 `Connection closed`。Redis Ready 后，日志应显示 `[Redis] Connected`，`/health` 也应报告缓存已连接。

```bash
kubectl -n <namespace> get cluster,pod,pvc | grep <app-name>-redis
kubectl -n <namespace> logs statefulset/<app-name> --tail=240 | grep -i redis
kubectl -n <namespace> describe pod -l app=<app-name> | grep -A8 -E 'Events|Conditions'
```

若 Redis 错误持续存在，请检查 Cluster、Service、Secret 或持久化卷。确认 Redis 与 Sentinel 卷均为 `Bound`、KubeBlocks Cluster 正在运行且 `redis` 与 `redis-sentinel` Pod 为 Ready 后，再重启应用 Pod。

### 新添加的节点显示统计不可用

面板会轮询每个节点以采集统计。地址不可达或管理端口被阻止会生成 `Stats unavailable - timeout` 等日志警告；`203.0.113.10` 这类仅用于文档示例的地址会始终超时。

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=300 | grep -i -E 'stats|timeout|node'
kubectl -n <namespace> get svc,pod | grep <app-name>
```

验证节点地址、防火墙规则、所需 SSH 初始化访问权限以及 Hysteria 2 或 Xray 服务状态，然后等待一个 `SYNC_INTERVAL` 周期或在面板中刷新节点状态。

### 应用 Pod 出现 OOM、限流或无法进入 Ready

已验证的 `2` CPU / `128Mi` 上限能够处理初始化、登录、CRUD、API/MCP 调用与 Pod 替换，记录了 `0/455` 个 CFS 限流周期与零 OOM 事件。更多节点、频繁统计同步或大量 API/MCP 客户端会提高 CPU 与内存使用。

```bash
kubectl -n <namespace> top pod -l app=<app-name> --containers
kubectl -n <namespace> describe statefulset <app-name>
kubectl -n <namespace> logs statefulset/<app-name> --previous --tail=240
```

将应用上限提升到下一档 CPU 或内存，然后重复冷启动、登录、API/MCP、Pod 替换与 60 秒采样窗口。若 MongoDB 或 Redis/Sentinel 触及上限，请提升其资源档位，并保持各数据库组件配置对齐。

### 获取帮助

- [C³ CELERITY GitHub Issues](https://github.com/ClickDevTech/CELERITY-panel/issues)
- [C³ CELERITY 仓库](https://github.com/ClickDevTech/CELERITY-panel)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

C³ CELERITY 采用 [MIT 许可证](https://github.com/ClickDevTech/CELERITY-panel/blob/v1.6.33/LICENSE)。此 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
