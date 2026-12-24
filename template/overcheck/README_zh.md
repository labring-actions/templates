# 在 Sealos 上部署和托管 Overcheck

Overcheck 是一个开源、API 优先的正常运行时间监控平台，支持状态页、告警渠道、多用户角色和 YAML 配置。本 Sealos 模板以单个 StatefulSet 副本运行 Overcheck `v0.1.1`，后端使用一个 KubeBlocks PostgreSQL 16.4 副本、一个 1Gi 数据库卷和自动生成的 HTTPS 访问地址。

![Overcheck 项目页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/overcheck/website-screenshot.webp)

## 关于托管 Overcheck

模板会创建一个 Overcheck StatefulSet、一个带独立 PostgreSQL 卷的 KubeBlocks PostgreSQL 16.4 集群、数据库 RBAC、一个应用 Service、一个 TLS Ingress 和一个 Sealos 应用入口。单个 Overcheck 进程提供服务器渲染的管理面板、REST API、检查调度器、告警分发器和公开状态页渲染器。PostgreSQL 保存用户、会话、监控项、检查历史、告警渠道、状态页和事件。

Overcheck 使用电子邮箱、密码和 HttpOnly 会话 Cookie 进行认证。全新部署没有默认账户或固定密码：第一个访问 `/login` 的访客会看到初始化表单，在此创建的账户成为管理员。模板为生成的 HTTPS Ingress 设置 `SECURE_COOKIES=true`，保留 90 天检查历史，并使用 `Asia/Shanghai` 时区。

Overcheck 以 API 优先：管理面板的每次写入都经过 `/api/docs` 所记录的同一套 REST API。监控项和告警渠道也可以声明在 YAML 中并通过 `@overcheck/cli apply` 应用；当前状态页和事件通过 API 或管理面板管理。上游项目没有独立的官方网站，因此本模板和截图使用 GitHub 仓库页面。

## 常见使用场景

- **网站和 API 正常运行时间监控**：跟踪公开端点的 HTTP 状态、响应时间、降级阈值和关键词匹配。
- **网络服务检查**：测试内部网关、数据库和基础设施主机的 TCP 端口及 Ping 可达性。
- **公开状态沟通**：在带品牌的 `/status/<slug>` 页面上发布选定监控项，展示可用率历史、响应时间图表和事件记录。
- **团队协作运维**：通过 admin、editor、viewer 角色区分配置管理、只读查看和服务管理权限。
- **自动化与配置即代码**：使用 REST API、YAML 和 `@overcheck/cli` 从脚本和版本库管理监控项与告警渠道。

## 托管 Overcheck 的依赖

- 能够调度一个 `500m / 128Mi` Overcheck 副本和一个 `500m / 512Mi` KubeBlocks PostgreSQL 副本的 Sealos 工作区。
- 位于 `openebs-backup` StorageClass 上的一个 `1Gi` ReadWriteOnce PostgreSQL 卷。
- 供安全登录 Cookie、管理面板和公开状态页使用的公网 HTTPS 主机名。Sealos 提供 Ingress 主机名和通配符证书。
- 供首次管理员创建、监控项设置和状态页管理使用的现代浏览器。
- 从 Pod 访问每个被监控 HTTP、关键词、TCP 或 Ping 目标以及已配置 Slack 或 Webhook 端点所需的出站网络。
- 用于邮件告警的可选 SMTP 配置。模板没有设置 SMTP 变量，因此在运维人员提供配置前，邮件告警发送不可用。

### 部署依赖

- [Overcheck GitHub 仓库](https://github.com/overcheck/overcheck) - 源代码、发行版本、问题和路线图。
- [Overcheck v0.1.1 README](https://github.com/overcheck/overcheck/blob/v0.1.1/README.md) - 功能概览、快速开始和架构。
- [Overcheck Docker Compose 示例](https://github.com/overcheck/overcheck/blob/v0.1.1/docker-compose.yml) - 官方 PostgreSQL 和应用部署配置。
- [Overcheck 服务端 Dockerfile](https://github.com/overcheck/overcheck/blob/v0.1.1/packages/server/Dockerfile) - 官方运行时镜像定义。
- [Overcheck 配置即代码文档](https://github.com/overcheck/overcheck/blob/v0.1.1/docs/config-as-code.md) - YAML 模式、CLI 安装、apply、export、保留策略和认证行为。
- [Overcheck GitHub 问题跟踪](https://github.com/overcheck/overcheck/issues) - 上游缺陷报告和功能请求。

## 实现细节

**架构组件：**

- **Template CR（`Template/overcheck`）**：定义标题、仓库 URL、双语描述、README 链接、图标、截图、自动生成的 `app_name` 和自动生成的 `app_host`。
- **数据库 RBAC（`${{ defaults.app_name }}-pg`）**：为 KubeBlocks PostgreSQL 组件创建 ServiceAccount、命名空间级 Role 和 RoleBinding。
- **KubeBlocks PostgreSQL Cluster（`${{ defaults.app_name }}-pg`）**：运行单副本 PostgreSQL `16.4.0`，在 `openebs-backup` 上使用一个 `1Gi` ReadWriteOnce 声明，并生成名为 `${{ defaults.app_name }}-pg-conn-credential` 的连接 Secret。
- **Overcheck StatefulSet（`${{ defaults.app_name }}`）**：运行单个副本，设置 `revisionHistoryLimit: 1`，固定 Launchpad 单副本注解，并包含一个 `wait-for-postgresql` 初始化容器。
- **Overcheck 容器（`${{ defaults.app_name }}`）**：以非 root UID/GID `1000` 运行 `ghcr.io/overcheck/overcheck:v0.1.1`，监听 `3000/tcp`，提供管理面板、REST API、状态页、调度器和告警分发器。
- **数据库等待容器（`wait-for-postgresql`）**：运行 `postgres:16.4-alpine`，读取 KubeBlocks 连接 Secret，并在应用启动前最多等待五分钟，直到 PostgreSQL 接受 `SELECT 1` 查询。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 发布 `80/tcp`，将流量转发到名为 `http` 的 Overcheck 容器端口。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app-host>.<Sealos domain>`，配置托管 TLS、HTTPS 跳转、`32m` 请求体上限、64k 请求和代理缓冲区、300 秒读写超时，以及常见脚本、样式和图片资源的 30 天缓存。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：在 Launchpad 和 Sealos Desktop 中打开自动生成的 HTTPS 地址。
- **运行时清单**：渲染后的资源包括一个 KubeBlocks Cluster、一个带初始化容器的应用 StatefulSet、一个 PostgreSQL 声明、一个应用 Service、提供方创建的数据库 Service、一个 Ingress、一个应用入口，以及提供方创建的 Secret 和 ConfigMap。模板不创建 Redis、消息队列或对象存储桶。

**配置：**

- **镜像与端口**：`ghcr.io/overcheck/overcheck:v0.1.1@sha256:0c3874ea9bd6e748d2cbd243706abfaa6c2b76a22aba329b9fff8d09cef0a89c`，版本 `v0.1.1`，使用 `imagePullPolicy: IfNotPresent`。Overcheck 监听 `0.0.0.0:3000`。
- **数据库连接**：`DATABASE_URL` 使用 `postgres://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/postgres?sslmode=disable`。凭据字段来自 KubeBlocks 连接 Secret。Overcheck 启动时运行内置的 `node-pg-migrate` 迁移，因此无需单独的迁移 Job。
- **运行时设置**：`NODE_ENV=production`、`PORT=3000`、`CHECK_RETENTION_DAYS=90`、`SESSION_TTL_HOURS=168`、`SECURE_COOKIES=true` 和 `TZ=Asia/Shanghai`。
- **会话安全**：`SECURE_COOKIES=true` 将会话 Cookie 标记为仅限 HTTPS。请使用自动生成的 HTTPS 主机名；纯 HTTP 端点无法保持浏览器登录状态。
- **持久化布局**：PostgreSQL 保存 `users`、`sessions`、`monitors`、`check_results`、`alert_channels`、`monitor_alert_channels`、`status_pages`、`status_page_monitors`、`incidents`、`incident_updates` 和 `incident_monitors`。模板不配置应用侧文件系统卷。
- **健康探针**：启动、就绪和存活探针均调用 `http` 端口上的 `GET /health`。启动探针每 5 秒执行一次，失败阈值 `48`；就绪探针每 10 秒执行一次，阈值 `6`；存活探针每 30 秒执行一次，阈值 `3`。
- **运行身份**：Pod 使用 UID/GID `1000`、`runAsNonRoot: true`、`fsGroup: 1000`、`OnRootMismatch`、`RuntimeDefault` seccomp，禁用 ServiceAccount 令牌自动挂载，禁止提权，并移除全部 Linux capabilities。
- **首次启动行为**：全新数据库在 `/login` 显示 `Set up Overcheck`。首个邮箱和密码注册创建唯一的初始管理员；后续尝试返回 HTTP 403。密码至少需要 8 个字符。模板不创建默认管理员邮箱或密码。
- **告警配置**：上游告警分发器支持 Slack、Webhook 和邮件渠道。邮件发送需要 `SMTP_HOST` 和 `SMTP_FROM`，本模板均未设置。Slack Webhook 和通用 Webhook 渠道无需 SMTP 即可工作。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Overcheck 应用 | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-postgresql` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 共享数据库 Secret |
| KubeBlocks PostgreSQL 16.4 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |

2026-12-17 的 Sealos 线上验证完成了首个管理员初始化、退出并重新登录、带真实检查结果的 HTTP 和关键词监控、通过 API 创建和列出监控项、两个告警渠道、一个公开状态页、Pod 替换后数据保留，以及带数据库检查的 `/health`。最终 `50m / 12Mi` 请求和 `500m / 128Mi` 上限配置通过 60 次、96.4 秒的稳定采样，CPU 峰值 `0.0931` 核、内存峰值 `120.91Mi`、CFS 限流 `2/274`（`0.73%`）、零 OOM Kill、零重启并持续就绪。PostgreSQL 使用提供方的 `50m / 51Mi` 请求和 `500m / 512Mi` 上限配置，并保留 `1Gi` 声明。

## 为什么在 Sealos 上部署 Overcheck？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管 Overcheck 实例提供计算、数据库生命周期、持久存储、公网 HTTPS 和运维能力：

- **一键部署**：通过一个模板创建 Overcheck、PostgreSQL、数据库 RBAC、持久卷声明、TLS Ingress 和应用入口。
- **托管 Kubernetes 基础**：由 KubeBlocks 和 Sealos 处理数据库资源、Service、Secret、存储声明、发布和 Pod 恢复。
- **默认公网 HTTPS**：使用自动生成的主机名和证书保障安全会话 Cookie 和公开状态页。
- **持久化存储**：把监控项、账户、告警渠道、状态页和检查历史保存在可跨 Pod 替换保留的 PostgreSQL 声明中。
- **按量使用资源**：从经过验证的 `50m / 12Mi` 请求和 `500m / 128Mi` 上限配置起步，在监控数量和保留时间增长时提高 CPU、内存或 PostgreSQL 存储。
- **Canvas 与 AI 对话**：在同一 Sealos 工作区中查看 Pod、日志、事件、数据库状态、声明和就绪状态。

## 部署指南

1. 打开 [Overcheck 模板](https://sealos.io/products/app-store/overcheck) 并点击 **Deploy Now**。
2. 保留自动生成的应用名和公网主机，然后提交部署。模板会创建 Overcheck、PostgreSQL、数据库 RBAC、TLS Ingress 和应用入口。
3. 典型部署在 2-3 分钟内完成。在 Canvas 中查看 KubeBlocks Cluster、StatefulSet、Pod、Service、Ingress 和声明状态。
4. 等待 PostgreSQL Cluster 显示 `Running`，Overcheck Pod 显示 `1/1 Running` 且重启次数为零，并且 `1Gi` 声明显示 `Bound`。
5. 打开应用卡片或自动生成的 HTTPS 地址。全新部署会打开 `/login` 并显示 **Set up Overcheck** 表单。
6. 使用电子邮箱和至少 8 个字符的密码创建首个管理员。该账户获得初始 Admin 角色。
7. 选择 **+ New monitor**，选择 HTTP、关键词、TCP 或 Ping，设置至少 10 秒的间隔并保存。确认监控项详情中出现检查结果。
8. 打开 **Alert channels** 添加 Webhook 或 Slack 目标，并将其分配给监控项。使用 **Send test alert** 验证外部可达的端点。
9. 打开 **Status pages** 创建页面并选择要发布的监控项。确认公开的 `/status/<slug>` 页面返回 HTTP 200。
10. 在公网主机检查 `/health` 并查看 Pod 日志。停用部署前，检查 PostgreSQL 声明以及备份需求。

## 登录与初始设置

公网入口为 `https://<app-host>.<Sealos domain>/`。未认证访问 `/dashboard` 会跳转到 `/login`。全新数据库上的 `/login` 显示 **Set up Overcheck**；首个账户存在后，该页面显示 **Sign in**。

本模板不创建默认用户名、邮箱或密码。凭据来源包括首次初始化创建的账户、现有管理员通过 `POST /api/users` 创建的账户，或从其他部署恢复的现有 PostgreSQL 数据库。

1. 打开自动生成的 HTTPS 地址并等待 `/login`。
2. 输入管理员电子邮箱和至少 8 个字符的密码，然后选择 **Create admin account**。新账户获得 `admin` 角色并自动登录。
3. 确认页面顶部显示已登录邮箱和 `Admin`，并且 `/dashboard/monitors` 可以打开。
4. 退出时在侧边栏选择 **Sign out**。使用相同邮箱和密码执行 **Sign in**，确认可以重新登录。
5. 管理员可以通过 `POST /api/users` 和具有管理员权限的会话或 Bearer 令牌创建其他用户，必须提供邮箱、密码以及 `admin`、`editor` 或 `viewer` 角色。

Overcheck 没有内置的邮件密码重置界面。恢复访问时，可恢复 PostgreSQL 备份，或使用管理员 Bearer 令牌调用 `PATCH /api/users/:id` 并提交至少 8 个字符的新 `password` 值。创建生产数据前应保留经过验证的数据库备份。

## 使用 Overcheck

### 监控项与检查

打开 **Monitors → + New monitor** 创建 HTTP、关键词、TCP 或 Ping 检查。最小间隔为 10 秒。HTTP 和关键词监控项支持 URL、预期状态码、请求方法、超时、重试次数和降级响应时间阈值；关键词监控项还需要正文子串。TCP 和 Ping 监控项使用主机地址，TCP 还需要端口。

线上验证创建了名为 `Sealos public site` 的 HTTP 监控项和名为 `Sealos website keyword` 的关键词监控项，两者间隔均为 `10s`。关键词监控项记录了 `up` 检查和约 700ms 的响应，HTTP 监控项在响应超过配置阈值时被标记为 `Degraded`。通过 API 创建的 HTTP 监控项在 128Mi 发布后也记录了真实 `up` 结果。`Degraded` 状态反映配置的响应时间阈值，服务本身仍然可达。

### 告警渠道

打开 **Alert channels → + New channel** 配置 `webhook`、`slack` 或 `email`。Webhook 渠道使用 `{"url":"https://..."}`；Slack 渠道使用 `{"webhookUrl":"https://hooks.slack.com/services/..."}`。邮件渠道需要 `{"to":"..."}`，并通过 `SMTP_HOST`、`SMTP_PORT`、`SMTP_FROM`、`SMTP_USER`、`SMTP_PASS` 和 `SMTP_SECURE` 配置 SMTP 服务器。模板未设置 SMTP。

线上验证创建了一个 Webhook 渠道和一个 Slack 格式渠道，两者在 Pod 替换后仍然存在。测试告警发送需要外部可达的目标，请使用你控制的真实 Webhook 端点。

### 状态页与事件

打开 **Status pages → + New status page** 创建带品牌的页面，可设置可选 Logo URL、强调色、选定监控组以及匹配 `^[a-z0-9-]+$` 的小写 slug。公开页面由服务器在 `https://<app-host>.<Sealos domain>/status/<slug>` 渲染，支持 `24h`、`7d`、`30d` 和 `90d` 时间窗口。对应的 JSON 端点为 `/api/public/status-pages/<slug>?window=7d`。

线上验证创建了 slug 为 `sealos` 的 `Sealos Status` 页面，为选定的 HTTP 监控项显示 `Degraded Performance`，并确认公开页面渲染了监控状态、可用率、响应时间和事件历史。

### REST API 与配置即代码

打开 `/api/docs` 查看 OpenAPI 接口。JSON API 请求使用 `POST /api/auth/login` 返回的 `Authorization: Bearer <token>`，或使用管理面板会话 Cookie。未认证 API 调用返回 HTTP 401。管理面板是同一套 API 的客户端，因此监控项、告警渠道、状态页和用户都可以通过程序管理。

要通过 YAML 管理监控项和告警渠道，可以安装 CLI、导出现有基线、编辑并应用：

```bash
npm install -g @overcheck/cli
export OVERCHECK_URL=https://<app-host>.<Sealos domain>
export OVERCHECK_API_KEY=<bearer-token>
overcheck export -o monitors.yaml
overcheck apply -f monitors.yaml
```

`apply` 按名称创建或更新资源，并删除文件中省略的资源。`v0.1.1` 的 CLI 不涵盖状态页和事件；请通过 API 或管理面板管理它们。

### 健康与运维检查

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/monitors
```

`GET /health` 返回 HTTP 200，JSON 包含 `{"status":"ok","checks":{"database":"ok"}}` 和时间戳。不带凭据访问 `/api/monitors` 返回 HTTP 401。`GET /dashboard` 跳转到 `/login`。缺失路由返回 HTTP 404。Overcheck `v0.1.1` 不提供 Prometheus `/metrics` 端点。

## 数据持久化与备份

所有持久应用状态都保存在 KubeBlocks PostgreSQL 的 `1Gi` 声明中：用户、会话、监控项、检查结果、告警渠道、监控项与渠道关联、状态页、事件和事件更新。应用容器没有持久本地文件系统。

同名应用替换 Pod 会复用 PostgreSQL Cluster 和声明，保留账户、监控定义、检查历史、告警渠道和公开状态页。使用新应用名会创建全新的 PostgreSQL Cluster 和空的 Overcheck 部署。请使用 `pg_dump` 或卷快照等一致性方法备份 PostgreSQL；记录恢复信息时一并包含 Overcheck 镜像版本和 KubeBlocks 连接 Secret。

90 天检查保留窗口限制检查结果增长。监控项数量、检查频率和保留时间决定数据库大小；如果在较小声明上运行许多高频检查，可降低 `CHECK_RETENTION_DAYS`。

## 扩缩容

本模板通过 `spec.replicas: 1` 和匹配的 Launchpad 最小与最大副本注解将 Overcheck 固定为单副本。应用使用 PostgreSQL 保存共享状态，进程内调度器负责任务定时器。水平扩展需要明确的调度以及主从或工作节点设计；本模板作为单副本基线。

可通过 StatefulSet 资源卡片纵向调整。经过验证的低负载配置使用 `50m` CPU 和 `12Mi` 内存请求，以及 `500m` CPU 和 `128Mi` 内存上限。每次只调整一个档位，重启发布，并重做管理员登录、监控列表、创建真实监控项、公开状态页渲染、`/health`、OOM 检查、CFS 限流检查和 60 秒稳定采样。并发监控更多、管理面板更大或事件历史更多时提高内存；检查频率或 API 并发持续增加时提高 CPU。

PostgreSQL 声明起步为 `1Gi`。在 Canvas 中监控 `check_results` 增长和数据库用量，并在检查历史、索引或事件记录耗尽空间前，通过其 StorageClass 扩容声明。如果数据库 CPU 或内存成为瓶颈，可通过 KubeBlocks Cluster 调整 PostgreSQL 资源。

## 故障排查

### 首次访问仍然显示 Sign in

已有至少一个用户的数据库始终在 `/login` 显示 **Sign in**。请确认打开了预期应用地址，并通过 API 或 PostgreSQL 检查用户表。如果需要重新初始化，请使用新应用名部署或恢复空数据库；仅删除浏览器会话不会重置账户。

### 登录成功但下一页又回到 Sign in

模板设置 `SECURE_COOKIES=true`。请使用自动生成的 `https://` Ingress 主机名，并验证证书和 HTTPS 跳转。通过纯 HTTP 访问时浏览器不会回传 Secure 会话 Cookie。确认 Ingress 主机名与浏览器中的主机一致，并检查响应头中的 `Set-Cookie`。

### 监控项持续显示 Degraded 或 Down

打开监控项详情，检查近期检查错误和响应时间。确认 Sealos Pod 能通过网络和 DNS 访问目标，并验证预期 HTTP 状态码、关键词子串、TCP 端口或 Ping 目标。检查 `degradedAfterMs`：成功响应慢于该阈值时会显示为 `Degraded`。慢目标可提高超时或重试次数，并确认出站策略允许访问被监控目标。

### 状态页返回 404

确认状态页存在于 **Status pages**，其小写 slug 与 URL 完全一致，并且至少关联了预期监控项。公开路由为 `/status/<slug>` 和 `/api/public/status-pages/<slug>`。不存在的 slug 返回 HTTP 404。

### Overcheck Pod 未就绪或登录返回服务器错误

先检查 PostgreSQL，再检查初始化容器和应用日志：

```bash
kubectl get cluster,statefulset,pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <overcheck-pod> -c wait-for-postgresql --tail=200
kubectl logs -n <namespace> <overcheck-pod> -c <app-name> --tail=300
kubectl describe pod -n <namespace> <overcheck-pod>
```

如果 `wait-for-postgresql` 超时，请检查 KubeBlocks Cluster、其 PostgreSQL Pod、生成的连接 Secret 和 `1Gi` 声明。如果等待成功后应用退出，请检查 `DATABASE_URL` 和迁移日志。如果容器出现 OOMKill 或严重限流，请检查 `/sys/fs/cgroup/memory.events` 和 `/sys/fs/cgroup/cpu.stat`，并将资源上限调整到已验证的 `500m / 128Mi` 以上。

### 邮件告警无法发送

本模板未配置 SMTP 服务器。请在 StatefulSet 中添加 `SMTP_HOST`、`SMTP_FROM` 以及所需端口和凭据变量，重启发布后重新测试邮件渠道。Slack 和 Webhook 告警不需要 SMTP；请确认其目标 URL 可从集群访问。

### 获取帮助

- [Overcheck README](https://github.com/overcheck/overcheck/blob/v0.1.1/README.md)
- [Overcheck 配置即代码文档](https://github.com/overcheck/overcheck/blob/v0.1.1/docs/config-as-code.md)
- [Overcheck GitHub 问题跟踪](https://github.com/overcheck/overcheck/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Overcheck 使用 [GNU Affero General Public License v3.0 或更高版本](https://github.com/overcheck/overcheck/blob/v0.1.1/LICENSE)。本 Sealos 模板按 templates 仓库许可证分发。
