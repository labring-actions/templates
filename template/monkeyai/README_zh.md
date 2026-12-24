# 在 Sealos 上部署和托管 MonkeyAI

MonkeyAI（百智办公）是一款开源团队 AI 工作空间，集成企业级管理后台、共享大模型、知识库、MCP 连接器、技能、专家与使用计费。本 Sealos 模板部署 MonkeyAI `v26122101` 服务端完整栈，包含启用 `pgvector` 的 KubeBlocks PostgreSQL 16.4、AnyDoc 文档解析服务、单进程统一后端（控制面与网关中转合并）、Admin/Client 前端、Nginx 网关路由，默认内置 RustFS 对象存储并支持切换为私有 Sealos `ObjectStorageBucket`。

![MonkeyAI 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/monkeyai/website-screenshot.webp)

## 关于 MonkeyAI 托管

MonkeyAI 将日常办公、代码研发与设计创作整合进同一个团队工作空间，并配套企业级 Web 管理后台。管理员可在团队与分组维度集中共享大模型、知识库、技能、专家、规则和 MCP 连接器，统一管理客户端准入、操作审计、资源审核与用量计费，同时将核心数据保留在自有基础设施内。上游项目官网位于 [work.baizhi.cloud](https://work.baizhi.cloud/en/)，源码维护在 [chaitin/MonkeyAI](https://github.com/chaitin/MonkeyAI)，采用 AGPL-3.0 开源协议。

本模板采用 `v26122101` 官方发布且固定摘要的容器镜像（网关镜像为 `monkeyai-nginx:v26121502`），将 Go 后端设为单进程统一模式（`MONKEYAI_SERVICE_ROLE=""`），使控制面 API、模型/MCP 代理与远程执行中转共用同一个挂载于 `/app/runtime` 的 `1Gi` `ReadWriteOnce` 持久卷，并通过 `kubeblocks.io/extra-env: '{"KB_EMBEDDED_PGVECTOR":"on"}'` 在 Sealos KubeBlocks PostgreSQL 16.4 中启用 `pgvector` 扩展。适配 Kubernetes 的 Nginx ConfigMap 将 Docker 默认的 `127.0.0.11` DNS 解析替换为 ClusterIP Service FQDN，并在 Sealos TLS Ingress 后端保留 `X-Forwarded-Proto` 为 `https`。

对象存储通过 `enable_s3_storage` 参数在部署时按需切换：保持 `false` 时部署内置 `rustfs:v1.0.0-rc.5` StatefulSet（挂载 `1Gi` `/data` 持久卷）；设为 `true` 时创建私有 Sealos `ObjectStorageBucket`，以 path-style S3 凭据直接接入。2026-12-23 在 Sealos 命名空间 `ns-pt2kqczm` 的实测验证覆盖：KubeBlocks PostgreSQL 16.4 + `pgvector` 全量 74 个迁移、RustFS 自动建桶、首次管理员登录、`/client` OAuth 授权、管理后台全部主要页面、知识库创建、10 语言切换、AnyDoc 内网连通，以及基于私有 Sealos `ObjectStorageBucket`（`pt2kqczm-monkeyai-s3-smoke`）的真实文件上传接口（`POST /api/admin/v1/kb/{id}/imports/upload` 返回 `HTTP 200`）。

## 常见使用场景

- **团队集中式 AI 工作空间**：提供统一 HTTPS 入口，让成员通过桌面端、移动端或 Web 客户端使用团队集中配置的大模型、规则、专家与技能。
- **混合检索企业知识库**：结合 PostgreSQL `pgvector` 向量检索、AnyDoc PDF/Office 文档解析与 S3 兼容对象存储，搭建共享或个人知识库。
- **统一 MCP 与模型网关**：在一套审计后台中集中管理上游 LLM 服务商、调用密钥、MCP 连接器、网络黑白名单与出站代理。
- **用量统计与合规治理**：统计模型调用次数、Token 用量、会话数、活跃成员、操作日志、资源审核与分组配额。
- **弹性对象存储架构**：可选择零外部依赖的内置 RustFS（`1Gi` PVC），也可将上传素材、知识库文件与资源包托管到私有 Sealos `ObjectStorageBucket`。

## MonkeyAI 托管依赖

- 位于 `linux/amd64` 节点的 Sealos 命名空间（配备 `openebs-backup` 或兼容默认 StorageClass），能够容纳 KubeBlocks PostgreSQL 16.4（`1Gi` PVC）、后端 StatefulSet（`/app/runtime` `1Gi` PVC）、AnyDoc、Admin、Nginx，以及默认启用的 RustFS（`/data` `1Gi` PVC）。
- 开启 `enable_s3_storage=true` 时，依赖 Sealos `ObjectStorageBucket` API 及平台注入的 `object-storage-key` 与 `object-storage-key-<service-account>-<app-name>` Secret。
- 访问后续自行配置的上游 LLM API、MCP 服务、OAuth 提供方或 SMTP 邮件服务器的出站 HTTPS 网络。首次部署、登录与后台访问无需外部 API Key。
- 启用 JavaScript 的现代浏览器，用于访问首页、登录页、管理后台（`/admin/`）与个人工作台（`/client`）。

### 部署依赖

- [MonkeyAI 官方网站](https://work.baizhi.cloud/en/) — 产品介绍、桌面与移动客户端下载及功能概览。
- [MonkeyAI GitHub 仓库](https://github.com/chaitin/MonkeyAI) — 源代码、发行版本、问题反馈与 AGPL-3.0 许可证。
- [MonkeyAI 服务端部署文档（英文）](https://github.com/chaitin/MonkeyAI/blob/v26122101/monkeyai/README.en.md) — 官方 Docker Compose、鉴权、备份、升级与排障说明。
- [MonkeyAI Docker Compose 参考](https://github.com/chaitin/MonkeyAI/blob/v26122101/monkeyai/docker-compose.yml) — 上游服务拓扑与环境变量参考。
- [MonkeyAI 数据库迁移说明](https://github.com/chaitin/MonkeyAI/blob/v26122101/monkeyai/backend/migrations/README.md) — 迁移历史（`000001`–`000074`）与升级规范。
- [MonkeyAI GitHub Issues](https://github.com/chaitin/MonkeyAI/issues) — 上游缺陷报告与社区支持。
- [Sealos 文档](https://sealos.cn/docs) — App Store、Canvas、KubeBlocks 数据库、对象存储与 Kubernetes 故障排查指南。

## 实现细节

**架构组件：**

- **Template CR（`Template/monkeyai`）**：声明英文标题 `MonkeyAI`、中文标题 `百智办公`、官网地址、Git 仓库、作者 `chaitin`、双语描述与 README 链接、方形 PNG 图标、官网截图、`ai` 与 `tool` 分类、自动生成的 `app_name`/`app_host`/`rustfs_access_key`/`rustfs_secret_key`、必填项 `admin_email` 与 `admin_password`，以及可选开关 `enable_s3_storage`。
- **条件对象存储（`enable_s3_storage`）**：设为 `true` 时创建私有 Sealos `ObjectStorageBucket`（`${{ defaults.app_name }}`）；设为 `false` 时部署 `rustfs:v1.0.0-rc.5` StatefulSet 与 ClusterIP Service（`${{ defaults.app_name }}-rustfs`，端口 `9000`），挂载 `1Gi` `ReadWriteOnce` 卷至 `/data`，日志写入 `/tmp/rustfs-logs`。
- **PostgreSQL RBAC 与 KubeBlocks 集群（`${{ defaults.app_name }}-pg`）**：创建 ServiceAccount、Role、RoleBinding 与单副本 KubeBlocks `postgresql-16.4.0` 集群，挂载 `kubeblocks.io/extra-env: '{"KB_EMBEDDED_PGVECTOR":"on"}'` 与 `1Gi` `openebs-backup` 存储卷。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：以 UID/GID `70:70` 运行 `postgres:16.4-alpine`，等待 PostgreSQL 就绪，幂等创建 `monkeyai` 数据库并执行 `CREATE EXTENSION IF NOT EXISTS vector;`。
- **数据库迁移 Job（`${{ defaults.app_name }}-migrate`）**：通过 `wait-for-postgresql` init 容器确认 `monkeyai` 与 `vector` 扩展就绪后，运行 `monkeyai-migrate:v26122101`（`-path=/migrations ... up`）应用 `000001`–`000074` 全部迁移。
- **AnyDoc 解析服务（`${{ defaults.app_name }}-anydoc`）**：Deployment 与 ClusterIP Service，运行 `anydoc:v1.0.2-slim`（端口 `8080`），负责知识库 Office/PDF 文档解析与回调。
- **后端 StatefulSet 与 Service（`${{ defaults.app_name }}-backend`）**：经 `wait-for-migrations` init 容器确认 `schema_migrations.version >= 74` 且 `dirty = false` 后，以非 root UID/GID `10001:10001` 运行 `monkeyai-backend:v26122101`（端口 `8080`）。`1Gi` `ReadWriteOnce` PVC 挂载至 `/app/runtime`，持久化 `identity.json`、`kb-import-signing.key` 与导入临时目录 `TMPDIR=/app/runtime/import-tmp`。
- **前端 Admin Deployment 与 Service（`${{ defaults.app_name }}-admin`）**：以非 root UID/GID `101:101` 运行 `monkeyai-admin:v26122101`（端口 `8080`），托管首页、`/admin/` 与 `/client/` 静态资源。
- **网关 ConfigMap、Deployment 与 Service（`${{ defaults.app_name }}`）**：向 `monkeyai-nginx:v26121502`（UID/GID `101:101`，端口 `8080`）挂载适配 Kubernetes 的 `nginx.conf`（`vn-etcvn-nginxvn-nginxvn-conf`）与 `app.conf`（`vn-etcvn-nginxvn-monkeyaivn-appvn-conf`），将 `/api`、`/oauth`、`/v1`、`/mcp`、`/preview/`、`/endpoints/`、`/downloads.json` 与 `/client-dl/` 转发至后端，将 RustFS 模式下的 `/client-objects/` 转发至 RustFS，其余请求转发至前端 Admin。
- **Ingress 与 Sealos App CR（`${{ defaults.app_name }}`）**：通过托管 TLS（`${{ SEALOS_CERT_SECRET_NAME }}`）暴露 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，请求体上限 `32m`，读写超时 `300s`，并创建 `MonkeyAI` 应用卡片。

**配置：**

- **固定摘要镜像（`imagePullPolicy: IfNotPresent`）**：
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/monkeycode/monkeyai-backend:v26122101@sha256:1e2da9ea30fe0b045bf79fa22a23223d23a2596b97e246339ed95572ae998ebc`
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/monkeycode/monkeyai-admin:v26122101@sha256:716b6af0a948d34172898be13d386bf48a6011afa9e3e10bcbece1b7b3c94f85`
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/monkeycode/monkeyai-migrate:v26122101@sha256:76a05852a61f959f0860e27d0056afbdb4f599b492249ec4e80b77f23e6f2917`
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/monkeycode/monkeyai-nginx:v26121502@sha256:de6d9df24b3921a6faad5ab0449b38265a0bd2af45eede2af8ccb6fd671c0c10`
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/basic/anydoc:v1.0.2-slim@sha256:f822cfe4306a1a5655cb86e696432b71ef1e2baa69f0a5843cbe272929d1bd7d`
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/basic/rustfs:v1.0.0-rc.5@sha256:b7014e0ce2bc703c1316b3ef760e29dfae61fe4a50d1a66fa89638e0f8ea211f`（`enable_s3_storage=false` 时）
  - `public.ecr.aws/docker/library/postgres:16.4-alpine`（用于 `pg-init` 与等待 init 容器）
- **默认生成值与输入参数**：`app_name` 与 `app_host` 默认为 `monkeyai-${{ random(8) }}`；`rustfs_access_key`（`monkeyai${{ random(12) }}`）与 `rustfs_secret_key`（`${{ random(24) }}`）用于保护内置 RustFS；`admin_email` 默认 `admin@baizhi.cloud`（必填），`admin_password` 必填（至少 12 个字符），`enable_s3_storage` 默认 `'false'`。
- **单进程后端与内部地址**：设置 `MONKEYAI_SERVICE_ROLE=""`，由单个后端 StatefulSet 同时承载控制面 API、模型/MCP 网关与远程执行中转。配置 `MONKEYAI_PUBLIC_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`、`MONKEYAI_ANYDOC_URL=http://${{ defaults.app_name }}-anydoc.${{ SEALOS_NAMESPACE }}.svc.cluster.local:8080`、`MONKEYAI_ANYDOC_CALLBACK_BASE_URL=http://${{ defaults.app_name }}-backend.${{ SEALOS_NAMESPACE }}.svc.cluster.local:8080` 与 `MONKEYAI_RUNTIME_RELAY=true`。
- **数据库与 S3 变量**：从 `${{ defaults.app_name }}-pg-conn-credential` 读取 `PG_HOST`、`PG_PORT`、`PG_USER`、`PG_PASSWORD` 并拼接为 `MONKEYAI_DATABASE_URL=postgres://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/monkeyai?sslmode=disable`。S3 统一采用 path-style（`MONKEYAI_S3_FORCE_PATH_STYLE=true`、`MONKEYAI_S3_REGION=us-east-1`）：开启 `enable_s3_storage=true` 时指向 `https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)` 与 `$(S3_BUCKET)`；关闭时指向 `http://${{ defaults.app_name }}-rustfs.${{ SEALOS_NAMESPACE }}.svc.cluster.local:9000` 与 `monkeyai-resources`。
- **端口、TLS 与协议透传**：网关 Service 将 `80` 端口转发到容器 `8080` 端口，外层由 Sealos Ingress 终止 HTTPS。`nginx.conf` 通过 `$monkeyai_forwarded_proto` 保留 `X-Forwarded-Proto`（缺省为 `https`），保证 `Secure` 会话 Cookie 与 OAuth 回调地址准确匹配公网 HTTPS。
- **健康探针**：后端启动与就绪探针检查 `GET /readyz`（探测数据库与 S3 桶），存活探针检查 `GET /healthz`；Admin 与 Nginx 检查 `GET /healthz`；RustFS 检查 `9000` 端口 `GET /health`；AnyDoc 使用 `8080` 端口 TCP 探针。
- **安全上下文、时区与持久化**：后端（`10001:10001`）、RustFS（`10001:10001`）、Admin（`101:101`）、Nginx（`101:101`）与数据库初始化任务（`70:70`）均以非 root 运行，启用 `allowPrivilegeEscalation: false`、移除全部 Linux Capabilities、应用 `RuntimeDefault` seccomp，全部 Pod 禁用 `automountServiceAccountToken`。默认时区为 UTC。持久卷涵盖 `/app/runtime`（`1Gi`）、RustFS `/data`（`1Gi`，关闭 `enable_s3_storage` 时）与 PostgreSQL 数据卷（`1Gi`）。
- **首次启动管理员创建**：`EnsureInitialAdmin` 仅在 `users` 表为空时使用 `MONKEYAI_INITIAL_ADMIN_EMAIL` 与 `MONKEYAI_INITIAL_ADMIN_PASSWORD` 创建管理员账号；后续重启完整保留已有账号与密码。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Nginx 网关（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | 无 |
| Admin 前端（`${{ defaults.app_name }}-admin`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 后端服务（`${{ defaults.app_name }}-backend`） | 50m | 500m | 25Mi | 256Mi | `1Gi` ReadWriteOnce 挂载至 `/app/runtime` |
| AnyDoc 解析（`${{ defaults.app_name }}-anydoc`） | 200m | 2 | 51Mi | 512Mi | 无 |
| 可选 RustFS（`${{ defaults.app_name }}-rustfs`，`enable_s3_storage=false`） | 50m | 500m | 25Mi | 256Mi | `1Gi` ReadWriteOnce 挂载至 `/data` |
| KubeBlocks PostgreSQL 16.4（`${{ defaults.app_name }}-pg`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |
| `pg-init` / `migrate` Job 及 init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |

Sealos 线上 cgroup v2 实测（2026-12-23）显示：`200m` CPU 下 `anydoc` 冷启动节流高达 `200/210`（`95.24%`）、`nginx` 为 `12/39`（`30.77%`）、`admin` 为 `3/23`（`13.04%`），`anydoc` 在 `1` 核下仍节流 `9/37`（`24.32%`）。调整至上表规格后，`nginx` 节流降至 `1/19`（`5.26%`，内存 `20.11MiB`），`admin` 为 `0/14`（`0.00%`，`3.32MiB`），`backend` 在 RustFS 模式为 `0/418`（`0.00%`，`16.51MiB`）、在 Sealos S3 模式为 `0/98`（`0.00%`，`15.05MiB`），`rustfs` 为 `1/126`（`0.79%`，`41.71MiB`），`anydoc` 为 `1/34`（`2.94%`，空载 `9.70MiB` 并保留 `512Mi` 解析余量），全部组件零 OOM Kill、零重启。

## 为什么在 Sealos 上部署 MonkeyAI？

- **一键部署完整服务端栈**：一份模板自动拉起 PostgreSQL 16.4（`pgvector`）、迁移 Job、AnyDoc、统一后端、Admin/Client 前端、Nginx 网关、TLS Ingress 以及可选 RustFS / Sealos S3。
- **Kubernetes 原生底座**：各服务运行在隔离命名空间内，启用非 root 安全上下文与 FQDN 服务发现，Pod、PVC、Job 与日志透明可控。
- **按量弹性计费**：以实测最小资源起步，按团队实际调用量和并发负载独立调整单个组件规格。
- **持久化存储**：PostgreSQL 数据、`/app/runtime` 签名密钥与临时导入目录以及 RustFS 对象数据均持久化保存，重建 Pod 后完整保留。
- **公网 HTTPS 访问**：Sealos Ingress 自动托管 TLS 证书，并准确透传 `X-Forwarded-Proto` 保障 `Secure` Cookie 与 OAuth 回调。
- **Canvas 可视化运维**：在一张画布上查看与管理所有工作负载、数据库、对象存储桶、ConfigMap 与 PVC。
- **Sealos AI 对话**：通过自然语言直接查看 Pod 事件、迁移日志与资源占用。
- **资源卡片**：实时查看 CPU/内存曲线，在控制台一键调整规格。

## 部署指南

1. 打开 [MonkeyAI 模板页面](https://sealos.cn/products/app-store/monkeyai) 并点击 **Deploy Now**（立即部署）。
2. 填写 `admin_email`（默认 `admin@baizhi.cloud`）与 `admin_password`（至少 12 个字符）。保持 `enable_s3_storage` 关闭可部署内置 RustFS 对象存储；开启则使用私有 Sealos `ObjectStorageBucket`。部署通常在 2-3 分钟内完成。
3. 打开 Sealos Canvas，确认 `<app-name>-pg` 状态为 `Running`、`<app-name>-pg-init` 与 `<app-name>-migrate` Job 为 `Completed`，且 `<app-name>`、`<app-name>-admin`、`<app-name>-anydoc`、`<app-name>-backend`（关闭 S3 开关时含 `<app-name>-rustfs`）均为 `1/1 Ready`。
4. 点击 **MonkeyAI** 应用卡片（或打开 `https://<app-host>.<Sealos domain>`）访问首页并点击 **登录**。

## 登录、成员添加与访问说明

MonkeyAI 的团队管理后台与个人 Web 工作台均需登录后使用：

- **访问入口**：
  - 官网首页：`https://<app-host>.<Sealos domain>/`
  - 登录页：`https://<app-host>.<Sealos domain>/login`
  - 团队管理后台：`https://<app-host>.<Sealos domain>/admin/`（默认跳转 `/admin/statistics/overview`）
  - 个人 Web 工作台：`https://<app-host>.<Sealos domain>/client`（经 `/client-login` 确认授权进入）
- **初始管理员凭据**：由部署时填写的 `admin_email`（默认 `admin@baizhi.cloud`）与 `admin_password`（至少 12 个字符）决定，镜像内置逻辑不含硬编码密码，仅在首次启动且 `users` 表为空时创建。
- **首次登录步骤**：
  1. 打开 `/login`，使用 `admin_email` 与 `admin_password` 登录。
  2. 选择 **团队管理后台**（`/admin/`）配置大模型、知识库、技能、专家、MCP 连接器、计费与系统设置，或选择 **个人工作台**（`/client`）并点击 **确认授权** 进入 Web 客户端。
  3. 顶部工具栏支持随时切换 10 种界面语言（简体中文、English、繁体中文、日本語、한국어、Español、Français、Deutsch、Русский、العربية）。
- **新增成员与自助注册设置**：
  - `/login` 页面默认关闭公开自助注册。
  - 管理员可在 **系统设置 → 成员与分组 → 添加成员** 中单个或批量创建成员账号（支持指定角色与分组）。
  - 若需开启邮箱验证码登录或按域名自动注册，请先在 **系统设置 → 其他 → 邮件设置** 配置 SMTP 发信参数，再在 **登录方式** 中开启邮箱验证码登录。同一页面也支持配置企业目录认证（LDAP）与 OAuth/OIDC 登录。
- **密码找回**：忘记管理员密码时，可在运行中的后端容器执行内置重置命令（打印 16 位新密码，并吊销该账号原有会话与 OAuth 凭据）：

```bash
kubectl -n <namespace> exec statefulset/<app-name>-backend -c <app-name>-backend -- /app/monkeyai-server reset
```

## 扩缩容

本模板中所有有状态组件均为单副本（`replicas: 1`、`minReplicas: "1"`、`maxReplicas: "1"`）：后端的运行身份与签名私钥保存在 `/app/runtime` 的 `ReadWriteOnce` 卷中，内置 RustFS 使用 `/data` 单盘 `ReadWriteOnce` 卷，KubeBlocks PostgreSQL 为单主实例。如需更大容量，请在 Sealos Canvas 中对各组件进行纵向扩容。

通过资源卡片按需调整规格：批量解析大型 Office/PDF 时上调 `<app-name>-anydoc` 内存；高并发模型代理或客户端连接时上调 `<app-name>-backend` CPU 与内存；知识库向量数据增长时扩容 `<app-name>-pg` 计算资源与磁盘。当 PostgreSQL、`/app/runtime` 或 RustFS `/data` 占用接近 `1Gi` 时可在存储管理中在线扩容；新建部署也可直接开启 `enable_s3_storage=true` 使用托管 Sealos `ObjectStorageBucket`。

## 故障排查

### 系统设置中的“测试已保存的连接”提示报错

- **现象**：点击 **系统设置 → 其他 → 客户端分发 → 对象存储 → 测试已保存的连接** 时，提示“非内置存储需设置 `MONKEYAI_CLIENT_DOWNLOAD_ROOT` 或配置第三方 OSS”。
- **处理**：应用核心资产、知识库文件、头像与资源包统一使用 `MONKEYAI_S3_*`（已由后端 `GET /readyz` 探针校验）。该按钮仅针对可选的“离线客户端安装包分发”存储桶。保持更新源为默认的 **厂商在线源** 即可正常使用；如需自托管离线客户端安装包，请单独配置支持公网 HTTPS 访问的存储桶与 `MONKEYAI_CLIENT_DOWNLOAD_ROOT`。

### 后端 Pod 卡在 `wait-for-migrations` 或就绪探针失败

- **现象**：`<app-name>-backend-0` 停留在 `Init:0/1` 或 `GET /readyz` 探针未通过。
- **处理**：依次检查 `<app-name>-pg` 是否处于 `Running`、`<app-name>-pg-init` 是否已执行 `CREATE EXTENSION IF NOT EXISTS vector;`、`<app-name>-migrate` 是否已完成全部 74 个迁移且 `dirty = false`。开启 `enable_s3_storage=true` 时核对 `object-storage-key` 与 `object-storage-key-<service-account>-<app-name>` Secret 是否存在；关闭时核对 `<app-name>-rustfs-0` 是否为 `1/1 Ready`。同时确认 `admin_password` 长度不少于 12 个字符（过短会导致 `config.Load` 直接退出）。

### 官方支持

- [MonkeyAI 产品文档](https://work.docs.baizhi.cloud/)
- [MonkeyAI GitHub Issues](https://github.com/chaitin/MonkeyAI/issues)
- [Sealos 文档](https://sealos.cn/docs)

## 许可证

MonkeyAI 基于 [GNU Affero General Public License v3.0 (AGPL-3.0)](https://github.com/chaitin/MonkeyAI/blob/v26122101/LICENSE) 开源发布。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
