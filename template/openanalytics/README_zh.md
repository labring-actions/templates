# 在 Sealos 上部署和托管 Open Analytics

Open Analytics 是一款简洁、注重隐私的开源网站分析平台，基于 ClickHouse、PostgreSQL、Redis、轻量追踪脚本（`oa.js`）与实时 SSE 看板构建。本 Sealos 模板部署摘要固定的 `v0.8.0` 全栈服务，集成 KubeBlocks 托管 PostgreSQL `16.4.0` 与 Redis `7.2.7`、单副本 ClickHouse StatefulSet、幂等 Ed25519 密钥生成、GeoIP 地址库初始化、自动数据库迁移、四域名公网 HTTPS 入口以及可选的 Sealos 对象存储开关。

![Open Analytics 英文官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openanalytics/website-screenshot.webp)

## 关于 Open Analytics 托管

部署会创建一套 KubeBlocks `postgresql-16.4.0` 集群（由 `pg-init` Job 初始化 `openanalytics` 数据库）、一套 KubeBlocks `redis-7.2.7` 复制集群（实测 `maxmemory-policy: noeviction`、`appendonly: yes`，将持久化事件队列放在 DB `/0`，临时实时缓存放在 DB `/1`）、一个 ClickHouse StatefulSet（`ghcr.io/openlabs-so/openanalytics/clickhouse:v0.8.0`），以及一个包含 3 个 initContainer（`keygen`、`geoip`、`migrate`）和 6 个独立业务容器（`web`、`gateway`、`api`、`collector`、`realtime`、`worker`）的主 StatefulSet。6 个业务容器同处一个 Pod 内，消除了 `/oa-keys` 与 `/geoip` 的 `ReadWriteOnce` 多节点挂载冲突，同时通过独立环境变量与 `subPath` 挂载严格遵循上游 `FORBIDDEN_KEYS` 安全边界。

单个 ClusterIP Service（`${{ defaults.app_name }}`）与多域名 HTTPS Ingress 统一暴露 `web`、`-api`、`-c` 和 `-rt` 四个公网源站。`web` 启动时会把镜像内置的 `.invalid` 占位域名重写为当前 Sealos 实际域名（实测重写 84 个文件）；ConfigMap 启动脚本把 KubeBlocks Redis DNS 解析为内网 RFC1918 IP，满足上游私网直连校验。可选输入 `enable_s3_storage`（默认 `'false'`）在开启时创建私有 `ObjectStorageBucket`，仅把 S3 凭证注入 `api` 与 `worker`。

Sealos 线上实测验证四个公网入口均返回 HTTP `200`，`oa.js` 正常输出（`24,923` 字节），`/login` 首次认领管理员账户流程畅通，重复注册被拒（HTTP `400`），未认证访问 `/v1/sites` 返回 HTTP `401`，引导向导成功创建站点（`Sealos QA` / `example.com`）并生成指向 collector 源站的追踪代码，`worker` 邮件队列正常落日志，Pod 重建后账户、会话与站点数据完整保留。

## 常见使用场景

- **注重隐私的网站流量统计**：使用 `24.9 KB` 的 `oa.js` 脚本采集访客、浏览量、跳出率与访问时长，免除 Cookie 横幅。
- **自托管 Google Analytics 替代方案**：将原始分析事件保存在私有 ClickHouse 与 PostgreSQL 实例中。
- **实时在线人数监控**：通过独立 `-rt` SSE 入口实时推送当前在线访客，底层由 Redis DB `/1` 驱动。
- **可选数据导入导出存储**：开启 `enable_s3_storage` 即可为 `api` 与 `worker` 挂载私有 Sealos 对象存储桶。

## Open Analytics 托管依赖

- 一个可调度 KubeBlocks PostgreSQL `16.4.0`、KubeBlocks Redis `7.2.7`（含 Sentinel）、ClickHouse（限额 `1` CPU / `1024Mi`）以及 6 容器主 StatefulSet（合计运行限额 `6` CPU / `2048Mi`），并提供五块 `1Gi` `openebs-backup` ReadWriteOnce 存储卷的 Sealos 工作空间。
- 首次启动需要出站 HTTPS 访问 `download.db-ip.com`，供 `geoip` initContainer 下载 DB-IP City Lite（`dbip-city-lite.mmdb`，CC BY 4.0）。
- 若需发送邮件邀请、魔法链接或密码重置邮件，可在部署后于 **Account → Deployment** 中配置 SMTP（或在 `worker` 中设置 `SMTP_*` 环境变量）。

### 部署依赖

- [Open Analytics 官方网站](https://getopen.so) - 产品介绍与核心特性。
- [Open Analytics GitHub 仓库](https://github.com/OpenLabs-so/openanalytics) - 源码、发行版本与镜像。
- [Open Analytics 自托管指南](https://github.com/OpenLabs-so/openanalytics/blob/v0.8.0/SELF-HOSTING.md) - 四域名架构、首账户认领规则与安全边界。
- [Open Analytics Coolify Compose 参考](https://github.com/OpenLabs-so/openanalytics/blob/v0.8.0/infra/selfhost/docker-compose.coolify.yml) - `v0.8.0` 零构建容器配置与变量隔离设计。

## 实现细节

### 架构组件

- **KubeBlocks PostgreSQL（`${{ defaults.app_name }}-pg`）**：托管 `postgresql-16.4.0` 集群（含 ServiceAccount/Role/RoleBinding 及 `1Gi` `openebs-backup` 存储），存放控制台元数据、登录会话、站点与 API 密钥。
- **PostgreSQL 初始化 Job（`${{ defaults.app_name }}-pg-init`）**：使用 `public.ecr.aws/docker/library/postgres:16.4-alpine` 等待数据库就绪并幂等创建 `openanalytics` 库。
- **KubeBlocks Redis（`${{ defaults.app_name }}-redis`）**：托管 `redis-7.2.7` 复制集群（`redis` + `redis-sentinel`，实测 `maxmemory-policy: noeviction`、`appendonly: yes`），DB `/0` 承接持久队列、DB `/1` 承接实时缓存。
- **ClickHouse StatefulSet 与 Service（`${{ defaults.app_name }}-clickhouse`）**：运行 `ghcr.io/openlabs-so/openanalytics/clickhouse:v0.8.0`，配置四套最小权限角色（`oa_ingest`、`oa_read`、`oa_maintenance`、`oa_migration`），暴露 HTTP `8123`、TCP `9000` 并挂载 `1Gi` `/var/lib/clickhouse`。
- **启动脚本 ConfigMap（`${{ defaults.app_name }}`）**：提供 `/opt/oa/start.sh`（键名 `vn-optvn-oavn-startvn-sh`），启动时解析 KubeBlocks Redis DNS 为内网 IP 并注入 `REALTIME_CACHE_REDIS_URL`（`/1`）与可选 `EVENT_STREAM_REDIS_URL`（`/0`）。
- **主 StatefulSet（`${{ defaults.app_name }}`）**：依次运行 `keygen`、`geoip`、`migrate` 三个 initContainer，随后启动 `web`（`:3000`，容器名 `${{ defaults.app_name }}`）、`gateway`（`127.0.0.1:8081`）、`api`（`:8082`）、`collector`（`:8083`）、`realtime`（`:8084`）与 `worker`（`:8085`），挂载 `1Gi` `/oa-keys` 与 `1Gi` `/geoip`。
- **Service 与多域名 Ingress（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `3000`、`8082`、`8083`、`8084`，TLS Ingress 同时路由 `${{ defaults.app_host }}`、`${{ defaults.app_host }}-api`、`${{ defaults.app_host }}-c` 与 `${{ defaults.app_host }}-rt`。
- **条件对象存储（`enable_s3_storage`）**：设为 `'true'` 时创建私有 `ObjectStorageBucket` `${{ defaults.app_name }}` 并仅向 `api` 与 `worker` 注入 S3 变量；设为 `'false'` 时创建 `${{ defaults.app_name }}-storage-mode`（`storage_mode: disabled`）并关闭导入导出功能。
- **App（`${{ defaults.app_name }}`）**：Sealos 桌面卡片，打开 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。

### 配置

- **镜像（`v0.8.0` 摘要固定）**：`web`、`api`、`collector`、`worker`、`query-gateway`、`realtime`、`migrate`、`clickhouse` 均来自 `ghcr.io/openlabs-so/openanalytics/*:v0.8.0`；辅助初始化容器使用 `public.ecr.aws/docker/library/alpine:3.21` 与 `postgres:16.4-alpine`。
- **自动生成密钥**：`defaults` 自动生成四套 ClickHouse 角色密码以及 `auth_secret`、`trial_identity_secret`、`credential_source_secret` 与 `anon_identity_secret`。Ed25519 签名密钥对与 32 字节 Base64 凭据密钥环由 `keygen` 幂等写入 `/oa-keys`。
- **公网地址联动**：`web` 读取 `NEXT_PUBLIC_API_URL`、`NEXT_PUBLIC_REALTIME_URL` 与 `NEXT_PUBLIC_COLLECTOR_URL`；`api` 对齐 `AUTH_BASE_URL`、`APP_BASE_URL`、`COLLECTOR_BASE_URL` 与 `AUTH_TRUSTED_ORIGINS`，并启用 `AUTH_PASSWORD_SIGNIN=enabled` 供自托管首次建号登录。
- **最小权限变量隔离**：`collector`、`gateway`、`realtime` 隔离 ClickHouse 写入密码、凭据密钥环与 S3 密钥；`worker` 隔离 `CLICKHOUSE_MIGRATION_PASSWORD` 与签名私钥。
- **Redis 内网地址适配**：`/opt/oa/start.sh` 通过 Node DNS 解析 `OA_REDIS_HOST` 获取 RFC1918 IP，确保上游安全校验放行集群内 KubeBlocks Redis 连接。
- **可选 S3 开关（`enable_s3_storage`）**：布尔输入默认 `'false'`；设为 `'true'` 时向 `api` 与 `worker` 注入 `S3_*` 与 `OBJECT_STORAGE_*`，`'false'` 分支设置 `OA_OBJECT_STORAGE_MODE=disabled`。
- **健康探针**：`web` 使用 HTTP `/login:3000`；`api`、`collector`、`realtime` 使用 HTTP `/health`；`gateway` 与 `worker` 使用 `exec` 执行 Node `fetch` 检测回环 `/health`；ClickHouse 使用 `clickhouse-client --query "SELECT 1"`。
- **安全上下文**：主 Pod 设置 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`automountServiceAccountToken: false`、`enableServiceLinks: false` 与 `terminationGracePeriodSeconds: 30`。

### 资源分配

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | --- | --- | --- | --- | --- |
| Web（`${{ defaults.app_name }}`） | `100m` | `1` | `25Mi` | `256Mi` | 无状态 |
| Query Gateway（`gateway`） | `100m` | `1` | `25Mi` | `256Mi` | `/keys`（`subPath: gateway`，只读） |
| Control API（`api`） | `100m` | `1` | `25Mi` | `256Mi` | `/oa-keys`（只读）、`/keys`、`/keyring` |
| Collector（`collector`） | `100m` | `1` | `51Mi` | `512Mi` | `1Gi` `/geoip`（`openebs-backup`，只读） |
| Realtime SSE（`realtime`） | `100m` | `1` | `25Mi` | `256Mi` | `/keys`（`subPath: realtime`，只读） |
| Worker（`worker`） | `100m` | `1` | `51Mi` | `512Mi` | `/keyring`（`subPath: keyring`，只读） |
| Init（`keygen` / `geoip` / `migrate`） | `50m` | `500m` | `25Mi` / `25Mi` / `51Mi` | `256Mi` / `256Mi` / `512Mi` | `1Gi` `/oa-keys`、`1Gi` `/geoip` |
| ClickHouse（`${{ defaults.app_name }}-clickhouse`） | `100m` | `1` | `102Mi` | `1024Mi` | `1Gi` `/var/lib/clickhouse`（`openebs-backup`） |
| KubeBlocks PG（`${{ defaults.app_name }}-pg`） | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` `openebs-backup` |
| PG 初始化 Job（`${{ defaults.app_name }}-pg-init`） | `50m` | `500m` | `12Mi` | `128Mi` | 无状态 |
| KubeBlocks Redis（`redis` + `redis-sentinel`） | 各 `50m` | 各 `500m` | 各 `51Mi` | 各 `512Mi` | 各 `1Gi`（`openebs-backup`） |

Sealos 线上实例 `openanalytics-dctpfbyy` 实测内存占用：`web` `83.6MiB`、`gateway` `65.4MiB`、`api` `77.2MiB`、`collector` `161.3MiB`（含 GeoIP）、`realtime` `70.0MiB`、`worker` `96.6MiB`、`clickhouse` `468.5MiB`（`1` CPU 限流 `108/3291` = `3.28%`）；由于初期 `500m` 限额下 6 个 Node 容器冷启动限流达 `48-83%`（`gateway` 稳态增量达 `50%`），最终模板将 6 个 Node 容器统一调升至 `1` CPU（请求 `100m`）并按实测内存定档。

## 为什么在 Sealos 上部署 Open Analytics？

- **一键部署**：通过单个 [Sealos](https://sealos.io) 模板自动拉起托管 PostgreSQL、Redis、ClickHouse、密钥生成、GeoIP 下载、迁移任务与四个 HTTPS 入口。
- **Kubernetes 底座**：采用 KubeBlocks 保障数据库与队列可靠性，同时保留上游容器间最小权限密钥隔离。
- **按需计费资源**：基础请求资源克制，并可在 Sealos 画布内按需独立调整各个组件容量。
- **持久化存储**：PostgreSQL 元数据、ClickHouse 统计表、Ed25519 密钥、凭据密钥环与 GeoIP 库在 Pod 重启后完整保留。

## 部署指南

1. 打开 [Open Analytics 模板页](https://sealos.io/products/app-store/openanalytics) 并点击 **Deploy Now**（立即部署）。
2. 核心统计保持 `enable_s3_storage` 为 `false`，需要 S3 导入导出时切换为 `true`。所有数据库密码与签名密钥均自动生成。
3. 镜像拉取及 `keygen`、`geoip`、`migrate` 初始化完成后，通常 2-3 分钟即可完成部署。确认 KubeBlocks PG、Redis、ClickHouse 与主 StatefulSet 均达到 `Running`（`1/1` 就绪）。
4. 立即打开生成的公网 HTTPS 卡片；首次访问将跳转至 `/login` 并显示 **Create the first account**。
5. 输入邮箱和至少 12 位密码，点击 **Create account** 认领首个管理员账户。
6. 按 4 步引导完成建站（填写站点名与域名、确认时区、复制指向 `-c.<Sealos domain>` 的 `oa.js` 代码，点击 **I'll do this later** 或发送首条访问事件）即可进入看板。

## 登录与访问

Open Analytics 在首次部署时于 `https://<app_host>.<Sealos domain>/login` 提供一次性首账户认领界面，未预置默认密码。请部署完成后立即认领：首个账户创建后，重复注册请求将被拒绝（实测返回 HTTP `400`），未认证访问 `/v1/sites` 返回 HTTP `401`。

1. 打开 `https://<app_host>.<Sealos domain>/`（自动跳转至 `/login`）。
2. 输入 **Email address** 与至少 12 位 **Password**，点击 **Create account**。
3. 后续访问使用该邮箱和密码登录（`AUTH_PASSWORD_SIGNIN=enabled`）。
4. 如需密码重置、魔法链接与团队邀请邮件，请在 **Account → Deployment** 中配置 SMTP。

## 使用 Open Analytics

### 追踪代码与实时看板

在引导第 3 步或站点设置中切换至 **Snippet**，即可复制指向 `https://<app_host>-c.<Sealos domain>/oa.js` 且带有 `data-collector="https://<app_host>-c.<Sealos domain>"` 的 `<script>` 标签。将其粘贴到目标站点 `<head>` 后，即可在 Overview、Top pages、Sources 与 Geography 看板中查看实时统计。

## 存储与持久化

持久数据分布在五块 `1Gi` `openebs-backup` 存储卷中：KubeBlocks PG（`openanalytics` 元数据库）、KubeBlocks Redis + Sentinel（`noeviction` + `appendonly yes`）、ClickHouse（`/var/lib/clickhouse`）、`/oa-keys`（Ed25519 密钥对与 `credential-keyring.json`）以及 `/geoip`（`dbip-city-lite.mmdb`）。实测重建 Pod 后，`/dashboard/sealos-qa`、当前登录态及四个公网端点均恢复 HTTP `200` 且数据完整。

## 扩缩容

由于 `/oa-keys`、`/geoip` 和 ClickHouse 使用 `ReadWriteOnce` 存储卷，本模板将主 StatefulSet、ClickHouse 与数据库主节点固定为单副本（`minReplicas: 1`、`maxReplicas: 1`）。

如需支撑更大采集量：

- 优先在 Sealos 画布中将 ClickHouse 内存、CPU 与磁盘扩容至 `1024Mi` / `1Gi` 以上，再同步提高 `collector` 与 `worker` 资源上限。
- 关注 `worker` 日志中的 `worker_valkey_memory_ratio` 指标；因 Redis 采用 `noeviction` 防丢事件策略，突发高峰期应及时扩容 Redis 内存。
- 控制台并发增长时，可在 Sealos 数据库管理界面提升 KubeBlocks PostgreSQL 规格或开启高可用副本。

## 故障排查

### `geoip` 初始化容器下载 `dbip-city-lite.mmdb` 失败

首次启动时 `geoip` 会以 `--retry 2 --max-time 180` 从 `download.db-ip.com` 拉取 DB-IP City Lite。若集群出站网络超时或受限，请在网络恢复后重启 Pod，或手动将 `dbip-city-lite.mmdb` 放入 `/geoip` 卷。

### 后端容器因 Redis 地址或 `FORBIDDEN_KEYS` 退出

请确认 ConfigMap `${{ defaults.app_name }}`（`vn-optvn-oavn-startvn-sh`）已挂载至 `/opt/oa/start.sh`，且 `OA_REDIS_HOST` 与 KubeBlocks Redis 服务域名一致以便解析出内网 RFC1918 IP。请勿向 `collector`、`gateway`、`realtime` 添加 `CLICKHOUSE_*` 或 `OBJECT_STORAGE_*` 变量，也勿将可选环境变量置为空字符串。

### 获取帮助

- [Open Analytics 文档与自托管指南](https://github.com/OpenLabs-so/openanalytics/blob/v0.8.0/SELF-HOSTING.md)
- [Open Analytics GitHub Issues](https://github.com/OpenLabs-so/openanalytics/issues)
- [Sealos 官方文档](https://sealos.io/docs)

## 许可证

Open Analytics 基于 [AGPL-3.0 许可证](https://github.com/OpenLabs-so/openanalytics/blob/main/LICENSE) 发布。IP 地理位置数据由 DB-IP（`https://db-ip.com`，CC BY 4.0）提供。
