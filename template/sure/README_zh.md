# 在 Sealos 上部署和托管 Sure

Sure 是自托管的个人财务平台，用于管理账户、交易、预算、投资和净资产。本 Sealos 模板运行官方 Sure 2026.12.9 镜像，并配套 KubeBlocks PostgreSQL 16.4、带 Sentinel 的 Redis 7.2.7，以及可选的私有 Sealos 对象存储。

![Sure 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/sure/website-screenshot.webp)

## 关于 Sure 托管

Sure 是 Maybe Finance 的社区维护延续版本。它把银行账户、现金账户、投资、交易、预算、分类、规则、导入、报表和净资产跟踪集中在同一个私有财务工作区中。在新实例上创建的第一个账号会自动获得 `super_admin` 角色。

本模板运行一个 StatefulSet，其中包含 Puma Web 容器和 Sidekiq Worker 容器。PostgreSQL 保存财务记录、用户、规则、设置和加密后的服务商凭据。Redis 承载后台任务和应用队列。两个应用容器共享同一份应用存储，使上传文件、账户徽标、账单和导出文件可同时被 Web 请求和后台任务访问。

默认部署把上传文件保存在挂载到 `/rails/storage` 的 1Gi 本地卷上。部署时开启 `enable_s3_storage=true`，模板会创建私有的 Sealos `ObjectStorageBucket` 并使用对象存储。两种模式下 PostgreSQL 和 Redis 都保留各自的 KubeBlocks 数据卷，因此存储选项影响上传文件，财务数据始终保存在托管数据库中。

## 常见使用场景

- **家庭预算**：在同一家庭空间中跟踪收入、支出、账户余额和分类预算。
- **净资产监控**：把现金、储蓄、投资、房产和负债账户汇总到长期趋势面板。
- **交易审阅**：对交易分类、添加备注、附加文档，并核对导入的账单。
- **投资跟踪**：查看不同机构的持仓、交易、账户价值和组合配置。
- **私密财务记录**：把账单、账户信息和报表保存在家庭自行控制的基础设施上。
- **自托管财务运维**：使用数据库持久化、后台任务、托管 HTTPS 和可选对象存储，无需手工拼装整套服务。

## Sure 托管依赖

模板创建 Sure StatefulSet、两个 init 容器、自动生成的 `SECRET_KEY_BASE`、Worker ConfigMap、KubeBlocks PostgreSQL 16.4 集群、数据库初始化 Job、带 Sentinel 的 KubeBlocks Redis 7.2.7 复制集群、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。默认路径还会创建 1Gi 应用卷；S3 路径创建私有对象存储桶并移除应用卷。

### 部署依赖

- [Sure 官网](https://sure.am/) - 产品介绍、功能展示和客户端信息
- [Sure GitHub 仓库](https://github.com/we-promise/sure) - 源代码、发布版本、问题和社区开发
- [官方 Docker 托管指南](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/docs/hosting/docker.md) - 首用户设置、HTTPS、SMTP、备份和升级
- [官方 Compose 示例](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/compose.example.yml) - 上游 Web、Worker、PostgreSQL、Redis 和存储拓扑
- [Sure 发布版本](https://github.com/we-promise/sure/releases) - 发布说明和镜像标签
- [Sure 问题跟踪](https://github.com/we-promise/sure/issues) - Bug 报告和部署讨论
- [Sure Discord](https://discord.gg/36ZGBsxYEK) - 社区支持和部署交流

## 实现细节

**架构组件：**

- **Sure StatefulSet**：单副本，运行 `web` 和 `worker` 两个容器，使用按摘要固定的官方镜像。
- **Web 容器**：在 `3000` 端口启动 Rails/Puma，提供应用和 `/up`，并把上传文件写入当前存储后端。
- **Worker 容器**：通过 ConfigMap 中的启动脚本运行 Sidekiq，先等待当前 schema migration 完成，再启动后台任务。
- **`wait-for-postgres` init 容器**：使用自动生成的 PostgreSQL 凭据等待 `sure_production` 数据库可用。
- **`wait-for-redis` init 容器**：使用自动生成的密码检查 KubeBlocks Redis 端点。
- **KubeBlocks PostgreSQL 集群**：单个 `postgresql-16.4.0` 副本，带 1Gi 数据卷、默认 `postgres` 数据库和自动生成的连接 Secret。
- **PostgreSQL 初始化 Job**：幂等创建 `sure_production` 数据库，为 StatefulSet 启动做好准备。
- **KubeBlocks Redis 集群**：包含一个 `redis-7` 组件和一个 `redis-sentinel-7` 组件，各自带 1Gi 数据卷；应用通过 `6379` 端口连接 Redis 端点。
- **应用 ConfigMap**：以符合 Sealos 路径规范的 `vn-waitvn-forvn-schemavn-sh` 名称保存 Worker 启动脚本。
- **本地存储路径**：在 Web 和 Worker 中都把 1Gi ReadWriteOnce 卷挂载到 `/rails/storage`。
- **对象存储路径**：创建私有 `ObjectStorageBucket`，Web 和 Worker 从 Sealos 管理的 Secret 读取 `generic_s3` 配置。
- **Service 与 Ingress**：ClusterIP Service 把 `80` 端口转发到容器的命名 `http` 端口；托管 HTTPS Ingress 使用 TLS 重定向、32Mi 请求体上限、64k 缓冲区和 300 秒代理超时发布域名。
- **Sealos App 入口**：桌面快捷方式打开自动生成的公网 HTTPS 地址。

**配置：**

- **镜像**：`ghcr.io/we-promise/sure:2026.12.9@sha256:e0b7770bfcbeb6ea02a9508bd53b12ee20822c1c43111c7e73a204210ab99d67`
- **运行拓扑**：`SELF_HOSTED=true`、`ONBOARDING_STATE=open`、`RAILS_ENV=production`、`WEB_CONCURRENCY=1` 和 `RAILS_MAX_THREADS=3`
- **公网来源**：`APP_DOMAIN`、`ALLOWED_HOSTS` 和 `ALLOWED_ORIGINS` 由 `defaults.app_host` 与 Sealos 集群域名生成；Ingress 使用相同的 HTTPS 域名
- **会话与加密密钥**：`SECRET_KEY_BASE` 使用随机 96 字节 base64 值，并在实例生命周期内保持不变
- **数据库**：`DB_HOST`、`DB_PORT`、`POSTGRES_USER`、`POSTGRES_PASSWORD` 和 `POSTGRES_DB=sure_production` 来自 KubeBlocks 连接 Secret 与初始化 Job
- **Redis**：`REDIS_URL` 指向 KubeBlocks Redis 服务，使用 `/1` 数据库，并通过 `REDIS_PASSWORD` 读取自动生成的密码
- **时区**：`TZ=Asia/Shanghai`
- **默认文件存储**：`ACTIVE_STORAGE_SERVICE=local`；共享 1Gi 卷挂载到 `/rails/storage`
- **可选 S3 输入**：`enable_s3_storage` 默认值为 `'false'`
- **可选 S3 设置**：开启后设置 `ACTIVE_STORAGE_SERVICE=generic_s3`、`GENERIC_S3_REGION=us-east-1`、路径风格请求、私有桶名、外部端点、访问密钥和私钥
- **健康检查**：启动、就绪和存活探针调用 `/up`；启动探针每五秒检查一次，最多 120 次，就绪探针每十秒检查一次，存活探针每二十秒检查一次
- **运行时安全**：UID 和 GID 为 `1000`，非 root 运行，启用 `RuntimeDefault` seccomp，禁止提权并移除全部 Linux capabilities
- **首次启动**：Rails 准备数据库，Worker 等待目标 schema 版本，公网注册页创建首个 `super_admin`
- **AI 服务商**：模板未配置 AI 服务商；onboarding 时可选择 **No AI**，需要时再通过自托管设置添加 OpenAI 兼容凭据

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sure Web | 200m | 2 | 51Mi | 512Mi | 默认 1Gi 共享本地卷，S3 模式无应用卷 |
| Sure Sidekiq Worker | 100m | 1 | 51Mi | 512Mi | 与 Web 共享，S3 模式无应用卷 |
| `wait-for-postgres` init | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-redis` init | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL 初始化 Job | 50m | 500m | 12Mi | 128Mi | 仅数据库 |
| PostgreSQL 集群 | 50m | 500m | 51Mi | 512Mi | 1Gi 数据 |
| Redis 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi 数据 |
| Redis Sentinel 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi 数据 |

线上验证覆盖了本地存储和 S3 存储两个 Sealos 实例。最终模板完成了首用户注册、onboarding、账户创建、一笔 CNY 交易、预算、报表和已认证的 `/sidekiq` 访问。Web 在 `512Mi` 限制下使用约 `504-510Mi`，页面操作期间 CPU 峰值达到 `759m`，因此最终配置使用 2 CPU 限制。Worker 使用约 `459Mi`，冷启动 CPU 峰值达到 `459m`，因此使用 1 CPU。Pod 替换后两个容器都保持 Ready，重启次数为零。S3 模式上传账户徽标后，通过预签名 URL 下载并验证 SHA-256 一致，直接匿名访问对象返回 HTTP `403`。

## 为什么在 Sealos 上部署 Sure？

- **一键完整栈**：通过单个模板创建应用、PostgreSQL、Redis、Service、HTTPS Ingress 和桌面入口。
- **托管 HTTPS**：在公网 TLS 域名发布 Sure，无需维护证书或边缘代理流程。
- **持久财务数据**：把账户、交易、预算、规则和用户保存在 KubeBlocks PostgreSQL 中，Pod 替换后仍可恢复。
- **后台任务就绪**：通过 Redis 和 migration 感知的启动门控运行 Sidekiq，支持导入、计划任务和报表。
- **灵活上传存储**：使用本地应用卷完成紧凑私有部署，或开启私有 Sealos 对象存储桶。
- **Kubernetes 运维**：通过 Canvas 或 Sealos AI 对话查看 Pod、日志、数据库健康、卷和资源卡片。
- **按量付费容量**：从实测资源剖面起步，随家庭数据增长提高 CPU、内存或存储。

## 部署指南

1. 打开 [Sure 模板](https://sealos.io/products/app-store/sure)，点击 **Deploy Now**（立即部署）。
2. 保留自动生成的应用名和域名，然后通过 `enable_s3_storage` 选择是否把上传文件存入私有 Sealos 对象存储桶。
3. 提交部署。首次部署通常在 2-3 分钟内完成；首次拉取镜像和初始化数据库可能需要更长时间。
4. 等 StatefulSet、PostgreSQL 和 Redis 资源进入 Ready 后，打开公网 HTTPS 地址。
5. 打开 `/registration/new` 创建第一个账号。使用可控邮箱和至少八位、同时包含大小写字母、数字和特殊字符的密码。
6. 完成三个 onboarding 页面：个人资料与家庭、显示偏好、工具与 AI 偏好。第一个账号已经是实例的 `super_admin`。
7. 创建账户、添加一笔交易，并打开预算和报表页面，确认核心工作区可用。
8. 初始设置完成后，打开 **Settings > Self-Hosting > Onboarding**，在实例仅限家庭使用时把后续注册设为 **Closed** 或 **Invite-only**。

## 登录与访问

公网入口为 `https://<app_host>.<Sealos 域名>`。Sure 不提供默认邮箱或密码。新实例直接访问 `/registration/new`，输入首个邮箱和密码并提交表单。第一个用户获得 `super_admin` 角色；后续账号根据 onboarding 模式和邀请流程获得对应角色。

密码表单要求至少八位，并包含大写字母、小写字母、数字和特殊字符。注册完成后依次填写个人资料与家庭、选择主题、语言、货币和日期格式，然后选择与家庭匹配的财务工具和 AI 偏好。完成 onboarding 后进入仪表盘。

Sidekiq 面板位于 `/sidekiq`，生产环境仅允许已登录的 `super_admin` 访问。导入、报表生成或行情数据任务运行后，可在这里检查队列处理和计划任务。

密码重置邮件依赖 SMTP，本模板未提供 SMTP 输入。需要邮件重置时，按官方 Docker 指南给两个应用容器添加 SMTP 变量。没有 SMTP 的实例可通过运行中的 Pod 执行 Rails 命令重置密码：

```bash
kubectl exec -n <namespace> <app-name>-0 -- bin/rails runner \
  'u=User.find_by_email_with_legacy_fallback("you@example.com"); u.password="NewPassword!2026"; u.password_confirmation="NewPassword!2026"; u.save!'
```

## 使用 Sure

- **账户**：创建现金、储蓄、投资、房产和负债账户，并设置家庭使用的货币与余额。
- **交易**：录入或导入流水、分类支出、标记转账、附加账单并核对余额。
- **预算**：设置分类预算，对比计划支出与当前活动。
- **投资**：添加持仓和交易，查看账户价值、资产配置和组合变化。
- **报表与净资产**：通过仪表盘报表跟踪现金流、支出、余额历史和整体净资产。
- **规则与自动化**：创建分类规则，由 Sidekiq 处理导入和计划财务任务。
- **家庭与管理员**：以 super admin 管理家庭访问、邀请、onboarding 策略、集成和实例设置。

## 可选 S3 文件存储

设置 `enable_s3_storage=true` 会创建私有 Sealos `ObjectStorageBucket`。Web 和 Worker 随后使用 `ACTIVE_STORAGE_SERVICE=generic_s3`、`us-east-1` 区域、路径风格请求，以及 Sealos 生成的端点、桶、访问密钥和私钥。财务记录继续保存在 PostgreSQL；上传账单、文档、头像、账户徽标和导出文件使用对象存储。

对象存储路径移除应用 PVC，同时保留 PostgreSQL 和 Redis 数据卷。线上验证上传账户徽标后，通过预签名 URL 下载并校验 SHA-256 一致，同时确认未签名对象请求返回 HTTP `403`。切换存储模式前，在 `/rails/storage` 与对象存储桶之间复制现有文件；异地文件备份使用桶版本控制或复制功能。

## 扩缩容

模板固定一个 StatefulSet 副本，并把 Sealos 最小和最大副本数设为 `1`。本地上传使用 Web 与 Sidekiq 共享的 ReadWriteOnce 卷，模板保持受支持的单写入者拓扑。优先纵向扩容：导入、报表生成、大账单或多人同时访问增加时，在 StatefulSet 资源卡片中提高 CPU 和内存。

Web 容器运行一个 Puma worker 和三个线程。测量数据库连接与内存余量后，可一起调整 `WEB_CONCURRENCY`、`RAILS_MAX_THREADS`、CPU 和内存。Worker 运行一个 Sidekiq 进程，大型导入或行情数据任务需要更多 CPU 和内存。PostgreSQL 和 Redis 组件卷通过各自 KubeBlocks 资源卡片扩容，开启 S3 时独立监控私有桶容量。

水平扩容应用需要单独评审。Web 会话位于 Redis，上传文件位于共享存储，Sidekiq worker 还需要协调并发与队列上限。本模板保持单副本，并把纵向扩容作为受支持路径。

## 故障排查

### Pod 停留在 `Init:0/2`

查看 `wait-for-postgres` 和 `wait-for-redis` init 容器日志。确认 PostgreSQL 与 Redis KubeBlocks 集群处于 `Running`，`<app-name>-pg-conn-credential` Secret 存在，Redis 密码 Secret 也已生成。托管服务启动期间，init 容器会重试数分钟。数据库初始化 Job 未完成时，应用同样无法启动。

### 页面返回 502 或停留在启动界面

检查 `/up` 和 `web` 容器日志。首次启动需要执行 Rails 数据库准备，耗时可能高于普通重启。确认 Pod 已连接数据库，Ingress 域名与生成的 `APP_DOMAIN` 一致，Service 已生成 Endpoints。容器因内存不足退出时，把 Web 内存限制提高到实测 `512Mi` 基线以上。

### Sidekiq 没有启动

Worker 启动脚本会等待固定镜像使用的 schema migration 版本。脚本超过重试窗口后，查看 Web 日志中的 migration 失败原因，等 PostgreSQL 健康后重启 StatefulSet。修改模板时保持 `worker` ConfigMap、`worker-start` 挂载路径和 `subPath` 值一致。

### 注册页面跳转到登录页

实例可能已有用户，或 onboarding 被设为 **Closed**。新实例访问 `/registration/new`，并确认 PostgreSQL 中没有旧应用数据。已有实例可登录 super admin，在 **Settings > Self-Hosting > Onboarding** 改为 **Open**，或改用邀请流程。该设置影响新注册，已有账号保持不变。

### 切换到 S3 后上传失败

确认私有 `ObjectStorageBucket` 存在，Web 和 Worker 都读取了 Sealos 生成的对象存储 Secret。端点必须包含 `https://`，`GENERIC_S3_REGION` 必须为 `us-east-1`，`GENERIC_S3_FORCE_PATH_STYLE` 必须为 `true`。私有对象请求返回 HTTP `403` 属于预期行为；验证时使用已认证的 Sure 界面或预签名 URL。切换存储模式前先复制现有文件。

### 密码重置邮件没有到达

本模板未配置 SMTP。按[官方 Docker 指南](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/docs/hosting/docker.md)给两个容器添加 SMTP 地址、端口、凭据、发件人和 TLS 值，然后重启 StatefulSet。需要立即恢复管理访问时，使用 **登录与访问** 中的 Rails runner 命令。

### 升级时保留 secret key

`SECRET_KEY_BASE` 用于签名会话，并为服务商凭据等敏感字段派生加密密钥。升级实例时保留现有值，更换镜像前备份数据库。替换该密钥可能导致加密数据无法读取，并让用户退出登录。升级前后使用数据库与对象存储桶的一致性备份。

### 获取帮助

- [Sure Docker 托管指南](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/docs/hosting/docker.md)
- [Sure GitHub Issues](https://github.com/we-promise/sure/issues)
- [Sure 发布版本](https://github.com/we-promise/sure/releases)
- [Sure Discord](https://discord.gg/36ZGBsxYEK)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Sure 使用 [GNU Affero General Public License v3.0](https://github.com/we-promise/sure/blob/main/LICENSE) 发布。本 Sealos 模板遵循 templates 仓库许可证。Sure 是 Maybe Finance 的社区分支，与 Maybe Finance Inc. 相互独立。
