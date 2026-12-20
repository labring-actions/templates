# 在 Sealos 上部署和托管 Certo

Certo 是一个自托管的 Open Badges 3.0 与 W3C 可验证凭证平台，包含 Strapi 5 后端、Nuxt 3 前端、PostgreSQL 或 SQLite 持久化、本地或 S3 兼容上传、加密签发、公开验证与撤销能力。

![Certo 官网概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/certo/website-screenshot.webp)

## 关于 Certo 托管

此 Sealos 模板将固定版本的 `ghcr.io/schroedinger-hat/certo-frontend:v1.0.0@sha256:30101196550e8a8e36a016eb800c37f6703d4a8cb1ce935e39a1d1d195b164cc` 镜像部署为一个加固的 Deployment，并将固定版本的 `ghcr.io/schroedinger-hat/certo-backend:v1.0.0@sha256:b20250892ed88faaddcbcebda9fd7543bf2562765a46147e92790b098e8db74d` 镜像部署为一个加固的 StatefulSet。后端在 Node.js `22.23.2` 上运行 Strapi `5.15.0`，前端运行 Nuxt 3 应用。一个公网 HTTPS Ingress 在同一个生成的主机名下暴露浏览器应用、Strapi Admin、REST API、上传文件与验证路由。

两个布尔输入决定持久化拓扑。`use_postgresql` 默认值为 `true`，会创建单副本 KubeBlocks PostgreSQL `16.4.0` Cluster、幂等创建 `certo` 数据库的 `pg-init` Job，以及 `wait-for-postgres` 初始化容器。将 `use_postgresql=false` 后，后端改用持久化应用卷上的 `/app/.tmp/data.db` SQLite 数据库，并省略 PostgreSQL Cluster、Job 与依赖初始化容器。`enable_s3_storage` 默认值为 `false`，上传文件保存在 `1Gi` 卷的 `/app/public/uploads`；设为 `true` 后，模板创建以 `app_name` 命名的 `publicRead` Sealos `ObjectStorageBucket`，并省略上传卷。

由于模板设置 `NODE_ENV=production`，Certo 会跳过开发模式的种子数据，不会预置管理员账号。部署者在 `/admin` 注册首个 Strapi 管理员，在 Strapi Content Manager 创建并发布 Issuer Profile 与 Achievement，然后使用前端注册、签发、控制台和验证流程。2026-12-21 的线上验证覆盖默认 PostgreSQL 与本地存储分支、S3 分支、SQLite 分支，包括管理员登录、用户注册、Issuer Profile 与 Achievement 创建、单条与批量签发、索引递增、加密验证、撤销、上传文件 SHA-256 校验，以及 Pod 替换后的持久化。

## 常见使用场景

- **课程与工作坊证书**：在一个自托管门户中创建成就定义，并向学员签发可验证的结业凭证。
- **会议与社区徽章**：为演讲者、志愿者、贡献者和活动参与者提供可公开验证的徽章。
- **企业培训与技能记录**：管理内部认证、职业发展成果和支撑材料。
- **开源贡献认可**：发布可移植的 Open Badges 3.0 凭证，供贡献者展示与分享。
- **会员与协会凭证**：签发可续期、可撤销并支持公开验证的会员证书。
- **标准合规凭证实验环境**：验证 OBv3、Ed25519 证明、状态列表撤销、外部凭证验证以及数据导入导出。

## Certo 托管依赖

- 一个具备足够容量的 Sealos 命名空间，用于运行一个前端 Deployment、一个后端 StatefulSet 与持久化存储。默认分支还会创建单副本 KubeBlocks PostgreSQL `16.4.0`、一个 `pg-init` Job 与 PostgreSQL RBAC 资源。
- 默认托管 PostgreSQL 数据库与后端临时存储，或使用仅包含持久化应用卷的 SQLite 模式。PostgreSQL 模式使用一个 `1Gi` 数据库卷；两种模式都使用一个 `1Gi` `/app/.tmp` 卷。
- `enable_s3_storage=false` 时，本地上传使用 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷。S3 模式改为创建 `publicRead` 的 `ObjectStorageBucket`。
- 一个带 TLS 终结的生成公网 HTTPS 主机名。根路径 Ingress 将 `/` 路由到前端，并将 `/api`、`/admin`、`/uploads` 与 Strapi 支持路径路由到后端。
- 使用 Sealos 对象存储上传或读取对象时需要出站 HTTPS 访问。核心签发与验证流程无需外部数据库、缓存、邮件服务或身份提供商。
- 用于凭证通知邮件、密码找回和管理员密码重置的可选 SMTP 凭据。模板本身不包含 SMTP 服务。
- 运维方备份 PostgreSQL 或 SQLite 数据、启用时的本地上传目录与后端兼容 ConfigMap。启用 S3 模式时，公开桶另行保存上传媒体。

### 部署依赖

- [Certo 官方网站](https://certo.schroedinger-hat.org) — 托管产品概览与凭证平台入口。
- [Certo GitHub 仓库](https://github.com/Schroedinger-Hat/certo) — 源代码、发布版本、Issue 与文档。
- [Certo v1.0.0 发布源码树](https://github.com/Schroedinger-Hat/certo/tree/v1.0.0) — 固定镜像与兼容层所使用的上游源码。
- [官方 Docker Compose 文件](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docker-compose.yml) — 上游前端、后端、PostgreSQL 与开发邮件拓扑。
- [Certo 自托管指南](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docs/self-hosting.md) — CORS、持久化、S3、备份、恢复、数据迁移与 Webhook 说明。
- [Certo Kubernetes 与 Helm 指南](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docs/kubernetes.md) — 上游 Helm 值、探针、扩缩容约束与镜像配置。
- [Certo 架构文档](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docs/architecture.md) — 前端、Strapi 后端、数据库、签名与请求流程。
- [Certo Open Badges 实现](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docs/open-badges.md) — OBv3 序列化、Ed25519 签名、验证与撤销行为。
- [Open Badges 3.0 规范](https://www.imsglobal.org/spec/ob/v3p0/) — IMS Global 凭证格式与成就模型。
- [W3C 可验证凭证数据模型](https://www.w3.org/TR/vc-data-model/) — Certo 使用的 W3C 凭证数据模型。
- [Certo GitHub Issues](https://github.com/Schroedinger-Hat/certo/issues) — 上游问题与支持入口。
- [Certo AGPL-3.0 许可证](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/LICENSE) — 完整上游许可证文本。

## 实现细节

**架构组件：**

- **Template CR（`Template/certo`）**：声明 `Certo` 标题、官方网站 `https://certo.schroedinger-hat.org`、GitHub 仓库、作者 `Schroedinger Hat`、中英文描述、Logo、截图、中英文 README 链接、`tool` 分类，以及 `app_name`、`app_host`、`jwt_secret`、`admin_jwt_secret`、`app_keys`、`api_token_salt`、`transfer_token_salt` 与 `encryption_key` 的生成值。它提供默认 `'true'` 的 `use_postgresql` 和默认 `'false'` 的 `enable_s3_storage`。
- **条件对象存储（`ObjectStorageBucket/${{ defaults.app_name }}`）**：在 `enable_s3_storage=true` 时创建，策略为 `policy: publicRead`，带有实例标签，供 Strapi 将上传文件存入生成的 Sealos 桶。
- **条件本地存储标记（`ConfigMap/${{ defaults.app_name }}-storage-mode`）**：在 `enable_s3_storage=false` 时创建，记录 `storageMode: local`，让本地上传分支在部署拓扑中保持明确。
- **后端兼容 ConfigMap（`ConfigMap/${{ defaults.app_name }}-backend`）**：以只读方式覆盖固定后端镜像中的五个文件：幂等 `profiles.owner_id` 迁移、权限初始化、撤销列表服务、凭证服务与服务器入口 Hook。这些文件让 `v1.0.0` 镜像具备多租户所有权检查、撤销状态列表更新与权限初始化能力。
- **PostgreSQL RBAC（`${{ defaults.app_name }}-pg`）**：仅在 PostgreSQL 模式创建。命名空间级的 ServiceAccount、Role 与 RoleBinding 带有 KubeBlocks 调谐所需的标签。
- **KubeBlocks PostgreSQL Cluster（`${{ defaults.app_name }}-pg`）**：在 `use_postgresql=true` 时创建，采用 `postgresql-16.4.0`，运行一个 `postgresql` 副本，启用按主机名的 Preferred Pod 反亲和、`SharedNode` 租户策略、`terminationPolicy: Delete`、`disableExporter: true`，并在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce `data` 卷。它保存 Profile、Achievement、Credential、用户、签发者密钥、撤销列表、审计记录与上传元数据。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：在 PostgreSQL 模式运行。它使用 `public.ecr.aws/docker/library/postgres:16.4-alpine`，以 UID/GID `70:70` 身份最多等待 PostgreSQL 480 秒，并在缺失时幂等创建 `certo` 数据库；配置 `activeDeadlineSeconds: 900`、`backoffLimit: 8` 与 `ttlSecondsAfterFinished: 300`。
- **后端 StatefulSet（`${{ defaults.app_name }}-backend`）**：以单副本运行固定后端镜像，使用 UID/GID `1000:1000`，监听端口 `1337`。PostgreSQL 模式包含 `wait-for-postgres` 初始化容器，最多等待 360 秒确认 `certo` 数据库可连接。该 StatefulSet 挂载兼容 ConfigMap 与 `/app/.tmp` 卷，本地模式增加 `/app/public/uploads` 卷，并让所有探针调用 `GET /api/health`。
- **后端 Service（`${{ defaults.app_name }}-backend`）**：ClusterIP Service 暴露端口 `1337`，供前端及路由到 Strapi 的 Ingress 路径访问。
- **前端 Deployment（`${{ defaults.app_name }}`）**：以单副本运行固定 Nuxt 镜像，使用 UID/GID `1001:1001`，监听端口 `3000`。它通过 `NUXT_PUBLIC_API_URL` 与 `NUXT_PUBLIC_WEBSITE_URL` 接收生成的公网 HTTPS URL，并在命名端口 `http` 上探测 `GET /`。
- **前端 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露端口 `80`，转发到 Deployment 的命名端口 `http`（`3000`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：将同一 HTTPS 主机在 `/` 路由到前端，并将 `/api`、`/admin`、`/uploads`、`/content-manager`、`/content-type-builder`、`/upload`、`/users-permissions`、`/i18n`、`/email` 与 `/documentation` 路由到后端。它启用 HTTP 跳转 HTTPS、使用 `${{ SEALOS_CERT_SECRET_NAME }}`、允许 `32m` 请求体、设置 `64k` 缓冲区、配置 300 秒代理超时，并缓存 JS、CSS、GIF、JPEG 与 PNG 响应 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Certo` 的 `link` App，使用 `displayType: normal`、生成 HTTPS URL 与模板 Logo，使其出现在 Launchpad、Desktop 与 Canvas。
- **持久化卷**：PostgreSQL 模式创建一个 `1Gi` 数据库卷。所有模式都创建一个 `1Gi` `/app/.tmp` 卷用于 Strapi 运行数据，并在 SQLite 模式保存 `/app/.tmp/data.db`。本地上传模式增加一个 `1Gi` `/app/public/uploads` 卷；S3 模式以 `ObjectStorageBucket` 替代上传卷。
- **运行时清单**：PostgreSQL 与本地模式包含一个前端 Deployment、一个带初始化容器的后端 StatefulSet、一个 PostgreSQL Cluster、一个 `pg-init` Job、PostgreSQL RBAC、两个 Service、一个 Ingress、一个 App 与三个 `1Gi` 卷。SQLite 与本地模式移除 PostgreSQL 资源并保留两个卷。S3 模式移除上传卷并增加一个对象存储桶。

**配置：**

- **固定镜像**：前端使用 `ghcr.io/schroedinger-hat/certo-frontend:v1.0.0@sha256:30101196550e8a8e36a016eb800c37f6703d4a8cb1ce935e39a1d1d195b164cc`；后端使用 `ghcr.io/schroedinger-hat/certo-backend:v1.0.0@sha256:b20250892ed88faaddcbcebda9fd7543bf2562765a46147e92790b098e8db74d`；PostgreSQL 辅助容器使用 `public.ecr.aws/docker/library/postgres:16.4-alpine`；KubeBlocks 使用 `postgresql-16.4.0`。
- **生成名称与公网源**：`app_name` 与 `app_host` 默认值为 `certo-${{ random(8) }}`。`PUBLIC_URL`、`FRONTEND_URL`、`CORS_ALLOWED_ORIGINS`、`NUXT_PUBLIC_API_URL`、`NUXT_PUBLIC_WEBSITE_URL`、Ingress 主机、TLS 主机与 App URL 均使用 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。
- **生成密钥**：`jwt_secret`、`admin_jwt_secret`、`app_keys`、`api_token_salt` 与 `transfer_token_salt` 使用 `${{ random(64) }}`；`encryption_key` 使用 32 字节随机数据的 Base64 编码。`ENCRYPTION_KEY` 加密每个签发者的 Ed25519 签名密钥，恢复数据库时需保留原部署值。
- **数据库输入**：`use_postgresql` 是默认 `'true'` 的布尔输入。PostgreSQL 模式设置 `DATABASE_CLIENT=postgres`、`DATABASE_NAME=certo`，并从 `${{ defaults.app_name }}-pg-conn-credential` 读取主机、端口、用户名与密码。设为 `'false'` 时设置 `DATABASE_CLIENT=sqlite` 与 `DATABASE_FILENAME=.tmp/data.db`。
- **对象存储输入**：`enable_s3_storage` 是默认 `'false'` 的布尔输入。本地模式设置 `UPLOAD_PROVIDER=local` 并挂载 `/app/public/uploads`。S3 模式设置 `UPLOAD_PROVIDER=s3`、`S3_REGION=us-east-1`、`S3_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`、`S3_FORCE_PATH_STYLE=true` 与 `S3_ACL=public-read`，并从 Sealos 对象存储 Secret 读取凭据与桶名。
- **后端运行时**：设置 `NODE_ENV=production`、`HOST=0.0.0.0`、`PORT=1337`，由单个 Ingress 代理 Strapi。生产模式跳过开发种子账号，因此不存在默认管理员。
- **前端运行时**：设置 `NODE_ENV=production`、`HOST=0.0.0.0`、`PORT=3000`、`NITRO_HOST=0.0.0.0` 与 `NITRO_PORT=3000`。模板默认关闭外部分析。
- **健康探针**：前端启动、就绪与存活探针调用 `GET /`；后端探针调用 `GET /api/health` 检查数据库连通性。启动探针每 5 秒执行，失败阈值 60；就绪探针每 10 秒执行，阈值 6；存活探针每 30 秒执行，阈值 3。这为 Node.js 与 Strapi 初始化提供 300 秒启动窗口。
- **公网与内部路由**：`/` 提供 Nuxt 应用；`/login`、`/register`、`/dashboard`、`/issue`、`/profile`、`/verify`、`/forgot-password`、`/reset-password` 与 `/get-started` 提供浏览器流程。`/api/health` 为公开接口；`/api/*` 提供 Strapi REST 端点；`/admin` 提供 Strapi Admin；`/uploads/*` 提供本地上传文件；`/content-manager`、`/content-type-builder`、`/upload`、`/users-permissions`、`/i18n`、`/email` 与 `/documentation` 暴露 Strapi 管理与插件路由。
- **挂载的兼容层**：ConfigMap 文件修复旧数据升级时的 `profiles.owner_id` 结构，初始化公开与认证权限，同步撤销状态列表索引，并保留前端使用的租户所有权检查。
- **上传与邮件**：上传通过 Strapi 上传提供器处理。本地模式将文件保存到 `/app/public/uploads` 并通过 `/uploads` 提供访问；S3 模式将对象存入生成的桶并返回桶 URL。模板未配置 SMTP 变量；凭证通知与密码重置邮件需要在后端 StatefulSet 上由运维方提供 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USERNAME`、`SMTP_PASSWORD`、`SMTP_FROM`、`SMTP_SECURE` 与 `SMTP_REQUIRE_TLS`。
- **运行时安全**：前端、后端、`pg-init` 与 `wait-for-postgres` 均以非 root 运行；不需要访问 Kubernetes API 的容器禁用 ServiceAccount Token 自动挂载，阻止权限提升，丢弃全部 Linux Capability，并使用 `RuntimeDefault` seccomp。后端卷使用 `fsGroup: 1000` 与 `fsGroupChangePolicy: OnRootMismatch`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 前端容器（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 后端容器（`${{ defaults.app_name }}-backend`） | 300m | 3 | 25Mi | 256Mi | 一个 `1Gi` `/app/.tmp` 卷；关闭 S3 时另有一个 `1Gi` `/app/public/uploads` 卷 |
| `wait-for-postgres` 初始化容器（PostgreSQL 模式） | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器（PostgreSQL 模式） | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL `16.4.0` `postgresql` 组件（PostgreSQL 模式） | 50m | 500m | 51Mi | 512Mi | `openebs-backup` 上的一个 `1Gi` ReadWriteOnce `data` 卷 |

2026-12-21 的线上调优排除了更低的后端 CPU 档位：`500m` 峰值达到 `0.5632` 核（`112.6%`），出现 `29/448` 个 CFS 周期（`6.47%`）；`1` CPU 峰值为 `0.7482` 核（`74.8%`）；`2` CPU 峰值为 `1.4931` 核（`74.7%`）；最终 `3` CPU / `256Mi` 档位在 77.13 秒内记录 45 个样本，冷启动峰值为 `1.5363` 核（`51.2%`），内存 `192.03Mi`，CFS 为 `1/490` 个周期（`0.2%`），零 OOM、零重启、零就绪抖动，并在 12.34 秒进入 Ready。前端在 `500m / 128Mi` 下于 71.29 秒内记录 43 个样本，峰值为 `0.0391` 核、`41.05Mi` 与 `1/110` 个 CFS 周期（`0.9%`）；PostgreSQL 在 `500m / 512Mi` 下于 71.03 秒内记录 41 个样本，峰值为 `0.1604` 核、`165.12Mi` 与 `2/211` 个 CFS 周期（`0.95%`）。三个工作负载均保持零 OOM 与零重启。

## 为什么在 Sealos 上部署 Certo？

- **一键部署凭证平台**：通过一个模板创建 Nuxt 前端、Strapi 后端、数据库、存储、Service、HTTPS Ingress 与 App 入口。
- **PostgreSQL 或 SQLite 拓扑**：默认使用托管 PostgreSQL Cluster 保存共享数据，也可关闭数据库以获得紧凑的 SQLite 部署。
- **本地或托管对象存储**：通过一个布尔输入在持久化本地卷与公开读取的 Sealos `ObjectStorageBucket` 之间选择。
- **基于标准的验证**：使用每个签发者独立的 Ed25519 密钥签发 Open Badges 3.0 凭证，并通过公开接口验证签名、有效期与撤销状态。
- **持久化身份与凭证数据**：Pod 替换后仍保留用户、Profile、Achievement、Credential、签发者密钥与撤销列表。
- **托管 Kubernetes 运维**：在 Canvas 中使用原生 Kubernetes 视图查看 Deployment、StatefulSet、初始化容器、KubeBlocks Cluster、Job、PVC、Service 与 Ingress。
- **公网 HTTPS 访问**：获得生成 TLS 主机名、HTTP 自动跳转 HTTPS、32MiB 上传请求体与 300 秒代理超时。
- **Canvas、AI 对话框与资源卡片**：在同一工作区内操作、调试与扩容，并查看日志、事件与资源健康状况。
- **按量付费扩展**：随签发者、接收者与媒体数量增长，独立调整 CPU、内存、数据库容量与存储。
- **开源控制权**：在自有基础设施上运行 AGPL-3.0 凭证平台，并连接自选 SMTP 与存储服务。

## 部署指南

1. 打开 [Certo 模板](https://sealos.io/products/app-store/certo) 并点击 **Deploy Now**。
2. 保留自动生成的 `app_name` 与 `app_host`（也可自定义）。需要托管 PostgreSQL Cluster 时保持 `use_postgresql` 开启，需要 SQLite 时关闭。需要本地上传时保持 `enable_s3_storage` 关闭，需要公开读取的 Sealos 桶时开启。拉取固定镜像、启动数据库、绑定持久化卷并通过全部探针通常在 2-3 分钟内完成。
3. 打开 Canvas，确认前端 Deployment 为 `1/1 Running`、后端 StatefulSet 为 `1/1 Running` 且零重启、PostgreSQL 模式下 PostgreSQL Cluster 为 `Running`、全部 PVC 为 `Bound`，并且 Service、Ingress 与 App 入口均已创建。已完成的 `pg-init` Job 可能在其 300 秒 TTL 后消失。
4. 检查工作负载状态、后端日志与公网健康端点：

```bash
kubectl -n <namespace> get deployment,statefulset,pod,svc,ingress,pvc,job,cluster | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name>-backend -c <app-name>-backend --tail=160
curl -fsS https://<app-host>.<Sealos 域名>/api/health
```

健康端点返回包含 `status: ok` 与 `database: ok` 的 JSON。后端日志报告 `Strapi started successfully`、数据库客户端（`postgres` 或 `sqlite`）与公网 URL。PostgreSQL 模式下，`pg-init` 创建 `certo` 数据库后完成，`wait-for-postgres` 在 Strapi 启动前退出。

5. 打开 `https://<app-host>.<Sealos 域名>/admin` 创建首个 Strapi 管理员。生产模式跳过 Certo 的开发种子账号，因此这次注册提供初始管理员凭据。
6. 通过 `/api/auth/local/register` 创建普通前端用户后，登录 `https://<app-host>.<Sealos 域名>/login`。在 Strapi Admin **Content Manager** 中创建并发布 Profile，设置 `profileType: Issuer`、与前端用户相同的邮箱以及对应的 Owner 用户；再创建并发布 Achievement，将其 `creator` 设为该 Profile。
7. 在 `/login` 登录，打开 `/issue`，选择已发布的 Achievement，并向测试接收者签发凭证。打开 `/dashboard` 或检查 API 响应获取生成的 `urn:uuid:...` 标识，然后在 `/verify` 验证。
8. 在 S3 模式下确认桶、后端存储环境与上传行为：

```bash
kubectl -n <namespace> get objectstoragebucket <app-name> -o yaml
kubectl -n <namespace> get statefulset <app-name>-backend -o yaml | grep -A3 UPLOAD_PROVIDER
kubectl -n <namespace> get secret object-storage-key -o yaml
```

该桶使用 `policy: publicRead`。在 Strapi Admin **Media Library** 上传媒体文件，并确认返回的对象 URL 提供完全一致的内容。匿名对象 GET 成功，匿名列举与 PUT 请求返回 HTTP `403`。
9. 删除 Instance 前请备份需要保留的数据。PostgreSQL 模式遵循 `terminationPolicy: Delete`，删除 Instance 也会移除模板拥有的派生 SQLite、临时数据、上传文件与桶资源。

## 登录与首次启动

模板不会生成预置管理员或用户凭据。`NODE_ENV=production` 会禁用开发种子流程，因此不会创建 `admin@certo.com`。

1. 打开 `https://<app-host>.<Sealos 域名>/admin`。全新数据库上，Strapi Admin 显示首个管理员注册表单。该流程的后端端点为 `POST /admin/register-admin`；`/admin/auth/register-admin` 返回 HTTP `405`。
2. 输入管理员名字、姓氏、邮箱与强密码。Strapi 将管理员保存到数据库并跳转到管理登录页。
3. 在 `/admin` 登录并打开 **Content Manager**。创建 **Profile**，填写名称、与前端用户一致的邮箱、`profileType: Issuer` 以及可选图片或描述。将 **Owner** 设为对应的 Users & Permissions 用户，然后 **Publish** 该 Profile。`GET /api/profiles/me` 通过登录用户邮箱解析 Profile，所有权关系用于多租户编辑与删除检查。
4. 创建 **Achievement**，填写名称、描述、标准叙事、标签与可选图片。将 **Creator** 设为已发布的 Issuer Profile，然后 **Publish** 该 Achievement。只有已发布的 Achievement 会出现在 `/issue`。
5. 使用公开注册 API 创建普通前端用户：

```bash
curl -fsS -X POST "https://<app-host>.<Sealos 域名>/api/auth/local/register" \
  -H 'Content-Type: application/json' \
  -d '{"username":"issuer","email":"issuer@example.com","password":"ChangeThisPassword123!"}'
```

响应包含用户对象与 JWT。`v1.0.0` 的 `/register` 页面当前只渲染一个用户名字段，而提交处理函数同时要求 `firstName` 与 `lastName`，因此 API 是可靠的注册路径。
6. 打开 `/login`，输入邮箱与密码，确认浏览器跳转到 `/dashboard`。账户初始角色为 Strapi 的 `Authenticated`；签发者身份来自邮箱与该用户一致、且 `profileType: Issuer` 的已发布 Profile。
7. 打开 `/issue` 确认签发者访问权限。当账户解析到 Issuer Profile 时，页面加载已发布的 Achievement；缺少匹配 Profile 时，页面跳转到 `/dashboard`。
8. 使用 **Forgot Password**、`/reset-password` 或凭证通知邮件前，在后端 StatefulSet 配置 SMTP：

```bash
kubectl -n <namespace> set env statefulset/<app-name>-backend \
  SMTP_HOST=<smtp-host> SMTP_PORT=<smtp-port> \
  SMTP_USERNAME=<smtp-username> SMTP_PASSWORD=<smtp-password> \
  SMTP_FROM=<from-address> SMTP_SECURE=false SMTP_REQUIRE_TLS=false
kubectl -n <namespace> rollout restart statefulset/<app-name>-backend
```

未配置 SMTP 时，核心注册、签发、验证与撤销功能正常运行，密码重置与通知邮件无法送达接收者。Strapi 管理员被锁定后，可通过运维方数据库访问或配置 SMTP 后使用 Strapi 找回流程恢复。

## 使用 Certo

### Achievement、签发与控制台

Strapi Content Manager 是 Profile 与 Achievement 的管理界面。将 Achievement 的 Creator 设为 Issuer Profile 并发布后，打开 `/issue`，选择 Achievement，并添加一个或多个接收者的姓名与邮箱。

- **单条签发**：`POST /api/credentials/issue` 接收 Achievement 与接收者数据并创建一条已签名凭证。
- **批量签发**：`POST /api/credentials/batch-issue` 接收 Achievement ID 与接收者数组。线上验证在一个请求中为三名接收者完成签发，并返回三个 `success: true` 结果。

```bash
curl -fsS -X POST "https://<app-host>.<Sealos 域名>/api/credentials/batch-issue" \
  -H "Authorization: Bearer <user-jwt>" \
  -H 'Content-Type: application/json' \
  -d '{"data":{"achievementId":3,"recipients":[{"name":"Ada Lovelace","email":"ada@example.com"},{"name":"Grace Hopper","email":"grace@example.com"}]}}'
```

每个成功结果都包含 `urn:uuid:...` 形式的 `credentialId` 与递增的 `statusListIndex`。签发者首次签发凭证时，Certo 自动生成并加密该签发者的 Ed25519 密钥对；后续凭证复用同一签发者密钥。`/issue` 页面在成功提交后会清空表单与结果列表，因此请在 `/dashboard`、响应或 API 中查看已签发凭证。
- **控制台**：`/dashboard` 展示当前登录 Profile 收到与签发的凭证。线上验证确认批量签发后凭证出现在控制台。
- **数据迁移**：已认证 Profile 可通过 `GET /api/profiles/me/export` 与 `POST /api/profiles/me/import` 导出与导入自己的 Achievement、Credential 与 Evidence。
- **计划签发与 Webhook**：Strapi Content Manager 保存计划签发与 Webhook 订阅记录。Webhook 默认使用内存事件总线，因此投递状态不会跨越后端重启保留。

### 验证与撤销

公开验证无需登录。打开 `/verify`，粘贴凭证的 `urn:uuid:...` 标识并提交，或直接调用公开 API：

```bash
curl -fsS "https://<app-host>.<Sealos 域名>/api/credentials/urn%3Auuid%3A<credential-uuid>/verify"
```

响应报告 `verified: true` 或 `false`，并包含三项检查：`not_revoked`、`not_expired` 与 `proof`。本实例签发的凭证通过签发者公钥验证 Ed25519 JWS。线上验证确认有效凭证返回 `verified: true`，三项检查全部成功。

使用 Strapi 记录 ID 通过已认证端点或 Strapi Content Manager 撤销凭证：

```bash
curl -fsS -X POST "https://<app-host>.<Sealos 域名>/api/credentials/<record-id>/revoke" \
  -H "Authorization: Bearer <user-jwt>" \
  -H 'Content-Type: application/json' \
  -d '{"reason":"Sealos QA revocation test"}'
```

数字记录 ID 来自签发凭证对象；验证 URL 使用单独的 `credentialId` URN。撤销会设置 `revoked: true`、保存原因并更新签发者撤销状态列表。线上验证确认已撤销凭证返回 `verified: false`，`not_revoked` 检查返回撤销原因，而未撤销凭证继续保持验证通过。

### 上传与存储模式

上传使用 Strapi Media Library 并由后端处理。普通前端用户令牌访问 `/api/upload` 返回 HTTP `403`；请使用 Strapi Admin 会话或管理员令牌通过 Media Library / `POST /upload` 上传。

- **本地上传（`enable_s3_storage=false`）**：后端将文件保存到 `1Gi` 卷的 `/app/public/uploads`，并通过 `/uploads/<filename>` 提供访问。线上验证通过 Strapi Admin 上传文本文件，记录 SHA-256 `670ba68c49977dcc6c8295c2568f2c453de315c00af1b05979dcd1a0988ecf86`，通过公网 `/uploads/...` URL 确认相同摘要，删除后端 Pod 后确认文件仍可读取。
- **S3 上传（`enable_s3_storage=true`）**：模板创建 `policy: publicRead` 的 `ObjectStorageBucket/<app-name>`，设置 `UPLOAD_PROVIDER=s3`，并通过可选 Secret 引用注入 Sealos 对象存储凭据。上传对象获得区域 `objectstorageapi` 端点下的公开对象 URL。线上验证上传对象并确认 SHA-256 `231537f22f9e5c24225a503a212d9b29a866d46e1d9e8d02ef9f3edc9687322a`，匿名对象 URL 返回 HTTP `200`，删除后端 Pod 后对象仍可访问。匿名列举桶与匿名 PUT 返回 HTTP `403`。

公开读取桶允许任何知道对象 URL 的人读取已上传对象。启用 S3 模式时，请将徽章与 Profile 图片视为公开资产。切换模式会创建新的部署拓扑，模板不会在本地卷与桶之间迁移文件。

### PostgreSQL 与 SQLite 模式

- **PostgreSQL（`use_postgresql=true`）**：部署 KubeBlocks PostgreSQL `16.4.0`，使用 `1Gi` 卷保存 `certo` 数据库。`pg-init` 幂等创建数据库，`wait-for-postgres` 控制后端启动顺序。线上验证确认用户、Profile、Achievement、Credential、签发者密钥、撤销列表与上传元数据在 Pod 替换后仍保留在 PostgreSQL 中。
- **SQLite（`use_postgresql=false`）**：设置 `DATABASE_CLIENT=sqlite`，并将数据库保存到持久化 `/app/.tmp` 卷上的 `/app/.tmp/data.db`。模板不创建 PostgreSQL Cluster、`pg-init` Job、PostgreSQL RBAC 或 `wait-for-postgres` 初始化容器。线上验证确认仅使用 SQLite 与本地上传卷时，管理员登录、用户、凭证签发、上传文件与删除后端 Pod 后的持久化均正常。

在现有安装上修改 `use_postgresql` 会切换数据存储，模板不会迁移已有数据行。请在新建部署时选择目标模式，再导入或重新签发数据。

### API 与访问行为

- **公开健康与验证**：`GET /api/health` 公开并检查数据库连通性。凭证验证、证书渲染以及已发布 Achievement/Profile 读取均为公开接口。
- **认证路由**：凭证签发、撤销、续期、导入导出、Profile 所有权管理与 admin 操作需要有效的 Strapi 用户或管理员令牌。匿名访问受保护 API 返回 HTTP `401`。
- **签发者授权模型**：当用户解析到的 Profile 具有 `profileType: Issuer` 或 `Both` 时，前端将该用户视为签发者；其 Strapi 角色保持为 `Authenticated`。
- **凭证列表行为**：多租户模式下，受 Strapi 5 draft/published 关系过滤影响，`GET /api/credentials` 可能返回空列表。请使用 `/api/profiles/<profile-id>/issued-credentials` 或 `/api/profiles/<profile-id>/received-credentials` 获取可靠的按 Profile 列表；Dashboard 使用这些 Profile 范围端点。
- **Ingress 路由**：已知路由通过根路径 Ingress 转发；未知 `/api/*` 路径返回 JSON HTTP `404`，不会导致后端崩溃。

## 存储与持久化

- **PostgreSQL 数据（`data-${{ defaults.app_name }}-pg-postgresql-0`）**：`openebs-backup` 上的 `1Gi` ReadWriteOnce 卷，仅在 `use_postgresql=true` 时存在。它保存全部 Strapi 表，包括用户、Profile、Achievement、Credential、签发者密钥、撤销列表、审计日志与上传元数据。
- **后端临时与 SQLite 卷（`vn-appvn-tmp-${{ defaults.app_name }}-backend-0`）**：始终挂载到 `/app/.tmp` 的 `1Gi` ReadWriteOnce 卷，用于 Strapi 临时数据，并在关闭 PostgreSQL 时保存 `/app/.tmp/data.db`。
- **本地上传（`vn-appvn-publicvn-uploads-${{ defaults.app_name }}-backend-0`）**：`enable_s3_storage=false` 时挂载到 `/app/public/uploads` 的 `1Gi` ReadWriteOnce 卷，保存通过 `/uploads` 提供的成就、Profile 与凭证媒体。
- **S3 桶（`${{ defaults.app_name }}`）**：仅在 `enable_s3_storage=true` 时存在的 Sealos `ObjectStorageBucket`，策略为 `publicRead`，独立保存上传媒体，并在后端 Pod 替换后继续存在。
- **KubeBlocks 生命周期**：PostgreSQL Cluster 使用 `terminationPolicy: Delete`。删除 Sealos Instance 会移除模板拥有的派生 PostgreSQL Cluster 与持久化卷。
- **备份集合**：备份 PostgreSQL 卷（或 `/app/.tmp/data.db`）、`/app/.tmp`、启用时的本地上传目录、启用时的 S3 桶，以及最终 `${{ defaults.app_name }}-backend` ConfigMap 与环境密钥。请将 `ENCRYPTION_KEY` 与 PostgreSQL 备份一起保存，使已存签发者私钥可继续解密。
- **容量增长**：初始 `1Gi` 卷适合个人与小团队使用。审计历史、凭证与密钥材料增长时扩展数据库或 `.tmp` 卷；媒体数量增长时扩展上传卷或切换到 S3 模式。

## 扩缩容

模板通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 将前端 Deployment 与后端 StatefulSet 固定为单副本，并在 PostgreSQL 模式运行一个 PostgreSQL 副本。模板不包含 HorizontalPodAutoscaler。

后端在本地 SQLite 与本地上传模式下使用 ReadWriteOnce 卷，默认事件总线为内存模式。因此水平扩容需要 S3 上传存储、共享高可用数据库、共享会话与密钥一致性，以及 Redis Streams 等持久事件总线（`EVENT_BUS_PROVIDER=redis`）。模板保持单副本拓扑，确保每个支持分支具有一致的存储与会话模型。

通过 Canvas 资源卡片或直接编辑 Deployment 与 StatefulSet，每次调整一个资源维度。已验证的初始配置为：

- 前端：请求 `50m` CPU / `12Mi` 内存，上限 `500m` CPU / `128Mi` 内存。
- 后端：请求 `300m` CPU / `25Mi` 内存，上限 `3` CPU / `256Mi` 内存。
- `wait-for-postgres` 与 `pg-init`：请求 `50m` CPU / `12Mi` 内存，上限 `500m` CPU / `128Mi` 内存。
- PostgreSQL `16.4.0`：请求 `50m` CPU / `51Mi` 内存，上限 `500m` CPU / `512Mi` 内存。

每次调整后，请重新执行冷启动、Strapi Admin 登录、普通用户注册、一条凭证签发与验证、一次 Pod 替换以及 60 秒 cgroup 采样。检查 CPU 使用率低于上限 70%、CFS 限流低于 10%、零 OOM、零重启与稳定就绪状态。浏览器负载增加时提升前端内存；批量签发与媒体处理增加时提升后端 CPU 或内存；凭证与审计数据增长时提升 PostgreSQL 资源。

存储增长遵循对应模式路径：数据接近容量时扩展 PostgreSQL 或 `/app/.tmp` 卷；媒体集合增长时扩展本地卷或切换到 S3 分支。如果存储类无法在线扩容，请在维护窗口创建更大的替换卷并迁移数据。

## 故障排查

### 后端停留在 Init 或始终无法进入 Ready

PostgreSQL 模式下，`wait-for-postgres` 等待 `certo` 数据库的 `pg_isready`，`pg-init` 负责创建该数据库。请检查 Cluster、Pod、连接 Secret、Job 与近期事件：

```bash
kubectl -n <namespace> get cluster,pod,pvc,svc,job | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-backend-0
kubectl -n <namespace> logs statefulset/<app-name>-backend -c wait-for-postgres --tail=80
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=80
```

确认 PostgreSQL Cluster 为 `Running`、`data-<app-name>-pg-postgresql-0` 为 `Bound`，且 `<app-name>-pg-conn-credential` 存在。`pg-init` Job 配置了 `ttlSecondsAfterFinished: 300`，因此完成的 Job 在普通列表中可能消失；Job 不存在时请检查 PostgreSQL 数据库或 Pod 事件。SQLite 模式请改为检查 `/app/.tmp` 卷与后端日志。

### Strapi Admin 返回 404 或无法创建首个管理员

Strapi Admin 路径必须转发到端口 `1337` 的后端 Service。请检查 Ingress 路由与后端健康状态：

```bash
kubectl -n <namespace> get ingress <app-name> -o yaml
kubectl -n <namespace> get svc <app-name>-backend
curl -fsS https://<app-host>.<Sealos 域名>/api/health
```

使用 `/admin` 完成首个管理员注册，该流程调用 `POST /admin/register-admin`；`/admin/auth/register-admin` 返回 HTTP `405`。确认 `PUBLIC_URL`、`FRONTEND_URL` 与 `CORS_ALLOWED_ORIGINS` 均与生成的 HTTPS 主机名一致。生产模式跳过开发账号 `admin@certo.com`；如果注册提示管理员已存在，请登录或通过 SMTP 恢复账号。

### `/issue` 跳转到 Dashboard 或不显示 Achievement

已登录用户需要一个已发布 Profile，其 `email` 等于用户邮箱，且 `profileType` 为 `Issuer` 或 `Both`。每个可用 Achievement 必须已发布，并将该 Profile 设为 `creator`。可通过 API 验证：

```bash
TOKEN=$(curl -fsS -X POST "https://<app-host>.<Sealos 域名>/api/auth/local" \
  -H 'Content-Type: application/json' \
  -d '{"identifier":"issuer@example.com","password":"<password>"}' | jq -r .jwt)
curl -fsS -H "Authorization: Bearer $TOKEN" \
  "https://<app-host>.<Sealos 域名>/api/profiles/me"
curl -fsS -H "Authorization: Bearer $TOKEN" \
  "https://<app-host>.<Sealos 域名>/api/achievements"
```

在 Strapi Admin **Content Manager** 中创建或编辑 Profile 与 Achievement，绑定对应的 Owner 用户与 Creator Profile，然后点击 **Publish**。草稿记录不会出现在 `/issue` 与公开 API 中。

### `/register` 无法提交新账户

`v1.0.0` 注册页面只渲染一个用户名字段，而提交处理函数同时要求 `firstName` 与 `lastName`，因此浏览器表单提交后可能没有反应。请使用公开 API 注册：

```bash
curl -fsS -X POST "https://<app-host>.<Sealos 域名>/api/auth/local/register" \
  -H 'Content-Type: application/json' \
  -d '{"username":"issuer","email":"issuer@example.com","password":"ChangeThisPassword123!"}'
```

随后在 `/login` 登录。如果请求仍然失败，请查看后端日志中的 CORS 或校验错误。

### 上传返回 403 或文件消失

`/api/upload` 需要 Strapi Admin 授权；普通前端用户令牌会收到 HTTP `403`。请从 Strapi Admin **Media Library** 上传，或使用管理员令牌调用 `POST /upload`。

```bash
kubectl -n <namespace> get statefulset <app-name>-backend \
  -o jsonpath='{range .spec.template.spec.containers[0].env[?(@.name=="UPLOAD_PROVIDER")]}{.name}={.value}{"\n"}{end}'
kubectl -n <namespace> get pvc | grep <app-name>
kubectl -n <namespace> get objectstoragebucket <app-name>
```

本地模式下确认 `/app/public/uploads` 卷为 `Bound` 且 `UPLOAD_PROVIDER=local`。S3 模式下确认桶存在、`UPLOAD_PROVIDER=s3`，且 `object-storage-key` Secret 包含凭据与桶名。Ingress 接受最大 `32m` 文件；更大上传返回 HTTP `413`。匿名 `GET` 可读取公开对象，匿名列举桶与 `PUT` 按设计返回 `403`。

### 签发或撤销后凭证验证失败

验证 URL 使用凭证的 `credentialId` URN，撤销 URL 使用数字 Strapi 记录 ID。请确认两个标识：

```bash
kubectl -n <namespace> logs statefulset/<app-name>-backend -c <app-name>-backend --tail=200 \
  | grep -E 'credentials|verify|revoke|error'
curl -fsS "https://<app-host>.<Sealos 域名>/api/credentials/urn%3Auuid%3A<uuid>/verify"
```

`verified: false` 并带有 `not_revoked` 消息表示凭证已撤销；测试时请使用另一条有效凭证。`proof` 失败通常意味着 `ENCRYPTION_KEY` 与已有签发者密钥不匹配，或数据库恢复不完整。请恢复原数据库与匹配的加密密钥，然后重启后端。

### 密码重置或通知邮件未送达

模板不包含 SMTP 服务。邮件投递失败时凭证签发仍然成功，API 会报告通知状态。请在后端 StatefulSet 添加真实 SMTP 变量、重启并检查日志：

```bash
kubectl -n <namespace> set env statefulset/<app-name>-backend \
  SMTP_HOST=<smtp-host> SMTP_PORT=<smtp-port> \
  SMTP_USERNAME=<smtp-username> SMTP_PASSWORD=<smtp-password> \
  SMTP_FROM=<from-address>
kubectl -n <namespace> rollout restart statefulset/<app-name>-backend
kubectl -n <namespace> logs statefulset/<app-name>-backend -c <app-name>-backend --tail=200 \
  | grep -i -E 'smtp|mail|reset|error'
```

请验证出站 SMTP 连通性、TLS 模式（`SMTP_SECURE`、`SMTP_REQUIRE_TLS`）以及邮件服务商要求的发件人校验。

### 后端重启、发生 OOM 或出现 CFS 限流

最终 `3` CPU / `256Mi` 后端档位峰值为 `1.5363` 核与 `192.03Mi`，OOM 为零。`256Mi` 为更大批量与上传保留约 `64Mi` 内存余量；媒体处理或并发签发增加时请提升内存到 `512Mi`。

```bash
kubectl -n <namespace> top pod -l app=<app-name>-backend --containers
kubectl -n <namespace> describe statefulset <app-name>-backend
kubectl -n <namespace> logs statefulset/<app-name>-backend -c <app-name>-backend --previous --tail=200
kubectl -n <namespace> get pod <app-name>-backend-0 -o jsonpath='{.status.containerStatuses[0].lastState}'
```

每次提高一个资源维度，滚动更新全新 Pod，并重复登录、签发、验证、上传与 60 秒采样。请求值应与 Sealos 资源阶梯保持一致。

### 获取帮助

- [Certo GitHub Issues](https://github.com/Schroedinger-Hat/certo/issues)
- [Certo 自托管指南](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docs/self-hosting.md)
- [Certo 文档目录](https://github.com/Schroedinger-Hat/certo/tree/v1.0.0/docs)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Certo 采用 [GNU Affero 通用公共许可证第 3 版](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/LICENSE)。网络使用与修改可能触发 AGPL 源码开放义务；运营商业服务前请审阅许可证。此 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
