# 在 Sealos 上部署和托管 Rootprint

Rootprint 是一个基于 Quickwit 的开源自托管日志与链路追踪搜索平台，使用 PostgreSQL 保存账户、支持全文搜索、OTLP 与 NDJSON 摄取、保存视图、服务健康分析，并提供可选的 S3 兼容对象存储。

![Rootprint 官网概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/rootprint/website-screenshot.webp)

## 关于 Rootprint 托管

此 Sealos 模板将固定版本的 `ghcr.io/rootprint/rootprint:0.4.7@sha256:ca334230158a8017723a80fd4f893fa5866603a0cc74ce2086b25168a00ae4b1` 镜像部署为一个加固的单副本 Deployment，将固定版本的 `quickwit/quickwit:v0.9.1@sha256:3e0f079eb57dd5563f36a457e9a7a2963ff882316d6c77e3180ac3c59767a68f` 镜像部署为一个加固的 StatefulSet，并创建一个 KubeBlocks PostgreSQL `16.4.0` Cluster 保存账户、会话、API Key 元数据、索引设置、保存视图与搜索审计数据。PostgreSQL 使用 `1Gi` 持久化卷，Quickwit 始终挂载一个 `1Gi` 卷用于 WAL、索引任务、缓存与本地索引数据。

布尔输入 `enable_s3_storage` 用于选择 Quickwit 存储后端。使用默认值 `false` 时，Quickwit 将 metastore 与索引保存在 StatefulSet 卷上的 `file:///quickwit/qwdata/indexes`，模板还会创建一个 `storage-mode=local` 标记 ConfigMap。设置为 `true` 时，模板创建以 `app_name` 命名的私有 `ObjectStorageBucket`，Quickwit 使用 `s3://<bucket>/metastore` 与 `s3://<bucket>/indexes`，本地卷继续挂载用于 WAL、索引临时空间与缓存。

全新部署不会预置账户。首次访问 `/` 会跳转到 `/auth/setup-admin`，部署者在此创建首个管理员，再到 `/auth/sign-in` 登录。Rootprint 将新账户与会话保存到 PostgreSQL，在启动时自动执行数据库迁移，并在数据库与 Quickwit 均可连接后报告健康状态。

2026-12-21 的线上验证覆盖两种存储模式。本地模式完成了首个管理员创建、登录、创建摄取 Key、接收两条 NDJSON 文档、Logs 全文搜索、`severity_text:ERROR` 过滤，以及 Traces、Services、Indexes、API keys 与 Send data 页面加载。S3 模式创建了私有桶 `rootprint-zzyktclp`，确认 Quickwit 使用 `s3://<bucket>/metastore` 与 `s3://<bucket>/indexes`，摄取三条 NDJSON 文档并在搜索中全部返回。签名 S3 列表与读取操作均返回 HTTP `200`，其中四个对象共 30,430 字节；匿名访问桶根、桶列表与对象均返回 HTTP `403`。Pod 日志无持续错误，已验证流程均为零重启。

## 常见使用场景

- **自托管日志搜索**：索引应用、容器与基础设施日志，并对每个词进行搜索，无需将数据交给托管 SaaS。
- **OpenTelemetry 日志与链路追踪采集**：通过 OTLP/HTTP 接收日志与 Span，并在同一界面关联排查。
- **服务健康与延迟分析**：按服务与时间范围查看请求量、错误率、p95 延迟、操作、依赖关系与慢 Span。
- **面向长保留周期的私有可观测性**：将账户保存在 PostgreSQL，将需要长期保留的 Quickwit 索引放入私有 Sealos 对象存储桶。
- **团队协作排查**：创建管理员、成员、服务账户、细粒度 API Key、保存视图与只读 MCP Token，支撑共享排障流程。
- **低占用实验或边缘可观测性**：从实测的 `50m / 12Mi` 请求档位起步，并随摄取量与查询并发增长扩展资源。

## Rootprint 托管依赖

- 一个 Sealos 命名空间，能够容纳一个 Rootprint Deployment、一个 Rootprint 初始化容器、一个 Quickwit StatefulSet、一个 KubeBlocks PostgreSQL `16.4.0` 副本，以及一个短生命周期的 `pg-init` Job。
- `openebs-backup` 上的两个 `1Gi` ReadWriteOnce 卷：PostgreSQL 数据卷与 Quickwit `qwdata` 卷。Quickwit 卷在两种存储模式下都会保留。
- 一个自动生成的公网 HTTPS 主机名与 TLS 终止。模板通过单个根路径 Ingress 暴露浏览器与 API，支持 `32m` 请求体与 300 秒代理超时。
- 当 `enable_s3_storage=true` 时，使用模板创建的私有 S3 兼容 `ObjectStorageBucket`。
- 在 Settings -> API keys 中创建摄取 Key 的日志与链路追踪生产者。Rootprint 通过 `/api/ingest/ndjson` 接收 NDJSON，通过 `/v1/logs` 与 `/v1/traces` 接收 OTLP/HTTP protobuf。
- 由运维方管理 PostgreSQL 卷以及 Quickwit 卷或 S3 桶的备份。KubeBlocks PostgreSQL 使用 `terminationPolicy: Delete`，删除 Cluster 时会一并移除数据库派生资源与卷。
- 如需启用 Google、GitHub 或 OpenID Connect 登录，在 Settings -> Authentication 中配置身份提供商凭据。核心管理与密码登录通过内置 PostgreSQL 账户库即可工作。

### 部署依赖

- [Rootprint 官方网站](https://rootprint.io/) — 产品概览与托管入口。
- [Rootprint 官方文档](https://docs.rootprint.io/) — 安装、摄取、搜索、链路追踪、MCP 与配置指南。
- [官方 Docker Compose 安装指南](https://docs.rootprint.io/install/docker-compose) — 上游支持的 Quick Start 与自托管部署流程。
- [官方完整 Docker Compose 文件](https://docs.rootprint.io/files/docker-compose.full.yaml) — 上游 Rootprint、Quickwit、PostgreSQL 与演示身份服务定义。
- [Rootprint 环境变量参考](https://docs.rootprint.io/configuration/environment-variables) — 数据库、Quickwit、Origin、代理、认证限流与摄取超时配置。
- [Rootprint GitHub 仓库](https://github.com/rootprint/rootprint) — 源码、版本、Issue 与变更记录。
- [Rootprint v0.4.7 发布树](https://github.com/rootprint/rootprint/tree/v0.4.7) — 已验证应用镜像对应的固定上游源码。
- [Rootprint 搜索查询语言](https://docs.rootprint.io/search/query-language) — Logs 中使用的字段过滤、短语、范围与全文搜索语法。
- [Quickwit GitHub 仓库](https://github.com/quickwit-oss/quickwit) — 上游索引与搜索引擎。
- [Quickwit v0.9.1 版本](https://github.com/quickwit-oss/quickwit/releases/tag/v0.9.1) — 对应的固定 Quickwit 版本。
- [Rootprint Apache-2.0 许可证](https://github.com/rootprint/rootprint/blob/v0.4.7/LICENSE) — 许可证文本。

## 实现细节

**架构组件：**

- **Template CR（`Template/rootprint`）**：声明标题 `Rootprint`、官方网站 `https://rootprint.io`、GitHub 仓库、作者 `rootprint`、中英文描述、Logo、截图、双语 README 链接、`monitor` 与 `tool` 分类，以及生成的 `app_name`、`app_host` 与 64 位 `auth_secret` 默认值。模板暴露默认值为 `'false'` 的布尔输入 `enable_s3_storage`。
- **条件化对象存储（`ObjectStorageBucket/${{ defaults.app_name }}`）**：仅在 `enable_s3_storage=true` 时创建，设置 `spec.policy: private`，并带有 `cloud.sealos.io/app-deploy-manager` 标签。
- **条件化本地存储标记（`ConfigMap/${{ defaults.app_name }}-storage-mode`）**：仅在 `enable_s3_storage=false` 时创建，保存 `storageMode: local`，使默认存储分支在部署拓扑中清晰可见。
- **PostgreSQL RBAC（`${{ defaults.app_name }}-pg`）**：创建一个命名空间级 ServiceAccount、Role 与 RoleBinding，并带有 KubeBlocks 调谐 PostgreSQL Cluster 所需的标签。
- **KubeBlocks PostgreSQL Cluster（`${{ defaults.app_name }}-pg`）**：使用 `postgresql-16.4.0`、一个 `postgresql` 组件副本、基于主机名的首选 Pod 反亲和、`SharedNode` 租户策略、`terminationPolicy: Delete`，以及 `openebs-backup` 上的一个 `1Gi` ReadWriteOnce `data` 卷。PostgreSQL 保存 Rootprint 账户、会话、Key、索引设置、视图、分享与审计记录。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：以 UID/GID `70:70` 运行 `public.ecr.aws/docker/library/postgres:16.4-alpine`，最多等待 PostgreSQL 480 秒进入就绪状态，并在缺失时创建 `rootprint` 数据库。该 Job 设置 `activeDeadlineSeconds: 900`、`backoffLimit: 8` 与 `ttlSecondsAfterFinished: 300`。
- **Quickwit StatefulSet（`${{ defaults.app_name }}-quickwit`）**：以 UID/GID `1000:1000`、`fsGroup: 1000`、`RuntimeDefault` seccomp 与全部能力丢弃运行一个 `quickwit/quickwit:v0.9.1@sha256:3e0f079eb57dd5563f36a457e9a7a2963ff882316d6c77e3180ac3c59767a68f` 副本。它将 `1Gi` `vn-quickwitvn-qwdata` 卷挂载到 `/quickwit/qwdata`，并在首次启动时创建内置的 `otel-logs-v0_9` 与 `otel-traces-v0_9` 索引。
- **Quickwit Service（`${{ defaults.app_name }}-quickwit`）**：ClusterIP Service 在命名空间内暴露 `7280` 端口，供 Rootprint 调用。Quickwit 在 `7280` 提供 REST，在 `7281` 提供 gRPC；Rootprint 仅引用 REST 端点。
- **Rootprint 依赖初始化容器（`wait-for-dependencies`）**：运行 `public.ecr.aws/docker/library/postgres:16.4-alpine`，最多等待 360 秒，直到 `rootprint` 数据库可执行 `SELECT 1` 且 Quickwit 的 `GET /api/v1/version` 成功，再启动应用。
- **Rootprint Deployment（`${{ defaults.app_name }}`）**：以 UID/GID `1000:1000`、非 root 安全配置与端口 `8282` 运行一个 `ghcr.io/rootprint/rootprint:0.4.7@sha256:ca334230158a8017723a80fd4f893fa5866603a0cc74ce2086b25168a00ae4b1` 副本。启动时执行数据库迁移、初始化 Better Auth，并在探测 Quickwit 成功后开始监听。
- **Rootprint Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露端口 `80`，转发到 Deployment 的命名 `http` 端口（`8282`），供 Ingress 使用。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：将 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 的 `/` 前缀路由到 Rootprint Service，强制 HTTP 跳转 HTTPS，使用 `${{ SEALOS_CERT_SECRET_NAME }}`，允许 `32m` 请求体，设置 64k 缓冲、300 秒代理读写超时，并将静态资源缓存 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建一个名为 `Rootprint` 的 `link` App，使用 `displayType: normal`、生成的 HTTPS URL 与模板 Logo，供 Launchpad、Desktop 与 Canvas 使用。
- **运行时清单**：一个 Template、一个包含一个初始化容器与一个应用容器的 Deployment、一个 StatefulSet、一个 KubeBlocks PostgreSQL Cluster、一个 `pg-init` Job、PostgreSQL RBAC、三个 Service、一个 Ingress、一个 App、两个 `1Gi` 卷，以及一个私有 `ObjectStorageBucket` 或一个本地存储标记 ConfigMap。

**配置：**

- **固定镜像**：Rootprint `0.4.7` 使用 `ghcr.io/rootprint/rootprint:0.4.7@sha256:ca334230158a8017723a80fd4f893fa5866603a0cc74ce2086b25168a00ae4b1`；Quickwit 使用 `quickwit/quickwit:v0.9.1@sha256:3e0f079eb57dd5563f36a457e9a7a2963ff882316d6c77e3180ac3c59767a68f`；`pg-init` 与 `wait-for-dependencies` 辅助容器使用 `public.ecr.aws/docker/library/postgres:16.4-alpine`。
- **生成名称与公网 Origin**：`app_name` 与 `app_host` 默认值为 `rootprint-${{ random(8) }}`。`ORIGIN`、Ingress 主机、TLS 主机与 App URL 均使用 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，Better Auth 使用该地址处理回调、邀请链接、CORS 与 Cookie。
- **认证密钥**：`auth_secret` 默认使用 `${{ random(64) }}` 并传入 `BETTER_AUTH_SECRET`，长度必须不少于 32 个字符。它用于签名会话并加密存储的 OAuth Token；在 Pod 替换期间保持稳定，使已加密记录继续可读。
- **存储模式输入**：`enable_s3_storage` 是可选布尔输入，默认值为 `'false'`。本地模式设置 `QW_METASTORE_URI=file:///quickwit/qwdata/indexes` 与 `QW_DEFAULT_INDEX_ROOT_URI=file:///quickwit/qwdata/indexes`。S3 模式创建私有桶，并设置 `QW_METASTORE_URI=s3://$(S3_BUCKET)/metastore`、`QW_DEFAULT_INDEX_ROOT_URI=s3://$(S3_BUCKET)/indexes`、`QW_S3_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`、路径风格访问与区域 `us-east-1`。
- **S3 凭据**：S3 模式从 `object-storage-key` 读取 `accessKey` 与 `secretKey`，从生成的 `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}` 读取桶名，并通过 `S3_*` 与 `AWS_*` 变量提供给 Quickwit 对象存储客户端。
- **PostgreSQL 连接**：Rootprint 与两个辅助容器从 `${{ defaults.app_name }}-pg-conn-credential` 读取主机、端口、用户名（`postgres`）与密码。Rootprint 组装 `DATABASE_URL=postgres://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/rootprint?sslmode=disable`；`pg-init` 在缺失时创建 `rootprint` 数据库。
- **Quickwit 端点与数据目录**：Rootprint 设置 `QUICKWIT_URL=http://${{ defaults.app_name }}-quickwit.${{ SEALOS_NAMESPACE }}.svc.cluster.local:7280`。Quickwit 设置 `QW_DATA_DIR=/quickwit/qwdata`、`QW_LISTEN_ADDRESS=0.0.0.0`，并始终将 `1Gi` 卷挂载到 `/quickwit/qwdata`，用于 WAL、索引管线、Split 缓存与本地索引。
- **应用运行时配置**：Rootprint 设置 `PORT=8282`、`LOG_LEVEL=info` 与 `TRUST_PROXY_HOPS=1`。单个可信代理跳数与 Service 前方的单个 Ingress 一致，使客户端 IP 限流安全使用转发地址。
- **健康探针**：Rootprint 的启动、就绪与存活探针分别在 5、10、30 秒周期调用命名端口 `http` 上的 `GET /api/health`，失败阈值为 60、6、3。Quickwit 探针以相同节奏调用 `GET /api/v1/version`。启动探针最多允许 300 秒用于冷启动数据库迁移与依赖初始化。
- **内置索引**：Quickwit 在首次启动时创建用于日志的 `otel-logs-v0_9` 与用于 Span 的 `otel-traces-v0_9`。`otel-logs-v0_9` 使用严格文档映射，以 `timestamp_nanos` 为时间戳字段、`severity_text` 为默认级别字段、`body.message` 为默认搜索字段，并映射 `service_name`、`severity_number`、`trace_id`、`span_id`、`attributes` 与 `resource_attributes`。
- **公网与 API 路由**：`/` 与 `/logs` 提供日志搜索，`/traces` 提供链路追踪浏览，`/services` 提供服务健康，`/send-data` 提供摄取指南，`/profile` 管理当前账户，`/settings/*` 提供管理页面。`/api/health` 为公开接口；`/api/auth/*` 处理设置、登录、会话与邀请；`/api/indexes/*`、`/api/traces/*`、`/api/services/*`、`/api/users` 与 `/api/admin/*` 提供需认证的应用 API；`/api/ingest/ndjson`、`/v1/logs` 与 `/v1/traces` 接收摄取 Bearer Key。
- **持久化**：PostgreSQL 与 Quickwit 各自以 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷起步。S3 分支为 Quickwit metastore 与索引 Split 增加对象存储；PostgreSQL 数据与 Quickwit WAL/缓存卷仍保留在命名空间内。
- **运行时安全**：Rootprint、Quickwit、`pg-init` 与 `wait-for-dependencies` 均以非 root 运行；不需要 ServiceAccount Token 的应用容器禁用自动挂载，阻止权限提升，丢弃全部 Linux Capability，并使用 `RuntimeDefault` seccomp。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rootprint 容器（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | 无；使用 PostgreSQL 与 Quickwit |
| `wait-for-dependencies` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| Quickwit 容器（`${{ defaults.app_name }}-quickwit`） | 50m | 500m | 12Mi | 128Mi | `openebs-backup` 上的一个 `1Gi` ReadWriteOnce 卷；可选私有 S3 桶 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL `16.4.0` `postgresql` 组件 | 50m | 500m | 51Mi | 512Mi | `openebs-backup` 上的一个 `1Gi` ReadWriteOnce 卷 |

最终 `500m / 128Mi` 档位的线上调优为 Rootprint 记录 78.78 秒内 48 个样本，为 Quickwit 记录 78 秒内 47 个样本。Rootprint 峰值为 `0.1769` 核、`56.61Mi` 内存与 `3/183` 个 CFS 限流周期（`1.64%`）；Quickwit 峰值为 `0.0366` 核、`23.23Mi` 内存与 `1/225` 个 CFS 限流周期（`0.44%`）。两个工作负载均为零 OOM、零重启，并在进入 Ready 后保持零就绪抖动；冷启动就绪时间分别为 Rootprint 18.31 秒、Quickwit 24.33 秒。另一段 61 秒 S3 模式采样共 37 个区间，Rootprint 峰值为 `0.0235` 核与 `57.43Mi`，Quickwit 峰值为 `0.0294` 核与 `24.7Mi`，均为零 CFS 限流、零 OOM、零重启与零就绪抖动。

## 为什么在 Sealos 上部署 Rootprint？

- **一键部署可观测性技术栈**：通过一个模板创建 Rootprint、Quickwit、KubeBlocks PostgreSQL、持久化存储、Service、HTTPS Ingress 与 App 入口。
- **本地与对象存储可选**：使用持久化本地卷可获得紧凑部署，启用私有 `ObjectStorageBucket` 可获得 S3 风格的长保留与存储分离。
- **托管 Kubernetes 运维**：在 Canvas 中使用原生 Kubernetes 视图查看 Deployment、初始化容器、Quickwit StatefulSet、KubeBlocks Cluster、Job、卷、Service 与 Ingress。
- **公网 HTTPS 访问**：获得自动生成的 TLS 主机名、自动 HTTP 跳转 HTTPS、支持日志批量的 32MiB 请求体与 300 秒代理超时。
- **持久化身份与配置**：将账户、会话、API Key、保存视图、审计记录与索引设置保存到 PostgreSQL，Pod 替换后仍可保留。
- **实测资源基线**：从经过验证的请求与上限起步；`128Mi` 内存与 `500m` CPU 在低负载验证中实现了零 OOM 与零重启。
- **Canvas、AI 对话框与资源卡片**：在同一工作区中操作、观察与调优，查看拓扑、日志与资源健康。
- **按量付费扩展**：随摄取量、查询并发或保留周期增长，独立扩展 CPU、内存与持久化存储。
- **开源控制权**：在自有基础设施上运行 Apache-2.0 可观测性栈，并连接自行选择的生产者、身份提供商与存储后端。

## 部署指南

1. 打开 [Rootprint 模板](https://sealos.io/products/app-store/rootprint) 并点击 **Deploy Now**。
2. 保留自动生成的 `app_name` 与 `app_host`（也可自定义）。如需 Quickwit 本地存储，保持 `enable_s3_storage` 关闭；如需创建私有 Sealos 对象存储桶，将其开启。拉取固定镜像、启动 PostgreSQL 与 Quickwit、绑定两个 `1Gi` 卷并通过全部探针通常在 2-3 分钟内完成。
3. 打开 Canvas，确认 Rootprint Deployment 为 `1/1 Running`、Quickwit StatefulSet 为 `1/1 Running`、PostgreSQL Cluster 为 `Running`、两个 PVC 为 `Bound`、`pg-init` 成功完成，并且 Service、Ingress 与 App 入口均已创建。
4. 检查工作负载与公网健康端点：

```bash
kubectl -n <namespace> get deployment,statefulset,pod,svc,ingress,pvc,job,cluster | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=160
kubectl -n <namespace> logs statefulset/<app-name>-quickwit --tail=160
curl -fsS https://<app-host>.<Sealos 域名>/api/health
```

健康端点返回 `{"status":"ok"}`。Rootprint 启动日志会报告 `api listening`、Quickwit 版本与 `rootprint.trace_index.id=otel-traces-v0_9`。Quickwit 在首次启动时创建 `otel-logs-v0_9` 与 `otel-traces-v0_9`。

5. 使用 S3 分支时，确认私有桶与 Quickwit 路径：

```bash
kubectl -n <namespace> get objectstoragebucket <app-name> -o yaml
kubectl -n <namespace> get secret object-storage-key
kubectl -n <namespace> logs statefulset/<app-name>-quickwit --tail=120 | grep -E 'metastore_uri|default_index_root_uri'
```

交付清单使用 `policy: private`，并将 Quickwit 放置在 `s3://<bucket>/metastore` 与 `s3://<bucket>/indexes`。

6. 打开 `https://<app-host>.<Sealos 域名>/`。首次访问会跳转到 `/auth/setup-admin`；填写名称、邮箱与至少 8 个字符的密码创建管理员，然后在 `/auth/sign-in` 登录。
7. 登录后打开 **Settings -> API keys**，点击 **Create ingest key**，选择 `otel-logs-v0_9`，复制一次性显示的 `rp_...` Token。
8. 发送一条小型 NDJSON 批量数据，并确认其出现在 **Logs**：

```bash
export INGEST_KEY='rp_replace_with_generated_key'
curl -fsS -X POST "https://<app-host>.<Sealos 域名>/api/ingest/ndjson" \
  -H "Authorization: Bearer $INGEST_KEY" \
  -H 'Content-Type: application/x-ndjson' \
  --data-binary '{"timestamp_nanos":1797795282,"severity_text":"INFO","severity_number":9,"service_name":"sealos-qa","body":{"message":"Rootprint Sealos QA info event"}}'
```

响应会报告 `num_docs_for_processing`、`num_ingested_docs` 与 `num_rejected_docs`。打开 `/logs?index=otel-logs-v0_9`，搜索 `Rootprint Sealos QA`，并执行 `severity_text:INFO` 过滤。Quickwit 会在数秒内提交摄取批次，请稍候再重新运行搜索。
9. 打开 **Send data** 获取可直接复制的指南，覆盖 OpenTelemetry Collector、Fluent Bit、Vector、Kubernetes、Docker、Nginx、Python、Node.js 与 Go。OTLP/HTTP protobuf 流量发送到 `/v1/logs` 与 `/v1/traces`，并使用相同的 `Authorization: Bearer <ingest-key>` 请求头。
10. 删除 Instance 之前，请备份 PostgreSQL 卷以及 Quickwit 卷或 S3 桶。删除 Instance 会移除应用、KubeBlocks Cluster 与派生持久化资源。

## 登录与首次启动

Rootprint 使用首个用户成为管理员的流程，模板不会预置用户名、密码或凭据 Secret。

1. 打开 `https://<app-host>.<Sealos 域名>/`。在全新数据库上，`/` 会跳转到 `/auth/setup-admin`，页面标题为 **Create administrator**。`GET /api/auth/bootstrap` 在设置完成前返回 `needsSetupAdmin: true`。
2. 填写显示名称、有效邮箱与 8 至 128 个字符的密码，然后点击 **Create administrator**。该账户获得 `admin` 角色，并成为初始配置的所有者。
3. Rootprint 跳转到 `/auth/sign-in?created=admin`，并显示 **Administrator created**。使用相同邮箱与密码登录；会话保存到 PostgreSQL，登录后进入 `/logs`。
4. 后续管理员与成员在 **Settings -> Users -> Create user** 中创建。Rootprint 生成 `/auth/setup?token=...` 设置链接，有效期为 48 小时；模板未包含 SMTP 服务，请手动复制并分享链接。受邀用户设置至少 8 个字符的密码，然后在 `/auth/sign-in` 登录。
5. 修改自己的密码时，打开用户菜单进入 **Profile**，点击 **Change password**，输入当前密码与 8 至 128 个字符的新密码并确认。修改后 Rootprint 会撤销其他会话。
6. 管理员可在 **Settings -> Users -> Reset password** 重置其他人类用户。该操作清除现有凭据、撤销该用户的会话，并返回有效期 48 小时的设置链接。
7. 当唯一管理员无法登录时，可在 PostgreSQL 中创建恢复邀请 Token，并通过 `/auth/setup?token=<token>` 完成恢复：

```bash
RECOVERY_TOKEN=$(openssl rand -hex 32)
kubectl -n <namespace> exec -i <postgres-pod> -c postgresql -- \
  psql -U postgres -d rootprint -v ON_ERROR_STOP=1 <<SQL
DELETE FROM invite_token
WHERE user_id = (SELECT id FROM "user" WHERE email = '<admin-email>');
INSERT INTO invite_token (user_id, token, expires_at)
SELECT id, '$RECOVERY_TOKEN', now() + interval '48 hours'
FROM "user" WHERE email = '<admin-email>';
SQL
```

打开 `https://<app-host>.<Sealos 域名>/auth/setup?token=$RECOVERY_TOKEN`，设置至少 8 个字符的新密码，然后重新登录。该恢复流程已在线上测试实例中验证。请通过 `kubectl -n <namespace> get pod -l app.kubernetes.io/instance=<app-name>-pg` 获取数据库 Pod 名称，并将恢复 Token 视为敏感凭据。
8. 可选的 Google、GitHub 或 OpenID Connect 登录在 **Settings -> Authentication** 中配置。模板不包含外部身份提供商凭据；完成初始设置后即可立即使用密码登录。

## 使用 Rootprint

### 日志、链路追踪、服务与索引

登录后的主侧栏提供 **Logs**、**Traces**、**Services**、**Send data** 与 **Settings**。

- **Logs（`/logs`）**：提供全文搜索、字段过滤、级别分布、直方图、保存视图、自动刷新、分享链接、NDJSON/CSV/文本导出，以及单条日志的 Context 标签页。线上验证搜索 `severity_text:ERROR` 后，错误记录保留并隐藏了 INFO 记录。
- **Traces（`/traces`）**：展示 Span 数量、错误率与延迟图表，支持按服务、操作、耗时、状态、根 Span 与自定义查询过滤，并可打开链路瀑布图。线上验证确认无 Span 时浏览器可正常显示空白提示。
- **Services（`/services`）**：按服务汇总请求量、吞吐、错误率与 p95 延迟，提供操作、依赖与错误标签页。线上验证确认 Services 总览可在发送 Span 前正常加载。
- **Settings -> Overview（`/settings/overview`）**：展示 Quickwit 版本、端点、索引、文档、存储、Split、CPU、内存、WAL 与原始指标。线上验证确认页面连接集群内 Quickwit Service 后显示 `Connected`。
- **Settings -> Indexes（`/settings/indexes`）**：列出 `otel-logs-v0_9` 与 `otel-traces-v0_9`，支持创建索引并管理索引生命周期与字段配置。线上验证确认两个内置索引均可见。
- **Settings -> API keys（`/settings/api-keys`）**：为选定索引创建、显示与删除摄取 Key。线上验证创建了 `otel-logs-v0_9` Key，复制一次性 Token 并用于 NDJSON 摄取。
- **Send data（`/send-data`）**：按 Application code、Collectors and agents 与 Infrastructure 分组提供分步采集指南。

### 摄取日志与链路追踪

为每个生产者或索引创建独立摄取 Key，并将其保存在 Kubernetes Secret 或外部密钥管理器中。Rootprint 仅一次性显示 `rp_...` Token，并在服务端保存记录用于 Bearer 认证。

`otel-logs-v0_9` 使用 Quickwit 严格映射，请发送符合该映射的字段：

```json
{"timestamp_nanos":1797795282,"severity_text":"ERROR","severity_number":17,"service_name":"sealos-qa","body":{"message":"Rootprint Sealos QA error event"},"attributes":{"environment":"dev"},"trace_id":"0123456789abcdef0123456789abcdef"}
```

- **NDJSON**：向 `POST /api/ingest/ndjson` 发送 `Authorization: Bearer <ingest-key>` 与 `Content-Type: application/x-ndjson`，每行一个 JSON 对象。文档进入 Key 选定的索引。线上验证发送两条记录，收到 `{"num_docs_for_processing":2,"num_ingested_docs":2,"num_rejected_docs":0}`，并在搜索中找到两条记录。
- **OTLP/HTTP 日志**：向 `POST /v1/logs` 发送 `Content-Type: application/x-protobuf` 与相同 Bearer Key。Quickwit 将 OTLP 日志记录写入兼容的 `otel-logs-v0_9` 索引。
- **OTLP/HTTP 链路**：向 `POST /v1/traces` 发送 `Content-Type: application/x-protobuf` 与任意有效摄取 Key。Rootprint 将所有链路 Span 写入 `TRACE_INDEX_ID`，默认值为 `otel-traces-v0_9`。
- **严格模式字段**：使用 `timestamp_nanos`、`observed_timestamp_nanos`、`service_name`、`severity_text`、`severity_number`、`body`、`attributes`、`trace_id`、`span_id`、`resource_attributes` 以及其余已映射的 OpenTelemetry 字段。线上验证确认旧式 `ts` 字段会被严格的 `otel-logs-v0_9` 映射拒绝；Quickwit 会在 `num_rejected_docs` 或 `400` 详情中报告被拒记录。
- **展示与关联字段**：`body.message` 是 `otel-logs-v0_9` 的默认搜索字段；`severity_text` 是默认级别字段；当匹配 Span 写入 `otel-traces-v0_9` 时，`trace_id` 可将日志与链路关联。

### S3 对象存储模式

在部署时开启 `enable_s3_storage`，即可使用 Sealos 管理的私有桶。模板设置 `ObjectStorageBucket.spec.policy: private`，通过 Secret 引用向 Quickwit 传递桶名与密钥，并将 Quickwit 的 metastore 与索引根目录切换到 `s3://<bucket>/metastore` 与 `s3://<bucket>/indexes`。

该分支的线上验证部署了 `rootprint-zzyktclp`，确认私有桶名为 `rootprint-zzyktclp`，且 Quickwit 日志记录了两个 S3 URI。三条 NDJSON 记录成功摄取，并在浏览器全文搜索中全部返回。签名列表请求返回 HTTP `200`，包含四个对象共 30,430 字节；签名对象读取返回 HTTP `200` 且字节一致；匿名访问桶根、桶列表与对象 Key 均返回 HTTP `403` 与 `AccessDenied`。

S3 模式下仍会挂载 `1Gi` `qwdata` 卷，因为 Quickwit 使用本地磁盘保存 WAL、索引管线、临时数据、缓存与删除任务状态。即使 metastore 与索引根目录使用 S3，移除该卷也会中断摄取与搜索。

切换 `enable_s3_storage` 会在新部署上改变配置 URI。Rootprint 与 Quickwit 不会自动将现有本地索引迁移到桶中，因此请将 S3 分支部署为单独 Instance 并发送新数据，或在停用本地分支前执行明确的索引迁移。

### 访问控制与 API 行为

- **公开健康检查**：`GET /api/health` 无需会话，返回 HTTP `200` 与 `{"status":"ok"}`。Rootprint 的三个探针均使用该端点。
- **匿名 API 会话**：未携带会话访问 `GET /api/indexes` 返回 HTTP `401` 与错误码 `UNAUTHORIZED`。认证浏览器会话使用保存在 PostgreSQL 中的 Better Auth Cookie。
- **摄取认证**：`POST /api/ingest/ndjson`、`POST /v1/logs` 与 `POST /v1/traces` 要求 Bearer 摄取 Key。缺失 Token 返回 HTTP `401`（NDJSON 为 `INGEST_MISSING_BEARER`，protobuf 返回对应 OTLP 状态）；无效 Token 返回 HTTP `403`（`INGEST_INVALID_TOKEN` 或 protobuf 对应状态）。
- **已知路由检查**：`/api/ingest`（不含 `/ndjson`）返回 JSON HTTP `404` 与 `ROUTE_NOT_FOUND`，未知 `/api/*` 路径返回相同的 JSON `404` 结构。
- **SPA 路由与静态资源**：`/does-not-exist` 等浏览器路由以及不存在的 `/assets/*.js` 路径返回 Svelte SPA HTML 外壳与 HTTP `200`；`/favicon.ico` 等已存在资源返回自身内容类型。排查时可据此区分错误 API 路径与陈旧前端资源引用。
- **基于角色的访问**：管理员在 `/settings/*` 管理用户、服务账户、摄取 Key、索引设置与集群诊断。成员按角色与 Key 规则获得日志和链路读取权限；只读 MCP 与个人 API Key 供 Agent 与自动化访问。

## 存储与持久化

- **PostgreSQL 卷（`data-${{ defaults.app_name }}-pg-postgresql-0`）**：`openebs-backup` 上的 `1Gi` ReadWriteOnce 卷，保存 `rootprint` 数据库，包括 Better Auth 用户、会话、密码哈希、邀请 Token、索引设置、保存视图、摄取 Key 记录、分享链接与搜索活动。
- **Quickwit 卷（`vn-quickwitvn-qwdata-${{ defaults.app_name }}-quickwit-0`）**：`openebs-backup` 上的 `1Gi` ReadWriteOnce 卷，在两种存储模式下都挂载到 `/quickwit/qwdata`。本地模式保存 metastore、索引 Split、WAL 与工作数据；S3 模式保存 WAL、索引任务、缓存与删除任务状态。
- **S3 桶（`${{ defaults.app_name }}`）**：仅在 `enable_s3_storage=true` 时存在。Quickwit 在私有策略下将 metastore 与索引 Split 存入其中，检查与直接下载需要签名凭据。
- **KubeBlocks 生命周期**：PostgreSQL Cluster 使用 `terminationPolicy: Delete`，模板所属 Instance 资源引用 PostgreSQL 卷与 Quickwit 卷。删除 Instance 会移除这些派生资源。
- **备份集合**：本地模式需同时备份 PostgreSQL 卷与 Quickwit 卷；S3 模式需备份 PostgreSQL 卷与私有对象存储桶。恢复时先恢复 PostgreSQL，再启动 Quickwit，使账户、Key 与索引设置在搜索服务启动前就绪。
- **容量增长**：默认卷用于初始设置与低负载验证。随着用户、审计历史与元数据增长扩展 PostgreSQL 卷；随着日志量、链路保留、压缩与 Split 缓存增长扩展 Quickwit 卷或对象桶。

## 扩缩容

此模板通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 将 Rootprint Deployment 与 Quickwit StatefulSet 固定为单副本，并运行一个 KubeBlocks PostgreSQL 副本。Rootprint 的运行时认证重建与进程内限流按单 API 进程设计，Quickwit 使用复制因子为 `1` 的单节点 metastore。模板不包含 HorizontalPodAutoscaler。

可通过 Canvas 资源卡片或直接编辑 Deployment 与 StatefulSet 提高单个容器的上限，然后滚动更新对应 Pod。已验证的低负载基线为：

- Rootprint：请求 `50m` CPU / `12Mi` 内存，上限 `500m` CPU / `128Mi` 内存。
- Quickwit：请求 `50m` CPU / `12Mi` 内存，上限 `500m` CPU / `128Mi` 内存。
- `wait-for-dependencies` 与 `pg-init`：请求 `50m` CPU / `12Mi` 内存，上限 `500m` CPU / `128Mi` 内存。
- PostgreSQL `16.4.0`：请求 `50m` CPU / `51Mi` 内存，上限 `500m` CPU / `512Mi` 内存。

每次只调整一个维度。调整后重新执行冷启动、管理员登录、创建摄取 Key、NDJSON 摄取、搜索过滤、启用时的 S3 读取、Pod 替换与 60 秒 cgroup 采样，并检查 `kubectl top pod`、OOM 事件、重启次数、就绪变化、CFS 限流与 Quickwit 索引延迟。查询并发或保存视图增多时提高 Rootprint 内存；摄取批量、Split 缓存、链路与保留增长时提高 Quickwit 内存；用户、Key、视图或审计窗口增长时提高 PostgreSQL 内存。

两个 `1Gi` 卷与可选 S3 桶构成存储增长路径。当存储类支持在线扩容时扩展卷；否则在维护窗口创建更大的替换卷并迁移数据。高容量索引或需要独立对象保留策略时，可切换到 S3 模式。

## 故障排查

### 首次设置、登录或密码恢复失败

确认部署使用全新的 PostgreSQL 数据库，并且 `/api/auth/bootstrap` 报告 `needsSetupAdmin: true`。Rootprint 的首次管理员创建与邀请设置接受 8 至 128 个字符的密码。管理员创建完成后，`/auth/setup-admin` 会跳转到 `/auth/sign-in`，`POST /api/auth/setup-admin` 返回 HTTP `409` 与 `Admin already exists`。

```bash
kubectl -n <namespace> get pods,svc | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=200 | grep -i -E 'auth|boot|migration|error|warn'
curl -fsS https://<app-host>.<Sealos 域名>/api/auth/bootstrap
kubectl -n <namespace> exec <postgres-pod> -c postgresql -- psql -U postgres -d rootprint -tAc 'SELECT email, role FROM "user" ORDER BY created_at;'
```

唯一管理员忘记密码时，请使用 [登录与首次启动](#登录与首次启动) 中的恢复邀请流程。普通用户无法登录时，管理员可打开 **Settings -> Users -> Reset password** 并分享生成的 48 小时链接。邀请在 48 小时后过期，复制链接时必须保持公网 `ORIGIN` 主机名一致。

### Quickwit 不可达或已摄取日志未出现在搜索中

检查 Quickwit Pod、Service、Rootprint 的 `wait-for-dependencies` 初始化容器与内置索引。Quickwit 不可用时 Rootprint 返回 `503`，UI 可能显示空结果或集群健康告警。

```bash
kubectl -n <namespace> get statefulset,pod,svc,pvc | grep -E '<app-name>|quickwit'
kubectl -n <namespace> logs statefulset/<app-name>-quickwit --tail=200 | grep -i -E 'error|warn|failed|metastore|s3'
kubectl -n <namespace> logs deployment/<app-name> -c wait-for-dependencies --tail=120
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=200 | grep -i -E 'quickwit|ingest|reject|error'
```

确认摄取 Key 属于 `otel-logs-v0_9`，请求使用 `Authorization: Bearer <key>`，并且记录符合严格文档映射。旧式 `ts` 字段会校验失败；请使用 `timestamp_nanos`、`severity_text`、`severity_number`、`service_name` 与 `body.message`。Quickwit 约在 5 秒内提交小批次，请稍候再搜索。OTLP 流量需确认 `/v1/logs` 或 `/v1/traces` 接收 `application/x-protobuf`。

### S3 模式报告桶或凭据错误

检查 `ObjectStorageBucket`、生成的 Secret、Quickwit 存储变量，以及到对象存储端点的网络连通性。

```bash
kubectl -n <namespace> get objectstoragebucket <app-name> -o yaml
kubectl -n <namespace> get secret object-storage-key \
  "object-storage-key-<service-account>-<app-name>" -o name
kubectl -n <namespace> get statefulset <app-name>-quickwit \
  -o jsonpath='{range .spec.template.spec.containers[0].env[*]}{.name}={.valueFrom.secretKeyRef.name}{"\n"}{end}'
kubectl -n <namespace> logs statefulset/<app-name>-quickwit --tail=240 | grep -i -E 's3|metastore|access|denied|credential|endpoint'
```

确认桶设置 `spec.policy: private`，Secret 中存在 `accessKey`、`secretKey`、`external` 与 `bucket`，且 Quickwit 的 `QW_METASTORE_URI` 指向 `s3://<bucket>/metastore`。保留本地 `qwdata` 卷，因为 Quickwit 仍会在其中写入 WAL 与索引状态。私有桶对匿名 HTTP 请求返回 `403` 属于正常行为；凭据助手执行的签名访问应返回 `200`。

### Pod 重启、出现 OOM 或触发 CFS 限流

已验证的低负载配置为 Rootprint 与 Quickwit 使用 `128Mi` 内存，PostgreSQL 使用 `512Mi` 内存。线上调优测得 Rootprint 峰值内存 `56.61Mi`、Quickwit 峰值内存 `23.23Mi`，且零 OOM、零重启。更大的查询、链路瀑布图、批量摄取、压缩任务或高基数字段会进一步提高内存与 CPU 使用。

```bash
kubectl -n <namespace> top pod --containers | grep <app-name>
kubectl -n <namespace> describe pod -l app=<app-name>
kubectl -n <namespace> get pod -l app=<app-name> -o jsonpath='{range .items[*].status.containerStatuses[*]}{.name} restarts={.restartCount} last={.lastState}{"\n"}{end}'
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --previous --tail=200
```

将受影响的工作负载提升到下一个 Sealos 资源档位，并重复摄取、搜索与 60 秒采样窗口。Quickwit 的 `qwdata` 卷出现权限失败时检查 `fsGroup: 1000`；迁移或用户查询失败时检查 PostgreSQL 卷与凭据。在替换 Pod 之间保持 `BETTER_AUTH_SECRET` 稳定，使现有会话与加密 OAuth Token 可继续读取。

### 获取帮助

- [Rootprint GitHub Issues](https://github.com/rootprint/rootprint/issues)
- [Rootprint 官方文档](https://docs.rootprint.io/)
- [Rootprint 安装指南](https://docs.rootprint.io/install/docker-compose)
- [Rootprint API 概览](https://docs.rootprint.io/api/overview)
- [Quickwit 官方文档](https://quickwit.io/docs)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Rootprint 使用 [Apache License 2.0](https://github.com/rootprint/rootprint/blob/v0.4.7/LICENSE) 许可证。Quickwit 遵循其上游许可证。此 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
