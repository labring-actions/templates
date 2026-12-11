# 在 Sealos 上部署和托管 Lalabase

Lalabase 是面向客户项目的开源协作空间，把项目、工单、工时、文档、会议记录和 AI 助手集中在一个工作区。本 Sealos 模板以官方 Lalabase 2026.12.1 镜像运行 Web 与 Worker 双容器，后端使用带 pgvector 的 KubeBlocks PostgreSQL 16.4 集群和带 Sentinel 的 KubeBlocks Redis 7.2.7 集群，并包含两个持久卷、自动生成的 HTTPS 路由和预置管理员账号。

![Lalabase 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/lalabase/website-screenshot.webp)

## 关于 Lalabase 托管

Lalabase 由 Rails Web 应用、Solid Queue Worker、带向量检索的 PostgreSQL 和用于 Action Cable 与后台协调的 Redis 组成。客户组织、项目、工单、工时、知识库笔记、上传文件、会议和 AI 上下文都存放在 PostgreSQL 中。上传附件通过 Active Storage 保存在持久化的 `/rails/storage`，Rails 缓存片段和 Solid Queue 缓存数据保存在 `/rails/tmp/cache/store`。

本模板创建一个 Lalabase StatefulSet，包含 Web 容器和 Worker 容器、两个 1Gi ReadWriteOnce 卷、一个 ClusterIP Service、一个根路径 HTTPS Ingress、一个专用 `/cable` WebSocket Ingress，以及一个 Sealos App 入口。KubeBlocks PostgreSQL 16.4 集群启用内置 pgvector 扩展，KubeBlocks Redis 7.2.7 复制集群提供 Redis 和 Sentinel 服务。

两个 Job 负责实例初始化。`pg-init` Job 创建 `lalabase` 数据库并启用 `vector` 扩展。`setup` Job 运行一次 Rails 数据库准备，并在没有管理员时创建首个后台管理员。Web 和 Worker 容器只有在 PostgreSQL 中存在管理员且 Redis 响应 `PING` 后才会启动。

## 常见使用场景

- **客户项目交付**：把每个客户项目的需求、工单、会议记录、文档和交付状态集中管理。
- **代理机构工时管理**：按工单记录可计费和不可计费工时，在组织报表中查看未结算工时。
- **项目知识库**：编写内部笔记、上传客户文件，并在统一工作区中搜索项目知识。
- **会议跟进**：把会议记录与相关工单和文档放在一起，方便后续执行。
- **私有 AI 项目记忆**：在自己的 Kubernetes 命名空间内运行工作区和带来源引用的 AI 助手。

## Lalabase 托管依赖

模板提供 Lalabase Web 与 Worker 工作负载、PostgreSQL 和 Redis 集群、数据库与缓存准备 Job、两个持久卷、Service、两个 HTTPS Ingress 和 App 入口。你需要提供一个 Sealos 命名空间，配额需容纳一个包含两个容器的应用 Pod、一个 PostgreSQL Pod、一个 Redis Pod、一个 Sentinel Pod 和五个 1Gi 卷。

Web 和 Worker 容器通过 `-pg-conn-credential` Secret 连接 PostgreSQL 的 `5432` 端口。Web 和 Worker 容器通过 `-redis-redis-account-default` Secret 连接 Redis 的 `6379` 端口。两个应用卷都是 ReadWriteOnce，因此 Web 和 Worker 容器运行在同一个 StatefulSet Pod 中并共享挂载点。

模板没有配置对外邮件。Lalabase 不依赖 SMTP 也能运行：管理员在后台创建用户，并当场获得一次性临时密码。基于邮件的密码重置需要为应用环境配置 `SMTP_ADDRESS`、`SMTP_PORT`、`SMTP_USERNAME` 和 `SMTP_PASSWORD` 等 SMTP 变量。

### 部署依赖

- [Lalabase 官网](https://lalabase.com) - 产品介绍、功能演示、价格和在线演示
- [Lalabase 文档](https://lalabase.com/docs) - 安装、管理和功能指南
- [Lalabase GitHub 仓库](https://github.com/lalabase/lalabase) - 源代码、Issue、Release 和部署文件
- [Lalabase 2026.12.1 Release](https://github.com/lalabase/lalabase/releases/tag/2026.12.1) - 本模板使用的版本
- [官方 Docker Compose 文件](https://github.com/lalabase/lalabase/blob/2026.12.1/compose.yml) - Web、Worker、PostgreSQL、Redis 和 Caddy 拓扑
- [Lalabase 容器镜像](https://github.com/lalabase/lalabase/pkgs/container/lalabase) - 本模板使用的 GHCR 镜像
- [Lalabase GitHub Issues](https://github.com/lalabase/lalabase/issues) - 上游问题反馈和支持
- [Sealos 文档](https://sealos.io/docs) - Sealos 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **Lalabase StatefulSet**：单副本，包含在 `3000` 端口运行 Puma 的 Web 容器和运行 `bundle exec rails solid_queue:start` 的 Worker 容器。
- **Web 容器**：提供 Rails 应用、组织与项目页面、`/admin` 后台、Action Cable、Active Storage 端点和 `/up` 健康检查端点。
- **Worker 容器**：运行 Solid Queue Supervisor、Dispatcher、Worker 和 Scheduler，处理通知、文档轮询、清理、嵌入维护和其他周期任务。
- **应用存储卷**：一个 1Gi ReadWriteOnce 卷挂载到两个容器的 `/rails/storage`，保存 Active Storage 上传文件和其他持久化应用文件。
- **应用缓存卷**：一个 1Gi ReadWriteOnce 卷挂载到两个容器的 `/rails/tmp/cache/store`，保存 Web 和 Worker 共享的 Rails 缓存条目与 Solid Queue 缓存数据。
- **PostgreSQL 集群**：基于 `postgresql-16.4.0` 的 KubeBlocks `postgresql` 集群，单副本、1Gi 数据卷、`Noop` 切换策略，并带有 `kubeblocks.io/extra-env` 注解 `KB_EMBEDDED_PGVECTOR=on`。
- **PostgreSQL 凭据**：`<app-name>-pg-conn-credential` Secret 向 Job、初始化容器、Web 容器和 Worker 容器提供 `host`、`port`、`username` 和 `password`。
- **Redis 集群**：基于 `redis-7.2.7` 的 KubeBlocks `redis` 复制集群，包含一个 Redis 副本和一个 Sentinel 副本，各自带 1Gi 数据卷。
- **Redis 凭据**：`<app-name>-redis-redis-account-default` Secret 向 Web 容器、Worker 容器和 `wait-for-redis` 初始化容器提供 Redis 密码。
- **`pg-init` Job**：等待 PostgreSQL 就绪，在数据库不存在时创建 `lalabase` 数据库，并启用 `vector` 扩展。
- **`setup` Job**：运行 `bundle exec rails db:prepare`，并在 `beusers` 表没有管理员时执行 `lalabase:setup`。
- **`wait-for-pgvector` 初始化容器**：等待 `lalabase` 数据库中的 `vector` 扩展就绪后才启动 `setup` Job。
- **`wait-for-postgres` 初始化容器**：等待 pgvector 存在且 `beusers` 表中存在管理员后才启动应用 Pod。
- **`wait-for-redis` 初始化容器**：等待 Redis 使用生成的密码响应 `PING` 后才启动应用 Pod。
- **PostgreSQL RBAC**：为 KubeBlocks PostgreSQL 供应商提供专用 ServiceAccount、Role 和 RoleBinding。
- **Redis RBAC**：为 KubeBlocks Redis 供应商提供专用 ServiceAccount、Role 和 RoleBinding。
- **Service**：ClusterIP Service 将 `80` 端口映射到名为 `http` 的容器 `3000` 端口。
- **根路径 Ingress**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，配置 `32m` 请求体上限、64k 代理缓冲区、300 秒读写超时，以及静态资源 30 天缓存规则。
- **WebSocket Ingress**：在同一主机的 `/cable` 路径发布服务，使用 `backend-protocol: WS`、`32m` 请求体上限和 3600 秒读写超时，用于 Action Cable。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源从 Sealos 桌面和 Launchpad 打开自动生成的公网 HTTPS 地址。
- **安全上下文**：Pod 使用 `RuntimeDefault` seccomp，以 UID/GID `1000` 和 `fsGroup` `1000` 运行，禁止权限提升、丢弃全部能力，并且不挂载服务账号令牌。

**配置：**

- **镜像**：`ghcr.io/lalabase/lalabase:2026.12.1@sha256:38abadceef49b7d2655646327dbe9e3e29190fcb0ace765c5a49e1cf32d17af4`
- **端口**：容器 `3000`，Service `80/tcp`，根路径 Ingress 提供公网 HTTPS，`/cable` Ingress 承载 WebSocket 流量
- **公网地址**：`LALABASE_HOST=<app_host>.<Sealos 域名>`；`LALABASE_FORCE_SSL=true` 确保 Cookie 和跳转使用 HTTPS
- **Web 并发**：Puma 使用 `RAILS_MAX_THREADS=3`；Web 容器不运行 Solid Queue，因此三个连接即可覆盖 Web 连接池
- **Worker 并发**：Solid Queue 使用 `RAILS_MAX_THREADS=5`；三个 Worker 线程加上心跳和轮询连接共占用五个连接池
- **Rails 密钥**：部署时 `SECRET_KEY_BASE` 生成 96 位随机值；重启和备份时必须保持该值不变
- **Active Record 加密**：部署时 `ACTIVE_RECORD_ENCRYPTION_PRIMARY_KEY`、`ACTIVE_RECORD_ENCRYPTION_DETERMINISTIC_KEY` 和 `ACTIVE_RECORD_ENCRYPTION_KEY_DERIVATION_SALT` 生成随机值；更换这些值会导致已有加密字段无法读取
- **数据库**：`DATABASE_NAME=lalabase`；主机、端口、用户名和密码来自 `-pg-conn-credential` Secret
- **Redis**：`REDIS_URL=redis://:<password>@<redis-host>:6379/0`；主机使用生成的 Redis Service，密码来自 `-redis-redis-account-default` Secret
- **管理员输入**：`admin_email` 和 `admin_password` 为必填项，只在没有管理员时创建首个后台管理员
- **持久化**：`/rails/storage` 和 `/rails/tmp/cache/store`，各自使用一个 1Gi ReadWriteOnce 卷
- **健康检查**：启动和就绪探针每十秒请求 `/up`；存活探针每三十秒请求 `/up`。启动探针为首次迁移和管理员创建预留十分钟
- **时区**：`TZ=Asia/Shanghai`
- **首次启动**：`pg-init` 创建数据库并启用 pgvector，`setup` 准备数据库结构和管理员，应用 Pod 在 PostgreSQL 存在管理员且 Redis 可连接后启动

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Lalabase Web 容器 | 200m | 2 | 51Mi | 512Mi | 两个 1Gi ReadWriteOnce 卷，与 Worker 共享 |
| Lalabase Worker 容器 | 100m | 1 | 102Mi | 1024Mi | 共用上述两个 1Gi ReadWriteOnce 卷 |
| `wait-for-postgres` 与 `wait-for-redis` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-pgvector` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `setup` Job | 100m | 1 | 102Mi | 1024Mi | 无 |
| PostgreSQL 集群 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| Redis 集群 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| 应用卷 | - | - | - | - | 两个 1Gi ReadWriteOnce PVC |

Sealos 线上验证覆盖了全新部署、管理员登录、创建带临时密码的普通用户、普通用户登录、创建项目和工单、记录 30 分钟工时，以及创建知识库笔记。Web 容器在 `2` CPU 上限下稳定在约 `346Mi` 内存，CFS 节流周期为零。Worker 在 `1` CPU 上限下稳定在约 `373Mi` 内存，CFS 节流周期约为 `1.5%`。`512Mi` 的 Worker 内存在稳定性窗口后达到约 `486Mi`，因此模板为 Worker 保留 `1024Mi`。测试 Pod 完成三次资源调整触发的重建，重启次数为零，管理员、用户、项目、工单、工时和笔记均保留。

## 为什么在 Sealos 上部署 Lalabase？

- **一键部署项目工作区**：通过一个模板创建应用、两个数据库、持久卷、HTTPS 路由和桌面入口。
- **托管数据服务**：KubeBlocks 通过生成的凭据和存储提供 PostgreSQL 16.4（含 pgvector）与 Redis 7.2.7（含 Sentinel）。
- **持久化客户数据**：项目、工单、工时、笔记和附件在 Pod 替换后仍然保留。
- **公网 HTTPS 与 WebSocket 路由**：通过生成的 Sealos 主机发布工作区和 Action Cable。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话中查看 Pod、Job、日志、事件、卷和资源卡片。
- **按量使用资源**：从实测请求值起步，并在工作负载资源卡片中提高 CPU 或内存。
- **命名空间隔离**：把应用状态、数据库凭据和 Redis 凭据保留在独立命名空间内。
- **面向 AI 的项目上下文**：在自己的基础设施内运行带来源引用的助手，并控制对外模型访问。

## 部署指南

1. 打开 [Lalabase 模板](https://sealos.io/products/app-store/lalabase)，点击 **Deploy Now**。
2. 保留自动生成的应用名称和公网主机。把 `admin_email` 设置为首个管理员邮箱，把 `admin_password` 设置为至少 12 位的强密码。
3. 提交部署。常规部署在 2-3 分钟内完成；首次启动可能需要更长时间，等待 PostgreSQL、Redis 和两个准备 Job 完成。部署后打开 Canvas 查看工作负载和 Job。
4. 等待 PostgreSQL 集群和 Redis 集群进入 `Running`，`<app-name>-pg-init` Job 和 `<app-name>-setup` Job 显示 `Completed`，Lalabase Pod 显示 `2/2 Running`。
5. 打开 `https://<app-host>/admin`，管理员登录页位于 `/admin/log_in`。
6. 使用配置的 `admin_email` 和 `admin_password` 登录。
7. 在 `/admin/users/new` 创建首个普通用户，选择新建或已有组织，并复制创建成功后显示的一次性临时密码。
8. 退出管理后台，打开 `/users/sign_in` 以普通用户登录。创建项目、添加工单、记录工时并添加知识库笔记，确认工作区可用。
9. 在附件、缓存条目或元数据接近上限前，扩容两个 1Gi 应用卷和数据库卷。

## 登录与访问

管理员入口为 `https://<app-host>/admin`，会跳转到 `/admin/log_in`。用户名来自必填的 `admin_email` 输入，密码来自必填的 `admin_password` 输入。`setup` Job 只在 `beusers` 表没有管理员时创建该后台管理员。

首次登录：

1. 打开 `/admin/log_in`。
2. 输入配置的管理员邮箱和部署密码。
3. 打开 **Verwaltung > Benutzer**，或访问 `/admin/users/new`。
4. 创建用户，选择 **Neue Organisation erstellen** 或已有组织，然后提交表单。
5. 复制成功提示中只显示一次的临时密码。普通用户在 `/users/sign_in` 登录，并进入组织工作区。

公开自助注册默认在 `/users/sign_up` 开启。管理员可以在 **Systemeinstellungen > Registrierungseinstellungen** 中关闭注册，并设置阻止注册时显示的消息。模板不配置 SMTP，基于邮件的密码重置和确认邮件需要 SMTP 环境变量。没有 SMTP 时，可以在管理后台重新创建用户获取临时密码，或在后台重置账号。

## 使用 Lalabase

- **概览**：查看活跃项目、未结工单、待结算工时、最近活动、通知和每周工时统计。
- **项目与工单**：创建项目并生成默认状态、优先级属性，然后添加工单描述、标签、负责人、附件和评论。
- **工时**：按工单记录时长、日期和描述，并在组织视图中查看未结算、可计费和已计费工时。
- **知识库**：在项目知识区编写笔记或上传文件，内容可用于搜索和 AI 助手。
- **会议**：在项目旁保存会议记录，并把后续工作关联到工单。
- **收件箱与成员**：查看提及、通知、组织成员及其项目访问权限。
- **管理后台**：管理组织、用户、管理员、后台任务、邮件发送日志、系统监控、注册规则和账号删除设置。

已验证流程创建了组织 `Sealos QA 3`、项目 `Sealos QA Project 3`、工单 `#1`、30 分钟工时和知识库笔记 `Sealos QA note`。概览、工单、工时、会议和知识库页面均返回 HTTP 200，项目数据在三次 Pod 重建后仍然保留。

## 扩缩容

模板运行一个 Lalabase 副本。Web 和 Worker 容器共享两个 ReadWriteOnce 卷，因此保持在同一个 Pod 中。PostgreSQL 和 Redis 集群同样使用单副本数据卷和 `Noop` 切换策略。水平扩容需要共享 ReadWrite 存储或对象存储、外部队列拓扑，以及支持多写入者的数据库拓扑；该配置不在当前模板的测试范围内。

可以在 StatefulSet 资源卡片中进行垂直扩容。已验证配置为 Web 容器 `200m` CPU 请求和 `2` CPU 上限、Worker `100m` CPU 请求和 `1` CPU 上限、`51Mi` 与 `102Mi` 内存请求、`512Mi` 与 `1024Mi` 内存上限。提高 Worker 内存前先检查队列并发和单个 Job 的内存占用；Worker 保持 `1024Mi` 或更高，因为 `512Mi` 候选在验证中达到约 `486Mi`。应用镜像升级导致迁移变大时，同步提高 `setup` Job 的内存。

从 StatefulSet 卷声明或 Sealos 卷资源卡片扩容 `/rails/storage` 以容纳附件，扩容 `/rails/tmp/cache/store` 以容纳缓存增长。根据数据增长独立扩容 PostgreSQL、Redis 和 Sentinel 卷。备份时同时备份 PostgreSQL 和两个应用卷，确保数据库行、附件和缓存元数据处于同一时间点。

## 故障排查

### pgvector 缺失导致 setup Job 停留在 Init

`wait-for-pgvector` 初始化容器等待 `SELECT 1 FROM pg_extension WHERE extname='vector'`。检查 PostgreSQL 集群是否处于 `Running`，集群是否带有 `kubeblocks.io/extra-env` 注解和 `KB_EMBEDDED_PGVECTOR=on`，以及 `pg-init` Job 是否完成。缺少 `-pg-conn-credential` Secret 也会让 Job 停留在 Init。

```bash
kubectl get cluster,job,pod,secret -n <namespace>
kubectl logs -n <namespace> job/<app-name>-pg-init
kubectl logs -n <namespace> job/<app-name>-setup -c wait-for-pgvector
```

### 管理员无法在 /users/sign_in 登录

预置账号是后台管理员，需要在 `/admin/log_in` 登录；`/users/sign_in` 只接受组织普通用户。如果管理员密码丢失且没有 SMTP，可以通过数据库访问权限创建替代管理员，或从备份恢复管理员记录，然后在 `/admin/log_in` 登录。

### Web 日志出现 Solid Queue 和连接池警告

Puma 配置只要检测到 `SOLID_QUEUE_IN_PUMA` 存在就会启用 Solid Queue，值即使是 `0` 也算存在。本模板不设置该变量，Web 容器只运行 Puma，Worker 容器独占队列。如果 Web 日志出现 `SolidQueue Supervisor` 和 `Solid Queue needs at least 5 database connections ... pool is 3`，从 Web 容器移除 `SOLID_QUEUE_IN_PUMA` 并重启 StatefulSet。

### Worker 以退出码 137 重启

退出码 137 表示容器超过内存上限。Solid Queue 会加载 Rails，并在调度、文档和嵌入任务期间增长。验证中 `512Mi` 的 Worker 内存在稳定性窗口后达到约 `486Mi`，剩余空间不足。把 Worker 内存上限设置为 `1024Mi`，并保持 CPU 上限为 `1` 或更高。

```bash
kubectl describe pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 -c <app-name>-worker --previous
```

### Pod 替换后附件或缓存条目消失

确认两个卷声明模板都存在，且 StatefulSet 把 `vn-railsvn-storage` 挂载到 `/rails/storage`，把 `vn-railsvn-tmpvn-cachevn-store` 挂载到 `/rails/tmp/cache/store`。卷缺失或扩容异常会让 Pod 停留在 `Pending`，或者让应用在没有持久化文件的情况下启动。检查卷声明和 Pod 事件。

```bash
kubectl get pvc,pod -n <namespace>
kubectl describe pod -n <namespace> <app-name>-0
```

### 密码重置邮件没有送达

模板没有设置 SMTP 变量。为 Web 和 Worker 容器添加 `SMTP_ADDRESS`、`SMTP_PORT`、`SMTP_DOMAIN`、`SMTP_USERNAME` 和 `SMTP_PASSWORD`，重启 StatefulSet，并在后台邮件面板测试发送。配置 SMTP 之前，使用管理员创建的临时密码。

### 获取帮助

- [Lalabase 文档](https://lalabase.com/docs)
- [Lalabase GitHub Issues](https://github.com/lalabase/lalabase/issues)
- [Lalabase Docker Compose 参考](https://github.com/lalabase/lalabase/blob/2026.12.1/compose.yml)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Lalabase 使用 [GNU Affero General Public License v3.0 only](https://github.com/lalabase/lalabase/blob/2026.12.1/LICENSE) 许可证。修改、分发或以网络服务形式提供该应用前，请阅读上游许可证条款。
