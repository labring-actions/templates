# 在 Sealos 上部署和托管 Warmbly

Warmbly 是一款开源、可自托管的冷邮件营销与邮箱预热平台，集成邮箱预热、多渠道序列触达、统一收件箱、托管表单、打开/点击追踪及实时 WebSocket 更新。本 Sealos 模板部署 Warmbly `v0.9.37`（API 后端、Consumer、Worker、追踪服务、表单服务、Elixir 实时服务、用户看板与管理后台），并配套 NATS JetStream `2.10`、KubeBlocks PostgreSQL `16.4.0`、KubeBlocks Redis `7.2.7` 与私有 Sealos `ObjectStorageBucket`。

![Warmbly 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/warmbly/website-screenshot.webp)

## 关于 Warmbly 托管

Warmbly 将控制面与事件消费、发信执行解耦，所有邮箱凭据均在你自己的集群内加密保存。

本模板遵循上游 `deploy/docker-compose.coolify.yml` 架构：

- **用户看板（`${{ defaults.app_name }}`）与管理后台（`${{ defaults.app_name }}-admin`）**：由 nginx 提供静态资源（端口 `80`），启动时注入 `/config.js` 并自动绑定 Sealos HTTPS 子域名。
- **API 后端（`${{ defaults.app_name }}-backend`）**：Go 服务（`v0.9.37`，端口 `8080`），启动时自动执行数据库迁移（`DB_MIGRATIONS_ON_START=true`），当 `users` 表为空时允许首个用户注册并在日志中打印一次性初始化链接。
- **Consumer（`${{ defaults.app_name }}-consumer`）与 Worker（`${{ defaults.app_name }}-worker`）**：后台 JetStream 消费者与收发信执行器（Worker 采用 `StatefulSet` 挂载 `1Gi` `ReadWriteOnce` PVC 至 `/data/state` 持久化节点身份）。
- **追踪服务（`${{ defaults.app_name }}-tracking`）、表单服务（`${{ defaults.app_name }}-forms`）与实时服务（`${{ defaults.app_name }}-realtime`）**：Rust 像素追踪（`3000`）、Go 表单服务（`8090`）与 Elixir Phoenix WebSocket 服务（`4000`）。
- **NATS JetStream（`${{ defaults.app_name }}-nats`）、PostgreSQL（`${{ defaults.app_name }}-pg`）、Redis（`${{ defaults.app_name }}-redis`）与私有对象存储桶（`${{ defaults.app_name }}`）**：支撑事件总线、关系数据库、缓存及跨 Pod 共享对象存储。

由于 Warmbly 的 `brokered` 存储客户端明确不支持 `BLOB_PROVIDER=filesystem`，且多 Pod Kubernetes 无法将同一 `ReadWriteOnce` PVC 同时挂载给 `backend`、`consumer` 与 `worker`，因此本模板默认创建私有 Sealos `ObjectStorageBucket`（`BLOB_PROVIDER=s3`）。

## 常见使用场景

- **自托管冷邮件触达**：接入 SMTP/IMAP、Gmail 或 Microsoft 邮箱，运行自动预热与多步触达序列并在统一收件箱处理回复。
- **私有追踪与表单收集**：使用独立 HTTPS 子域名托管打开/点击像素与线索收集表单。
- **多工作空间协作**：在独立管理后台管理工作空间、团队邀请与实例参数。
- **零云账号基线启动**：默认配置 `MAIL_TRANSPORT=log`、`BILLING_PROVIDER=none`、`CAPTCHA_PROVIDER=none` 与 `TASKS_PROVIDER=local`，无需外部云账号即可启动。

## Warmbly 托管依赖

### 部署依赖

- [Warmbly 官方网站](https://warmbly.com/)
- [Warmbly GitHub 仓库](https://github.com/warmbly/warmbly)
- [Warmbly 官方文档](https://docs.warmbly.com/)
- [Warmbly Coolify Compose 参考](https://github.com/warmbly/warmbly/blob/main/deploy/docker-compose.coolify.yml)

## 实现细节

**架构组件：**

- **Backend Deployment（`${{ defaults.app_name }}-backend`）**：端口 `8080`，探测 `GET /health`，前置 `wait-for-pg`。
- **Consumer Deployment（`${{ defaults.app_name }}-consumer`）**：连接 NATS、PostgreSQL、Redis 与 S3 的事件消费者，前置 `wait-for-backend`。
- **Worker StatefulSet（`${{ defaults.app_name }}-worker`）**：挂载 `1Gi` `ReadWriteOnce` `/data/state` PVC 的发信执行器，前置 `wait-for-backend`。
- **Tracking Deployment（`${{ defaults.app_name }}-tracking`）**：Rust 追踪服务（端口 `3000`），探测 `GET /health`，前置 `wait-for-backend`。
- **Forms Deployment（`${{ defaults.app_name }}-forms`）**：托管表单服务（端口 `8090`），探测 `GET /health`，前置 `wait-for-backend`。
- **Realtime Deployment（`${{ defaults.app_name }}-realtime`）**：Elixir Phoenix WebSocket 服务（端口 `4000`），探测 `GET /health`，前置 `wait-for-backend`。
- **Web（`${{ defaults.app_name }}`）与 Admin（`${{ defaults.app_name }}-admin`）Deployment**：静态 nginx SPA（端口 `80`），探测 `GET /config.js`。
- **NATS StatefulSet（`${{ defaults.app_name }}-nats`）**：`nats:2.10-alpine`（`-js -sd /data -m 8222`），`1Gi` `ReadWriteOnce` PVC，探测 `GET /healthz`。
- **KubeBlocks PostgreSQL（`${{ defaults.app_name }}-pg`）与 Redis（`${{ defaults.app_name }}-redis`）**：托管 `postgresql-16.4.0`（`1Gi` RWO，配套 `pg-init` Job 创建 `warmbly` 库）与 `redis-7.2.7` 副本集（`redis` + `redis-sentinel`，各 `1Gi` RWO）。
- **私有对象存储（`${{ defaults.app_name }}`）**：`ObjectStorageBucket`（`policy: private`），通过 `BLOB_PROVIDER=s3` 与 `AWS_ENDPOINT_URL_S3` 接入（自动启用 `UsePathStyle=true`）。
- **6 个 HTTPS Ingress**：`<host>`（看板）、`<host>-api`（API）、`<host>-ws`（WebSocket，超时 `3600s`）、`<host>-admin`（管理后台）、`<host>-t`（追踪）与 `<host>-forms`（表单），均自动托管 TLS。

**配置：**

- **镜像（支持 `amd64` / `arm64` 双架构）**：`ghcr.io/warmbly/warmbly/{backend,consumer,worker,tracking,forms,realtime,web,admin}:v0.9.37`（按 SHA256 digest 固定）、`docker.io/library/nats:2.10-alpine@sha256:b83efabe3e7def1e0a4a31ec6e078999bb17c80363f881df35edc70fcb6bb927` 与辅助镜像 `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`。
- **必填输入**：
  - `kms_local_master_key`：合法的 Base64 编码 32 字节密钥（`openssl rand -base64 32`）。
  - `credentials_encryption_key`：合法的 64 位十六进制密钥（`openssl rand -hex 32`）。
  - 请立即备份上述两把密钥，丢失后已保存的邮箱凭据将无法恢复。
- **自动生成默认值**：`auth_secret`（`${{ random(48) }}`）、`secret_key_base`（`${{ random(64) }}`）、`internal_api_token`（`${{ random(48) }}`）与 `node_broker_token`（`${{ random(48) }}`）。
- **数据库与 Redis 连接**：`PRIMARY_DB` / `DATABASE_URL` 引用 `${{ defaults.app_name }}-pg-conn-credential`；`REDIS` / `REDIS_URL` 引用 `${{ defaults.app_name }}-redis-redis-account-default`。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Web 与 Admin（`web`、`admin`） | 50m | 500m | 12Mi | 128Mi | 无 |
| Backend（`${{ defaults.app_name }}-backend`） | 100m | 1 | 25Mi | 256Mi | 无 |
| Consumer 与 Worker（`consumer`、`worker`） | 50m | 500m | 12Mi | 128Mi | `1Gi` RWO PVC（`worker` `/data/state`） |
| Tracking 与 Forms（`tracking`、`forms`） | 50m | 500m | 12Mi | 128Mi | 无 |
| Realtime（`${{ defaults.app_name }}-realtime`） | 100m | 1 | 25Mi | 256Mi | 无 |
| NATS（`${{ defaults.app_name }}-nats`） | 50m | 500m | 12Mi | 128Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |
| 初始化容器与 `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL（`${{ defaults.app_name }}-pg`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |
| Redis（`${{ defaults.app_name }}-redis`，`redis` + `sentinel`） | 50m | 500m | 51Mi | 512Mi | 各 `1Gi` ReadWriteOnce（`openebs-backup`） |

Sealos 线上实测（2026-12-23，`warmbly-wvcuxnqe`）：全部 9 个工作负载在 `1m55s` 内达到 `1/1` 且 `oom=0`，6 个 HTTPS 入口均返回 `HTTP 200`（`web /config.js`、`admin /config.js`、`api /health`、`ws /health`、`t /health`、`forms /health`）。实测 cgroup v2 占用：`web` `14.2MiB`（节流 `2/27`，`0.09s`）、`admin` `13.9MiB`（`1/15`，`0.01s`）、`backend` `60.8MiB`（`2/325`，`0.03s`）、`consumer` `39.1MiB`（`7/48`，`0.56s`）、`worker` `16.2MiB`（`0/13`）、`tracking` `2.6MiB`（`0/12`）、`forms` `16.1MiB`（`1/15`，`0.03s`）、`realtime` `137.6MiB`（`18/65`，`0.45s`）、`nats` `6.8MiB`（`0/172`）。注意 `backend` 与 `consumer` 启动时均强校验 `GEODB_PATH=/data/blobs/geo/GeoLite2-City.mmdb`（即使未挂载 GeoLite2 文件亦须保留该变量）。

## 为什么在 Sealos 上部署 Warmbly？

- **全栈一键编排**：同时创建 8 个应用服务、NATS JetStream、KubeBlocks PostgreSQL `16.4.0`、Redis `7.2.7`、私有对象存储桶与 6 个 TLS Ingress。
- **原生多 Pod S3 存储**：通过私有 Sealos `ObjectStorageBucket` 消除 `backend`、`consumer` 与 `worker` 之间的 `ReadWriteOnce` 挂载冲突。
- **自动 HTTPS 分域路由**：看板、API、WebSocket（`3600s` 超时）、管理后台、追踪与表单服务开箱即享独立托管 TLS 证书。
- **精简生产默认规格**：启用 `APP_ENV=prod` 与严格随机密钥，默认 `128Mi`/`256Mi` 上限控制常驻开销。
- **零外部 SaaS 依赖**：内置本地任务轮询与日志发信模式，按需再接入真实 SMTP 或 OAuth。
- **按需弹性扩容**：可随发信规模单独扩展 `worker` 副本或上调 `backend`/`realtime` 规格。
- **Canvas 可视化运维**：集中配置 SMTP、OAuth（`BOX_GOOGLE_*`、`BOX_OUTLOOK_*`）与查看服务日志。
- **Sealos AI 对话**：直接通过内置助手检查迁移状态、初始化链接、NATS 与 S3 连通性。

## 部署指南

1. 打开 [Warmbly 模板页面](https://sealos.io/products/app-store/warmbly)，点击 **Deploy Now**（立即部署），填入新生成的 `kms_local_master_key`（`openssl rand -base64 32`）与 `credentials_encryption_key`（`openssl rand -hex 32`）。镜像拉取、PostgreSQL/Redis/NATS 启动、数据库迁移与 8 个服务就绪通常在 2-3 分钟内完成（冷节点约需 4-6 分钟）。
2. 将两把加密密钥妥善备份至密码管理器。
3. 点击 **Warmbly** 应用卡片（或访问 `https://<app-host>.<Sealos domain>`）进入用户看板。

## 首次登录与管理员初始化

- **访问入口**：`https://<app-host>.<Sealos domain>/setup`（用户看板）与 `https://<app-host>-admin.<Sealos domain>/auth/login`（管理后台）。
- **凭据来源**：无默认账号密码。在 `DISABLE_REGISTRATION=invite_only` 与 `MAIL_TRANSPORT=log` 下，打开 Sealos Canvas 中 `${{ defaults.app_name }}-backend` 的终端并执行 `warmblyctl setup-link`（`/usr/local/bin/warmblyctl`），即可生成 24 小时有效的一次性认领链接（`https://<app-host>.<Sealos domain>/setup?token=...`）。
- **首登步骤**：
  1. 在 `${{ defaults.app_name }}-backend` 容器内执行 `warmblyctl setup-link`。
  2. 打开输出的 `https://<app-host>.<Sealos domain>/setup?token=...` 链接，创建所有者 / 平台管理员账号（**Claim this instance**）。
  3. 完成 3 步新手引导（姓名、工作空间名称、简短问卷）后即可进入 `/app/emails`（`SELF-HOSTED`、`v0.9.37`）。
  4. 使用同一管理员凭据登录 `https://<app-host>-admin.<Sealos domain>/auth/login` 配置 SMTP、OAuth 邮箱与实例参数。
- **实测接口响应**：`web`、`admin` 的 `GET /config.js` 以及 `api`、`ws`、`t`、`forms` 的 `GET /health` 均返回 `HTTP 200`；`backend` 启动时自动完成 PostgreSQL `16.4.0` 迁移并正常连接 Redis `7.2.7` 与 NATS `2.10`。

## 扩缩容

常规场景保持 **PostgreSQL**、**Redis**、**NATS** 与 **backend** 为 `1` 副本。连接大量邮箱时可增加 **worker** 副本，高并发 WebSocket 场景可将 **backend** 或 **realtime** 内存提升至 `512Mi`。历史消息增长时可在 Sealos 存储管理中在线扩容 PostgreSQL 或 NATS 的 `1Gi` PVC。

## 故障排查

### `backend` 启动退出并提示 `KMS_LOCAL_MASTER_KEY` 错误

请确认 `kms_local_master_key` 为合法的 Base64 字符串且解码后严格等于 `32` 字节（通过 `openssl rand -base64 32` 生成）。任意随机字母数字字符串无法通过 `internal/infrastructure/kms/local.go` 的长度校验。

### 初始测试收不到验证邮件

默认 `MAIL_TRANSPORT=log`，登录验证码与初始化链接会直接打印到 Sealos Canvas 中 `${{ defaults.app_name }}-backend` 的 Pod 日志。对外邀请用户前请改为 `MAIL_TRANSPORT=smtp` 并补充 `SMTP_*` 参数。

### 官方支持

- [Warmbly GitHub Issues](https://github.com/warmbly/warmbly/issues)
- [Warmbly 官方文档](https://docs.warmbly.com/)

## 许可证

Warmbly 基于 Apache License 2.0 开源发布，详见 [Warmbly LICENSE](https://github.com/warmbly/warmbly/blob/main/LICENSE)。
