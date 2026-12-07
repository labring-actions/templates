# 在 Sealos 上部署和托管 Rustrak

Rustrak 是采用 Rust 编写的自托管、兼容 Sentry 的错误追踪平台。本模板运行 Rustrak `v0.38.1`，默认使用 SQLite，也可以选择由 KubeBlocks 托管的 PostgreSQL 数据库；模板同时提供持久存储、公网 HTTPS 地址和开箱即用的控制台。

![Rustrak 错误追踪网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/rustrak/website-screenshot.webp)

## 关于 Rustrak 托管

Rustrak 通过 Sentry envelope 和 store 协议接收应用事件，现有 Sentry SDK 只需切换到对应 DSN，就能上报异常、消息、发布版本和性能数据。控制台把事件归并为问题，并在一个界面中提供搜索、堆栈跟踪、事件时间线、项目设置、日志、性能、可用性、Crons、告警和 AI 智能体追踪。

Rustrak 以单副本 StatefulSet 运行，监听容器端口 `8080`。默认 SQLite 数据库位于 `/data/rustrak.db`；启用 PostgreSQL 后使用 `v0.38.1-postgres` 镜像和 KubeBlocks PostgreSQL 16.4.0 集群。1Gi 的 `/data` 卷还会保存上传的 Source Map、ingest 产物、插件和其他本地运行文件，Pod 重建或升级后仍然保留。

Sealos 负责创建 ClusterIP Service、托管 HTTPS Ingress、证书、App 入口、持久卷和可选的 PostgreSQL 集群。数据库为空时首次启动，Rustrak 会使用必填的 `admin_email` 和 `admin_password` 创建所有者账号。登录 `/login`，创建项目、复制 DSN，再用 Sentry SDK 上报事件。

## 常见使用场景

- **自托管错误追踪**：在自己的云工作空间中保存堆栈跟踪、事件、问题和发布上下文。
- **兼容 Sentry SDK**：让 JavaScript、Python、Go、Rust、PHP、移动端或后端 Sentry SDK 直接连接 Rustrak DSN。
- **小团队应用监控**：在一个工作空间集中查看问题、日志、发布、性能事件、可用性、Crons 和告警。
- **私有副业与内部工具**：用生成的 HTTPS 地址和持久数据卷运行轻量追踪服务。
- **AI 智能体与任务监控**：通过 Sentry 协议收集智能体、自动化、Worker 和定时任务的失败与追踪信息。

## Rustrak 托管依赖

- 一个可容纳单个 Rustrak 副本和 1Gi 应用卷的 Sealos 工作空间。
- SQLite 后端无需外部数据库；PostgreSQL 后端会增加一个 KubeBlocks 集群和一个 1Gi 数据库卷。
- 用于初始所有者账号的有效邮箱和强密码。
- 首次拉取 `rustrak/rustrak-server:v0.38.1` 或 `rustrak/rustrak-server:v0.38.1-postgres` 时需要访问 Docker Hub。
- 用于控制台、项目设置和 DSN 管理的现代浏览器。
- 可选：用于邮件邀请和告警投递的 SMTP 中继。

### 部署依赖

- [Rustrak 官网](https://rustrak.dev) - 产品介绍和自托管入口
- [Rustrak 安装指南](https://rustrak.dev/getting-started/installation) - Docker、Compose、SQLite 和 PostgreSQL 部署说明
- [Rustrak 环境变量](https://rustrak.dev/configuration/environment) - 服务、数据库、安全、邮件和速率限制配置
- [Rustrak 生产检查清单](https://rustrak.dev/configuration/production) - HTTPS、会话密钥、备份和反向代理建议
- [Rustrak GitHub 仓库](https://github.com/rustrak/rustrak) - 源码、版本发布和问题追踪
- [Rustrak v0.38.1 版本](https://github.com/rustrak/rustrak/releases/tag/v0.38.1) - 当前部署版本的发布说明
- [Rustrak Docker 镜像](https://hub.docker.com/r/rustrak/rustrak-server) - 已发布的服务端标签
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **Rustrak StatefulSet**：单副本运行 `rustrak/rustrak-server:v0.38.1`（SQLite）或 `rustrak/rustrak-server:v0.38.1-postgres`（PostgreSQL），监听容器端口 `8080`。
- **控制台与接收 API**：同一个进程提供 `/` 浏览器控制台、`/login` 认证、`/api` 管理 API 和兼容 Sentry 的事件接收端点。
- **应用卷**：一个 1Gi ReadWriteOnce 卷 `vn-data` 挂载到 `/data`，保存 SQLite 数据库、Source Map、ingest 产物、插件和本地运行状态。
- **SQLite 后端**：默认数据库位于 `/data/rustrak.db`，适合个人项目和小团队。
- **PostgreSQL 后端**：KubeBlocks PostgreSQL 16.4.0 集群 `<app>-pg` 采用单副本和 1Gi 卷；`<app>-pg-init` Job 创建 `rustrak` 数据库，`wait-for-postgres` 初始化容器负责等待数据库就绪后再启动应用。
- **Service 与 Ingress**：ClusterIP Service 的 `80` 端口转发到命名端口 `http`；Sealos 托管的 Ingress 通过 HTTPS 发布控制台和事件接收端点。
- **App 入口**：打开 Rustrak 公网地址，未登录访客会进入 `/login`。
- **健康检查**：`/health` 驱动启动探针和存活探针；`/health/ready` 在接收流量前检查数据库和 digest 服务。
- **运行安全**：应用 Pod 以 UID/GID `65532` 运行，启用 `runAsNonRoot`、`fsGroup`、`allowPrivilegeEscalation: false`，移除全部 capabilities，并使用 `RuntimeDefault` seccomp 配置。

**配置：**

- **镜像选择**：`enable_postgresql: "false"` 使用 SQLite 镜像；`enable_postgresql: "true"` 使用 PostgreSQL 镜像并创建托管数据库。
- **容器端口**：`8080`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **公网 URL 变量**：`PUBLIC_URL` 接收生成的 HTTPS 地址，并写入每个项目的 DSN。
- **所有者初始化**：`CREATE_SUPERUSER` 接收 `admin_email:admin_password`；仅在所选数据库没有用户时创建账号。
- **会话密钥**：`SESSION_SECRET_KEY` 使用 64 字节随机数据生成稳定的 Base64 值，长度约 88 个字符，保证 HTTPS 代理后的会话安全。
- **HTTPS 代理模式**：`SSL_PROXY=true` 启用安全 Cookie，并正确处理外部请求协议。
- **PostgreSQL 连接**：`DATABASE_URL` 由 KubeBlocks 凭据 Secret 组装，`DATABASE_MAX_CONNECTIONS=10` 设置应用连接池上限。
- **遥测**：`RUSTRAK_TELEMETRY=off` 关闭匿名使用报告。
- **时区**：`TZ=Asia/Shanghai`
- **Ingress 限制**：请求体上限 32Mi，客户端和代理缓冲区 64k，扩大请求头缓冲区，并设置 300 秒代理超时，支持 Source Map 上传和长时间事件接收。
- **有状态拓扑**：每个数据库对应一个 Rustrak 进程和一个写入副本；StatefulSet、Service、Ingress 和 App 入口使用同一应用身份。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rustrak | 50m | 500m | 12Mi | 128Mi | 1Gi |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| wait-for-postgres（初始化） | 50m | 500m | 12Mi | 128Mi | - |
| pg-init Job | 50m | 500m | 12Mi | 128Mi | - |

两种数据库分支均完成了线上验证。SQLite 部署零重启达到 Ready，创建所有者和项目后成功接收 Sentry 事件并显示堆栈跟踪；替换 Pod 后 8 秒恢复 Ready，所有者、项目和事件完整保留，18 次稳态采样占用约 `15Mi` 内存和 `4m` CPU。PostgreSQL 部署完成数据库创建、初始化 Job、迁移、登录、项目创建、DSN 上报和事件详情展示，全程零重启；应用数据库内确认存在 1 个用户、1 个问题和 1 个事件。

## 为什么在 Sealos 上部署 Rustrak？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个部署流程提供 Rustrak 所需的应用、数据库、存储、HTTPS 入口和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久卷、Service、Ingress、App 入口和可选 PostgreSQL 集群。
- **后端可选**：用小体积 SQLite 起步，或启用 KubeBlocks PostgreSQL 获得独立数据库服务。
- **持久存储**：把 SQLite 数据库、Source Map、插件和本地运行文件保存在托管卷上。
- **托管 HTTPS**：用生成域名和自动管理的证书发布控制台与 Sentry 事件接收端点。
- **资源可控**：在 Canvas 或 Sealos AI 对话中查看并调整 CPU、内存和存储。
- **Kubernetes 运维能力**：使用健康探针、非 root 安全配置、声明式存储，并查看 Pod 日志和事件。
- **按量使用资源**：从实测的 128Mi 配置起步，根据事件量、Source Map 和保留周期增加容量。

## 部署指南

1. 打开 [Rustrak 模板](https://sealos.cn/products/app-store/rustrak)，点击 **立即部署**；国际站入口为 [sealos.io](https://sealos.io/products/app-store/rustrak)。
2. 填写有效的 `admin_email` 和强 `admin_password`。
3. 保持 `enable_postgresql` 关闭以使用 SQLite，或开启它使用 KubeBlocks PostgreSQL。
4. 保留自动生成的应用名称、公网域名和 1Gi 卷，然后开始部署。
5. 等待 2-3 分钟，直到 StatefulSet、数据库资源、健康检查和 HTTPS 证书就绪。
6. 打开生成的 Rustrak 地址，在 `/login` 使用第 2 步的邮箱和密码登录。
7. 创建项目、复制 DSN，配置 Sentry SDK 并发送测试事件；问题会出现在项目问题列表中。

### 登录与首次设置

初始账号是 Rustrak 所有者。模板通过 `CREATE_SUPERUSER` 传递 `admin_email` 和 `admin_password`；数据库没有用户时，Rustrak 才会创建该账号。首个用户存在后，修改这两个输入会保留现有账号和密码。首次启动日志显示 `Superuser created`，后续重启显示 `CREATE_SUPERUSER set but users already exist. Skipping superuser creation.`。

打开 `/login`，使用部署时设置的所有者凭据登录。登录页服务现有账号，新成员通过所有者的团队和项目流程加入。进入 **Settings → Members** 可以添加成员并分配角色。邮件邀请和告警邮件需要 SMTP 中继，通过 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USERNAME`、`SMTP_PASSWORD` 和 `SMTP_FROM` 等变量配置；模板默认不带 SMTP 配置。

Rustrak 控制台没有自助密码重置流程，请妥善保管所有者密码。存在其他所有者账号时，可以在 **Settings → Members** 中删除并重新创建账号。唯一所有者密码不可用时，先备份 `/data` 和数据库，再替换部署。

### 选择数据库后端

在部署时选择数据库后端。SQLite 把数据库和本地产物一起放在 `/data`，适合小规模单节点运行。PostgreSQL 使用独立的 KubeBlocks 集群保存应用数据行，Source Map、ingest 产物和插件继续放在应用卷。

`enable_postgresql` 输入会选择对应服务端镜像和数据库连接配置。把现有安装迁移到另一种后端时，使用全新部署，并通过经过验证的应用级流程迁移相关数据。

## 扩缩容

本模板在两种后端下都保持一个 Rustrak 副本。Rustrak 官方要求每个数据库对应一个进程，`/data` ReadWriteOnce 卷也承载单写入副本所需的本地产物。单副本可以支撑个人项目、小团队以及 SQLite 官方给出的约每小时 1,000 个事件范围；PostgreSQL 适合更高事件量，应用拓扑继续维持一个写入副本。

在 Rustrak StatefulSet 的资源卡片中纵向扩容。事件接收、Source Map 处理或长期保留抬高工作集时增加内存；请求处理持续限流时增加 CPU。Source Map、插件和本地产物增长时扩展 1Gi 的 `/data` 卷；PostgreSQL 模式还会显示独立的 1Gi 数据库卷，可在事件保留量增长时扩展。

服务端默认全局限额为每分钟 60,000 个事件、每小时 1,000,000 个事件；项目限额为每分钟 20,000 个事件、每小时 300,000 个事件。资源受限的部署可以调整 `MAX_EVENTS_PER_MINUTE`、`MAX_EVENTS_PER_HOUR`、`MAX_EVENTS_PER_PROJECT_PER_MINUTE` 和 `MAX_EVENTS_PER_PROJECT_PER_HOUR`。

需要持续增长时，让数据库和应用连接池运行在现有 CPU、内存范围内，单独监控 PostgreSQL 集群，并在事件数据库或 `/data` 达到容量前增加存储。确认目标版本支持共享数据库、共享产物存储和多写入拓扑后，再引入应用层横向扩容。

## 故障排查

### 修改部署输入后无法登录管理员账号

`CREATE_SUPERUSER` 仅在数据库没有用户时创建账号。修改现有部署的 `admin_email` 或 `admin_password` 会保留原账号和密码。使用首次部署的凭据登录，或者以另一位所有者身份登录，在 **Settings → Members** 中删除账号后重新创建。旧会话与当前账号冲突时，清理 Rustrak 域名的浏览器 Cookie。

### PostgreSQL 集群一直停留在 Creating

检查 `<app>-pg` KubeBlocks 集群、PostgreSQL Pod 和 `<app>-pg-init` Job。应用会等待 PostgreSQL 就绪后再执行迁移，Job 则在数据库端口可用后创建 `rustrak` 数据库。镜像拉取缓慢、工作空间容量不足或 KubeBlocks StorageClass 不可用都会阻塞整条启动链路。确认集群进入 `Running`、初始化 Job 进入 `Complete`，随后 Rustrak Pod 进入 Ready。

### 大批量事件期间 Pod 退出

当前实测应用配置使用 128Mi 内存上限。较大的 Source Map、较长保留周期或超过速率限制的突发流量都会抬高内存占用。检查 Pod 内存、`OOMKilled` 状态和重启次数，降低 `MAX_EVENTS_PER_*` 数值，并把内存上限提高到下一档 Sealos 配置。持续事件量较大时启用 PostgreSQL。

### Source Map 上传返回 HTTP 413

Ingress 接受最大 32Mi 的请求体。上传的 Source Map 超过该大小时，提高 `nginx.ingress.kubernetes.io/proxy-body-size` 注解，并确认应用侧 Source Map 上限。`/data` 卷也需要为每份保存的 Source Map 预留足够空间。

### 控制台能打开但 API 请求失败

检查 Ingress 域名和 TLS 证书，再通过公网地址访问 `/health` 和 `/health/ready`。查看 Pod 日志中的数据库错误、会话密钥校验失败或卷权限问题。应用以 UID `65532` 运行，`fsGroup` 保证 `/data` 对该用户可写。PostgreSQL 模式还需要检查凭据 Secret、`rustrak` 数据库和 KubeBlocks 集群状态。

### 修改配置后会话失效

模板会为每次部署生成稳定的 `SESSION_SECRET_KEY`。替换该值会使现有 Cookie 失效，修改公网域名也会改变 Cookie 来源。恢复原密钥，或者在新域名上重新登录。更新其他设置时保留已生成的密钥。

### 获取帮助

- [Rustrak 安装指南](https://rustrak.dev/getting-started/installation)
- [Rustrak 环境变量](https://rustrak.dev/configuration/environment)
- [Rustrak 生产检查清单](https://rustrak.dev/configuration/production)
- [Rustrak GitHub 问题追踪](https://github.com/rustrak/rustrak/issues)
- [Rustrak Docker 镜像](https://hub.docker.com/r/rustrak/rustrak-server)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Rustrak 使用 [GNU Affero 通用公共许可证 v3.0](https://github.com/rustrak/rustrak/blob/v0.38.1/LICENSE) 发布。本模板是维护在 Sealos 模板仓库中的独立部署定义，并按照该仓库的许可证分发。
