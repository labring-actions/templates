# 在 Sealos 上部署和托管 Auto Ontology

Auto Ontology 是 NVIDIA 开源的企业级语义层平台，可基于数据库元数据自动生成并调和本体，通过 Web 与 API 服务 LLM 及智能体工作流。此 Sealos 模板部署 Auto Ontology v1.5.0，包含 Next.js 前端、FastAPI 后端、数据采集工作服务、Alembic/Prisma 迁移任务与启用了 `pgvector 0.8.0` 的 KubeBlocks PostgreSQL 16.4。

![Auto Ontology 设置界面](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/auto-ontology/website-screenshot.webp)

## 关于托管 Auto Ontology

本模板对齐 NVIDIA 官方 Kubernetes Helm Chart（`helm/auto-ontology`），将服务拆分为三个无状态工作负载并共享一个启用了 `pgvector` 的 PostgreSQL 数据库：Next.js 前端（`3000` 端口，Better Auth）、FastAPI 语义后端（`3001` 端口）以及采集服务（`3002` 端口）。独立的迁移 Job 分别维护 `public`（Alembic 版本 `9551aa9edbb4`）与 `frontend`（Prisma）两套 Schema，避免表结构冲突。

上游默认禁用自助注册。前端首次启动时会幂等创建引导管理员账号，邮箱取自输入项 `AUTO_ONTOLOGY_ADMIN_EMAIL`，密码取自自动生成的 24 位随机密钥 `AUTO_ONTOLOGY_ADMIN_PASSWORD`。目标数据库连接与可选的 NVIDIA NIM / OpenAI 兼容 API Key 可在部署时填入或在 **Settings** 页面配置。

## 常见使用场景

- **企业级语义层**：在分析型数据库之上统一管理业务术语、标签、规则与表间关系。
- **确定性 Text-to-SQL 上下文**：为 LLM 智能体与数据分析师提供可验证的元数据与语义检索依据。
- **协作式本体治理**：在同一自托管控制台中管理用户、用户组、SSO 单点登录与 API Token。
- **自动化元数据采集**：通过独立采集服务执行元数据抽取与 `pgvector` 向量索引。

## Auto Ontology 托管依赖

本模板自动部署 KubeBlocks PostgreSQL `16.4.0` 集群（由 `pg-init` 启用 `pgvector 0.8.0`）、Schema 迁移 Jobs、后端 API、采集服务、Next.js 前端、Service、HTTPS Ingress 与 Sealos App 入口。仅在使用对话追问消解、推理或向量化任务时需要配置可选的 `nvidia_api_key`。

### 部署依赖

- [Auto Ontology GitHub 仓库](https://github.com/NVIDIA/auto-ontology) - 上游源代码、Helm Chart 与发布版本
- [Auto Ontology 认证文档](https://github.com/NVIDIA/auto-ontology/blob/main/docs/authentication.md) - Better Auth 引导管理员、SSO 回调与 API Token 说明
- [Auto Ontology Helm Chart](https://github.com/NVIDIA/auto-ontology/tree/main/helm/auto-ontology) - 官方 Kubernetes 部署架构参考

## 实现细节

**架构组件：**

- **PostgreSQL（`-pg`）**：KubeBlocks `postgresql-16.4.0` 单副本集群，挂载 `1Gi` `openebs-backup` 持久卷，并配套 RBAC（`ServiceAccount`、`Role`、`RoleBinding`）。
- **数据库初始化 Job（`-pg-init`）**：创建 `auto_ontology` 数据库、启用 `vector` 扩展（`pgvector 0.8.0`）并准备 `frontend` 与 `vdb` Schema。
- **后端迁移 Job（`-backend-migrate`）**：运行 `nvcr.io/nvidia/auto-ontology:1.5.0 migrate`，将 Alembic 推进至 `9551aa9edbb4`（46 张 `public.*` 表）。
- **前端迁移 Job（`-frontend-migrate`）**：运行 `nvcr.io/nvidia/auto-ontology-frontend:1.5.0` 的 `sh prisma/migrate.sh`，创建 20 张 `frontend.*` 表。
- **采集服务（`-ingestion`）**：单副本 Deployment，监听 `3002` 端口（`args: ["ingestion_service"]`），启动前等待 `alembic_version='9551aa9edbb4'`。
- **后端 API（`-backend`）**：单副本 Deployment，监听 `3001` 端口（`args: ["server"]`），启动前等待 Alembic `9551aa9edbb4` 以及 Prisma `messages.target_db`、`conversation_analytics.target_db` 两列。
- **前端 Web UI（`auto-ontology`）**：单副本 Next.js 16.4.6 Deployment，监听 `3000` 端口，启动前等待 `frontend.user`，提供 `/login`、`/chat`、`/discovery`、`/terms`、`/analysis`、`/exploration`、`/data`、`/analytics` 与 `/settings`。
- **Service 与 Ingress**：为采集（`3002`）、后端（`3001`）和前端（`3000`）创建 ClusterIP Service；Sealos 托管的 HTTPS Ingress 将 `/` 路由至前端（`3000`），并注册 Sealos App 入口。

**配置：**

- **镜像**：`nvcr.io/nvidia/auto-ontology:1.5.0@sha256:19e158a8e997197628202c0cb61ef5ec4d31c67129e61f0effeecb63d13f09a0` 与 `nvcr.io/nvidia/auto-ontology-frontend:1.5.0@sha256:460639f3c300282280f1d8ca3d5a83a3557ea98fb3f12464a8918bb3165a0116`（`linux/amd64`）
- **端口**：前端 `3000`（经 HTTPS Ingress 对外），后端 `3001`（内网），采集 `3002`（内网）
- **公网与内网地址**：`APP_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`、`PYTHON_API_URL=http://<app>-backend.<ns>.svc.cluster.local:3001`、`INGESTION_SERVICE_URL=http://<app>-ingestion.<ns>.svc.cluster.local:3002`
- **认证**：`AUTH_SECRET`（48 位随机默认值）、`AUTO_ONTOLOGY_ADMIN_EMAIL`（必填输入，默认 `admin@example.com`）、`AUTO_ONTOLOGY_ADMIN_PASSWORD`（自动生成的 24 位随机密钥）
- **可选大模型密钥**：`nvidia_api_key` 注入 `NVIDIA_API_KEY` 与 `DEFAULT_MODELS_API_KEY`
- **数据库**：KubeBlocks `postgresql-16.4.0`（`auto_ontology` 库），通过 `secretKeyRef` 引用 `<app>-pg-conn-credential`
- **健康探针**：前端 `/api/health`（就绪/启动）与 `/`（存活）；后端 `/api/health` 与 `/api/health/live`；采集 `/health` 与 `/health/live`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 前端（`auto-ontology`） | 200m | 2 | 51Mi | 512Mi | - |
| 后端（`-backend`） | 100m | 1 | 102Mi | 1024Mi | - |
| 采集服务（`-ingestion`） | 100m | 1 | 51Mi | 512Mi | - |
| PostgreSQL（`-pg`） | 50m | 500m | 51Mi | 512Mi | 1Gi |
| 初始化与等待容器 | 50m | 500m | 12Mi | 128Mi | - |
| 迁移任务（`-backend-migrate`、`-frontend-migrate`） | 100m | 1 | 51Mi | 512Mi | - |

在 Sealos Cloud 线上实测通过了数据库迁移（`vector 0.8.0`、`9551aa9edbb4` 共 46 张 `public.*` 表、20 张 `frontend.*` 表）、`/api/health`（`200`）、未授权 `/api/terms`（`401`）、缺失路由 `404`、Better Auth 管理员登录（`/login` -> `/chat`）以及 `/data`、`/settings/connections`、`/discovery` 页面核验；60 秒稳定性观察显示前端内存 `164.5Mi`（CFS 限流 `4/69 = 5.8%`，1 核下曾达 `42.9%`），后端内存 `429.5Mi`（CFS 限流 `22/326 = 6.7%`，由 `512Mi` 升至 `1024Mi`），采集服务内存 `213.8Mi`（CFS 限流 `6/911 = 0.66%`），全程 0 次 OOM、0 次重启。

## 为什么在 Sealos 上部署 Auto Ontology？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将容器部署、公网访问、持久化存储与运维统一在同一界面。在 Sealos 上部署 Auto Ontology 可获得：

- **一键部署**：自动完成含 `pgvector` 的 KubeBlocks PostgreSQL、迁移任务与前后端/采集三服务编排。
- **按量计费**：按实测最低稳态档位运行，执行大规模元数据采集时按需弹性升配。
- **自动 HTTPS 与认证域名对齐**：自动注入 `APP_URL` 与 TLS 证书，确保会话 Cookie 与 CSRF 校验开箱可用。
- **持久化托管数据库**：本体数据、对话记录、账号权限与向量索引保存在可备份的 KubeBlocks PostgreSQL 中。
- **Canvas 与 AI 对话运维**：在 Sealos Canvas 或 AI 对话中随时读取 `AUTO_ONTOLOGY_ADMIN_PASSWORD`、排查日志与调整资源。

## 部署指南

1. 打开 [Auto Ontology 模板](https://sealos.cn/products/app-store/auto-ontology)，点击 **立即部署**（Deploy Now）。
2. 确认自动生成的应用名称、公网域名、`admin_email`（默认 `admin@example.com`）与可选 `nvidia_api_key`，开始部署。
3. 等待 2-3 分钟（冷节点首次拉取 NVIDIA 镜像约需 3-5 分钟），直至 Sealos Canvas 中 PostgreSQL、迁移任务、采集、后端与前端全部就绪。
4. 在 Sealos Canvas 前端工作负载的 **环境变量** 面板获取自动生成的 `AUTO_ONTOLOGY_ADMIN_PASSWORD`，然后打开公网 HTTPS 地址登录。

## 登录与访问

Auto Ontology 禁用自助注册，前端启动时会根据环境变量自动创建引导管理员：

1. 在 **Sealos Canvas** 打开主 `auto-ontology` Deployment -> **环境变量**，复制 `AUTO_ONTOLOGY_ADMIN_PASSWORD`。
2. 打开 `https://<app_host>.<domain>`（自动 `307` 跳转至 `/login?next=%2F`）。
3. 输入 `admin_email`（默认 `admin@example.com`）与上一步复制的密码，点击 **Sign in**。
4. 登录后进入 `/chat`。可在 **Settings -> Connections** 添加数据库连接，或在 **Settings -> Users / Groups / Single Sign-On** 邀请成员与配置 SSO（回调地址 `<APP_URL>/api/auth/sso/callback`）。
5. **未授权响应**：未携带会话 Cookie 或 `x-api-key` 请求 `/api/terms` 等接口返回 HTTP `401`；`/api/health` 返回 `200 {"status":"ok","postgres":{"status":"ok"}}`。
6. **密码找回与轮换**：`seed-admin` 在前端每次启动时都会重新写入 `AUTO_ONTOLOGY_ADMIN_PASSWORD`；在 Sealos Canvas 修改该环境变量并重启前端 Deployment 即可重置管理员密码。

## 扩缩容

建议个人与小团队保持 PostgreSQL 为 `1` 副本（`1Gi` `ReadWriteOnce` 持久卷），前端、后端与采集服务保持 `1` 副本运行。数据规模增大或并发语义查询增多时，可在 Sealos Canvas 资源卡片中纵向升配（例如后端 `2 CPU / 2048Mi`、前端 `2 CPU / 1024Mi`），并在存储面板按向量数据增长扩容 PostgreSQL 持久卷。

## 故障排查

### 后端日志出现 `NON_REASONING_API_KEY is not set` 或 `No connections configured`

这是未配置大模型密钥和数据库连接时的正常提示。部署时填入 `nvidia_api_key`（或后续补充模型凭证），并在 **Settings -> Connections** 添加目标数据库即可消除。

### 首次启动时前后端停留在 `PodInitializing`

初始化容器会依次等待 `pg-init`、后端迁移（`public.alembic_version='9551aa9edbb4'`）以及前端迁移（`frontend.user` 及 `messages.target_db`、`conversation_analytics.target_db` 两列）。冷节点拉取 `nvcr.io/nvidia/auto-ontology:1.5.0`（351 MB）约需 3-5 分钟；若持续未完成，请在 Sealos Canvas 查看迁移 Job 日志。

### 获取帮助

- [Auto Ontology 文档中心](https://github.com/NVIDIA/auto-ontology/tree/main/docs)
- [Auto Ontology GitHub Issues](https://github.com/NVIDIA/auto-ontology/issues)

## 许可证

本 Sealos 模板遵循模板仓库许可证发布。上游 Auto Ontology 采用 Apache-2.0 许可证开源。
