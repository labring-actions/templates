# 在 Sealos 上部署和托管 CaseCite

CaseCite 是一款开源、可自托管的法律 RAG 判例检索与文档分析平台，集成 OCR、引用核查、合同审查、文书起草、表格提取、工作流与内置 Word 插件。本 Sealos 模板部署 CaseCite（`ghcr.io/thomasunise/casecite:bf235d45389a30670c32a12fcdfbd32204ca814e`），配套 KubeBlocks PostgreSQL `16.4.0`（使用非超级用户角色 `casecite_app` 强制执行行级安全策略 RLS）、KubeBlocks Redis `7.2.7`（`noeviction`）以及挂载在 `/app/data` 的 `1Gi` `ReadWriteOnce` 持久化卷。

![CaseCite GitHub 仓库首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/casecite/website-screenshot.webp)

## 关于 CaseCite 托管

CaseCite 在单个镜像中封装了 nginx 前端与 FastAPI/Uvicorn 后端，通过 `80` 端口对外提供 Web 工作台、`/addin/` 路径的 Word 插件窗格以及 `/api/v1/*` 接口。每次冷启动时，`start.sh` 会修复 `/app/data` 目录权限、通过 `gosu` 降权至 `appuser` 运行 Alembic 数据库迁移、预置条款情报规则，并校验 PostgreSQL 行级安全（RLS）已启用。

在生产模式下，CaseCite 拒绝以 PostgreSQL 超级用户连接，并强制要求安全密钥与 `ALLOWED_HOSTS`、`TRUSTED_PROXIES`。本模板自动生成 `SECRET_KEY`、`ENCRYPTION_SALT` 与 `AUDIT_HMAC_KEY`，通过幂等 `pg-init` Job 创建 `casecite` 数据库和非超级用户角色 `casecite_app`（`NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`），在隔离集群网络内使用 `DB_SSL=internal` 连接，并为 kubelet 的 `startupProbe`、`readinessProbe` 与 `livenessProbe` 注入 `Host: ${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 请求头以通过 `TrustedHost` 校验。

为防止全新实例被抢注，模板默认关闭自助注册（`ALLOW_REGISTRATION=false`），注册首个管理员账号必须提供部署时填写的 `registration_bootstrap_token`。登录后可在 **Settings** 中按需配置自备的 LLM 与 Embedding 提供商密钥（OpenAI、Anthropic、Voyage 或任意 OpenAI 兼容接口）。

## 常见使用场景

- **案件研究与文档分析**：上传 PDF 文档（内置 Tesseract OCR），基于持久化 ChromaDB（`/app/data/chroma`）与 PostgreSQL 进行带引用的问答检索。
- **合同审查与修订**：对照内置条款情报规则（首次启动预置 32 条规范条款、24 条规则、104 项核查要点）审查、比对与修订合同。
- **表格审查与多步工作流**：跨多份合同批量提取结构化字段，并编排带审计日志的标准化法务工作流。
- **Microsoft Word 插件协作**：直接加载 `/addin/` 静态窗格与 `/api/v1/addin/manifest.xml` 清单文件接入 Word 桌面端。

## CaseCite 托管依赖

### 部署依赖

- [CaseCite GitHub 仓库](https://github.com/thomasunise/casecite)
- [CaseCite 部署指南](https://github.com/thomasunise/casecite/blob/main/docs/deployment.md)
- [CaseCite 环境变量参考](https://github.com/thomasunise/casecite/blob/main/.env.example)
- [CaseCite Coolify Compose 参考](https://github.com/thomasunise/casecite/blob/main/docker-compose.yml)

## 实现细节

**架构组件：**

- **StatefulSet（`${{ defaults.app_name }}`）**：单副本一体化 CaseCite 容器（nginx 监听 `80` 端口并将 `/api/*` 反向代理至以 `appuser` 运行的 Uvicorn `127.0.0.1:8000`），内置 `wait-for-pg` 初始化容器等待 `casecite_app` 可连通后启动。
- **KubeBlocks PostgreSQL 集群（`${{ defaults.app_name }}-pg`）**：托管 `postgresql-16.4.0` 单副本数据库，由 KubeBlocks 自动管理最小权限 Pod RBAC，并使用 `openebs-backup` 上的 `1Gi` `ReadWriteOnce` 数据卷。
- **KubeBlocks Redis 集群（`${{ defaults.app_name }}-redis`）**：托管 `redis-7.2.7` 复制集群（`redis` + `redis-sentinel`，实测 `maxmemory-policy: noeviction`，保障令牌吊销与锁定计数可靠性），由 KubeBlocks 自动管理 Pod RBAC，并使用 `1Gi` `ReadWriteOnce` 数据卷。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：使用 `postgres:16.4-alpine` 幂等创建 `casecite` 数据库以及拥有该库和 `public` schema 的非超级用户角色 `casecite_app`（`NOSUPERUSER NOBYPASSRLS`）。
- **持久化存储卷（`vn-appvn-data`）**：挂载于 `/app/data` 的 `1Gi` `ReadWriteOnce` PVC，保存加密上传文件、嵌入式 ChromaDB 向量库、审计日志与用户配置。
- **Service（`${{ defaults.app_name }}`）**：`ClusterIP` 服务，将端口 `80` 转发至容器端口 `http`（`80`）。
- **Ingress（`${{ defaults.app_name }}`）**：公网 HTTPS Ingress，自动签发 TLS 证书，请求体上限 `32m`（Sealos 标准默认值，上传大体积 PDF 可在控制台上调），超时 `300s`。
- **App CR（`${{ defaults.app_name }}`）**：在 Sealos 工作台注册指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 的应用卡片。

**配置：**

- **镜像**：`ghcr.io/thomasunise/casecite:bf235d45389a30670c32a12fcdfbd32204ca814e@sha256:2b2a2e74141e02d8a8435b0b74c1e0798bea51948ba1350b9150d9246f73b5f3`（`amd64`，压缩体积约 277 MB）与辅助镜像 `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`（`IfNotPresent`）。
- **必填输入**：`registration_bootstrap_token`，用于保护首次调用 `/api/v1/auth/register` 注册管理员账号。
- **自动生成密钥**：`SECRET_KEY`（64 位）、`ENCRYPTION_SALT`（32 位）与 `AUDIT_HMAC_KEY`（64 位）在首次部署时自动生成；请保持稳定以确保已加密上传文件、API 密钥和审计链持续可读。
- **数据库与缓存连接**：`PG_HOST`、`PG_PORT` 与 `PG_PASSWORD` 引自 `${{ defaults.app_name }}-pg-conn-credential`，拼装 `DATABASE_URL=postgresql+asyncpg://casecite_app:$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/casecite` 并设置 `DB_SSL=internal`；`REDIS_PASSWORD` 引自 `${{ defaults.app_name }}-redis-redis-account-default`，拼装 `REDIS_URL=redis://default:$(REDIS_PASSWORD)@$(REDIS_HOST):$(REDIS_PORT)/0`。
- **安全配置**：`ENVIRONMENT=production`、`DEBUG=false`、`ALLOW_REGISTRATION=false`、`DISK_ENCRYPTION_ACKNOWLEDGED=true`、`CORS_ORIGINS=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`、`ALLOWED_HOSTS=${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`、`TRUSTED_PROXIES=127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16`。
- **健康探针**：在 `GET /health` 上配置带 `Host: ${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 请求头的 `startupProbe`（`300s` 预算）、`readinessProbe` 与 `livenessProbe`。
- **持久化**：`/app/data`（`1Gi` `ReadWriteOnce`）、PostgreSQL `data`（`1Gi` `ReadWriteOnce`，初始化 35 张表）及 Redis `data`（每组件 `1Gi` `ReadWriteOnce`）。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| CaseCite（`${{ defaults.app_name }}`） | 100m | 1 | 51Mi | 512Mi | `1Gi` ReadWriteOnce 挂载至 `/app/data`（`ephemeral-storage` `256Mi` / `1Gi`） |
| 初始化容器（`wait-for-pg`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 数据库初始化 Job（`${{ defaults.app_name }}-pg-init`） | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL（`${{ defaults.app_name }}-pg`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |
| Redis（`${{ defaults.app_name }}-redis` `redis`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |
| Redis Sentinel（`${{ defaults.app_name }}-redis` `redis-sentinel`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |

Sealos 线上实测（2026-12-23）：初始 `1 CPU / 1024Mi` 稳态内存 `267.1-269.1MiB`，冷启动节流 `7/248`（稳态后新增节流 `0` 次），零 OOMKilled、零重启。收紧至 `1 CPU / 512Mi`（请求 `100m / 51Mi`）后，稳态内存 `239.2-239.7MiB`，冷启动节流 `11/112`，10 秒复测新增节流 `0` 次，零 OOMKilled、零重启。

## 为什么在 Sealos 上部署 CaseCite？

- **一键部署安全底座**：同时创建 CaseCite、启用非超级用户 RLS 角色的 KubeBlocks PostgreSQL `16.4.0`、Redis `7.2.7`（`noeviction`）、持久化存储、HTTPS Ingress 与应用卡片。
- **开箱即用数据库行级安全**：初始化 Job 自动创建 `casecite_app`（`NOSUPERUSER NOBYPASSRLS`），默认启用多用户数据隔离。
- **按需弹性计费**：从精简的 `1 CPU / 512Mi` 基线起步，仅在高负载 OCR 或批量表格审查时按需扩容。
- **持久化存储**：Pod 重建后完整保留上传文档、ChromaDB 向量库、审计日志与数据库记录。
- **自动 HTTPS**：为 React 前端、API 与 Word 插件清单提供托管 TLS 证书。
- **Canvas 可视化运维**：在控制台直接配置 AI 提供商密钥、调整上传体积上限、重启服务与扩容卷容量。
- **Kubernetes 可观测性**：在隔离命名空间内查看初始化 Job、PostgreSQL/Redis 状态、事件与结构化 JSON 日志。
- **Sealos AI 对话**：排障时直接让内置助手检查 Alembic 迁移、探针响应或 Redis 淘汰策略。

## 部署指南

1. 打开 [CaseCite 模板页面](https://sealos.io/products/app-store/casecite)，点击 **Deploy Now**（立即部署）。
2. 填写强引导令牌 `registration_bootstrap_token`（必填）。镜像拉取、PostgreSQL 与 Redis 启动、角色初始化、Alembic 迁移及规则预置通常在 2-3 分钟内完成。
3. 打开 Sealos Canvas，确认 `${{ defaults.app_name }}-pg` 与 `${{ defaults.app_name }}-redis` 为 `Running`、`${{ defaults.app_name }}` 为 `1/1 Ready`，PVC `vn-appvn-data-<app-name>-0` 为 `Bound`。
4. 点击 **CaseCite** 应用卡片（或访问 `https://<app-host>.<Sealos domain>`），确认页面正常加载。

## 首次管理员注册与登录

- **访问入口**：`https://<app-host>.<Sealos domain>`
- **凭据来源**：镜像无默认账号。首个注册的用户自动成为管理员，注册请求必须携带部署时设置的 `registration_bootstrap_token`。
- **首登步骤**：
  1. 按官方文档通过带 CSRF 校验的 API 注册首个管理员账号：
     ```bash
     DOMAIN="<app-host>.<Sealos domain>"
     CSRF=$(curl -s -c /tmp/casecite.jar "https://$DOMAIN/api/v1/csrf-token" \
       | python3 -c 'import sys, json; print(json.load(sys.stdin)["csrf_token"])')
     curl -s -b /tmp/casecite.jar -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \
       -d '{"email":"admin@example.com","name":"Admin","password":"<12位以上，含大小写字母、数字与符号>","bootstrap_token":"<registration_bootstrap_token>"}' \
       "https://$DOMAIN/api/v1/auth/register"
     rm -f /tmp/casecite.jar
     ```
  2. 打开 `https://<app-host>.<Sealos domain>`，使用该邮箱和密码登录。
  3. 依次访问 **Matter Strategy**（`/research`）、**Contracts**（`/contracts`）、**Drafting**（`/drafting`）、**Tabular Review**（`/review-tables`）、**Workflows**（`/workflows`）与 **Case Lookup**（`/tools/case-lookup`）；按需在 **Settings** 中添加 LLM 与 Embedding API 密钥。
- **预期未鉴权响应**：`GET /` 与 `GET /health` 返回 `HTTP 200`；未鉴权请求 `GET /api/v1/documents` 返回 `HTTP 401`；缺失静态资源返回 `HTTP 404`；使用错误引导令牌或重复自助注册均返回 `HTTP 403`。

## 扩缩容

CaseCite 以 **1 副本** StatefulSet 运行（`UVICORN_WORKERS=1`），因为嵌入式 ChromaDB 使用单进程 SQLite 存储并挂载在 `ReadWriteOnce` 的 `/app/data` 卷上。如未切换至外部向量库（`VECTOR_DB=pinecone`），请保持应用副本数为 1。

如需提升 OCR 速度或并发审查能力，可在 Sealos Canvas 中上调 StatefulSet 的 CPU 与内存限制；当文档与向量数据超过 `1Gi` 时，可在线扩容 `/app/data` PVC 与 PostgreSQL `data` PVC，既有数据会完整保留。

## 故障排查

### 移除探针 `Host` 请求头后启动探针返回 `HTTP 400`

- **现象**：删除 `startupProbe`、`readinessProbe` 或 `livenessProbe` 上的 `httpHeaders` 后，kubelet 探针失败并记录 `GET /health HTTP/1.0 400`。
- **处理**：请保留三个 HTTP 探针上的 `Host: ${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 请求头，确保 FastAPI 的 `TrustedHost` 中间件匹配 `ALLOWED_HOSTS`。

### 日志出现 `GET /api/v1/auth/azure/config` 返回 `HTTP 503`

- **现象**：打开登录页时日志记录一次 `HTTP 503 Azure AD not configured`。
- **处理**：未配置可选的 Azure AD SSO 变量（`MICROSOFT_CLIENT_ID`、`MICROSOFT_CLIENT_SECRET`、`MICROSOFT_TENANT_ID`）时属于预期行为，不影响本地密码登录。

### 上传超过 32 MB 的 PDF 返回 `HTTP 413`

- **现象**：较大的扫描版 PDF 在到达 CaseCite 前被 Ingress 拦截。
- **处理**：CaseCite 应用自身支持最大 100 MB 上传，模板采用 Sealos Ingress 标准默认上限 `nginx.ingress.kubernetes.io/proxy-body-size: 32m`；如需上传更大文件，请在 Sealos Canvas 中将该注解上调至 `100m`。

### 官方支持

- [CaseCite GitHub Issues](https://github.com/thomasunise/casecite/issues)
- [CaseCite 官方文档](https://github.com/thomasunise/casecite/tree/main/docs)

## 许可证

CaseCite 基于 [Apache 2.0 许可证](https://github.com/thomasunise/casecite/blob/main/LICENSE) 开源发布。
