# 在 Sealos 上部署和托管 Logchef

Logchef 是一个面向 ClickHouse、VictoriaLogs 与 Grafana Loki 的开源日志分析工作台。本 Sealos 模板运行官方 Logchef 2.8.3 镜像，内置本地认证，支持持久化 SQLite 元数据存储或可选的 KubeBlocks PostgreSQL 16.4 数据库，并提供 HTTPS Ingress 与自动管理员初始化。

![Logchef 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/logchef/website-screenshot.webp)

## 关于 Logchef 托管

Logchef 为已经存储在 ClickHouse、VictoriaLogs 或 Loki 中的日志提供查询优先的界面。团队可以使用 LogchefQL 或原生查询语言、构建仪表盘、查看告警与审计活动，并管理数据源访问权限，同时无需把日志搬迁到新的存储层。自托管二进制内置本地邮箱密码认证、基于角色的访问控制、团队、数据源配置以及 MCP 端点。

本模板部署一个 Logchef Deployment，由 ClusterIP Service 与启用 TLS 的 Ingress 对外提供服务。管理员邮箱、管理员密码以及自动生成的 64 位 API Token 密钥通过环境变量注入。默认 `enable_postgres=false` 时，元数据保存在 1Gi ReadWriteOnce 卷的 `/data/local.db`。设置 `enable_postgres=true` 后，模板会创建 KubeBlocks PostgreSQL 16.4 集群，通过一次性 Job 创建 `logchef` 数据库，并使用初始化等待容器将 Logchef 连接到 PostgreSQL。

Logchef 保存应用元数据、用户、团队、设置与审计记录，日志数据仍保留在已配置的 ClickHouse、VictoriaLogs 或 Loki 后端中。首次启动会同步配置的管理员账号，随后管理员可在管理控制台创建首个团队并添加日志数据源。

## 常见使用场景

- **统一日志探索**：通过一个 Web 工作台查询 ClickHouse、VictoriaLogs 与 Loki，支持 LogchefQL、原生查询、实时追踪和已保存视图。
- **运维仪表盘**：在共享时间范围中组合多个日志后端的面板，用于事故排查与服务健康监控。
- **告警与审计审查**：执行定时告警规则、检查通知投递，并审查登录、配置变更、查询活动与导出记录。
- **团队级访问控制**：将用户组织到团队中，为生产、预发或租户专属日志数据源授予按范围划分的访问权限。
- **私有自托管与自动化**：将凭据和元数据保留在自有 Kubernetes 命名空间内，并把 Logchef CLI 或 MCP 客户端连接到自托管实例。

## Logchef 托管依赖

本模板提供固定版本的 Logchef 镜像、Deployment、Service、Ingress、App 入口、管理员配置，以及 1Gi SQLite 卷或带数据库初始化 Job 与等待容器的 KubeBlocks PostgreSQL 16.4 集群。默认 SQLite 分支需要在 `openebs-backup` 存储类上创建一个 ReadWriteOnce 卷。PostgreSQL 分支需要 KubeBlocks PostgreSQL 16.4，并为 1Gi 数据库卷使用同一存储类。

公共 HTTPS 由 Sealos Ingress 通过 `https://<app-host>.<Sealos 域名>` 提供。Logchef 只查询你连接的日志后端：外部 ClickHouse、VictoriaLogs 或 Loki 端点必须能从 Pod 访问，并提供各自的凭据。本模板不预置日志后端、SMTP 服务器或 OIDC 提供方。可选的 AI 功能需要在部署完毕后于 Logchef 内配置提供方凭据。

### 部署依赖

- [Logchef 官方网站](https://logchef.app/) - 产品概览、在线演示、发布说明和文档入口
- [Logchef 文档](https://logchef.app/docs/) - 安装、管理、认证、查询与集成指南
- [Logchef 数据库后端指南](https://logchef.app/operations/database-backends/) - SQLite 与 PostgreSQL 元数据存储说明
- [Logchef VictoriaLogs 指南](https://logchef.app/tutorials/victorialogs/) - 官方 VictoriaLogs 接入教程
- [Logchef MCP 集成](https://logchef.app/integration/mcp-server/) - Model Context Protocol 服务配置与 OAuth 参考
- [Docker Compose 部署文件](https://github.com/mr-karan/logchef/blob/v2.8.3/deployment/docker/docker-compose.yml) - 官方容器镜像、端口、健康检查和示例配置参考
- [Logchef GitHub 仓库](https://github.com/mr-karan/logchef) - 源码、版本发布、问题反馈和贡献指南
- [Logchef 2.8.3 发布版本](https://github.com/mr-karan/logchef/releases/tag/v2.8.3) - 本模板固定的上游版本
- [官方 Helm values](https://github.com/mr-karan/logchef/blob/v2.8.3/deployment/helm/values.yaml) - Kubernetes 探针、持久化、安全上下文和资源默认值
- [Logchef 容器镜像包](https://github.com/mr-karan/logchef/pkgs/container/logchef) - 已发布镜像标签与摘要
- [Logchef GitHub 问题跟踪](https://github.com/mr-karan/logchef/issues) - 上游缺陷报告与社区支持
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和 Kubernetes 运维指南

## 实现细节

**架构组件：**

- **Logchef Deployment（`${{ defaults.app_name }}`）**：单副本，使用 `strategy: Recreate`，以固定版本 Logchef 镜像运行在容器端口 `8125/tcp`。Pod 使用 UID 与 GID `1000`、`fsGroup: 1000`、`RuntimeDefault` seccomp，禁用权限提升，移除全部 Linux capabilities，并卸载 ServiceAccount Token。
- **SQLite 元数据卷（`${{ defaults.app_name }}-data`）**：仅在 `enable_postgres=false` 时创建；在 `openebs-backup` 上创建 1Gi ReadWriteOnce PersistentVolumeClaim，并挂载到 `/data`。Logchef 将 SQLite 数据库保存在 `/data/local.db`。
- **KubeBlocks PostgreSQL 16.4 集群（`${{ defaults.app_name }}-pg`）**：仅在 `enable_postgres=true` 时创建；包含一个 `postgresql` 组件，在 `openebs-backup` 上使用 1Gi ReadWriteOnce 数据卷。连接信息读取自自动生成的 `${{ defaults.app_name }}-pg-conn-credential` Secret。KubeBlocks 自动管理最小权限的数据库 Pod RBAC（绑定 `kubeblocks-cluster-pod-role` 的 `kb-<cluster>`），并在删除集群时自动清理。
- **`pg-init` Job（`${{ defaults.app_name }}-pg-init`）**：仅在 PostgreSQL 模式创建；通过 `pg_isready` 等待 PostgreSQL 就绪，在数据库不存在时创建 `logchef` 数据库，并验证到该数据库的连接。它使用官方 PostgreSQL 16.4 Alpine 镜像，最多重试 10 次，并在完成 600 秒后回收 Job 对象。
- **`wait-for-database` init 容器**：仅在 PostgreSQL 模式下位于 Logchef Pod 内；使用 `psql` 轮询 `logchef` 数据库，直到数据库可访问后才放行应用容器启动。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service，对外暴露端口 `80/tcp`，并将流量转发至 Logchef 容器的 `http` 端口（`8125/tcp`）。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app-host>.<Sealos 域名>`，将 `/` 路由到端口 `80` 上的应用 Service。它启用 TLS 重定向、HTTP/1.1 上游代理、关闭代理缓冲、64k 客户端与代理缓冲区、`32m` 请求体限制、300 秒读写超时，并为 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 与 `.png` 静态资源启用 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：`app.sealos.io/v1` 链接，使用 Logchef 图标从 Launchpad 和 Desktop 打开生成的 HTTPS 地址。
- **自动生成的密钥**：`logchef_api_token_secret` 生成随机 64 位 HMAC 密钥，用于 API Token。必填输入 `logchef_admin_email` 与 `logchef_admin_password` 配置初始本地管理员。

**配置：**

- **镜像**：`ghcr.io/mr-karan/logchef:v2.8.3@sha256:e4eb8cefc47a277f723652eac23b35967bd35370663c72b65119793e3748d4ae`。
- **默认生成值**：`app_name` 与 `app_host` 使用 `logchef-<random>` 形式；`logchef_api_token_secret` 生成随机 64 位值。
- **数据库选择输入**：`enable_postgres` 为可选布尔输入，默认 `'false'`。`false` 分支使用 `LOGCHEF_DATABASE__DRIVER=sqlite` 与 `LOGCHEF_SQLITE__PATH=/data/local.db`。`true` 分支使用 `LOGCHEF_DATABASE__DRIVER=postgres`，并通过 `PG_HOST`、`PG_PORT`、`PG_USER`、`PG_PASSWORD` 的 Secret 引用生成指向 `logchef` 数据库、`sslmode=disable` 的 DSN。
- **服务端设置**：`LOGCHEF_SERVER__HOST=0.0.0.0`、`LOGCHEF_SERVER__PORT=8125`、`LOGCHEF_SERVER__FRONTEND_URL=https://<app-host>.<Sealos 域名>`、`LOGCHEF_SERVER__SECURE_COOKIE=true`。`TZ=Asia/Shanghai` 设置容器时区。
- **认证**：`LOGCHEF_AUTH__LOCAL__ENABLED=true`，`LOGCHEF_AUTH__LOCAL__ADMIN_EMAIL` 与 `LOGCHEF_AUTH__LOCAL__ADMIN_PASSWORD` 来自两个必填输入，`LOGCHEF_AUTH__ADMIN_EMAILS` 为同一邮箱授予全局管理员权限。密码必须至少包含 10 个字符。`LOGCHEF_AUTH__API_TOKEN_SECRET` 接收自动生成的 64 位密钥。
- **日志**：`LOGCHEF_LOGGING__LEVEL=info`；进程会将结构化启动、HTTP、认证、团队与审计日志写入容器日志。
- **端口与路由**：Logchef 监听 `8125/tcp`；Service 暴露 `80/tcp`；Ingress 在 `/` 上发布 `https://<app-host>.<Sealos 域名>` 并将 HTTP 重定向到 HTTPS。匿名浏览器请求会跳转到 `/auth/login?redirect=/`。
- **持久化**：SQLite 模式在 `/data` 使用一个 1Gi ReadWriteOnce 卷。PostgreSQL 模式使用一个 1Gi ReadWriteOnce KubeBlocks 数据卷，Logchef Pod 通过远程连接访问数据库。
- **健康探针**：startup、readiness 与 liveness 探针均请求 `http` 端口上的 `GET /api/v1/health`。startup 每 5 秒检查一次，允许连续失败 60 次；readiness 每 10 秒检查一次，允许连续失败 6 次；liveness 每 30 秒检查一次，允许连续失败 3 次。
- **首次启动行为**：PostgreSQL 模式下，KubeBlocks 集群进入 Ready，`pg-init` 创建 `logchef` 数据库，数据库迁移自动执行，`wait-for-database` 随后放行应用容器。Logchef 接着根据输入值幂等地创建或更新本地管理员账号。
- **运行时权限**：Pod 使用 UID `1000`、GID `1000`、`fsGroup: 1000` 与 `fsGroupChangePolicy: OnRootMismatch`，确保挂载的元数据卷可由非 root 进程写入。
- **反向代理限制**：Ingress 接收最大 `32m` 请求体，上游读写超时为 300 秒。Logchef 内置查询与导出设置控制查询大小、并发、超时、CSV/NDJSON 导出行数与审计保留周期。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Logchef 容器 | 50m | 500m | 12Mi | 128Mi | SQLite 模式下 `/data` 使用 1Gi |
| `wait-for-database` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL 容器 | 50m | 500m | 51Mi | 512Mi | 1Gi 数据库卷 |

Sealos 线上验证在 `500m` CPU 与 `128Mi` 内存下测试了两个数据库分支。SQLite 分支完成冷启动、管理员登录、团队创建、管理页面导航和 60 秒稳定窗口，内存占用为 `16Mi` 至 `19Mi`，CFS 节流周期为 `3/127`（`2.4%`），重启次数为零。PostgreSQL 分支达到 `Cluster STATUS=Running`，完成 `pg-init`，应用全部 33 个迁移，接受管理员登录与团队创建，并在 Pod 替换后保留会话与团队；内存占用为 `10Mi` 至 `12Mi`，节流周期为 `2/104`（`1.9%`），重启次数为零。两个分支在 `128Mi` 档位均未出现 OOM 终止。

`500m` CPU 档位是 Sealos 应用最低档位，使用率与节流比例均满足余量要求。使用最终模板进行的一次全新部署确认了 `500m/128Mi` 限制、`50m/12Mi` 请求、`/api/v1/health` 返回 HTTP `200`，以及管理员登录和 `/api/v1/me` 返回 HTTP `200`。初始化容器与 Job 使用同样验证过的 `50m/12Mi` 请求和 `500m/128Mi` 限制；KubeBlocks 数据库组件沿用 Sealos 数据库基线 `50m/51Mi` 请求和 `500m/512Mi` 限制。

## 为什么在 Sealos 上部署 Logchef？

- **一键部署应用栈**：通过单个模板创建 Logchef Deployment、Service、Ingress、App 入口、持久化元数据存储和可选的 KubeBlocks PostgreSQL 集群。
- **托管公共 HTTPS**：获得 Sealos 域名与 TLS 证书，HTTP 到 HTTPS 重定向和安全 Cookie 设置已经保持一致。
- **两种模式均可持久化元数据**：将用户、团队、设置和审计历史保存在挂载的 SQLite 卷或 KubeBlocks PostgreSQL 中，在 Pod 替换后继续保留。
- **Kubernetes 原生运维**：通过 Sealos Canvas 查看 Pod、Deployment、PVC、Secret、Job 与 KubeBlocks 集群。
- **按量使用资源**：随着团队业务量和元数据规模增长，通过 Sealos 资源卡片调整 CPU、内存与存储。
- **内置身份与访问控制**：使用本地邮箱密码登录和管理员引导机制起步，再通过 Logchef 团队组织访问权限。
- **快速升级**：更新固定版本的 Logchef 镜像，同时保留所选元数据数据库与数据卷。
- **AI 与自动化就绪**：使用 Sealos Canvas 和 AI 对话运维整套应用，并将 Logchef CLI 或 MCP 客户端连接到部署端点。

## 部署指南

1. 打开 [Logchef 模板](https://sealos.io/products/app-store/logchef) 并点击 **Deploy Now**。
2. 在 `logchef_admin_email` 中输入有效的管理员邮箱，在 `logchef_admin_password` 中输入至少 10 个字符的密码。保持 `enable_postgres` 关闭即可使用 SQLite，启用后会创建 KubeBlocks PostgreSQL 16.4 数据库。保留生成的应用程序名称与主机名，或填写有效的自定义值，然后提交部署。
3. 典型部署在 2-3 分钟内完成；首次拉取镜像和初始化 KubeBlocks 可能需要更长时间。打开 Canvas 查看 Deployment、Pod、PVC、Service、Ingress，以及 PostgreSQL 模式下的 KubeBlocks Cluster、`pg-init` Job 和 `wait-for-database` init 容器。
4. 等待 Logchef Pod 显示 `1/1 Running` 且重启次数为零。PostgreSQL 模式还需确认 KubeBlocks 集群显示 `Running`，且 `pg-init` Job 为 `Completed`。
5. 在浏览器打开 `https://<app-host>`。匿名访问会被 Logchef 重定向到 `/auth/login?redirect=/`。
6. 使用 `logchef_admin_email` 与 `logchef_admin_password` 登录。
7. 首次登录后打开 **Admin**（`/admin`），在 **Teams** 中创建团队。团队成员关系决定管理员可以在日志浏览器中打开哪些数据源和仪表盘。
8. 打开 **Admin** > **Sources**，添加一个可从 Logchef Pod 访问的 ClickHouse、VictoriaLogs 或 Loki 数据源。
9. 返回 `/logs/explore`，选择团队和数据源，然后运行 LogchefQL 或原生查询。
10. 在添加用户或配置定时告警前，通过 Canvas 检查资源使用与日志。默认 SQLite 卷与 PostgreSQL 卷均从 1Gi 开始。

## 访问与首次登录

公共入口为 `https://<app-host>`。匿名用户会被跳转到 `/auth/login?redirect=/`。模板没有共享默认密码：初始全局管理员由必填输入 `logchef_admin_email` 与 `logchef_admin_password` 创建，`LOGCHEF_AUTH__ADMIN_EMAILS` 为该邮箱授予管理员权限。

首次登录步骤：

1. 打开 `https://<app-host>`。
2. 输入 `logchef_admin_email` 对应的邮箱和 `logchef_admin_password` 对应的密码。
3. 点击 **Sign in**。登录成功后进入 `/logs/explore`。
4. 新部署尚无团队，点击侧边栏中的 **Admin** 或访问 `/admin/teams`。
5. 点击 **Add team**，填写名称与可选描述，然后创建团队。
6. 打开 **Admin > Sources**，配置可从集群访问的 ClickHouse、VictoriaLogs 或 Loki 端点。
7. 返回 `/logs/explore?team=<team-id>` 浏览日志并创建仪表盘或告警。

登录页、`/api/v1/me` 与管理页面要求已认证会话；未认证访问 `GET /api/v1/me` 返回 HTTP `401`。线上验证确认了管理员登录、`/api/v1/me` 返回 `admin` 角色、通过管理界面和 API 创建团队，以及两个数据库分支在 Pod 替换后保留账号、会话和团队。

如需轮换或恢复本地管理员密码，请修改 Deployment 环境变量中的 `LOGCHEF_AUTH__LOCAL__ADMIN_PASSWORD`，或使用新的 `logchef_admin_password` 重新部署，然后重启 Pod。Logchef 会在启动时同步配置的本地管理员。本模板未配置 SMTP 服务器或外部 OIDC 提供方，因此邮箱密码重置与 SSO 需先配置对应上游功能后使用。

## 使用 Logchef

- **日志浏览器**：在 `/logs/explore` 使用 LogchefQL 或原生 ClickHouse SQL、LogsQL、LogQL。选择团队与数据源，设置时间范围和行数限制，然后执行或追踪查询。
- **团队与访问控制**：在 `/admin/teams` 创建团队并分配成员、角色和数据源权限。全新部署开始时包含零个团队。
- **数据源**：在 `/admin/sources` 注册 ClickHouse、VictoriaLogs 或 Loki 连接及各数据源认证与租户设置。通过 `/admin/sources/stats` 检查连通性。
- **仪表盘与已保存视图**：使用统计、时间序列、分组和时间表面板构建仪表盘，并保存常用查询。
- **告警与报表**：配置告警规则、通知目标、静默规则和定时报表。邮件投递与 Webhook 目标需要可访问的外部服务和凭据。
- **审计与查询活动**：在 `/admin/audit-log` 与 `/admin/query-activity` 查看登录、配置变更、团队变更和查询活动。
- **健康端点**：`GET /api/v1/health` 返回 HTTP `200` 及构建与状态信息，并为 Pod 的 startup、readiness、liveness 探针提供依据。
- **自动化**：在管理控制台创建服务账号 API Token，用于 Logchef CLI、API 客户端或 MCP 服务。

线上验证确认了浏览器登录、管理员角色元数据、SQLite 与 PostgreSQL 分支的团队创建、`/admin/teams` 与 `/logs/explore` 加载、未认证 API 返回 HTTP `401`、缺失静态资源返回 HTTP `404`，以及应用日志没有持续错误。添加外部日志后端后即可提供查询数据源；本模板不内置日志后端。

## 扩缩容

本模板运行单个 Logchef Deployment 副本，并使用 `strategy: Recreate`。SQLite 分支应保持单副本，因为 SQLite 将元数据存储在单个 ReadWriteOnce 卷中并采用单写入者模型。PostgreSQL 分支使用独立的 KubeBlocks 元数据库，为上游多副本运行做好准备；随模板交付的配置保持 `1` 个副本并使用 `Recreate`，以提供可预测的个人使用升级行为。如需运行更多副本，请切换到 PostgreSQL 分支，同时调整 Deployment 副本数与滚动更新策略，并在扩容前确认共享元数据、后台任务租约和 Ingress 行为。

通过 Deployment 资源卡片调整 CPU 与内存。已验证配置为 `50m/12Mi` 请求和 `500m/128Mi` 限制；`500m` 是 Sealos 应用 CPU 最低档位，`128Mi` 是最低内存档位并通过了两个数据库分支的验证。在执行大型导出、延长审计保留周期或增加用户与查询活动规模前提高内存限制；多用户并发访问仪表盘时可提高 CPU 限制。上调时保持请求值与 Sealos 资源阶梯一致。

SQLite 模式下，随着用户、团队、设置、仪表盘、告警和审计事件增长，扩大 `${{ defaults.app_name }}-data` 卷。PostgreSQL 模式下，扩大 KubeBlocks PostgreSQL 数据卷并监控集群存储。日志存储与保留策略仍由 ClickHouse、VictoriaLogs 或 Loki 后端控制；本模板不提供该后端。

## 故障排查

### 登录失败、Cookie 被丢弃或浏览器反复跳回 `/auth/login`

`LOGCHEF_SERVER__SECURE_COOKIE=true` 要求使用 HTTPS，并且 `LOGCHEF_SERVER__FRONTEND_URL` 必须与公共 Ingress 地址一致。直接打开生成的 `https://<app-host>.<Sealos 域名>` 地址，并确认 Ingress 主机与 TLS Secret：

```bash
kubectl get ingress -n <namespace> <app-name> -o yaml
kubectl logs -n <namespace> deploy/<app-name> --tail=150 | grep -i -E 'auth|login|cookie|frontend'
```

确认 `LOGCHEF_SERVER__FRONTEND_URL` 使用精确的公共主机名。确认 `logchef_admin_password` 至少包含 10 个字符；密码过短时容器会在启动校验阶段退出。

### PostgreSQL 模式停留在 `wait-for-database` 或 Pod 持续 Pending

应用容器会等待 KubeBlocks 集群进入 `Running`、`pg-init` 创建 `logchef` 数据库且生成的连接 Secret 可用。检查集群、Job、init 容器日志、PVC 与事件：

```bash
kubectl get cluster,job,pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> job/<app-name>-pg-init --tail=150
kubectl logs -n <namespace> <app-pod> -c wait-for-database --tail=150
kubectl get secret -n <namespace> <app-name>-pg-conn-credential -o yaml
```

确认已安装 KubeBlocks PostgreSQL 与 KubeBlocks ClusterDefinition 运维组件，并且 `openebs-backup` 能够绑定 1Gi 卷。若较早的 `pg-init` Job 已耗尽重试次数，请先验证 PostgreSQL 连通性，再重建 Instance，使 Job 与等待容器从干净状态重新运行。

### 登录成功，但日志浏览器提示没有可用团队或数据源

全新安装包含管理员账号与零个团队。打开 `/admin/teams` 创建团队，然后打开 `/admin/sources` 添加可访问的 ClickHouse、VictoriaLogs 或 Loki 端点。团队和数据源创建后，返回 `/logs/explore?team=<team-id>`。如果数据源已列出但查询失败，请在 `/admin/sources/stats` 与 Pod 日志中检查集群到日志后端之间的 DNS、TLS、认证或网络策略错误：

```bash
kubectl logs -n <namespace> deploy/<app-name> --tail=150 | grep -i -E 'datasource|clickhouse|victorialogs|loki|query|error'
```

### Pod 重启、内存持续增长或大型导出超时

已验证的 `128Mi` 内存限制足以支持管理和低负载查询；更重的导出、更长的审计保留周期以及更多并发用户可能需要更高档位。检查当前使用量、OOM 状态和近期日志：

```bash
kubectl top pod -n <namespace> <app-pod> --containers
kubectl get pod -n <namespace> <app-pod> -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl logs -n <namespace> deploy/<app-name> --tail=150
```

将内存限制提高到 `256Mi` 或 `512Mi`，并保持请求值与资源阶梯一致（`25Mi` 或 `51Mi`）。元数据与审计历史较多时，将 CPU 限制提高到 `1`、请求提高到 `100m`。Ingress 接收最大 `32m` 请求体并设置 300 秒代理超时；在确认 Pod 余量后，可精简过大的查询或谨慎提高这些限制。

### 元数据卷或数据库空间耗尽

SQLite 数据保存在 `/data/local.db` 对应的 1Gi 卷中，PostgreSQL 数据保存在 1Gi KubeBlocks 数据库卷中。检查 PVC 使用量以及审计或查询历史增长情况：

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl describe pvc -n <namespace> <app-name>-data
```

扩容当前使用的元数据卷，或在 Logchef 运行时设置中缩短保留周期并调整导出策略。日志卷仍独立保存在外部的 ClickHouse、VictoriaLogs 或 Loki 部署中。

### 获取帮助

- [Logchef 文档](https://logchef.app/docs/)
- [Logchef 数据库后端指南](https://logchef.app/operations/database-backends/)
- [Logchef GitHub 问题跟踪](https://github.com/mr-karan/logchef/issues)
- [Logchef 版本发布](https://github.com/mr-karan/logchef/releases)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Logchef 采用 [GNU Affero General Public License v3.0](https://github.com/mr-karan/logchef/blob/v2.8.3/LICENSE) 许可证。修改、分发或运营该服务前，请阅读上游许可证义务。
