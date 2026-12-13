# 在 Sealos 上部署和托管 Portabase

Portabase 是自托管数据库备份与恢复控制台，支持 PostgreSQL、MySQL、MariaDB、MongoDB、SQLite、Redis、Valkey、Firebird、Microsoft SQL Server、Docker 卷和文件。本 Sealos 模板运行官方 Portabase 1.37.1 镜像，配套 KubeBlocks PostgreSQL 元数据库、持久化数据卷、公网 HTTPS 登录页和实测资源规格。

![Portabase 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/portabase/website-screenshot.webp)

## 关于 Portabase 托管

Portabase 由 Next.js 仪表盘与 API、nginx 边缘进程、tus 上传服务、本地 restic 与 sync 中继服务，以及 PostgreSQL 支撑的账户、项目、Agent、存储、通知和备份元数据组成。仪表盘可以创建项目、注册备份 Agent、定义存储通道、设置策略、监控备份新鲜度，并启动恢复或迁移流程。

本模板创建 1 个 Portabase StatefulSet、1 个 KubeBlocks PostgreSQL 16.4 集群、1 个挂载到 `/data` 的 1Gi 卷、ClusterIP Service、根路径 HTTPS Ingress 和 Sealos App 入口。应用卷保存上传文件、实例主密钥、RSA 密钥、会话加密材料和本地中继数据，Pod 替换后仍保留。PostgreSQL 保存用户、组织、项目、会话、Agent、策略、备份历史和任务元数据。

Portabase 仪表盘是管理平面。备份外部数据库时，需要在能够访问目标数据库的主机上单独运行官方 [Portabase Agent](https://github.com/Portabase/agent-rust)。模板提供可直接登录的管理面板和受管的元数据库；首次登录后，可按实际数据库与备份目标添加 Agent 和存储通道。

## 常见使用场景

- **定时数据库备份**：从一个仪表盘自动备份 PostgreSQL、MySQL、MariaDB、MongoDB、SQLite、Redis、Valkey、Firebird 和 SQL Server。
- **按需恢复**：选择已存备份，核对元数据，并从浏览器启动恢复流程。
- **备份可观测性**：查看备份成功率、新鲜度、容量和各备份位置历史。
- **项目与 Agent 隔离**：按项目组织数据库，并在每个数据库主机或网络区域旁运行独立 Agent。
- **存储策略管理**：在 `/data` 保留本地存储，并添加 S3 兼容、SFTP、WebDAV、SMB 或其他受支持目标。
- **迁移与复制流程**：在环境之间对符合条件的备份链执行快照、同步、复制或迁移。

## Portabase 托管依赖

模板提供 Portabase StatefulSet、KubeBlocks PostgreSQL 16.4 集群、应用卷、数据库卷、Service、HTTPS Ingress、App 入口、健康探针和首次启动管理员初始化。你需要在 Sealos 中准备一个命名空间，配额至少覆盖 2 个 Pod、`1.5` CPU、`1.5Gi` 内存和 `2Gi` 持久化存储。

Portabase 需要填写管理员邮箱、强密码和显示名称。基础仪表盘没有外部 API 依赖。实际数据库备份需要 Portabase Agent、Agent 到目标数据库的网络访问，以及可访问的存储目标。邮件、OAuth 提供商和外部存储凭证在部署后配置。

### 部署依赖

- [Portabase GitHub 仓库](https://github.com/Portabase/portabase) - 源码、安装指南、支持数据源和发行历史
- [Portabase 官方网站](https://portabase.io) - 产品介绍、仪表盘文档和托管服务参考
- [Portabase 安装指南](https://portabase.io/docs/dashboard/setup) - CLI、Docker、Docker Compose、Unraid 和 Helm 安装方式
- [Portabase 1.37.1 发行版](https://github.com/Portabase/portabase/releases/tag/1.37.1) - 本模板使用的上游版本
- [官方生产 Dockerfile](https://github.com/Portabase/portabase/blob/1.37.1/docker/dockerfile/Dockerfile) - Next.js、nginx、tusd、restic、rclone 和运行时镜像定义
- [官方生产 Compose 文件](https://github.com/Portabase/portabase/blob/1.37.1/docker-compose.prod.yml) - 外部 PostgreSQL 与 `/data` 卷参考拓扑
- [Portabase Helm Chart](https://github.com/Portabase/portabase/tree/1.37.1/helm) - Kubernetes 健康检查、持久化、Secret 和 Ingress 模式
- [Portabase 环境变量参考](https://github.com/Portabase/portabase/blob/1.37.1/.env.example) - 认证、项目 URL、存储、通知和清理变量
- [Portabase Agent](https://github.com/Portabase/agent-rust) - 用于连接外部数据库服务器的 Rust Agent
- [Portabase 容器包](https://github.com/Portabase/portabase/pkgs/container/portabase) - 已发布 GHCR 镜像
- [Portabase GitHub Issues](https://github.com/Portabase/portabase/issues) - 上游支持和已知问题
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **Portabase StatefulSet**：1 个副本、1 个应用容器和 1 个挂载到 `/data` 的 ReadWriteOnce 卷。
- **Portabase 应用容器**：在 `1080` 端口启动 tusd，在 `3000` 端口启动 Next.js standalone 服务，在 `80` 端口启动 nginx；公网只暴露 nginx 的 `80` 端口。
- **Next.js 仪表盘与 API**：提供登录、仪表盘、项目、Agent、存储、通知、访问管理、健康和备份管理路由。
- **迁移与初始化运行时**：执行内置 Drizzle 迁移，创建 `Default Organization`，首次启动创建配置的超级管理员，并把 onboarding 标记为完成。
- **tusd 上传服务**：在 `/tus/files/` 接收可恢复上传，把临时文件写入 `/data/private/uploads/tmp`，并调用内部 Next.js hooks 端点。
- **本地中继服务**：通过 `/storage/restic/` 和 `/storage/sync/` 提供 restic 与 sync 存储，nginx 把两个路径代理到应用容器。
- **`wait-for-postgres` initContainer**：等待 KubeBlocks 连接可用后再启动应用迁移，消除首次启动的连接竞态。
- **KubeBlocks PostgreSQL 集群**：1 个 `postgresql-16.4.0` 组件和 1Gi 数据声明，保存 Portabase 账户与运维元数据。
- **`vn-data` 卷**：`openebs-backup` 上的 1Gi ReadWriteOnce 声明，持久化 `/data`，包括主密钥、RSA 密钥、上传文件和本地存储中继数据。
- **Service**：ClusterIP Service 把 `80` 端口映射到名为 `http` 的容器端口。
- **根 Ingress**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，配置 `32m` 请求体上限、64k 代理缓冲区、300 秒读写超时和静态资源 30 天缓存。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源，可从 Sealos Desktop 和 Launchpad 打开生成的 HTTPS 地址。
- **运行时安全上下文**：Pod 使用 `RuntimeDefault` seccomp 并禁用权限提升。镜像入口以 root 运行，以便 nginx 绑定 `80` 端口并准备内部目录。

**配置：**

- **镜像**：`ghcr.io/portabase/portabase:1.37.1@sha256:9ce9755cd6205c77a4137615ed3cca647ce623ae802aad1a0c8d125718c04ab9`
- **数据库**：`DATABASE_URL` 从 KubeBlocks `portabase-<name>-pg-conn-credential` 的 host、port、username 和 password 组装，并连接 `postgres` 数据库。
- **公网 URL**：`PROJECT_URL` 和 `TRUSTED_DOMAINS` 使用 `https://<app_host>.<Sealos 域名>`；同一 URL 通过 Ingress 和 App 入口发布。
- **项目密钥**：`PROJECT_SECRET` 生成为 64 位小写十六进制值，并保存在 Template defaults 中。
- **管理员输入**：`admin_email` 与 `admin_password` 为必填项；`admin_name` 默认是 `Portabase Admin`。
- **密码策略**：至少 8 个字符，并包含大写字母、小写字母、数字和特殊字符各 1 个。
- **账户模式**：首次启动创建已验证的 `superadmin`，并加入 `Default Organization`；后续启动检测到超级管理员后跳过创建。
- **认证控制**：启用邮箱密码登录，关闭公开注册和 Passkey 登录。
- **初始化引导**：`SKIP_ONBOARDING=true`，使用预设管理员登录后即可进入已就绪实例。
- **端口**：容器 `80/tcp` 对外开放；Next.js `3000` 和 tusd `1080` 仅在容器内部使用。
- **持久化**：`/data` 使用 1 个 1Gi ReadWriteOnce 声明；KubeBlocks PostgreSQL 数据目录使用独立 1Gi 声明。
- **健康检查**：startup、readiness 和 liveness 探针请求 `http` 端口的 `/api/health`；启动窗口为 5 分钟。
- **时区**：`TZ=Asia/Shanghai`。
- **遥测**：模板关闭应用遥测。
- **邮件**：模板未配置 SMTP。添加 SMTP 设置并重启 Pod 后，Forgot Password 页面才能发送邮件。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Portabase 容器 | 100m | 1 | 102Mi | 1024Mi | `/data` 1Gi |
| `wait-for-postgres` initContainer | 50m | 500m | 12Mi | 128Mi | - |
| KubeBlocks PostgreSQL 容器 | 50m | 500m | 51Mi | 512Mi | `/data` 1Gi |
| `vn-data` PVC | - | - | - | - | 1Gi |
| KubeBlocks PostgreSQL PVC | - | - | - | - | 1Gi |

Sealos 线上验证使用 KubeBlocks PostgreSQL，完成超级管理员初始化、退出登录、重新登录、创建 `Sealos QA` 项目、打开默认本地存储通道，并访问 Agent 与统计页面。应用内存限制为 `512Mi` 时触发 V8 heap out-of-memory 和 HTTP 502，因此保留 `1024Mi`。CPU 限制为 `2` 时，66 秒采样峰值为 `0.3824` 核，使用率 `19.12%`，CFS 节流周期 `3.68%`。最终 CPU 限制为 `1` 时，67 秒采样峰值为 `0.4503` 核，使用率 `45.03%`，CFS 节流周期 `8.59%`。内存峰值为 `525.9Mi`，容器保持 Ready 且重启次数为 0。

## 为什么在 Sealos 上部署 Portabase？

- **一键创建管理平面**：用 1 个模板创建 Portabase 仪表盘、迁移、管理员、元数据库、持久化存储、HTTPS 路由和 App 入口。
- **持久化备份与密钥**：把上传暂存、中继数据、主密钥和 RSA 密钥保存在托管卷中，Pod 替换后继续使用。
- **受管元数据库**：通过 KubeBlocks 运行 PostgreSQL，并使用独立持久化声明和标准数据库运维视图。
- **公网 HTTPS 访问**：通过自动生成的 Sealos 证书和域名，从桌面或移动浏览器访问。
- **实测资源规格**：采用覆盖数据库启动、首次登录、项目创建和仪表盘导航的验证档位。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话查看 Pod、日志、事件、数据库状态、卷和资源卡片。
- **按量使用容量**：从 StatefulSet 资源卡片调整 CPU 与内存，并独立扩展两个持久化卷。
- **命名空间隔离**：把备份元数据、凭证、上传文件和 Agent 记录放在独立命名空间中。

## 部署指南

1. 打开 [Portabase 模板](https://sealos.io/products/app-store/portabase)，点击 **Deploy Now**。
2. 保留自动生成的应用名和公网 host。
3. 输入管理员邮箱、符合上游策略的密码和显示名称。
4. 提交部署。典型部署在 2-3 分钟内完成；部署后打开 Canvas 观察 StatefulSet、KubeBlocks PostgreSQL 集群、2 个 PVC、Service、Ingress 和 Pod。
5. 等待 Portabase Pod 显示 `1/1 Running`，PostgreSQL Pod 显示 `4/4 Running`，两个卷声明均显示 `Bound`。
6. 打开 `https://<app-host>`，确认页面跳转到 `/login`。
7. 输入部署时的邮箱和密码并登录。
8. 确认 `https://<app-host>/api/health` 返回 `{"success":true}`。

## 访问与首次登录

登录入口为 `https://<app-host>/login`。初始邮箱来自 `admin_email`，密码来自 `admin_password`，显示名称来自 `admin_name`。模板没有固定密码或随机默认密码。

首次登录：

1. 打开 `https://<app-host>/login`。
2. 输入部署时填写的管理员邮箱和密码。
3. 点击 **Login**，仪表盘会打开到 `/dashboard/home`。
4. 确认账户菜单显示配置的显示名称和邮箱，组织选择器显示 `Default Organization`。
5. 打开 **Projects**，创建第一个项目，并确认出现成功通知。
6. 打开 **Administration > Storages > Channels**，确认内置 `local` 存储通道可用。
7. 打开 **Administration > Agents**，创建第一个数据库 Agent。
8. 从用户菜单打开 **Account Settings**，在首次登录后修改密码。

Portabase 在首次启动创建配置的超级管理员。已有超级管理员时，后续 Pod 启动会保留该账户并跳过初始化。Forgot Password 邮件需要 SMTP 配置；SMTP 尚未配置时，请使用当前已登录会话修改密码。

## 使用 Portabase

- **Dashboard**：查看组织、在线 Agent、数据库数量、备份状态、备份历史、成功率、存储容量和数据库使用情况。
- **Projects**：按项目组织数据库和备份策略；验证实例成功创建了 `Sealos QA` 项目。
- **Agents**：创建 Agent 记录，在数据库主机部署上游 Portabase Agent，并让它通过出站网络连接公网 Portabase URL。
- **Notifications**：添加备份成功、失败、错过计划或备份过期等通知通道。
- **Storages**：使用 `/data` 下的内置本地通道，或添加 S3 兼容、SFTP、WebDAV、SMB 等受支持目标。
- **Access management**：管理用户、组织、角色和项目权限。
- **Statistics**：查看组织内数据库与备份趋势。
- **Migration**：在源和目标之间移动或复制符合条件的备份链。
- **健康 API**：监控 `GET /api/health`；验证端返回 HTTP 200 和 `{"success":true}`。
- **Agent 初始化**：在本 StatefulSet 外安装 Agent 包时，按上游仪表盘与 Agent 文档完成注册。

验证部署在多次 StatefulSet Pod 替换后仍保留 `Sealos QA` 项目和管理员会话。应用日志报告迁移成功、主密钥复用、RSA 密钥复用，并在重启后跳过重复超级管理员初始化。

## 扩缩容

模板运行 1 个 Portabase 副本。应用使用 1 个 `/data` ReadWriteOnce 卷，KubeBlocks PostgreSQL 运行单个主组件。水平扩展应用需要外部数据库、共享对象存储或 ReadWriteMany 存储、协调的 tus 上传处理和负载均衡会话模型；这套拓扑不在当前测试范围内。

纵向扩容通过 StatefulSet 资源卡片完成。验证配置使用 `100m` CPU 请求、`1` CPU 限制、`102Mi` 内存请求和 `1024Mi` 内存限制。生产环境建议保留至少 `1024Mi`；线上验证中 `512Mi` 触发 V8 heap 失败。并发浏览器会话、较大上传或备份迁移增加时，请提前提高 CPU 或内存。

应用卷从 1Gi 起步。上传暂存和本地中继存储增长后，扩展 `/data`。元数据 PostgreSQL 卷也从 1Gi 起步，可通过 KubeBlocks 存储控制扩展。大版本升级或命名空间迁移前，请同时备份 `/data` 和 PostgreSQL 集群。

## 故障排查

### 首次启动时页面返回 HTTP 502

应用会等待 PostgreSQL，执行迁移，创建默认组织并初始化管理员，然后进入 Ready。检查两个 Pod 并跟踪启动日志：

```bash
kubectl get pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=200
kubectl get cluster -n <namespace> <app-name>-pg
```

等待 Portabase 容器和 PostgreSQL 组件均就绪。首次部署通常在 2-3 分钟内完成。

### 容器日志出现 `JavaScript heap out of memory`

应用超过内存限制。把 Portabase 容器内存限制提高到 `1024Mi` 或更高，然后重启 StatefulSet。验证中的 `512Mi` 候选触发 V8 heap 错误并返回 HTTP 502；`1024Mi` 完成真实登录和仪表盘流程，重启次数为 0。

```bash
kubectl set resources statefulset/<app-name> -n <namespace> \
  --containers=<app-name> --limits=memory=1024Mi --requests=memory=102Mi
```

### 登录拒绝部署凭证

确认部署邮箱和密码符合 Portabase 策略。管理员初始化只在不存在超级管理员时执行，首次启动后修改 Template 输入不会改变现有账户。请使用现有已登录会话，在 **Account Settings** 修改密码。需要重新执行首次管理员初始化时，请使用新命名空间和空数据库。

### Forgot Password 页面没有发送邮件

模板默认未配置 SMTP。把上游 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASSWORD`、`SMTP_FROM` 和 `SMTP_SECURE` 环境变量添加到 StatefulSet，然后重启 Pod。完成配置前，请使用已登录会话修改密码。

### Agent 一直显示离线

在仪表盘创建 Agent，并在能访问目标数据库和公网 Portabase URL 的主机运行上游 Agent 包。检查 Agent 日志、DNS、防火墙规则和生成的注册命令。单独的仪表盘 Pod 无法访问另一个私有网络中的数据库。

### 备份上传返回 HTTP 413

Sealos Ingress 接受最大 `32m` 的单次请求。较大手动上传需要在 Ingress 提高 `nginx.ingress.kubernetes.io/proxy-body-size`，并确认上游 tus 或存储路径支持相同大小。应用镜像内部 nginx 与 tusd 允许更大请求体；公网 Ingress 是需要调整的网络边缘。

### PostgreSQL 报告连接错误

检查 KubeBlocks 集群、连接 Secret 和 initContainer 结果：

```bash
kubectl get cluster,pod,secret -n <namespace> | grep <app-name>-pg
kubectl describe cluster -n <namespace> <app-name>-pg
kubectl logs -n <namespace> <app-name>-0 -c wait-for-postgres --tail=100
```

确认应用与数据库 Pod 位于同一命名空间，并确认生成的 portabase-<name>-pg-conn-credential Secret 包含非空 host、port、username 和 password。

### 获取帮助

- [Portabase 安装指南](https://portabase.io/docs/dashboard/setup)
- [Portabase 文档](https://portabase.io/docs)
- [Portabase GitHub Issues](https://github.com/Portabase/portabase/issues)
- [Portabase Agent 仓库](https://github.com/Portabase/agent-rust)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Portabase 使用 [Apache License 2.0](https://github.com/Portabase/portabase/blob/1.37.1/LICENSE) 授权。修改、分发或运营该应用前，请阅读上游许可证。
