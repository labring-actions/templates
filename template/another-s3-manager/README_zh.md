# 在 Sealos 上部署和托管 Another S3 Manager

Another S3 Manager 是一款轻量级自托管 Web 文件管理器，用于浏览和管理已有的 AWS S3、MinIO、Cloudflare R2、Wasabi 及其他 S3 兼容存储桶，支持本地用户账号、按存储桶授权的角色、分享链接、MCP 服务和可选的 KubeBlocks PostgreSQL。本 Sealos 模板以单副本 StatefulSet 运行 `1.7.0` 版本，挂载 `1Gi` 持久卷，提供 HTTPS Ingress，并要求填写 `admin_password` 输入。

![Another S3 Manager 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/another-s3-manager/website-screenshot.webp)

## 关于 Another S3 Manager 托管

该模板会创建一个 Another S3 Manager StatefulSet、一个挂载到 `/app/data` 的 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos App 入口。FastAPI 服务监听 `8080` 端口，并在同一个容器内提供 React 文件浏览器、登录页、Admin Console、REST API、`/health` 和 `/mcp`。初始化容器会在首次启动时为 `/app/data/config.json` 写入空的角色列表，使新部署可以直接打开，无需尝试解析 AWS 凭据链。

该应用管理已有存储桶中的文件，不负责创建或删除存储桶，也不修改存储桶策略、版本控制、生命周期规则或存储桶加密设置。S3 凭据在部署后通过 **Admin Console → Roles** 配置并保存在服务端；模板本身不创建 S3 存储桶，也不内置任何存储服务商凭据。默认数据库为 `/app/data` 下的 SQLite；启用可选的 `enable_postgresql=true` 输入后，会额外创建单副本 KubeBlocks PostgreSQL 16.4.0 集群及一次性数据库初始化 Job。

由于 Sealos 通过 HTTPS 发布应用，模板设置 `COOKIE_SECURE=true`，生成 64 字符的 `JWT_SECRET_KEY`，并以非 root UID/GID `1001` 运行 Pod。线上验证覆盖了登录流程、空角色引导、Admin Console 中创建角色、登录后的配置更新、SQLite 持久化，以及独立的 KubeBlocks PostgreSQL 部署。

## 常见使用场景

- **团队共享存储桶访问**：让多人通过浏览器访问指定存储桶，无需分发长期有效的 AWS Access Key。
- **多云 S3 文件浏览**：在同一界面中通过不同角色连接 AWS S3、MinIO、Cloudflare R2、Wasabi 和其他 S3 兼容端点。
- **日常对象操作**：以表格或网格视图浏览目录、预览文件、上传下载、复制分享链接、移动对象，并控制是否允许删除。
- **通过 MCP 为 AI Agent 授权**：创建按用户隔离的 MCP Token，使编码和桌面 AI Agent 使用与 Token 所有者一致的权限和存储桶范围。
- **私有自托管实验室存储控制台**：从单个 StatefulSet 和 `1Gi` 本地元数据存储开始，随后可将用户账号、授权和 Token 切换到 KubeBlocks PostgreSQL。

## Another S3 Manager 托管依赖

- 可调度一个 StatefulSet 副本的 Sealos 工作区，资源上限为 `2` CPU 和 `128Mi` 内存。
- 一个 `1Gi` ReadWriteOnce 持久卷，使用 `openebs-backup` StorageClass，挂载到 `/app/data`。
- Sealos 提供的公网 HTTPS 主机名和通配符证书，用于 TLS 终止和安全 Session Cookie。
- 至少一个可访问的 S3 兼容存储端点和已授权目标存储桶的凭据。
- 支持 JavaScript 的现代浏览器，用于 React 文件浏览器、Admin Console 和角色编辑器。
- 若启用 `enable_postgresql=true`，需要为 KubeBlocks PostgreSQL 16.4.0 集群预留 `500m` CPU、`512Mi` 内存和 `1Gi` 卷。

### 部署依赖

- [Another S3 Manager 官方文档](https://kruchenburger.github.io/another-s3-manager/) - 产品概览、功能范围与运维指南。
- [Another S3 Manager GitHub 仓库](https://github.com/kruchenburger/another-s3-manager) - 源代码、发布历史、问题跟踪与更新日志。
- [Another S3 Manager v1.7.0 README](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/README.md) - 功能、环境变量、认证、IAM 策略与 MCP 概览。
- [快速入门指南](https://kruchenburger.github.io/another-s3-manager/quick-start/) - 首次登录、初始存储桶连接和管理员密码行为。
- [存储服务商指南](https://kruchenburger.github.io/another-s3-manager/providers/) - 角色类型、MinIO 配置、端点与最小权限 AWS 策略。
- [用户、角色与权限](https://kruchenburger.github.io/another-s3-manager/users-roles-permissions/) - 存储桶限制、授权、删除控制和访问排障。
- [数据库指南](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/docs/database.md) - SQLite 默认行为、PostgreSQL 与 MySQL 要求、迁移与备份。
- [MCP 文档](https://kruchenburger.github.io/another-s3-manager/mcp/) - Token 创建、客户端配置、权限和安全模型。
- [官方 Docker Compose 示例](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/docker-compose.example.yml) - 已发布 GHCR 镜像、`8080` 端口、`/app/data` 卷和必需密钥。
- [官方 Dockerfile](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/Dockerfile) - Python 3.13 运行时、UID/GID `1001`、`/app/data` 和健康检查定义。
- [Another S3 Manager 许可证](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/LICENSE) - MIT 许可证全文。
- [Another S3 Manager GitHub Issues](https://github.com/kruchenburger/another-s3-manager/issues) - 上游缺陷报告与支持请求。

## 实现细节

**架构组件：**

- **Template CR（`Template/another-s3-manager`）**：定义中英文元数据、官网、GitHub 仓库、图标、官网截图、`storage` 和 `tool` 分类、生成的 `app_name` 与 `app_host`、64 字符随机 `jwt_secret_key`、必填 `admin_password` 输入，以及默认值为 `'false'` 的可选布尔输入 `enable_postgresql`。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行单副本，设置 `revisionHistoryLimit: 1`，Launchpad 最小/最大副本注解为 `1`，使用稳定的 StatefulSet 身份，并以生成的实例名作为主业务容器名。StatefulSet 带有资源实测注解，在 Pod 替换时仍将 ReadWriteOnce 数据卷绑定在同一工作负载上。
- **首次启动初始化容器（`init-config`）**：使用同一个固定摘要的应用镜像，以非 root UID/GID `1001` 运行，将应用数据卷挂载到 `/app/data`，并且仅在 `/app/data/config.json` 不存在时写入 `{"roles":[]}`。写入过程使用 `umask 077` 和原子重命名，生成权限为 `0600` 的配置文件，且不会覆盖管理员后续的修改。
- **可选的 PostgreSQL 等待初始化容器（`wait-for-postgresql`）**：仅在 `enable_postgresql=true` 时生成。它使用 PostgreSQL 16.4 Alpine 客户端镜像，以 UID/GID `70` 运行，在业务容器启动前最多轮询 KubeBlocks 的 `asm` 数据库五分钟。
- **应用容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/kruchenburger/another-s3-manager:1.7.0@sha256:07e22c17a04e20f9716b03f14b592eeedbba509df89be8957b329fdf2bb27987`，监听 `8080/tcp` 的命名端口 `http`，以 UID/GID/fsGroup `1001` 运行，并提供 Web UI、Admin Console、`/api/*`、`/health` 与 `/mcp`。
- **持久卷声明（`vn-appvn-data-${{ defaults.app_name }}-0`）**：`volumeClaimTemplates` 中名为 `vn-appvn-data` 的条目从 `openebs-backup` 申请 `1Gi` ReadWriteOnce，带有标准应用与 Launchpad 标签，并挂载到 `/app/data`。它保存 `config.json`、默认分支的 SQLite 数据库，以及移除 `JWT_SECRET_KEY` 后在本地生成的签名材料。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，并将流量转发到容器 `8080` 端口的命名端口 `http`。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：使用托管 TLS 证书发布 `https://<app-host>.<Sealos 域名>`，启用 HTTPS 重定向、`32m` 请求体上限、64k 请求头和代理缓冲区、300 秒读写超时，以及脚本、样式和图片的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：在 Launchpad、Sealos Desktop 和 Canvas 应用卡片中提供生成的 HTTPS 地址与 `logo.svg`。
- **可选的 KubeBlocks PostgreSQL 资源**：启用 `enable_postgresql=true` 时，模板还会生成 ServiceAccount、Role、RoleBinding 和名为 `${{ defaults.app_name }}-pg` 的单副本 PostgreSQL `16.4.0` `Cluster`。`pg-init` Job 会等待 PostgreSQL，检查 `asm` 数据库是否存在，并以幂等方式创建数据库后再启动应用。主容器通过 KubeBlocks 凭据 Secret 注入 `DATABASE_URL`。
- **运行时资源清单**：默认 SQLite 分支创建 1 个 StatefulSet、1 个 Pod、1 个 `1Gi` PVC、1 个初始化容器、1 个 Service、1 个 Ingress 和 1 个 App 入口。启用 `enable_postgresql=true` 后，会额外创建 1 个带 `1Gi` 卷的 KubeBlocks Cluster、1 个 Job、1 个 ServiceAccount、1 个 Role、1 个 RoleBinding 和 `wait-for-postgresql` 初始化容器。模板不创建 ObjectStorageBucket、MinIO 服务、Redis、缓存或自定义 Secret。

**配置：**

- **镜像与运行时变量**：固定使用 `ghcr.io/kruchenburger/another-s3-manager:1.7.0@sha256:07e22c17a04e20f9716b03f14b592eeedbba509df89be8957b329fdf2bb27987` 与 `imagePullPolicy: IfNotPresent`。设置 `PORT=8080`、`DATA_DIR=/app/data`、`S3_FILE_MANAGER_CONFIG=/app/data/config.json`、`APP_VERSION=1.7.0`、`COOKIE_SECURE=true`，从必填输入注入 `ADMIN_PASSWORD`，并从生成的 64 字符默认值注入 `JWT_SECRET_KEY`。
- **管理员凭据输入**：`admin_password` 为必填项且没有默认值。请使用 8-72 个字符，并同时包含大写字母、小写字母和数字，以满足模板约定和应用默认密码策略。首次启动时该环境变量会创建内置 `admin` 用户；在 Web UI 或重置 CLI 修改密码之前，更改输入并重启会重新应用该值，之后以数据库中的密码为准。
- **空初始角色列表**：`init-config` 容器只在 `/app/data/config.json` 缺失时写入 `{"roles":[]}`。这替代了上游默认的单个 `Default` 角色，避免在没有任何 AWS 凭据的集群中首次打开页面时触发 AWS 凭据链解析。重启不会覆盖配置，之后在 **Admin Console → Roles** 创建的角色会持久化到 `config.json`。
- **数据库模式**：`enable_postgresql=false`（默认）时不设置 `DATABASE_URL`，应用将用户、角色授权、封禁、Token 和会话保存在 `/app/data/another_s3_manager.db`，并使用 `SQLITE_JOURNAL_MODE=wal`。`enable_postgresql=true` 时，模板创建名为 `asm` 的 KubeBlocks PostgreSQL `16.4.0` 数据库，等待其就绪后注入组合的 `DATABASE_URL`；`/app/data` 仍保持挂载以保存 `config.json`。
- **外部 S3 连接**：模板不预置存储桶或 S3 凭据。登录后打开 **Admin Console → Roles → Add role**，可选择 AWS 凭据链（`default`）、命名 AWS Profile（`profile`）、STS Assume Role（`assume_role`）、静态 Access Key 与 Secret（`credentials`），或其他 S3 兼容服务（`s3_compatible`）。角色可以配置 `allowed_buckets`、SSE 设置、`allow_delete`，以及 MinIO、R2、Wasabi 等兼容服务所需的显式端点。
- **认证边界**：登录成功后会设置 `httpOnly`、`Secure`、`SameSite=Strict` 的 JWT Cookie。修改类 API 请求必须携带已认证 `GET /api/me` 返回的 `X-CSRF-Token`。未认证 `GET /api/me` 返回 HTTP `401`，正确登录返回 HTTP `200`，密码错误返回 HTTP `401`，未知 API 路径返回 HTTP `404`。非管理员用户名在一小时内失败三次会被封禁一小时；`admin` 不适用该自动封禁，因此应使用强密码或结合额外代理策略保护公网入口。
- **健康探针**：启动、就绪和存活探针均请求命名端口 `http` 上的 `GET /health`。启动探针每 5 秒执行一次，失败阈值为 `60`；就绪探针每 10 秒执行一次，阈值为 `6`；存活探针每 30 秒执行一次，阈值为 `3`。
- **安全上下文**：Pod 以非 root UID/GID/fsGroup `1001` 运行，并配置 `fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`allowPrivilegeEscalation: false`，丢弃全部 Linux Capabilities，并设置 `automountServiceAccountToken: false`。两个初始化容器和主容器都应用了受限环境兼容的安全设置。
- **Ingress 与上传上限**：Ingress 设置 `proxy-body-size: 32m`。应用可在管理界面修改的 `max_file_size` 默认值为 `100MiB`（`104857600` 字节）。因此通过 Sealos Ingress 的上传在调高 `nginx.ingress.kubernetes.io/proxy-body-size` 和应用上传上限之前会被限制在 `32MiB`。
- **持久化布局**：`/app/data` 保存 `config.json`，SQLite 模式下还保存 `another_s3_manager.db` 及 WAL 文件。PostgreSQL 模式下数据库表位于 KubeBlocks 卷，而 `/app/data/config.json` 仍位于应用卷。S3 对象保留在外部存储服务商，不会复制到 Pod 内。
- **指标与日志**：镜像通过 `/metrics` 暴露 Prometheus 指标，并将日志输出到 stdout 供 `kubectl logs` 查看。模板未设置 `METRICS_PASSWORD`，因此可通过公网 Ingress 访问 `/metrics`；若需要 HTTP Basic 认证，请在 StatefulSet 上设置 `METRICS_PASSWORD` 并重启 Pod。模板未配置 OIDC 或外部身份提供商。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Another S3 Manager StatefulSet | 200m | 2 | 12Mi | 128Mi | 1Gi ReadWriteOnce |
| `init-config` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 使用应用卷 |
| 可选 PostgreSQL `Cluster` | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |
| 可选 `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| 可选 `wait-for-postgresql` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |

2026-12-18 的 Sealos 线上调优从冷启动开始，覆盖 `/health`、`/`、`/login`、未认证 `/api/me`（`401`）、错误密码登录（`401`）、正确 `admin` 登录（`200`）、`/api/me`、`/api/config`、`/api/config/export`、通过 `POST /api/config` 创建并恢复角色、`/api/app-info`、缺失路由 `404`、再次登录以及 77 秒稳定性窗口。`500m / 128Mi` 档位未满足 CPU 余量要求并出现 `25.27%` CFS 节流；`1 / 128Mi` 档位在 `1.0072` 核饱和，窗口节流为 `1.83%`。最终选择的 `2 / 128Mi` 档位配合 `200m / 12Mi` 请求，记录到 `1.0152` 核采样峰值（占 2 核上限的 `50.8%`）、`0%` CFS 节流、`96.07Mi` 内存峰值、零 OOM、零重启和零错误 Traceback。另一次启用 `enable_postgresql=true` 的线上部署成功创建 KubeBlocks PostgreSQL 16.4.0 集群、完成 `pg-init`、连接 `asm` 并执行迁移，同时完成管理员登录且 Pod 无报错。

## 为什么在 Sealos 上部署 Another S3 Manager？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，为私有 S3 管理控制台提供计算、持久存储、公网 HTTPS 和运维能力：

- **一键部署**：通过单个模板创建 StatefulSet、持久卷、Service、TLS Ingress、App 入口以及可选的 KubeBlocks PostgreSQL 集群。
- **托管 Kubernetes 基础能力**：由 Sealos 管理 StatefulSet 发布、PVC 绑定、Service 端点、Ingress TLS、Pod 恢复和数据库集群健康状态。
- **公网 HTTPS 访问**：获得带证书的主机名，直接用于 React UI、安全 Cookie、MCP 端点和 API，无需自行维护 Ingress 栈。
- **持久化存储**：将账号数据、会话、`config.json` 中的角色以及可选的 PostgreSQL 数据保存在受管卷上，Pod 替换后仍可恢复。
- **按量使用资源**：从实测的 `200m / 12Mi` 请求和 `2 / 128Mi` 上限起步，随着仓库规模增长再提升 CPU、内存或存储。
- **Canvas 与 AI 对话**：在同一个 Sealos 工作区和资源卡片中查看 StatefulSet 状态、Pod、事件、日志、PVC、Service 端点、Ingress 健康状态以及可选的 KubeBlocks 资源。

## 部署指南

1. 打开 [Another S3 Manager 模板](https://sealos.io/products/app-store/another-s3-manager) 并点击 **Deploy Now**。
2. 输入 8-72 个字符且同时包含大写字母、小写字母和数字的高强度 `admin_password`。单容器 SQLite 部署请保持 `enable_postgresql` 关闭；如需 KubeBlocks PostgreSQL 16.4.0，则将其开启。
3. 保留生成的应用程序名和公网主机名并提交部署。典型部署耗时 2-3 分钟。
4. 在 Canvas 中关注 StatefulSet、Pod、PVC、Service、Ingress 和 App 资源。若启用了 PostgreSQL，同时查看 `Cluster` 与 `pg-init` Job。
5. 等待 StatefulSet Pod 显示 `1/1 Running` 且重启次数为零，`1Gi` 应用卷显示 `Bound`。PostgreSQL 模式下，先等待 KubeBlocks 集群和初始化 Job 完成。
6. 打开 App 卡片或生成的 `https://<app-host>.<Sealos 域名>` 地址。
7. 在 `/login` 使用用户名 `admin` 和部署时填写的 `admin_password` 登录。
8. 首次登录时，在创建 S3 连接之前，首页会显示 **Pick a role to get started** 与 **No roles assigned**。点击 **Open admin console** 图标，进入 **Roles** 并点击 **Add role**。
9. 选择角色类型：直接使用 AWS 密钥时选择 **Static access key + secret**；连接 MinIO、Cloudflare R2、Wasabi 或其他端点时选择 **Other S3-compatible service**；若容器已注入 AWS 凭据链、Profile 或 STS 凭据，可选择对应 AWS 选项。填写角色名、凭据、必要端点、可选允许存储桶和删除策略，然后审核并保存。
10. 返回文件页面，在侧边栏选择新角色，确认可以看到目标存储桶与对象。在 **Admin Console → Users** 中创建用户和授权，在 **Bans** 中管理封禁，在 **MCP Tokens** 中签发 Agent Token。
11. 执行下方健康与权限检查，并检查 Pod 日志是否存在持续 Traceback 或 OOM。存储生产配置前，确认 PVC 健康状态并建立备份机制。

## 登录与访问

公网入口为 `https://<app-host>.<Sealos 域名>/`。未认证访问会跳转到 `/login`，页面要求填写 **Username** 和 **Password**。内置管理员用户名为 `admin`，密码来自必填部署输入 `admin_password`，并注入为 `ADMIN_PASSWORD`；模板不提供固定默认密码。

请使用 8-72 个字符且至少包含一个大写字母、一个小写字母和一个数字的密码。首次启动时，Another S3 Manager 使用该值创建 `admin` 用户。更改 `admin_password` 并重启 StatefulSet 会在 Web UI 或重置 CLI 修改密码之前重新应用新值；通过 UI 或 CLI 修改后，以数据库中的密码为准。

1. 打开 `https://<app-host>.<Sealos 域名>/login`。
2. 输入 `admin` 和部署时的 `admin_password`，点击 **Sign in**。
3. 密码错误会停留在登录页并返回 HTTP `401`；登录成功会进入文件浏览器并显示角色侧边栏。
4. 使用默认首次启动配置时尚未存在 S3 角色。请打开 **Admin Console → Roles → Add role** 并先创建一个连接。
5. 保存角色后返回文件页面，在侧边栏选择该角色。在 **Admin Console → Users** 中添加其他账号并按需授予角色。

可通过用户菜单或 Admin Console 修改管理员密码。若忘记密码，可在容器内执行：

```bash
kubectl -n <namespace> exec -it statefulset/<app-name> -- \
  python -m another_s3_manager.reset_admin_password
```

非交互自动化可传入新密码与 `--yes`，请避免在 Shell 历史中记录敏感值：

```bash
kubectl -n <namespace> exec -T statefulset/<app-name> -- \
  python -m another_s3_manager.reset_admin_password '<new-password>' --yes
```

重置命令会执行已配置的密码策略，对 bcrypt 输入在 72 字节处截断，并在 `admin` 被删除时重新创建该用户。若希望部署环境变量覆盖通过 UI 管理的密码，请将目标 `ADMIN_PASSWORD` 与 `ADMIN_PASSWORD_FORCE=1` 一起设置并重启一次，随后移除强制标记。日志会明确说明当前以环境变量还是数据库密码为准。

## 使用 Another S3 Manager

### 角色、存储连接与权限

打开 **Admin Console → Roles**。角色编辑器提供五种连接类型：

- **AWS credential chain（`default`）**：使用容器内可用的 AWS SDK 默认凭据链。
- **Named AWS profile（`profile`）**：从挂载的 `~/.aws/credentials` 或 `~/.aws/config` 读取命名 Profile。
- **STS assume role（`assume_role`）**：使用基础凭据链调用 STS 扮演指定 Role ARN。
- **Static access key + secret（`credentials`）**：在 `config.json` 中保存 Access Key ID、Secret Access Key 和可选区域。
- **Other S3-compatible service（`s3_compatible`）**：要求填写 `endpoint_url`，支持 SSL 验证和 path-style 寻址，可用于 MinIO、R2、Wasabi 等服务。

每个角色都可以通过 `allowed_buckets` 限制可访问的存储桶，启用服务端加密（`SSE-S3`、`SSE-KMS` 或通过环境变量提供的 SSE-C），并设置 `allow_delete: false` 禁止删除。禁止删除仍允许覆盖现有对象。权限按角色和存储桶授予，不支持前缀级限制。模板启动时角色列表为空，因此登录后的第一步是创建角色。

### 浏览、上传、分享链接与 MCP

保存角色后，在侧边栏选择该角色即可列出可访问的存储桶，并以表格或网格视图浏览文件。Web UI 支持图片、视频、PDF 和文本预览，单文件、多文件和文件夹上传、下载、新建文件夹、复制/移动/重命名、批量选择、服务端前缀搜索，以及有时效的预签名分享链接。镜像的默认上传上限为 `100MiB`，Sealos Ingress 当前将请求体限制为 `32MiB`，需要更大文件时请同时调整两处上限。

由于 S3 本身不提供原生重命名或移动，Another S3 Manager 会先复制对象，再删除源对象并跟踪进度。超过 `MOVE_MAX_OBJECTS` 的超大目录建议使用 AWS CLI 移动。在 **Admin Console → MCP Tokens** 或用户菜单中创建按用户隔离的 MCP Token，让 AI Agent 连接 `https://<app-host>.<Sealos 域名>/mcp`；Token 继承所有者的角色和存储桶权限。用户、封禁、Token 和授权可在 **Admin Console → Users**、**Bans** 与 **MCP Tokens** 中管理。

线上验证覆盖了管理员登录、空角色初始页面、**Roles → Add role** 向导、通过配置 API 创建和恢复角色、已认证 `/api/me` 与 `/api/config`，以及 PostgreSQL 后端部署。由于模板不预置 S3 凭据，本次未验证外部存储桶读取与上传；生产使用前请连接自己的存储服务商并确认一个已知对象。

### 健康与运行检查

```bash
curl -fsS https://<app-host>.<Sealos 域名>/health
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/api/me
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/api/definitely-missing
```

`/health` 返回 HTTP `200`。未认证 `GET /api/me` 返回 HTTP `401`，未知 API 路由返回 HTTP `404`。这些都是预期响应；登录和角色操作后，请检查 Pod 日志是否反复出现 `Traceback`、`500 Internal Server Error`、`NoCredentialsError` 或 OOM 信号：

```bash
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

健康的启动日志会显示 Alembic Schema 版本、`database: sqlite at /app/data/another_s3_manager.db` 或 `database: postgresql 16.4 at .../asm`、`Application startup complete`，以及 `Uvicorn running on http://0.0.0.0:8080`。正常登录流量会显示 `POST /api/login` 返回 `200`、`GET /api/me` 返回 `200`；登录前的未认证访问会产生预期的 `/api/me` `401` 日志。

## 数据持久化与备份

使用 SQLite 时，所有应用元数据都保存在挂载到 `/app/data` 的 `1Gi` ReadWriteOnce 卷上：`config.json` 保存角色和全局设置，`another_s3_manager.db` 保存用户、授权、封禁、Token 和会话。PostgreSQL 模式下，`config.json` 仍位于 `/app/data`，数据库表则保存在 KubeBlocks PostgreSQL 的 `1Gi` 卷中。S3 对象数据继续保存在外部存储服务商。

请同时备份 `/app/data/config.json` 和数据库：

- 使用 SQLite 时，等待正在执行的移动任务结束，停止 StatefulSet 并复制 `/app/data`；如需在线一致副本，请使用 `sqlite3 .backup`。直接复制运行中的数据库文件可能遗漏 WAL 变更。
- 使用 PostgreSQL 时，对 `asm` 数据库执行 `pg_dump`，或通过集群卷快照机制备份 KubeBlocks `1Gi` 卷，同时备份 `/app/data/config.json`。
- 如需保留现有会话，请妥善保存应用程序名、镜像摘要和 `JWT_SECRET_KEY`。由于 `config.json` 含有 S3 凭据，备份必须保持私密。
- 使用新的应用程序名部署会创建新的空卷；沿用原名称会复用原卷及其元数据。

`1Gi` 卷用于配置和元数据，不存储用户文件。若创建大量 MCP Token 或账号，请监控 PVC 使用量，并在卷满之前通过 StorageClass 扩容。

## 扩缩容

本模板通过 `spec.replicas: 1` 和一致的 Launchpad 最小/最大副本注解将 Another S3 Manager 固定为单副本。即使启用 PostgreSQL，移动任务仍保存在内存中；默认数据库为 SQLite，且应用卷为 ReadWriteOnce，多副本会拆分任务状态、竞争本地配置并导致操作不一致。请保持单副本并采用纵向扩缩容；本模板中的可选 KubeBlocks 数据库同样为单副本。

可通过 Sealos 资源卡片或 `kubectl set resources` 调整 StatefulSet，每次只沿 Sealos 资源阶梯调整一档。实测低负载配置为 `requests: cpu 200m, memory 12Mi`，`limits: cpu 2, memory 128Mi`。线上调优表明 `500m / 128Mi` 未满足 CPU 余量要求并达到 `25.27%` CFS 节流，而 `1 / 128Mi` 在 `1.0072` 核饱和，因此冷启动至少应保留 `2` CPU 上限。每次修改后都要重启新 Pod，并复测登录、配置、角色、健康检查、日志、OOM、CFS 与 60 秒稳定性窗口。若后续版本增加后台 Worker 或更大请求体，可将内存提升到 `256Mi` 或更高。扩容 `1Gi` 卷前请先备份；S3 存储桶增长由外部存储服务商承载。

## 故障排查

### 登录失败或管理员密码丢失

确认用户名为 `admin`，且密码为符合要求的 8-72 字符并包含大写字母、小写字母和数字。检查密码是否曾在 UI 或 CLI 中修改，因为此后数据库密码优先于 `ADMIN_PASSWORD`。可在容器内重置：

```bash
kubectl -n <namespace> exec -it statefulset/<app-name> -- \
  python -m another_s3_manager.reset_admin_password
```

若要让部署输入重新生效，可在一次重启期间同时设置目标 `ADMIN_PASSWORD` 与 `ADMIN_PASSWORD_FORCE=1`，随后移除强制标记。查看日志以确认当前由环境变量还是数据库密码生效。错误密码、被禁用或被封禁的非管理员账号都会刻意返回相同的 HTTP `401` 响应。

### 首页显示 "No roles assigned"

这是模板首次启动写入空角色列表后的预期状态。点击 **Open admin console** 图标，进入 **Roles** 并点击 **Add role**。选择连接类型，填写凭据和存储桶限制并保存，然后返回文件页面在侧边栏选择新角色。如果角色未设置 `allowed_buckets`，凭据必须能够调用 `s3:ListAllMyBuckets`；使用受限凭据或 R2 Token 时请明确填写允许的存储桶名称。

### 存储桶无法加载，或日志提示 `NoCredentialsError`

AWS 凭据链（`default`）角色依赖 Pod 内的 AWS 环境凭据，命名 Profile 角色依赖挂载的 AWS 配置文件。若 Sealos 部署未注入 AWS 环境凭据却选择该角色，就会出现 `NoCredentialsError`。请改用 **Static access key + secret** 或 **Other S3-compatible service** 并填写显式凭据，或注入所需 AWS 环境变量和 Profile 文件后重启 Pod。连接 MinIO 时请使用 S3 API 端口，且主机地址必须同时能被 Pod 和分享链接接收者访问。若日志提示 `ENDPOINT_NOT_ALLOWED`，请检查存储端点策略并放行目标源站。

### 上传返回 HTTP 413 或分享链接无法打开

Ingress 将请求体限制为 `32m`，而应用的 `max_file_size` 默认为 `100MiB`。处理介于两者之间的文件时，请同时调高 `nginx.ingress.kubernetes.io/proxy-body-size` 与管理界面的 `max_file_size` 后重试。更大的文件需要同时调整两处上限并预留 Multipart 开销。预签名链接直接指向 S3 端点，不经过 Another S3 Manager 代理，因此接收者必须能访问已配置的端点，且临时会话或密钥在链接有效期内保持有效。

### 可选的 PostgreSQL 启动停滞或 `pg-init` 失败

检查 KubeBlocks 集群、Job 和等待初始化容器：

```bash
kubectl -n <namespace> get cluster,job,pod,pvc
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=200
kubectl -n <namespace> describe pod <app-pod-name>
```

应用最多等待 PostgreSQL 五分钟，Job 会在服务就绪前重试建库。确认 `openebs-backup` StorageClass 可用、PostgreSQL `Cluster` 达到 `Running`，且凭据 Secret 存在。若数据库非空或包含不同 Schema，请恢复一致备份或使用新数据库；`pg-init` 仅在 `asm` 不存在时创建它。请避免在应用容器中配置含未转义保留字符的 `DATABASE_URL`。

### PVC 持续 Pending 或 `/app/data` 不可写

检查卷声明和 StorageClass：

```bash
kubectl -n <namespace> get pvc
kubectl -n <namespace> describe pvc <pvc-name>
```

模板从 `openebs-backup` 申请 `1Gi` ReadWriteOnce，并以匹配的 UID/GID `1001` 和 `fsGroup: 1001` 运行所有容器。若自定义安全上下文或镜像用户，请确保 `/app/data` 对运行身份可写。请勿通过删除应用卷解决挂载问题，因为它保存 `config.json` 和数据库状态；使用新的应用程序名也会创建新的空卷。

### Pod 被 OOMKilled、重启或冷启动被限流

检查事件和上次容器状态：

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

最终选择的 `2` CPU / `128Mi` 上限配置通过完整验证，零 OOM、零重启。`500m / 128Mi` 未满足 CPU 余量要求并出现 `25.27%` CFS 节流，`1 / 128Mi` 在 `1.0072` 核饱和。如需恢复实测基线，请使用 `requests: cpu 200m, memory 12Mi` 与 `limits: cpu 2, memory 128Mi`。若增加更大上传、更高并发或后续扩展，请每次只上调一档，并重新执行 60 秒稳定性窗口。

### 预期的 401、404 响应或异常管理员访问

未认证 `GET /api/me` 返回 `401`、错误密码 `POST /api/login` 返回 `401`、未知 API 路径返回 `404`，均属正常。持续出现真实 `500` 响应、Traceback 或 OOM 才需要排查。由于未设置 `METRICS_PASSWORD` 时 `/metrics` 可公开访问，如需保护指标，请在 StatefulSet 中增加 `METRICS_PASSWORD` 并重启 Pod。同时检查 **Admin Console → Bans** 和 `/app/data/config.json` 是否存在异常角色或端点 URL；只有集群管理员和卷所有者应能访问该配置，因为其中包含 S3 密钥。

### 获取帮助

请查阅 [官方文档](https://kruchenburger.github.io/another-s3-manager/)、[v1.7.0 README](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/README.md)、[FAQ](https://kruchenburger.github.io/another-s3-manager/faq/) 与 [GitHub Issues](https://github.com/kruchenburger/another-s3-manager/issues)。提交问题时请附上部署命名空间、镜像摘要、Pod 状态、已脱敏的近期日志、数据库模式、角色类型，以及准确的 HTTP 状态码或错误码。

## 许可证

Another S3 Manager 采用 [MIT 许可证](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/LICENSE)，版权归 2025 kruchenburger 所有。重新分发或在生产环境使用本模板前，请审阅上游许可证以及你所连接的 S3 服务商、身份提供商或 MCP 客户端的条款。
