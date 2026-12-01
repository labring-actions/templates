# 在 Sealos 上部署和托管 Rustrak

Rustrak 是使用 Rust 编写的自托管、兼容 Sentry 的错误追踪平台。本 Sealos 模板运行 Rustrak `v0.36.1`，使用单容器和 SQLite 存储，提供公网 HTTPS 地址，并通过 App 入口访问问题、日志、发布、性能事件、Cron 和告警。

![Rustrak 官网与错误追踪面板预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/rustrak/website-screenshot.webp)

## 关于 Rustrak 托管

Rustrak 接收官方 Sentry SDK 发送的事件，并在容器端口 `8080` 上同时提供事件接收 API、REST API 和仪表盘。应用将收到的事件聚合为问题，保存日志和发布信息，并在同一个界面中提供性能、Web Vitals、Cron、告警和智能体视图。

本模板运行一个 StatefulSet 副本，SQLite 位于同一个容器内。数据库文件保存在 `/data/rustrak.db`，上传的 Source Map 保存在 `/data/sourcemaps`，一个 1Gi ReadWriteOnce 卷在 Pod 重建和升级后继续保留这些数据。Sealos 提供 ClusterIP Service、托管 HTTPS Ingress 和仪表盘 App 入口。

数据库为空时首次启动，Rustrak 使用 `admin_email` 和 `admin_password` 输入创建所有者账号。使用这组凭据登录，创建项目，并把项目的 DSN 配置到应用的 Sentry SDK 中。

## 常见使用场景

- **自托管错误追踪**：在自己的基础设施中保存应用异常、堆栈和发布上下文。
- **兼容 Sentry SDK**：让现有的 JavaScript、Python、Go、Rust 或移动端 Sentry SDK 直接连接 Rustrak DSN。
- **小团队监控**：在同一个工作空间查看问题、日志、发布、性能事件、Web Vitals、Cron 和告警。
- **独立项目与内部工具**：为需要私有事件接收地址的服务运行轻量追踪平台。
- **智能体与自动化监控**：通过兼容 Sentry 的协议收集 AI 智能体和后台任务产生的错误与追踪。

## Rustrak 托管依赖

- 一个能够容纳一个 Rustrak 副本和一个 1Gi 持久卷的 Sealos 工作空间。
- 用于仪表盘、项目设置和 DSN 管理的现代浏览器。
- 首次拉取 `rustrak/rustrak-server:v0.36.1` 镜像时需要访问 Docker Hub。
- 启用邮件告警或团队邀请时需要可用的 SMTP 中继。

### 部署依赖

- [Rustrak 官网](https://rustrak.dev) - 产品介绍和自托管文档
- [Rustrak 安装指南](https://rustrak.dev/getting-started/installation) - Docker、Compose、SQLite 和 PostgreSQL 配置
- [Rustrak 环境变量](https://rustrak.dev/configuration/environment) - 服务、数据库、安全、邮件和限流设置
- [Rustrak 生产检查清单](https://rustrak.dev/configuration/production) - HTTPS、会话密钥、备份和反向代理说明
- [Rustrak GitHub 仓库](https://github.com/rustrak/rustrak) - 源码、版本发布和问题跟踪
- [Rustrak Docker 镜像](https://hub.docker.com/r/rustrak/rustrak-server) - 已发布的服务端标签
- [Rustrak v0.36.1 发布页](https://github.com/rustrak/rustrak/releases/tag/v0.36.1) - 当前部署版本的发布说明
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **Rustrak StatefulSet**：单副本运行 `rustrak/rustrak-server:v0.36.1`，容器端口为 `8080`，提供仪表盘、REST API 和 Sentry 事件接收。
- **SQLite 数据卷**：一个名为 `vn-data` 的 1Gi ReadWriteOnce 卷挂载到 `/data`，保存 `/data/rustrak.db` 和 `/data/sourcemaps` 下的 Source Map。
- **Service**：ClusterIP 的 `80` 端口转发到命名 `http` 容器端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，客户端和代理缓冲区 64k，代理超时 300 秒，静态资源缓存 30 天。
- **App 入口**：打开 `/` 的仪表盘；未登录访问会进入 `/login` 页面。
- **健康探针**：启动和就绪探针调用 `GET /health/ready`，存活探针调用 `GET /health`。
- **运行安全**：Pod 以 UID/GID `65532` 运行，设置 `runAsNonRoot`、`fsGroup`、`RuntimeDefault` seccomp 配置、`allowPrivilegeEscalation: false`，并丢弃全部 Linux capabilities。

**配置：**

- **镜像**：`rustrak/rustrak-server:v0.36.1`
- **容器端口**：`8080`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **公网地址变量**：`PUBLIC_URL` 接收生成的 HTTPS 地址，并写入每个项目的 DSN。
- **管理员初始化**：`CREATE_SUPERUSER` 组合 `admin_email` 和 `admin_password`；Rustrak 仅在数据库没有用户时使用这组凭据。
- **会话密钥**：`SESSION_SECRET_KEY` 接收 `${{ base64(random(64)) }}`，约 88 个字符，并在部署生命周期内保持稳定。
- **HTTPS 代理模式**：`SSL_PROXY=true` 在 Sealos Ingress 后启用安全 Cookie 和正确的协议识别。
- **遥测**：`RUSTRAK_TELEMETRY=off` 关闭每六小时发送一次的匿名使用报告。
- **时区**：`TZ=Asia/Shanghai` 设置容器时区；Rustrak 日志时间戳使用自身的可配置时区。
- **持久化**：SQLite 数据库和 Source Map 共用 1Gi `/data` 卷，容器文件系统保持无状态。
- **健康检查**：启动探针允许 180 秒，就绪探针每 10 秒运行，存活探针每 20 秒运行。
- **首次启动**：Rustrak 创建所有者账号、执行数据库迁移，并开始提供仪表盘和事件接收服务。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rustrak | 50m | 500m | 12Mi | 128Mi | 1Gi |

一次实际部署达到 `1/1 Ready`，应用零重启，`/health` 和 `/health/ready` 均返回 HTTP 200。删除 Pod 后，所有者账号、`Sealos QA` 项目和其中的事件继续保留；替换后的 Pod 恢复 Ready，重启计数仍为零。一次包含 12 个页面的登录态导航内存约为 24Mi，替换后的 Pod 空闲内存约为 16Mi，CPU 约为 1m。

## 为什么在 Sealos 上部署 Rustrak？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个部署流程提供应用、存储、HTTPS 入口和运维能力：

- **一键部署**：通过一个模板创建 Rustrak StatefulSet、持久卷、Service、Ingress 和 App 入口。
- **持久 SQLite 存储**：问题、事件、Source Map 和账号数据在 Pod 重启和升级后继续保留。
- **公网 HTTPS**：在生成的 Sealos 域名上发布仪表盘和事件接收端点，并自动管理证书。
- **资源可控**：在 Canvas 或 Sealos AI 对话中查看并调整 CPU、内存和存储。
- **Kubernetes 基础能力**：使用健康探针、非 root 安全和声明式资源运行追踪平台。
- **按量扩容**：从实测的 128Mi 配置起步，在事件量或保留周期增长时提高资源。

## 部署指南

1. 打开 [Rustrak 模板](https://sealos.io/products/app-store/rustrak)，点击 **Deploy Now**。
2. 填写管理员邮箱和强密码。Rustrak 在首次启动时创建该所有者账号。
3. 保留自动生成的应用名称和域名，并使用默认 1Gi 卷完成部署。
4. 等待 2-3 分钟，直到 StatefulSet、PersistentVolumeClaim、Service、Ingress 和 HTTPS 证书就绪。
5. 打开生成的 Rustrak 地址，在 `/login` 使用第 2 步填写的邮箱和密码登录。
6. 创建项目，打开项目设置并复制 DSN。
7. 在应用中安装 Sentry SDK，设置 DSN 并发送测试事件。事件接收后会在项目问题列表中显示。

### 登录与访问

仪表盘入口为 `/login`，初始账号是所有者。Rustrak 仅在 SQLite 数据库没有用户时使用 `admin_email` 和 `admin_password` 创建账号。后续修改这两个输入不会改变已有账号；启动日志会在首次启动时记录 `Superuser created`，或在已有用户时记录跳过创建。

会话密钥在 Pod 替换后保持稳定，因此已登录的浏览器会话可以在重启后继续使用。通过 **Settings → Members** 添加团队成员并管理角色。邮件邀请和告警邮件需要 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USERNAME`、`SMTP_PASSWORD` 和 `SMTP_FROM` 等 SMTP 变量；模板默认不包含 SMTP 中继。

Rustrak 仪表盘暂未提供密码重置流程。请妥善保存所有者密码。当另一位管理员可以登录时，该管理员可以在 **Settings → Members** 删除账号，并使用新密码重新邀请。

## 扩缩容

本模板运行一个 Rustrak 副本，因为 SQLite 和 `/data` ReadWriteOnce 卷使用单写入者模式。单副本适合个人项目、小团队以及官方文档所述的每小时约 1,000 个事件范围。

在 Rustrak StatefulSet 资源卡片中纵向调整资源。事件接收、Source Map 处理或较长保留周期推高工作集时增加内存；请求处理持续触发限流时增加 CPU。数据库和保存的 Source Map 增长时，在持久卷卡片中扩展 1Gi 卷。

服务端默认限制为每分钟 60,000 个事件、每小时 1,000,000 个事件，单项目限制为每分钟 20,000 个事件、每小时 300,000 个事件。资源受限的部署可以降低 `MAX_EVENTS_PER_MINUTE`、`MAX_EVENTS_PER_HOUR`、`MAX_EVENTS_PER_PROJECT_PER_MINUTE` 和 `MAX_EVENTS_PER_PROJECT_PER_HOUR`。

事件量持续超过 SQLite 适用范围时，按官方安装指南部署 PostgreSQL 并设置 `DATABASE_URL`。除非目标版本的官方文档确认了更广的拓扑，否则保持单写入副本。

## 故障排查

### Rustrak 启动时报会话密钥长度错误

设置 `SSL_PROXY=true` 时，Rustrak 要求 `SESSION_SECRET_KEY` 至少 64 个字符。32 字节的 Base64 值只有 44 个字符，会以 `SESSION_SECRET_KEY is 44 bytes, but at least 64 are required` 退出。模板默认使用 64 个随机字节，生成约 88 个字符。保留自动生成的值，或在自定义部署时提供至少 64 个字符。

### 修改输入后管理员无法登录

`CREATE_SUPERUSER` 仅在数据库没有用户时创建账号。已有部署中修改 `admin_email` 或 `admin_password` 会保留原账号和密码。使用首次部署时的凭据，或使用另一位管理员登录，在 **Settings → Members** 删除账号后重新邀请。当前账号与旧会话冲突时，清除 Rustrak 域名的浏览器 Cookie。

### 应用事件没有送达

确认 SDK 使用项目设置中显示的 DSN，并确认 `PUBLIC_URL` 与公网 HTTPS 域名一致。模板会自动注入生成的 Ingress 域名；修改域名或迁移实例后，更新 `PUBLIC_URL` 并重启 Pod。访问 `/health/ready` 确认服务就绪，然后检查应用日志和项目问题列表。

### 事件突发时 Pod 重启

SQLite 的官方适用范围约为每小时 1,000 个事件。超过限流阈值的事件突发、较大的 Source Map 或较长保留周期可能使内存超过 128Mi 限制。检查 Pod 内存曲线，降低 `MAX_EVENTS_PER_*` 数值，减小 Source Map 大小，并把内存限制提高到下一档实测值。事件量持续较高时，将数据库迁移到 PostgreSQL。

### Source Map 上传返回 HTTP 413

Ingress 允许最大 32Mi 的请求体。Source Map 上传超过该大小时，提高 `nginx.ingress.kubernetes.io/proxy-body-size` 注解，并在重试前确认应用侧的 Source Map 限制。每个保存的 Source Map 还需要占用卷空间。

### 仪表盘可以打开但 API 请求失败

检查 Ingress 域名和 TLS 证书，然后通过公网地址调用 `/health` 和 `/health/ready`。查看 Pod 日志中的数据库错误、密钥校验失败或卷权限问题。容器以 UID `65532` 运行，`fsGroup` 设置保证 `/data` 卷对该用户可写。

### 获取帮助

- [Rustrak 安装指南](https://rustrak.dev/getting-started/installation)
- [Rustrak 环境变量](https://rustrak.dev/configuration/environment)
- [Rustrak 生产检查清单](https://rustrak.dev/configuration/production)
- [Rustrak GitHub Issues](https://github.com/rustrak/rustrak/issues)
- [Rustrak Docker 镜像](https://hub.docker.com/r/rustrak/rustrak-server)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Rustrak 使用 [GNU Affero General Public License v3.0](https://github.com/rustrak/rustrak/blob/v0.36.1/LICENSE) 授权。本模板是独立的部署定义，与 Rustrak 项目不存在隶属或背书关系。本 Sealos 模板遵循 templates 仓库的许可证。
