# 在 Sealos 上部署和托管 OpenTodo

OpenTodo 是一款自托管、本地优先的待办与项目管理应用，面向个人清单、共享项目和中小团队。一个 Go 服务和一个持久化数据目录即可提供离线同步、自然语言录入、CalDAV、REST API 和 MCP 端点。

![OpenTodo 自托管任务管理器](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/opentodo/website-screenshot.webp)

## 关于 OpenTodo 托管

OpenTodo 将 Web 应用、REST API、实时同步流、后台任务、SQLite 数据库、附件、审计日志和可选集成整合在一个 `ghcr.io/opentodoapp/opentodo` 容器中。镜像以非特权用户运行，全部持久化状态保存在 `/data`，便于跨重启和镜像升级迁移。

本模板运行一个 StatefulSet，并在 `/data` 挂载 1Gi ReadWriteOnce 卷。ClusterIP Service 将 `80` 端口转发到应用的 `8080` 端口，Ingress 为生成的 HTTPS 地址提供 `32m` 请求体上限、更大的请求头缓冲区、300 秒代理超时和静态资源缓存。

首个所有者通过公网设置页面创建。`OPENTODO_SETUP_CODE=required` 使用 Pod 日志中的一次性代码保护首次启动。公开注册保持关闭，其他成员通过所有者创建的邀请链接加入。

## 常见使用场景

- **个人任务管理**：在一个私有工作区中管理收件箱、今天、即将到期、随时和日历视图。
- **家庭共享清单**：与家人共享项目并分配任务，任务数据继续保存在自己的服务器上。
- **小型团队项目**：使用列表、看板和时线视图，配合分区、截止日期、优先级、标签、评论和进度。
- **自然语言录入**：输入“周五上午 10 点预约水管工 #Home p1”一类语句，由 Quick Add 解析日期、项目和优先级。
- **日历与自动化**：通过 CalDAV 连接日历客户端，或从脚本、CI 和内部工具调用 REST API。
- **本地优先访问**：在 Web 应用中离线继续工作，服务器恢复连接后同步变更。

## OpenTodo 托管依赖

部署需要一个至少 128Mi 内存、1Gi 持久化存储，并可访问 GitHub Container Registry 的 Sealos 工作区。模板会创建 StatefulSet、数据卷、ClusterIP Service、HTTPS Ingress、TLS 证书、公网域名和 Sealos App 入口。

OpenTodo 使用数据卷中的 SQLite 保存状态。SMTP、IMAP 邮件转任务、Google 或 Microsoft 日历同步以及外部对象存储属于上游可选集成。默认部署不需要外部数据库、缓存或对象存储桶。

### 部署依赖

- [OpenTodo 官方网站](https://open-todo.app/) - 产品介绍、功能演示、下载入口和在线演示
- [OpenTodo 官方文档](https://open-todo.app/docs/) - 安装、管理、API、同步和功能指南
- [Docker 自托管指南](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/docker.md) - 初始化代码、反向代理、用户管理、恢复和升级
- [配置参考](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/configuration.md) - 环境变量、默认值、邮件、备份和功能预设
- [Kubernetes 与 Helm 指南](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/kubernetes.md) - 上游集群、存储、Ingress 和 Helm 配置
- [REST API 指南](https://open-todo.app/docs/api/) - 认证、项目、任务、同步、审计和管理接口
- [CalDAV 指南](https://open-todo.app/docs/caldav/) - 日历应用设置、应用密码和任务字段映射
- [GitHub 仓库](https://github.com/OpenTodoApp/OpenTodo) - 源代码、发布版本和 Issue 跟踪
- [容器镜像](https://github.com/OpenTodoApp/OpenTodo/pkgs/container/opentodo) - 已发布的 `linux/amd64` 和 `linux/arm64` 镜像
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维指南

## 实现细节

**架构组件：**

- **OpenTodo StatefulSet**：一个副本运行 `ghcr.io/opentodoapp/opentodo:1.16.0`，监听 `8080` 端口，提供 Web UI、REST API、实时同步流、健康检查以及可选的 CalDAV 和 MCP 路由。
- **持久化数据卷**：1Gi ReadWriteOnce 卷挂载到 `/data`，保存 SQLite 数据库、附件、审计记录、应用密钥和备份归档。
- **Service**：ClusterIP Service 监听 `80` 端口，转发到容器中名为 `http` 的 `8080` 端口。
- **Ingress**：为生成的 Sealos 域名提供根路径 HTTPS 访问，配置 `32m` 请求体上限、64KiB 缓冲区、300 秒代理读写超时和静态资源 30 天缓存。
- **App 入口**：Sealos 桌面入口指向生成的 OpenTodo 地址。
- **公网地址**：`OPENTODO_BASE_URL` 使用生成的 HTTPS 域名，确保安全 Cookie、WebAuthn、邀请链接、API 链接和外部集成使用公网地址。
- **首任所有者引导**：没有所有者时，服务端在日志中打印一次性初始化代码；设置页面创建所有者后立即废弃该代码。
- **关闭公开注册**：`OPENTODO_ALLOW_SIGNUP=false` 保持公开注册关闭，所有者通过邀请链接添加成员。
- **运行时安全**：Pod 使用非 root UID/GID `65532`，关闭服务账号令牌挂载，移除全部 Linux capabilities，禁用权限提升，并启用 `RuntimeDefault` seccomp 配置。

**配置：**

- **镜像**：`ghcr.io/opentodoapp/opentodo:1.16.0`
- **端口**：应用端口 `8080`、Service 端口 `80`、公网 HTTPS Ingress 使用生成域名
- **公网路由**：Web 应用使用 `/`，健康检查使用 `/healthz`，REST API 使用 `/api/v1/`，OpenAPI 描述使用 `/api/v1/openapi.json`，实时更新使用 `/api/v1/sync/events`
- **服务端设置**：`OPENTODO_ADDR=:8080`、`OPENTODO_DATA_DIR=/data`、`OPENTODO_BASE_URL=https://<生成域名>`、`OPENTODO_LOG_LEVEL=info`、`TZ=UTC`
- **账号初始化**：`OPENTODO_SETUP_CODE=required`、`OPENTODO_ALLOW_SIGNUP=false`、`OPENTODO_SESSION_DAYS=90`
- **持久化**：`/data` 保存 `opentodo.db`、附件、备份、集成密钥和审计数据；模板分配 1Gi
- **健康检查**：启动、就绪和存活探针调用 `/healthz`；启动窗口为 300 秒，覆盖镜像拉取和数据库初始化
- **运行用户**：UID/GID `65532`、`fsGroup: 65532`、`fsGroupChangePolicy: OnRootMismatch`
- **Ingress 请求上限**：`nginx.ingress.kubernetes.io/proxy-body-size: 32m`；需要更大任务附件时提高该值
- **可选功能**：CalDAV 和 MCP 默认关闭，由所有者在设置中启用；SMTP、IMAP 邮件转任务使用上游环境变量或所有者设置

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenTodo | 50m | 500m | 12Mi | 128Mi | 1Gi 数据 |

在全新 Sealos 实例上，Pod 完成了首任所有者设置、自然语言任务录入、项目创建、即将到期与设置页面访问，并在 Pod 替换后保持零重启。两轮 60 秒 UI 与 API 混合请求共 189-196 次，全部返回 HTTP 200；CPU 保持在约 `14m` 以内，内存峰值为 `32Mi`。128Mi 限制为实测内存保留四倍余量，500m CPU 档位为冷启动保留余量。

## 为什么在 Sealos 上部署 OpenTodo？

Sealos 是构建在 Kubernetes 之上的 AI 云操作系统，将部署、网络、存储和运维整合在一个界面中。在 Sealos 上部署 OpenTodo 可以获得：

- **一键私有任务管理**：通过一个模板创建应用、SQLite 数据卷、Service、HTTPS 入口和 App 入口。
- **自动 HTTPS**：通过托管域名和证书访问 Web 应用、REST API、CalDAV、MCP 和实时同步流。
- **持久化本地优先状态**：Pod 替换后保留所有者账号、项目、任务、附件、审计记录和设置。
- **安全首次启动**：使用一次性初始化代码抢先创建所有者账号。
- **邀请制协作**：保持公开注册关闭，通过一次性邀请链接添加可信成员。
- **资源可视化**：从 Canvas 或 Sealos AI 对话查看 Pod、日志、事件和资源卡片。
- **按量增长**：项目、附件或备份增长时，从应用资源视图调整 CPU、内存和持久化存储。

## 部署指南

1. 打开 [OpenTodo 模板](https://sealos.io/products/app-store/opentodo)，点击 **Deploy Now**。
2. 检查生成的应用名称和公网域名，然后提交部署。模板无需输入凭据。
3. 等待 StatefulSet 就绪，镜像拉取和 SQLite 初始化通常需要 2-3 分钟。
4. 打开生成的地址。如果设置页面要求初始化代码，在 Canvas 中打开 Pod 日志，复制 `setup_code` 日志行中的值。
5. 输入初始化代码、所有者名称、邮箱和密码，创建首个账号。所有者创建后该代码立即失效。
6. 新建项目、创建若干任务，并打开 **Upcoming** 确认日期和优先级出现在正确视图。
7. 在 **Settings → People → Users and invitations** 中为其他账号创建邀请链接。

### 登录与访问

全新实例中创建的首个账号成为所有者。使用该邮箱和密码登录 `https://<生成域名>/`。初始化代码是一次性引导凭据，设置完成前重启 Pod 会打印新代码；所有者创建后该代码不再生效。

公开注册保持关闭。所有者可以在 **Settings → People** 创建邀请链接、将可信用户提升为管理员、停用账号、生成密码重置链接或转移所有权。每个账号都可以在 **Settings → Account → Security → Password** 修改自己的密码。

所有者忘记密码时，可在 Pod 内运行上游恢复命令，并打开输出中的一次性链接：

```bash
kubectl exec -n <namespace> <opentodo-pod> -- /opentodo reset-owner-password
```

该命令读取现有 `/data` 卷，服务器运行期间也可执行，会使所有者的其他会话退出，并在审计日志中记录 `password.reset_issued`。Pod shell 访问等同于数据所有权证明，应限制命名空间访问权限。

### 任务、项目与自然语言录入

主导航包括 **Inbox**、**Today**、**Upcoming**、**Anytime** 和 **Calendar**。项目支持列表、看板和时线视图，并提供分区、截止日期、优先级、标签、评论、附件和共享成员。

Quick Add 支持九种语言的自然语言录入。例如 `Book the plumber friday 10am #Home p1` 会创建带截止日期、`Home` 项目和优先级 `1` 的任务。保存前会显示解析结果，可继续调整日期、项目和优先级。

删除的任务和项目默认在回收站保留 30 天。所有者可以在设置中修改保留时间或清空回收站。

### REST API、OpenAPI 与 CalDAV

每个实例都在 `/api/v1/` 下提供 REST API。在 **Settings → Integrations → API tokens** 创建 API 令牌，并以 Bearer 令牌发送：

```bash
curl -H "Authorization: Bearer <api-token>" \
  https://<生成域名>/api/v1/projects
```

完整 OpenAPI 3.1 描述无需认证即可访问：`https://<生成域名>/api/v1/openapi.json`。实时更新流地址为 `/api/v1/sync/events`。

CalDAV 默认关闭。启用 **Settings → Integrations → Calendar apps (CalDAV)**，再为每台设备创建应用密码。日历应用使用 `https://<生成域名>/dav/`，账号为邮箱，密码为 `otap_...` 应用密码。MCP 端点 `/mcp` 同样默认关闭，所有者启用后可为助手创建 API 令牌。

### 存储、备份与升级

`/data` 下的 1Gi 卷保存 SQLite 数据库、附件、审计记录、应用密钥和本地备份归档。可以停止工作负载后复制整个数据卷作为手动备份，也可以在 **Settings → Server → Backups** 启用本地、S3 兼容存储或 WebDAV 定时备份。

手动复制时先停止工作负载，并保留完整目录，确保数据库、附件和生成密钥保持一致。上游版本在启动时执行数据库迁移，因此更换镜像标签前应先备份数据卷。

## 扩缩容

本模板运行一个 OpenTodo 副本。SQLite 使用单本地写入者，ReadWriteOnce 数据卷将项目、任务、附件、审计记录和设置固定在一个 Pod 中。支持的扩缩容路径是纵向调整：并发用户、同步流、API 流量或导入任务增加时，在 Sealos 应用资源视图中提高 CPU 和内存限制。

附件、审计历史或备份归档接近 1Gi 时，应扩大持久化数据卷。数据卷需要在部署生命周期内保持绑定，删除实例会同时移除应用状态。需要横向扩展时，可参考上游 Kubernetes 与 Helm 指南，使用共享存储并保持 SQLite 和后台任务只有一个写入者。

## 故障排查

### 设置页面要求输入初始化代码

打开 Pod 日志，找到包含 `setup_code` 的日志行。输入代码时可以带连字符，也可以省略；代码只能使用一次并用于创建所有者。设置完成前 Pod 重启时，应使用当前容器日志中的最新代码。已有所有者的实例不会再进入该账号初始化流程。

### Pod 无法写入数据卷

镜像以 UID/GID `65532` 运行。确认 PVC 处于 `Bound` 状态，并在 Pod 安全上下文中保留 `fsGroup: 65532` 和 `fsGroupChangePolicy: OnRootMismatch`。如果数据卷由其他工作负载创建且所有权不同，需要先由管理员重置卷权限，OpenTodo 才能初始化 `/data`。

### 登录跳转后提示 “cross-site request rejected”

`OPENTODO_BASE_URL` 必须与浏览器访问的域名一致。修改 `app_host` 时，应同步更新环境变量、Ingress 域名和 TLS 域名。域名不一致时，即使证书和 Service 健康，浏览器请求也会被拒绝。

### 邀请或密码重置邮件没有送达

本模板默认未配置 SMTP。所有者可以在设置中创建邀请链接和密码重置链接并直接发送，或配置 `OPENTODO_SMTP_*` 后重启 Pod。外发邮件还依赖公网 `OPENTODO_BASE_URL`，以便链接使用正确地址。

### 增加一层代理后实时更新中断

应用通过 `/api/v1/sync/events` 保持服务器发送事件流。模板自带的 Ingress 配置已满足实时更新需求。额外代理应关闭响应缓冲，并将读取超时保持在 25 秒以上，以便心跳通过。

### 大附件请求被拒绝

Ingress 接受最大 `32m` 的请求体。需要更大附件时提高 `nginx.ingress.kubernetes.io/proxy-body-size`，并确认 `/data` 有足够剩余空间。所有者还可以在 **Settings → Server → Attachments** 调整上游附件限制。

### 导入或备份时 Pod 被 OOM 终止

导入、备份压缩和大附件操作会提高内存占用。可以从资源卡片提高内存限制，一次只运行一个大任务，并保持数据卷容量充足，为临时文件保留空间。

### 获取帮助

- [OpenTodo 官方文档](https://open-todo.app/docs/)
- [Docker 自托管指南](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/docker.md)
- [配置参考](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/configuration.md)
- [Kubernetes 与 Helm 指南](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/kubernetes.md)
- [OpenTodo GitHub Issues](https://github.com/OpenTodoApp/OpenTodo/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

OpenTodo 使用 [GNU Affero 通用公共许可证 v3.0](https://github.com/OpenTodoApp/OpenTodo/blob/main/LICENSE) 发布。本 Sealos 模板是独立部署定义，按模板仓库许可证分发。
