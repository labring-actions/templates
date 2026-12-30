# 在 Sealos 上部署和托管 Omnivore

Omnivore 是一个开源稍后阅读平台，用于保存文章、在专注阅读视图中阅读、添加划线与笔记、使用标签整理条目，以及搜索个人资料库。本 Sealos 模板运行 Omnivore 的 web、API、queue、discover 与 content-fetch 服务，配套 KubeBlocks PostgreSQL 16.4，并可选启用私有 Sealos 对象存储桶保存 PDF 与数据导出文件。

![Omnivore 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/omnivore/website-screenshot.webp)

## 关于 Omnivore 托管

Omnivore 为个人或团队提供私有阅读工作区。用户可以保存链接、阅读抽取后的文章正文、高亮段落、添加笔记、设置标签、搜索资料库、订阅 RSS 源并管理已保存搜索。上游项目现已完全自托管；Omnivore 云托管服务已于 2024 年 11 月停止运营。

本模板创建两个应用 Deployment、两个 Service、一个 TLS Ingress、一个 Sealos App 入口、一个单实例 KubeBlocks PostgreSQL 16.4 集群和三个初始化 Job。API Deployment 运行四个协作容器：API 服务、queue 工作进程、discover 工作进程和 content-fetch 服务。数据库在 1Gi ReadWriteOnce 卷中保存用户、资料条目、标签、高亮、笔记、订阅和任务状态。应用默认使用 PostgreSQL 队列，因此无需 Redis 或外部队列服务。

可选输入 `enable_s3_storage` 控制对象存储分支。设置 `enable_s3_storage=true` 时，模板创建私有 Sealos `ObjectStorageBucket`，并通过限时签名 URL 支持 PDF 上传、PDF 阅读和 ZIP 导出。默认设置 `enable_s3_storage=false` 时，Omnivore 以无对象存储桶模式运行：注册、链接保存、正文抓取、标签、搜索和阅读均可正常使用，PDF 上传会显示 `Error Uploading`，导出任务最终状态为 `FAILED`。模板不预置管理员或演示账号，首个用户通过标准邮箱注册表单创建账号。

## 常见使用场景

- **私有稍后阅读资料库**：从网页保存文章，并在独立 Sealos 部署中以干净、专注的阅读视图查看。
- **研究与知识整理**：高亮段落、添加笔记、创建标签，并跨已保存文章与 PDF 搜索。
- **启用对象存储的文档阅读**：启用私有 Sealos 存储桶后，可上传不超过 8 MB 的 PDF，并与网页文章一起保存。
- **个人数据导出**：启用对象存储后，可将资料库导出为 ZIP 压缩包，其中包含元数据、文章 HTML 与已上传 PDF。
- **RSS 与保存搜索工作流**：在自托管资料库中订阅信息源、整理订阅并保留常用搜索。

## 托管 Omnivore 的依赖

本模板提供摘要固定（digest-pinned）的 Omnivore 镜像、两个 Deployment、两个 ClusterIP Service、一个 TLS Ingress、一个 Sealos App 链接、KubeBlocks PostgreSQL 16.4（由 KubeBlocks 自动管理最小权限 Pod RBAC）、三个 Job（带独立最小权限 ServiceAccount/Role/RoleBinding 的 `pg-config`、`pg-init` 与 `migrate`），以及位于 `openebs-backup` 上的 1Gi PostgreSQL 数据卷。可选分支 `enable_s3_storage=true` 会增加一个私有 Sealos `ObjectStorageBucket`；默认 false 分支不创建存储桶。

公网 HTTPS 由 Sealos Ingress 提供，访问地址为 `https://<app-host>.<Sealos 域名>`。浏览器入口、API、queue、discover 工作进程与 content-fetch 服务均运行在同一命名空间。PostgreSQL 是唯一必需的持久化依赖，同时保存应用数据与队列元数据。文章正文抽取需要集群向来源网站发起出站 HTTPS 请求。本模板未配置邮件投递与邮件通讯摄取，因此不发送验证邮件与密码重置邮件。

### 部署依赖

- [Omnivore 官网](https://omnivore.app/) - 模板元数据引用的项目网站
- [Omnivore GitHub 仓库](https://github.com/omnivore-app/omnivore) - 源代码、发布记录、问题追踪与自托管文档
- [Omnivore 自托管指南](https://github.com/omnivore-app/omnivore/blob/bc8edc97a36008f1c77a3f278fcb75a6ae4a9373/self-hosting/GUIDE.md) - 官方 Docker Compose、Docker、存储桶、反向代理、扩展与邮件说明
- [官方 Docker Compose 配置](https://github.com/omnivore-app/omnivore/blob/bc8edc97a36008f1c77a3f278fcb75a6ae4a9373/self-hosting/docker-compose/docker-compose.yml) - 本模板采用的上下游服务拓扑与环境变量契约
- [Omnivore Helm Chart](https://github.com/omnivore-app/omnivore/tree/bc8edc97a36008f1c77a3f278fcb75a6ae4a9373/self-hosting/helm) - 上游 Kubernetes 参考 Chart
- [Omnivore 文档](https://docs.omnivore.work/) - 用户与集成文档
- [Omnivore GitHub Issues](https://github.com/omnivore-app/omnivore/issues) - 上游缺陷反馈与社区支持
- [Sealos 文档](https://sealos.io/docs) - Sealos 平台、网络、存储、Canvas 与 Kubernetes 使用指南

## 实现细节

**架构组件：**

- **Web Deployment（`${{ defaults.app_name }}`）**：单副本，`revisionHistoryLimit: 1`，Launchpad 最小/最大副本数均为 `1`，单个容器监听 `8080/tcp`。它提供浏览器界面，并通过其 Service 处理 `/api/client/auth` 与 `/api/save` 路由。启动、就绪与存活探针均请求 `GET /api/healthz`。
- **API Deployment（`${{ defaults.app_name }}-api`）**：单副本，包含四个容器和一个 `wait-for-migration` init 容器。主 API 容器监听 `8080/tcp`；`queue` 监听 `3002/tcp`；`content-fetch` 监听 `3003/tcp`；`discover` 无 HTTP 端口。API、queue 与 content-fetch 通过 `GET /_ah/health` 提供启动、就绪与存活探针。
- **KubeBlocks PostgreSQL 16.4 集群（`${{ defaults.app_name }}-pg`）**：一个 `postgresql` 组件，使用位于 `openebs-backup` 上的 1Gi ReadWriteOnce 数据卷，关闭 exporter，开启 running 日志，设置 `switchPolicy.type: Noop`。KubeBlocks 自动管理最小权限数据库 Pod RBAC（绑定 `kubeblocks-cluster-pod-role` 的 `kb-<cluster>`），并在删除集群时自动清理。连接信息存放在自动生成的 `${{ defaults.app_name }}-pg-conn-credential` Secret 中。
- **`pg-config` Job（`${{ defaults.app_name }}-pg-config`）**：使用摘要固定的 migrate 镜像和其专属的最小权限 ServiceAccount、Role 与 RoleBinding 修改 KubeBlocks PostgreSQL `Configuration` 资源，并确认 `postgresql.conf` 渲染为 `max_connections = 200`。每个阶段最多轮询 180 次，每次间隔 2 秒。
- **`pg-init` Job（`${{ defaults.app_name }}-pg-init`）**：等待 PostgreSQL 就绪且 `max_connections=200`，在缺失时创建 `omnivore` 数据库，并确认 `pgcrypto`、`uuid-ossp`、`vector` 与 `ltree` 扩展可用。
- **`migrate` Job（`${{ defaults.app_name }}-migrate`）**：等待数据库连通且 `max_connections=200`，以 `NO_DEMO_USER=true` 执行 `packages/db/setup.sh`，应用表结构与迁移，并向 `app_user` 授予 `omnivore_user`。两个数据库相关 Job 与 API init 容器最多允许 900 次、每次 2 秒的等待。
- **应用 Service**：`${{ defaults.app_name }}` 暴露 `80/tcp` 并转发到 web 容器的 `http` 端口（`8080/tcp`）。`${{ defaults.app_name }}-api` 暴露 `8080/tcp` 并转发到 API 容器的 `http` 端口。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，将 HTTP 重定向到 HTTPS，把 `/`、`/api/client/auth` 与 `/api/save` 转发到 web Service，把 `/api` 转发到 API Service。请求体上限为 `32m`，读写超时为 300 秒，客户端与代理缓冲区为 64k，启用 HTTP/1.1 上游代理，关闭代理缓冲，并为图片与前端资源设置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：一个 `app.sealos.io/v1` 链接，可从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **可选私有对象存储（`${{ defaults.app_name }}-private`）**：仅在 `enable_s3_storage=true` 时创建。`ObjectStorageBucket` 使用 `policy: private`，并向 API、queue 与 content-fetch 容器提供存储桶、端点、访问密钥与密钥值。
- **持久化布局**：PostgreSQL 在其 1Gi PVC 上保存用户、资料条目、标签、高亮、笔记、保存搜索、订阅以及导出/任务记录。可选私有存储桶保存已上传 PDF 与生成的导出 ZIP。Web 与 API 容器不挂载应用 PVC。

**配置：**

- **镜像与版本**：web 为 `ghcr.io/omnivore-app/sh-web@sha256:59fecd78af5a03e55626de6b0faef41341b1ee5a1ffa234ee341f0b2e9b31c73`；API、queue、discover 与 content-fetch 为 `ghcr.io/omnivore-app/nsh-backend@sha256:9c6b2f1354e6a3ede3223c5752c16fc91bc84bc9a6b2419c13567c8d3b6cf586`；迁移与 `pg-config` 为 `ghcr.io/omnivore-app/sh-migrate@sha256:b31855364f1edde883d1edb890ac97e864813350ceabeb2241a03ca2bf62c84c`；PostgreSQL 客户端为 `public.ecr.aws/docker/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`；KubeBlocks PostgreSQL 为 `postgresql-16.4.0`。
- **生成的默认值**：`app_name` 与 `app_host` 使用 `omnivore-<random>` 模式；`jwt_secret` 与 `sso_jwt_secret` 生成 64 位随机值；`content_fetch_token` 生成 64 位随机令牌，由 API、queue 与 content-fetch 共享。
- **模板输入**：

  | 输入 | 必填 | 默认值 | 用途 |
  | --- | --- | --- | --- |
  | `enable_s3_storage` | 否 | `false` | 创建私有 Sealos `ObjectStorageBucket` 并启用 PDF 上传与 ZIP 导出；false 使用无对象存储模式 |

- **公开与内部 URL**：`BASE_URL`、`SERVER_BASE_URL`、`HIGHLIGHTS_BASE_URL` 与 `CLIENT_URL` 使用 `https://<app_host>.<Sealos 域名>`。`GATEWAY_URL` 与 `REST_BACKEND_ENDPOINT` 使用内部 API Service FQDN `http://<app_name>-api.<namespace>.svc.cluster.local:8080/api`。Ingress 仅发布生成的 HTTPS 主机名。
- **运行时设置**：`TZ=Asia/Shanghai`、`API_ENV=local`、`SLIM_MODE=true`、`SKIP_UPLOAD_ORIGINAL=true`、`RUN_QUEUE_AS_WORKER=false`、`RUN_DISCOVER_AS_WORKER=false`、`RUN_CONTENT_FETCH_AS_WORKER=false`、`CONTENT_FETCH_QUEUE_ENABLED=true`、`TRUST_PROXY=true`、`PG_POOL_MAX=20`、`EXPORT_QUEUE_NAME=omnivore-backend-queue`、`LOCAL_EMAIL_DOMAIN=omnivore.local`。`NODE_OPTIONS` 在 web 与 queue 设置 `--max-old-space-size=1024`，在 API 与 content-fetch 设置 `--max-old-space-size=2048`。
- **数据库凭据与角色**：`PG_HOST`、`PG_PORT`、`POSTGRES_USER` 与 `POSTGRES_PASSWORD` 来自 `${{ defaults.app_name }}-pg-conn-credential`。API 与 queue 容器通过 `envFrom` 从 `${{ defaults.app_name }}-db-role` ConfigMap 加载 `PG_USER=app_user`；discover 与 content-fetch 使用 KubeBlocks Secret 中的 PostgreSQL 凭据。`POSTGRES_MQ_URL` 在引用变量之后组合为 `postgresql://$(POSTGRES_USER):$(POSTGRES_PASSWORD)@$(PG_HOST):$(PG_PORT)/omnivore`。
- **对象存储接线**：true 分支向 API、queue 与 content-fetch 注入 `AWS_ACCESS_KEY_ID`、`AWS_SECRET_ACCESS_KEY`、`GCS_UPLOAD_BUCKET`、`BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT` 与 `AWS_REGION=us-east-1`，并设置 `GCS_USE_LOCAL_HOST=true`、`LOCAL_MINIO_URL=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)` 与相同的 `AWS_S3_ENDPOINT_URL`。false 分支不创建存储桶，并设置 `GCS_USE_LOCAL_HOST=false` 与 `GCS_UPLOAD_BUCKET=''`。
- **注册与首次启动行为**：`AUTO_VERIFY=true` 与 `ENABLE_EMAIL_SIGNUP=true` 启用邮箱注册与自动确认。`NO_DEMO_USER=true` 阻止创建上游演示账号。模板未配置 SMTP、SendGrid 或外部身份提供商，因此不发送账号验证邮件与密码重置邮件；导出文件保存在 **Recent exports**，刷新页面后从 `Settings > Account` 下载。
- **健康探针**：web 使用 `GET /api/healthz`；API、queue 与 content-fetch 使用 `GET /_ah/health`。启动探针每 5 秒执行一次，允许连续失败 60 次；就绪探针每 10 秒执行一次，允许连续失败 6 次；存活探针每 30 秒执行一次，允许连续失败 3 次。`discover` 为后台进程，无 HTTP 探针。
- **安全上下文**：Pod 使用 `seccompProfile: RuntimeDefault`，除使用专属最小权限 ServiceAccount 修改配置的 `pg-config` 外均关闭 ServiceAccount 令牌挂载。应用容器禁用权限提升并丢弃全部 Linux capabilities。`wait-for-migration` 与 `pg-init` 以 UID/GID `70` 的非 root 安全上下文运行 PostgreSQL 客户端。
- **上传与导出行为**：界面要求 PDF 最大 8 MB，Ingress 接受最大 `32m` 的请求体。启用对象存储后，上传的 PDF 通过内置 PDF.js 阅读器渲染，导出 ZIP 通过签名 URL 下载；匿名访问原始存储桶 URL 返回 HTTP `403`。关闭对象存储后，PDF 上传显示 `Error Uploading`，刷新页面后导出显示 `FAILED 0 of <n> items.`。
- **Job 生命周期**：`pg-config`、`pg-init` 与 `migrate` 使用 `backoffLimit: 10` 与 `ttlSecondsAfterFinished: 600`。`pg-init`、`migrate` 与 `wait-for-migration` 内置的 30 分钟等待循环用于适应共享节点上首次镜像拉取较慢的情况。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Web 容器 | 100m | 1 | 25Mi | 256Mi | 无 |
| `wait-for-migration` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| API 容器 | 100m | 1 | 102Mi | 1024Mi | 无 |
| Queue 容器 | 200m | 2 | 51Mi | 512Mi | 无 |
| Discover 容器 | 100m | 1 | 25Mi | 256Mi | 无 |
| Content-fetch 容器 | 200m | 2 | 102Mi | 1024Mi | 无 |
| `pg-config` Job 容器 | 50m | 500m | 25Mi | 256Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `migrate` Job 容器 | 50m | 500m | 25Mi | 256Mi | 无 |
| KubeBlocks PostgreSQL 容器 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce 数据库卷 |

2026-12-15 的 Sealos 线上验证覆盖了对象存储开启与关闭两个分支，容器重启数为 0，OOM 次数为 0。在此前一次 S3 验证中，queue 容器在 `1` CPU 下累计出现 `59/559`（`10.55%`）CFS 节流周期，其他容器均低于 5%；最终模板将 queue 提升到 `2` CPU 与 `200m` 请求，全新 S3 部署在 60 秒窗口内仅出现 `1/151`（`0.66%`）节流，内存约 `258-262Mi`。最终 S3 稳定窗口同时测得 web `0/125` 节流、`127-131Mi`，API `6/499`（`1.20%`）、`353-357Mi`，discover `0/103`、`57-58Mi`，content-fetch `0/126`、`219-220Mi`。无 S3 部署测得 web `0/126` 节流、`126-131Mi`，API `4/329`（`1.22%`）、`352-403Mi`，queue `0/122`、`257-264Mi`，discover `0/97`、`58-59Mi`，content-fetch `0/131`、`225-386Mi`。早期 360 秒等待窗口在镜像拉取耗时约 9 分钟时导致 `pg-init` 与 `wait-for-migration` 各重启一次；最终 900 次（`30` 分钟）等待窗口使全部 Job 与 init 容器以 0 重启完成。

## 为什么在 Sealos 上部署 Omnivore？

- **一键完整栈**：通过一个模板配置 web、API、queue、discover、content-fetch、PostgreSQL、数据库初始化 Job、Service、TLS Ingress 与 Sealos App 入口。
- **托管 HTTPS 与路由**：获得 Sealos 域名和 TLS 证书，并预置适合 Omnivore web 与 API 路由的请求体、缓冲区、超时与静态资源设置。
- **持久化资料库存储**：在 KubeBlocks PostgreSQL 中保存账号数据、文章、标签、高亮与笔记，Pod 替换后仍可保留。
- **可选私有对象存储**：需要时开启私有 Sealos 存储桶保存 PDF 与导出文件，同时保留更轻量的无桶模式用于阅读和链接保存。
- **Kubernetes 原生运维**：在 Sealos Canvas 中检查 Deployment、Pod、Job、Service、Ingress、PVC、KubeBlocks Cluster 与可选存储桶。
- **按需付费资源**：通过 Sealos 资源卡调整 CPU、内存与持久化存储，适应资料库规模与后台任务增长。
- **安全运行时默认值**：采用摘要固定镜像、生成的 JWT 与令牌密钥、受限容器能力、禁用权限提升以及默认私有存储桶策略。
- **Canvas 与 AI 对话**：在 Sealos 工作区中查看工作负载健康状态、日志、存储与数据库状态。

## 部署指南

1. 打开 [Omnivore 模板](https://sealos.io/products/app-store/omnivore) 并点击 **Deploy Now**。
2. 选择 `enable_s3_storage`。设置为 `true` 可创建私有对象存储桶用于 PDF 上传与导出；保留 `false` 可使用无对象存储模式。保留生成的 `app_name` 与 `app_host` 值或填写有效替代值，然后提交部署。
3. 典型部署耗时 2-3 分钟。首次镜像拉取与 KubeBlocks 初始化可能更久；部署后打开 Canvas 查看 Deployment、Job、PostgreSQL Cluster、PVC、Service、Ingress 与可选 `ObjectStorageBucket`。
4. 等待 web Deployment 达到 `1/1`、API Deployment 达到 `4/4`、PostgreSQL Cluster 状态为 `Running`、三个 Job 全部 `Completed`、PostgreSQL PVC 为 `Bound`，并确认所有容器重启数为 0。`enable_s3_storage=true` 时确认私有 `ObjectStorageBucket` 存在。
5. 在浏览器打开 `https://<app-host>.<Sealos 域名>`，通过 **Continue with Email > Sign up** 创建账号。
6. 打开 **Add > Link**，保存例如 `https://example.com/` 的文章，并确认标题与抽取正文出现在资料库中。
7. 启用对象存储时，使用 **Add > PDF** 测试 PDF 上传，或使用 **Settings > Account > Export Data** 生成 ZIP 导出。关闭对象存储时，确认阅读与链接保存正常，并确认 PDF 上传与导出显示文档中说明的对象存储错误。
8. 在邀请更多用户前，在 Canvas 中查看 Pod 日志、资源卡、PostgreSQL 状态与存储用量。

## 注册与首次登录

公网入口为 `https://<app-host>.<Sealos 域名>`。本模板不预置默认管理员、演示用户或固定密码。注册时创建的账号即后续登录使用的凭据来源。

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>`，点击 **Continue with Email**。
2. 在登录表单下方点击 **Sign up**。
3. 输入邮箱地址、密码、姓名与用户名。
4. 点击 **Sign Up**。在 `AUTO_VERIFY=true` 与 `ENABLE_EMAIL_SIGNUP=true` 配置下，Omnivore 自动确认账号并打开 `/home?message=EMAIL_CONFIRMED`。
5. 后续重新登录时，打开公网地址，选择 **Continue with Email**，输入注册邮箱与密码，然后点击 **Login**。
6. 打开 **Settings > Account**（`/settings/account`）管理个人资料、用户名、邮箱、API Key 与导出。通过 **Forgot your password?** 找回密码依赖外部邮件投递；本模板未配置 SMTP 或 SendGrid，请将注册凭据保存在安全的密码管理器中并备份 PostgreSQL。

线上验证确认了自动注册确认、账号访问、文章保存、搜索与会话保持。无 S3 分支按设计在 PDF 与导出操作中报告失败，因为对象存储处于关闭状态。

## 使用 Omnivore

- **保存链接**：点击 **Add**，保持 **Link** 选中，输入 URL 并点击 **Add**。线上验证保存了 `https://example.com/`，并确认资料库中出现抽取后的 **Example Domain** 文章。
- **阅读与批注**：打开已保存文章可使用阅读器、高亮、笔记与阅读进度。正文抽取由 `content-fetch` 容器执行，需要对来源网站具备出站网络访问能力。
- **整理与搜索**：创建标签、为条目分配标签，并使用资料库搜索框按关键词或标签过滤。线上验证确认了标题搜索、标签过滤以及对应的 `/library` 与搜索路由。
- **上传 PDF**：`enable_s3_storage=true` 时，打开 **Add > PDF**，选择不超过 8 MB 的 PDF，并等待出现 **Read Now** 链接。线上验证上传了 PDF，在 PDF.js 阅读器中打开，确认对象保存在私有存储桶中，并确认匿名访问原始对象 URL 返回 HTTP `403`。
- **导出资料库**：打开 **Settings > Account**，点击 **Export Data**，队列完成后刷新页面，在 **Recent exports** 查看状态。启用对象存储时，导出达到 `SUCCEEDED` 并提供 **Download**；线上验证下载并校验了包含元数据、文章 HTML 与已上传 PDF 的 ZIP。匿名访问原始导出对象返回 HTTP `403`。
- **无对象存储模式**：`enable_s3_storage=false` 时，链接保存、文章阅读、标签与搜索正常工作。PDF 上传对话框显示 `Error Uploading`，**Recent exports** 显示 `FAILED` 与 `0 of <n> items.`；队列日志输出 `A bucket name is needed to use Cloud Storage.`。
- **集成**：在 **Settings > API Keys** 创建 API Key 供浏览器扩展与客户端使用，并使用 **Settings > Emails**、**RSS**、**Subscriptions**、**Labels**、**Saved Searches** 与 **Rules** 完成进一步整理。邮件投递与邮件通讯摄取需要外部邮件配置，不属于本模板范围。
- **持久化**：用户账号、资料条目、高亮、笔记、标签与任务状态通过 PostgreSQL 在 Pod 替换后保留。PDF 与导出文件通过可选私有存储桶保留。

最终模板的线上验证确认了两个分支、公网首页 HTTP `200`、不存在的 `/_next/static/...` 静态资源返回 HTTP `404`、未认证 `me` 查询的预期 GraphQL 行为，以及 web、API、queue、discover 与 content-fetch 日志中无意外错误。上游启动期的 `url.parse()` 弃用提示、`express-rate-limit` IPv6 校验消息与无头 Chromium 的 DBus/Vulkan 探测信息属于非致命输出。

## 扩缩容

本模板各 Deployment 均保持单副本。web 与 API Deployment 带有 `1` 的 Launchpad 最小/最大副本注解，API Deployment 在同一 Pod 中运行 queue、discover 与 content-fetch 容器，KubeBlocks PostgreSQL 采用带 ReadWriteOnce 卷的单副本拓扑。经过验证的扩容方式是使用容器资源卡纵向提高 CPU 与内存；更大规模部署应另行评估外部队列、数据库拓扑与迁移协调。

经过验证的低负载配置为：web `100m/25Mi` 至 `1/256Mi`，API `100m/102Mi` 至 `1/1024Mi`，queue `200m/51Mi` 至 `2/512Mi`，discover `100m/25Mi` 至 `1/256Mi`，content-fetch `200m/102Mi` 至 `2/1024Mi`。queue 从 `1` CPU 提升到 `2` CPU 依据是实测 `10.55%` 的 CFS 节流率；最终 S3 窗口测得 `0.66%`。调整资源时按阶梯逐级变更，并在执行链接保存、PDF 上传与导出时观察 `kubectl top`、CFS 节流、内存事件与重启次数。

当资料库记录、高亮、标签或导出历史增长时，扩展 `openebs-backup` 上的 1Gi PostgreSQL 声明；存储类需支持扩容，或配置更大的替代声明。启用对象存储时，Sealos 存储桶用量会自动增长。模板没有需要扩容的应用 PVC。调整容量、恢复数据或删除部署前，请同时备份 PostgreSQL 与可选存储桶。

## 故障排查

### Pod 停留在 Init 或 Job 耗时较长

验证期间共享节点首次镜像拉取耗时约 9 分钟，在早期 360 秒等待窗口下导致一次重启。最终模板在 `pg-init`、`migrate` 与 `wait-for-migration` 中最多等待 900 次、每次 2 秒（约 30 分钟），在 `pg-config` 的每个配置阶段最多等待 180 次。

```bash
kubectl get pod,job,cluster,pvc -n <namespace> | grep <app-name>
kubectl describe cluster -n <namespace> <app-name>-pg
kubectl logs -n <namespace> job/<app-name>-pg-config --tail=100
kubectl logs -n <namespace> job/<app-name>-pg-init --tail=100
kubectl logs -n <namespace> job/<app-name>-migrate --tail=100
```

确认镜像拉取正在推进，并确认 PostgreSQL Cluster 达到 `Running`。数据库健康后 Job 若已耗尽等待窗口，可重跑失败 Job 或重新部署；完成后的 Job 会在 600 秒后过期，数据库状态才是权威依据。

### PostgreSQL 报告连接数或连接槽错误

本模板将 `max_connections` 提升到 `200`，因为 API、queue、discover、content-fetch、迁移任务与客户端连接池共用同一个 PostgreSQL 实例。确认 `pg-config` Job 已完成，并确认数据库返回预期值：

```bash
kubectl logs -n <namespace> job/<app-name>-pg-config --tail=100
kubectl exec -n <namespace> <app-name>-pg-postgresql-0 -c postgresql -- \
  sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -U "$POSTGRES_USER" -d postgres -tAc "SHOW max_connections"'
```

`pg-config`、`pg-init` 与 `migrate` 日志应出现 `PostgreSQL max_connections set to 200` 以及迁移完成记录。若该值仍低于 `200`，检查 `pg-config` 权限、KubeBlocks Configuration 资源与控制器日志。

### PDF 上传显示 Error Uploading 或导出显示 FAILED

无 S3 分支（`enable_s3_storage=false`）按设计在 PDF 上传时显示 `Error Uploading`，并让导出保持 `FAILED` 状态，日志中出现类似 `A bucket name is needed to use Cloud Storage.` 的记录。重新部署并设置 `enable_s3_storage=true` 可启用基于对象存储的 PDF 与导出功能。

启用对象存储后，确认存储桶、存储密钥与注入变量：

```bash
kubectl get objectstoragebucket -n <namespace> | grep <app-name>
kubectl get secret -n <namespace> | grep object-storage-key
kubectl logs -n <namespace> <api-pod> -c queue --tail=200 | grep -i -E 'bucket|export|storage|s3'
kubectl logs -n <namespace> <api-pod> -c content-fetch --tail=200 | grep -i -E 'bucket|upload|storage|s3'
```

导出完成后会在刷新页面后出现在 **Recent exports** 中。若导出状态为 `SUCCEEDED` 但邮件未到达，请使用界面中的 **Download** 按钮；本模板未配置 SMTP 或 SendGrid。

### 应用日志出现弃用提示或无头浏览器警告

后端在启动时输出 Node.js `DEP0169` 警告与 `express-rate-limit` IPv6 `ValidationError`。由于使用无桌面会话的无头运行方式，`content-fetch` 容器还会输出 Chromium DBus、Vulkan 与 GPU 适配器警告。文章抽取、PDF 渲染、导出以及全部健康探针成功时这些消息仍会出现；排查重点是致命错误、OOM Kill、重启次数与失败的数据库查询。

### 账号、存储或已删除部署需要检查

检查 PostgreSQL 声明、可选存储桶对象与工作负载状态：

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl get pods -n <namespace> -l app=<app-name>
kubectl get pods -n <namespace> -l app=<app-name>-api
kubectl get objectstoragebucket -n <namespace> | grep <app-name>
```

删除部署会同时删除 PostgreSQL PVC 以及存在时的私有存储桶。删除或重新部署前请备份两类数据存储。系统没有内置默认管理员可供恢复；请使用已注册账号、从备份恢复凭据，或在无法恢复且未配置邮件投递时部署全新实例。

### 获取帮助

- [Omnivore 自托管指南](https://github.com/omnivore-app/omnivore/blob/bc8edc97a36008f1c77a3f278fcb75a6ae4a9373/self-hosting/GUIDE.md)
- [Omnivore 仓库](https://github.com/omnivore-app/omnivore)
- [Omnivore Issues](https://github.com/omnivore-app/omnivore/issues)
- [Omnivore 文档](https://docs.omnivore.work/)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Omnivore 基于 [GNU Affero General Public License v3.0](https://github.com/omnivore-app/omnivore/blob/bc8edc97a36008f1c77a3f278fcb75a6ae4a9373/LICENSE) 许可。修改或再分发应用前，请阅读上游许可证、声明以及网络使用义务。
