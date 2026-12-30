# 在 Sealos 上部署和托管 Securo

Securo 是面向个人、家庭和小型企业的开源个人财务管理工具。本 Sealos 模板运行官方 Securo 0.26.0 后端与前端镜像，配合 KubeBlocks PostgreSQL 16.4、带 Sentinel 的 Redis 7.2.7、持久化存储、可选的私有 Sealos 对象存储、HTTPS Ingress 和首次用户管理员初始化流程。

![Securo 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/securo/website-screenshot.webp)

## 关于 Securo 托管

Securo 把账户、交易、预算、目标、发票、资产、周期规则和多币种报表整合到同一个自托管工作区。Web 界面支持手工记账、CSV 导出、文件导入、带角色的工作区、Passkey，以及在启用相应上游能力后的银行连接和 AI 助手。数据库、会话和财务记录始终保存在你自己的 Sealos 命名空间中。

本模板把官方 Securo 后端部署为单副本 StatefulSet，包含独立的 Uvicorn、Celery worker 和 Celery Beat 容器。应用连接启用 pgvector 的 KubeBlocks PostgreSQL 16.4 实例和带 Sentinel 的 KubeBlocks Redis 7.2.7 集群，在启动前运行数据库初始化与迁移 Job，并通过同一个启用 TLS 的 Ingress 发布 Nginx 前端和 `/api` 后端。挂载在 `/app/data/backups` 的 1Gi ReadWriteOnce 卷保存持久化备份状态和 Celery Beat 调度文件。

交易附件支持两种经过验证的存储模式。默认 `enable_s3_storage=false` 会创建 1Gi ReadWriteOnce 卷并挂载到 `/app/data/attachments`。设置 `enable_s3_storage=true` 后会移除该卷并创建私有 Sealos `ObjectStorageBucket`，应用仍通过自身附件 API 提供认证下载。在 `/setup` 创建的第一个账号会成为实例管理员和工作区所有者；模板不会预置管理员密码。

## 常见使用场景

- **个人预算管理**：在一个私有工作区中管理支票账户、银行卡、支出分类、月度预算、储蓄目标和周期账单。
- **家庭或小型企业财务**：与伴侣或团队成员共享工作区、分配角色，并分别维护账户和报表周期。
- **多币种记账**：用不同币种记录交易、查看汇率换算，并把交易数据导出为 CSV 用于会计处理。
- **票据与文档归档**：把收据、发票、PDF 或图片附加到交易，便于后续核对或导出。
- **注重隐私的自托管**：在可控的 Kubernetes 基础设施上运行完整应用栈，把 PostgreSQL、Redis 和附件保存在部署命名空间内。

## 托管 Securo 的依赖条件

本模板提供固定版本的 Securo 后端与前端镜像、包含三个应用容器的 StatefulSet、一个初始化容器、两个初始化 Job、KubeBlocks PostgreSQL 16.4 集群、带 Sentinel 的 KubeBlocks Redis 7.2.7 复制集群、一个 Deployment、两个 Service、一个 Ingress、Sealos App 入口、一个备份卷、三个数据库卷，以及本地附件卷或私有对象存储桶。默认本地存储模式预留 5Gi ReadWriteOnce 存储；启用 S3 存储后预留 4Gi 卷容量并额外使用私有存储桶。

部署需要命名空间具备 KubeBlocks PostgreSQL 与 Redis Operator，以及 `openebs-backup` 存储类。公网 HTTPS 访问在 Sealos Ingress 终止，浏览器通过生成的 `<app-host>.<Sealos domain>` 地址访问前端和后端。核心财务流程无需外部 API Key。模板关闭了邮件投递、银行同步、插件和 AI 助手等可选能力；在上游启用这些能力时，可能需要外网访问和第三方凭据。

### 部署依赖

- [Securo 官网](https://www.usesecuro.com/) - 产品介绍、自托管入口、路线图和移动客户端链接
- [Securo 文档](https://docs.usesecuro.com/) - 安装、配置、功能和运维指南
- [Docker 部署指南](https://docs.usesecuro.com/docs/deployment/docker/) - Docker Compose 配置、环境变量和 S3 附件存储说明
- [Securo GitHub 仓库](https://github.com/securo-finance/securo) - 源码、发布版本、Issue 和贡献指南
- [官方生产 Compose 文件](https://github.com/securo-finance/securo/blob/v0.26.0/docker-compose.prod.yml) - 本模板采用的镜像引用、环境变量、依赖和启动命令
- [Securo 0.26.0 发布版本](https://github.com/securo-finance/securo/releases/tag/v0.26.0) - 本模板固定的上游版本
- [Artifact Hub 上的 Securo Helm Chart](https://artifacthub.io/packages/helm/securo/securo) - 官方 Kubernetes Helm 打包与部署参考
- [Securo 后端容器包](https://github.com/securo-finance/securo/pkgs/container/securo-backend) - 已发布的后端镜像标签和摘要
- [Securo 前端容器包](https://github.com/securo-finance/securo/pkgs/container/securo-frontend) - 已发布的前端镜像标签和摘要
- [Securo GitHub Issue](https://github.com/securo-finance/securo/issues) - 上游缺陷报告和社区支持
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和 Kubernetes 运维指南

## 实现细节

**架构组件：**

- **后端 StatefulSet（`${{ defaults.app_name }}`）**：单副本运行 Securo 后端镜像，包含三个容器：监听 `8000/tcp` 的 Uvicorn API 服务（`${{ defaults.app_name }}`）、处理后台任务的 `celery-worker`，以及执行定时任务的 `celery-beat`。
- **`wait-for-schema` 初始化容器**：循环执行 `alembic current --check-heads`，等待迁移 Job 应用预期架构版本后再允许应用启动。
- **`${{ defaults.app_name }}-migrate` Job**：使用后端镜像和数据库配置执行 `alembic upgrade head`，自动重试失败尝试，并在 StatefulSet 对外服务前成功退出。
- **`${{ defaults.app_name }}-pg-init` Job**：等待 KubeBlocks PostgreSQL 集群就绪，在缺少 `securo` 数据库时创建数据库，并通过幂等重试循环启用 `vector` 扩展。
- **KubeBlocks PostgreSQL 16.4 集群（`${{ defaults.app_name }}-pg`）**：单实例 PostgreSQL，启用 `KB_EMBEDDED_PGVECTOR=on`，使用挂载在 `/home/postgres/pgdata` 的 1Gi ReadWriteOnce 数据卷，连接凭据保存在自动生成的 `${{ defaults.app_name }}-pg-conn-credential` Secret 中。KubeBlocks 自动管理最小权限数据库 Pod RBAC（绑定 `kubeblocks-cluster-pod-role` 的 `kb-<cluster>`），并在删除集群时自动清理。
- **KubeBlocks Redis 7.2.7 集群（`${{ defaults.app_name }}-redis`）**：包含一个 `redis` 组件和一个 `redis-sentinel` 组件的复制集群，每个组件使用 `openebs-backup` 上挂载到 `/data` 的 1Gi ReadWriteOnce 卷。Redis 密码来自自动生成的 `${{ defaults.app_name }}-redis-redis-account-default` Secret，最小权限 Pod RBAC 由 KubeBlocks 自动管理。
- **附件存储（`enable_s3_storage`）**：输入为 `false` 时，创建名为 `${{ defaults.app_name }}-attachments` 的 1Gi ReadWriteOnce PVC，并挂载到后端、worker 和 beat 容器的 `/app/data/attachments`。输入为 `true` 时省略该 PVC 和挂载，改由名为 `${{ defaults.app_name }}-private` 的私有 `ObjectStorageBucket` 保存附件对象。
- **备份卷（`vn-appvn-datavn-backups`）**：通过 StatefulSet 的 `volumeClaimTemplates` 创建 1Gi ReadWriteOnce PVC，并挂载到三个应用容器的 `/app/data/backups`。该卷保存 `/app/data/backups/celerybeat-schedule` 调度文件和跨 Pod 替换的备份状态。
- **前端 Deployment（`${{ defaults.app_name }}-frontend`）**：单副本 Nginx，监听 `8080/tcp`，以 UID 和 GID `101` 运行，提供构建后的 Securo Web 应用，并通过 `BACKEND_URL=http://${{ defaults.app_name }}.${{ SEALOS_NAMESPACE }}.svc.cluster.local:8000` 转发后端流量。
- **应用 Service**：`${{ defaults.app_name }}` 为后端暴露 `8000/tcp`，`${{ defaults.app_name }}-frontend` 为 Nginx 暴露 `80/tcp`。两个 ClusterIP Service 分别选择对应工作负载标签。
- **根 Ingress（`${{ defaults.app_name }}-frontend`）**：以 TLS 发布 `https://<app_host>.<Sealos domain>`，把 `/` 路由到端口 `80` 的前端 Service，把 `/api` 路由到端口 `8000` 的后端 Service。它配置 `32m` 请求体上限、64k 缓冲、关闭代理缓冲、HTTP/1.1 上游、300 秒读写超时、TLS 重定向和 30 天静态资源缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：一个 `app.sealos.io/v1` 链接，从 Launchpad 和 Desktop 打开生成的 HTTPS 地址，并使用 Securo 图标。

**配置：**

- **后端镜像**：`ghcr.io/securo-finance/securo-backend:0.26.0@sha256:7e7026fcad20e18deefb5a33f47af3e38b7bf470862284aa78f0c56dcd153a39`。
- **前端镜像**：`ghcr.io/securo-finance/securo-frontend:0.26.0@sha256:63a44fad655c4d9913708ae24bb5beeb925bbfff65fab90531e5dda65d5f82d6`。
- **生成默认值**：`app_name` 和 `app_host` 使用 `securo-<random>`；`securo_secret_key` 生成随机 64 字符密钥，并作为 `SECRET_KEY` 注入，同时设置 `REQUIRE_SECRET_KEY=true`。
- **附件存储输入**：`enable_s3_storage` 是可选布尔输入，默认值为 `'false'`。`false` 分支设置 `STORAGE_PROVIDER=local` 和 `STORAGE_LOCAL_PATH=/app/data/attachments`。`true` 分支设置 `STORAGE_PROVIDER=s3`，从 Secret `object-storage-key-<namespace>-<app_name>-private` 读取桶名，从 Secret `object-storage-key` 读取访问密钥、私有密钥和外部端点，并使用 `STORAGE_S3_ENDPOINT_URL=https://<external-endpoint>`、`STORAGE_S3_REGION=us-east-1`、path-style 寻址和 HTTPS。
- **数据库连接**：`DATABASE_URL` 使用 `${{ defaults.app_name }}-pg-conn-credential` 中的主机、端口、用户和密码连接数据库 `securo`。模板设置 `DB_POOL_SIZE=5`、`DB_MAX_OVERFLOW=10`、`DB_FORCE_CUSTOM_PLANS=true` 和 `DB_JIT=off`。
- **Redis 连接**：`REDIS_URL` 使用 `${{ defaults.app_name }}-redis-redis-account-default` 中的密码连接 `${{ defaults.app_name }}-redis-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local:6379/0`。
- **后端运行时**：`uvicorn app.main:app --host 0.0.0.0 --port 8000`；`TZ=Asia/Shanghai`、`PYTHONUNBUFFERED=1`、`PYTHONDONTWRITEBYTECODE=1`、`DEBUG=false`、`FRONTEND_URL=https://<app-host>`、`LOCAL_AUTH_ENABLED=true`、`REGISTRATION_ENABLED=true`、`EMAIL_ENABLED=false`、`PLUGINS_ENABLED=false` 和 `AGENTS_ENABLED=false`。
- **代理与可选运行时设置**：`TRUSTED_PROXY_HOPS=1`、`TRUSTED_PROXY_NETWORKS=127.0.0.0/8,::1/128,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,fc00::/7`、`BACKUP_STORAGE_SHARED=true`、`FX_SYNC_MODE=on_demand`、`TESOURO_DIRETO_ENABLED=true` 和 `PERFORMANCE_BENCHMARKS_ENABLED=true`。
- **Celery worker 与 Beat**：`celery -A app.worker worker --loglevel=info --concurrency=2` 执行后台任务。`celery -A app.worker beat --loglevel=info --schedule=/app/data/backups/celerybeat-schedule` 把调度文件保存在可写的备份卷中。
- **前端环境**：`BACKEND_URL` 指向后端 Service，`FRONTEND_URL` 使用生成的公网主机，`TZ=Asia/Shanghai`，`NGINX_CLIENT_MAX_BODY_SIZE=30m` 限制上游请求体大小。
- **端口与路由**：后端监听 `8000/tcp`；Nginx 在 Service 端口 `80/tcp` 后监听 `8080/tcp`。公网 URL 为 `https://<app-host>`，`/` 由前端提供，`/api` 转发到后端。
- **持久化**：`/app/data/backups` 是 `openebs-backup` 上的 1Gi ReadWriteOnce 卷。本地附件模式额外增加挂载到 `/app/data/attachments` 的 1Gi ReadWriteOnce 卷。PostgreSQL、Redis 和 Redis Sentinel 各使用 1Gi ReadWriteOnce 卷。本地模式静态卷总容量为 5Gi，S3 模式为 4Gi。
- **健康探针**：后端启动、就绪和存活探针在 `http` 端口请求 `GET /api/health`，周期分别为 5、10 和 30 秒，启动探针允许 600 秒。前端探针在 `http` 端口请求 `GET /`，周期分别为 5、10 和 30 秒，启动探针允许 300 秒。
- **安全上下文**：应用 Pod 以 UID 和 GID `1000` 运行，设置 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp，禁用提权、丢弃全部 capabilities，并关闭 ServiceAccount Token 挂载。Nginx 以 UID 和 GID `101` 运行，并采用相同限制。
- **上传行为**：Ingress 接受最大 `32m` 的请求体，Nginx 允许 `30m`。应用接受 `jpg`、`jpeg`、`png`、`webp`、`gif`、`heic`、`pdf` 和 `xml` 类型附件；上传流程会拒绝 `.txt` 等不受支持的扩展名。
- **首次启动行为**：PostgreSQL 和 Redis 就绪后，`pg-init` 创建数据库和扩展，`migrate` 执行 Alembic 迁移，`wait-for-schema` 等待最新架构版本，随后 Uvicorn、Celery worker、Celery Beat 和 Nginx 启动。在首个用户完成 `/setup` 前不存在管理员账号。
- **Ingress 与静态资源行为**：启用 TLS 重定向，客户端与代理缓冲区为 64k，关闭代理缓冲，上游使用 HTTP/1.1，超时为 300 秒，静态 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 和 `.png` 资源缓存 30 天。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Securo 后端容器 | 100m | 1 | 51Mi | 512Mi | `/app/data/backups` 1Gi；本地模式或私有 S3 桶中的 `/app/data/attachments` 1Gi |
| `wait-for-schema` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `celery-worker` 容器 | 100m | 1 | 51Mi | 512Mi | 共享 StatefulSet 卷 |
| `celery-beat` 容器 | 100m | 1 | 25Mi | 256Mi | 共享 StatefulSet 卷 |
| Nginx 前端容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `migrate` Job 容器 | 50m | 500m | 25Mi | 256Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL 容器 | 50m | 500m | 51Mi | 512Mi | `/home/postgres/pgdata` 1Gi |
| KubeBlocks Redis 容器 | 50m | 500m | 51Mi | 512Mi | `/data` 1Gi |
| KubeBlocks Redis Sentinel 容器 | 50m | 500m | 51Mi | 512Mi | `/data` 1Gi |

Sealos 线上验证否决了 `256Mi` 后端内存限制：在认证后的仪表盘流量下，容器因 OOMKilled 以退出码 `137` 终止。使用 `512Mi` 时，后端内存保持在 `207.9MiB` 到 `212.5MiB`，平均 CPU 为 `362m`，在包含 180 个 API 与前端请求以及 30 个附件列表请求的 60 秒认证负载窗口中，CFS 节流为 `0.62%`，重启次数为零。同一窗口内，`celery-worker` 在 `1` CPU 和 `512Mi` 下内存为 `268.4MiB`，节流周期为零；`celery-beat` 在 `1` CPU 和 `256Mi` 下内存为 `150.7MiB`，节流周期为零，而 `500m` 候选档位曾产生 `95.3%` 的冷启动节流。Nginx 前端内存为 `34.8MiB` 到 `35.3MiB`，平均 CPU 为 `7m`，在 `500m` CPU 和 `128Mi` 内存下节流周期为零，冷启动节流低于 `3%`。

Alembic 迁移进程的峰值 RSS 为 `128.3MiB`，因此迁移 Job 使用下一档 `256Mi` 内存和 `500m` CPU。`pg-init` 与 `wait-for-schema` 在请求 `50m/12Mi`、限制 `500m/128Mi` 下成功完成。KubeBlocks PostgreSQL、Redis 和 Sentinel 组件保留 Sealos 管理的数据库基线，即请求 `50m/51Mi`、限制 `500m/512Mi`。所有最终工作负载在稳定性窗口中均达到 Ready，OOM kill 和重启次数均为零。

## 为什么在 Sealos 上部署 Securo？

- **一键创建完整应用栈**：通过一个模板创建 StatefulSet、Nginx 前端、PostgreSQL、带 Sentinel 的 Redis、初始化 Job、卷、Service、Ingress、可选对象存储桶和 App 入口。
- **托管公网 HTTPS**：直接获得 Sealos 域名和证书，无需自行维护反向代理。
- **持久化财务记录**：在 Pod 替换后保留 PostgreSQL 数据、Redis 状态、备份、Celery Beat 调度和本地附件。
- **可选私有对象存储**：把附件切换到私有 Sealos `ObjectStorageBucket`，同时保持前端和附件 API 不变。
- **经过实测的资源档位**：从经过冷启动、管理员初始化、登录、交易操作、附件上传、导出和 60 秒稳定性窗口验证的 CPU 与内存限制起步。
- **Kubernetes 可观测性**：通过 Canvas 或 Sealos AI 对话框检查 StatefulSet、Deployment、KubeBlocks 集群、Job、Pod、Service、Ingress、PVC、Secret 和事件。
- **按量使用容量**：随着账户数据、附件或数据库规模增长，在资源卡中调整 CPU、内存和存储。
- **快速升级**：替换固定版本的应用镜像时保留数据库、Redis、备份和附件存储。

## 部署指南

1. 打开 [Securo 模板](https://sealos.io/products/app-store/securo) 并点击 **Deploy Now**。
2. 保留生成的应用程序名称和公网主机名，或填写自己的有效名称。保持 `enable_s3_storage` 关闭以使用本地附件卷，或开启它以创建私有 Sealos 对象存储桶。提交部署。
3. 典型部署时间约 2-3 分钟；首次拉取镜像和数据库初始化可能更久。可在 Canvas 中观察 PostgreSQL 与 Redis 集群、`pg-init` 和 `migrate` Job、StatefulSet、Deployment、Pod、Service、Ingress 和 PVC。
4. 等待 KubeBlocks PostgreSQL 和 Redis 集群显示 `Running`，两个初始化 Job 完成，后端 Pod 显示 `3/3 Running`，前端 Pod 显示 `1/1 Running`。
5. 在浏览器中打开 `https://<app-host>/setup`。
6. 输入显示名称、邮箱地址、密码和确认密码，选择工作区币种，然后点击 **Create Admin Account**。
7. 第一个账号会成为超级用户和工作区 OWNER。Securo 会创建个人工作区、默认的 `Wallet` 支票账户、默认分类和默认规则。可以完成或跳过引导清单。
8. 后续登录时打开 `https://<app-host>/login`，使用管理员邮箱和密码登录。
9. 添加账户和交易、设置预算或目标、上传收据附件，并在报表或交易视图导出 CSV 文件。
10. 在 Canvas 中检查存储用量。本地附件模式使用 1Gi PVC；S3 模式把附件保存在私有桶中，同时保留备份、PostgreSQL、Redis 和 Sentinel 卷。

## 访问与首次登录

公网入口为 `https://<app-host>`。模板没有默认管理员凭据。新部署时打开 `https://<app-host>/setup` 创建第一个账号。Securo 会把第一个注册账号设为超级用户和工作区 OWNER，并初始化 `Wallet` 支票账户、默认分类和默认规则。

首次登录步骤：

1. 打开 `https://<app-host>/setup`。
2. 输入管理员名称、邮箱地址，并在两个密码字段中输入相同密码。
3. 选择工作区币种，点击 **Create Admin Account**。
4. 在五步引导页面完成配置，或点击 **Skip setup** 跳过。
5. 确认仪表盘显示新工作区、钱包余额，以及 Transactions、Accounts、Reports、Budgets、Goals、Categories、Payees、Groups 和 Rules 导航。

管理员创建完成后，匿名访问 `/setup` 会重定向到 `/login`，`POST /api/setup/create-admin` 返回 HTTP `403`。登录页还提供 `/register` 本地注册入口，`REGISTRATION_ENABLED=true` 允许本地账号注册。成员可通过工作区设置和邀请进行管理。

模板设置 `EMAIL_ENABLED=false`，因此密码重置邮件不可用。已登录用户可以在应用中修改账号安全设置。若管理员密码丢失，需要在上游部署中配置 SMTP 并启用邮件，或者重建 PostgreSQL 卷并重新执行首次设置。请把 PostgreSQL、备份卷和对象存储桶作为敏感财务与凭据数据妥善保护。

## 使用 Securo

- **账户与交易**：创建支票、储蓄、银行卡或投资账户，记录收入和支出，搜索或筛选交易，并查看余额变化。
- **导入与导出**：在 Import 视图导入 OFX、QIF、CAMT 或 CSV 对账单，并通过 `/api/transactions/export` 把筛选后的交易导出为 CSV。
- **预算、目标与周期活动**：设置月度预算、储蓄目标、周期交易和分类规则，让日常支出自动归类。
- **报表与资产**：查看净资产、收入与支出对比、分类趋势和资产估值；在 `PERFORMANCE_BENCHMARKS_ENABLED=true` 时，业绩基准功能可以查询 Yahoo Finance 或巴西市场指数。
- **附件**：向交易上传收据、发票、图片或 PDF。本地模式把文件保存在 `/app/data/attachments`；S3 模式把对象保存在私有桶中，并通过 `/api/transactions/<transaction-id>/attachments/<attachment-id>` 提供认证下载。
- **健康检查与探针**：后端就绪后 `GET /api/health` 返回 HTTP `200`，Ingress 把 `/api` 直接路由到后端 Service。

线上验证完成了首次管理员设置，确认第一个账号成为 OWNER，创建了 `12.34 USD` 交易，上传 PNG 附件并核对 SHA-256 摘要，通过认证 API 创建了 30 笔交易，导出 CSV 返回 HTTP `200`，并确认交易、余额和管理员会话在 Pod 替换后继续保留。在 S3 分支中，通过认证附件 API 上传的 4,898 字节 PNG 经应用代理下载和 S3 存储提供方直接读取后的 SHA-256 均与原始文件一致；匿名直接访问原始对象 URL 返回 HTTP `403`。顺序执行的 API 与前端稳定性验证中，全部 180 个负载请求和 30 个附件列表请求均返回 HTTP `200`。

## 扩缩容

本模板运行一个后端 StatefulSet 副本、一个前端 Deployment 副本、一个 PostgreSQL 实例，以及一个 Redis 实例和一个 Sentinel 实例。当前拓扑下请保持 StatefulSet 为 `1` 个副本：备份卷和本地附件卷使用 ReadWriteOnce，Celery Beat 必须以单调度器运行，随附的 PostgreSQL 和 Redis 集群使用单实例组件。横向扩展需要共享文件存储、独立单调度器部署，以及在本模板之外设计的 KubeBlocks 复制或高可用方案。

可以在 StatefulSet 和 Deployment 资源卡中调整 CPU 与内存。实测档位为：后端和 Celery worker 使用 `100m/51Mi` 请求与 `1` CPU/`512Mi` 限制，Celery Beat 使用 `100m/25Mi` 到 `1` CPU/`256Mi`，Nginx 和初始化容器使用 `50m/12Mi` 到 `500m/128Mi`。导入超大对账单或同时运行多个重型后台任务前应提高内存，多用户并发操作时提高 CPU。提升限制时请保持请求与 Sealos 资源阶梯对齐。

备份卷、本地附件卷、PostgreSQL 卷、Redis 卷和 Sentinel 卷都从 1Gi 开始。交易历史、发票、工作区和报表增长时扩大 PostgreSQL 卷；本地附件累积时扩大附件卷，或启用 `enable_s3_storage` 把附件容量迁移到 Sealos 对象存储。模板不会声明 S3 桶的容量上限，需要在 Sealos 控制台监控桶用量。

## 故障排查

### 后端容器在登录或使用仪表盘时被 OOMKilled

线上验证显示，`256Mi` 后端内存限制在认证后的仪表盘流量下触发 OOMKilled，退出码为 `137`；`512Mi` 档位内存保持在约 `210MiB`，重启次数为零。如果后端在正常使用中重启，先检查 Pod 状态和近期日志，再把限制提高到至少 `512Mi`：

```bash
kubectl top pod -n <namespace> <app-name>-0 --containers
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=150
```

### Celery Beat 因权限错误退出或进入 CrashLoopBackOff

Celery Beat 默认把调度文件写到 `/app/celerybeat-schedule`，而容器文件系统对于非 root 运行时是只读的。模板传入 `--schedule=/app/data/backups/celerybeat-schedule`，把文件写入可写的备份卷。请确认启动参数、PVC 绑定状态和日志：

```bash
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A8 'celery-beat'
kubectl logs -n <namespace> <app-name>-0 -c celery-beat --tail=120
kubectl get pvc -n <namespace> | grep <app-name>
```

确认 `vn-appvn-datavn-backups-<app-name>-0` 已 Bound，并且 beat 命令包含 `--schedule=/app/data/backups/celerybeat-schedule`。

### Redis Sentinel 一直 Pending 或无法创建卷

Redis 集群同时包含 `redis` 和 `redis-sentinel` 组件。两个 `volumeClaimTemplates` 都必须声明 `storageClassName: openebs-backup`，否则全新部署时 Sentinel PVC 可能一直处于 Pending。检查 KubeBlocks 集群、组件 PVC 和事件：

```bash
kubectl get clusters.apps.kubeblocks.io -n <namespace> | grep <app-name>
kubectl get pvc -n <namespace> | grep -E 'redis|sentinel'
kubectl describe pvc -n <namespace> <sentinel-pvc-name>
kubectl get events -n <namespace> --sort-by=.lastTimestamp | tail -30
```

确认 Redis 集群达到 `Running`，两个 Redis PVC 都在 `openebs-backup` 上 Bound，并且后端可以访问 `<app-name>-redis-redis-redis.<namespace>.svc.cluster.local:6379`。

### S3 模式下附件上传或下载失败

设置 `enable_s3_storage=true` 后，模板会创建名为 `<app-name>-private` 的私有 `ObjectStorageBucket`。后端从 Secret `object-storage-key-<namespace>-<app-name>-private` 读取桶名，从 Secret `object-storage-key` 读取端点和密钥。检查存储桶是否存在、后端是否使用 `STORAGE_PROVIDER=s3`，以及生成的 Secret 是否齐全：

```bash
kubectl get objectstoragebucket -n <namespace> | grep <app-name>
kubectl get secret -n <namespace> | grep -E 'object-storage-key'
kubectl exec -n <namespace> <app-name>-0 -c <app-name> -- sh -c 'env | grep -E "STORAGE_PROVIDER|STORAGE_S3_BUCKET|STORAGE_S3_ENDPOINT_URL"'
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=150 | grep -i -E 's3|storage|upload|error|traceback'
```

Web 应用通过认证后的附件 API 下载文件。匿名直接请求 S3 对象 URL 应返回 HTTP `403`，请保持存储桶策略为私有。检查访问 `objectstorageapi.<region-domain>` 的外发 HTTPS 连通性，并确认附件记录的 `storage_key` 非空。

### 上传被拒绝或返回 HTTP 413

Ingress 允许最大 `32m` 的请求体，Nginx 设置 `NGINX_CLIENT_MAX_BODY_SIZE=30m`。超过限制的文件会在代理层失败。应用接受 `jpg`、`jpeg`、`png`、`webp`、`gif`、`heic`、`pdf` 和 `xml` 附件；上传校验会拒绝 `.txt` 及其他扩展名。检查响应状态和前端、后端日志：

```bash
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=120 | grep -i -E 'attachment|upload|413|unsupported'
kubectl get ingress -n <namespace> <app-name>-frontend -o yaml | grep -A2 'proxy-body-size'
```

请使用受支持的文件类型，并把单个文件保持在配置限制以内。只有在确认 Pod 内存余量可以承载更大上传后，才同步提高 Ingress 和 Nginx 的限制。

### `/setup` 重定向到 `/login` 或返回 HTTP 403

第一个管理员账号创建完成后，这是预期行为。`/setup` 页面会重定向到 `/login`，`POST /api/setup/create-admin` 返回 HTTP `403`。请使用首次设置时填写的管理员邮箱和密码登录。`EMAIL_ENABLED=false` 时邮件密码重置不可用；可以配置 SMTP 并在上游启用邮件，或者重建数据库卷重新执行首次设置。请把 PostgreSQL 和备份卷作为凭据存储保护。

### 获取帮助

- [Securo 文档](https://docs.usesecuro.com/)
- [Docker 部署指南](https://docs.usesecuro.com/docs/deployment/docker/)
- [Securo GitHub Issue](https://github.com/securo-finance/securo/issues)
- [Securo 发布版本](https://github.com/securo-finance/securo/releases)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Securo 使用 [GNU Affero General Public License v3.0](https://github.com/securo-finance/securo/blob/v0.26.0/LICENSE) 许可证。修改、分发或运营该服务前，请核对上游许可证义务。
