# 在 Sealos 上部署和托管 LifeOS

LifeOS 是一个开源、自托管的个人生活操作系统，将习惯、SMART 目标、Kanban 项目、财务记录、专注计时、成长回顾、Markdown 笔记、便签画布和私有多账户工作区整合在一起。本 Sealos 模板将固定版本 `v2.0.0` 应用部署为单副本 StatefulSet，搭配 KubeBlocks MySQL `8.0.30`、数据库与附件持久化卷、公网 HTTPS Ingress，以及必填的首次管理员输入。

![LifeOS 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/lifeos/website-screenshot.webp)

## 关于 LifeOS 托管

模板创建一个加固的 LifeOS StatefulSet、一个 `wait-for-mysql` 初始化容器、一个 KubeBlocks MySQL `ac-mysql-8.0.30-1` Cluster、一个 `mysql-init` Job、一组 ServiceAccount/Role/RoleBinding、一个 ClusterIP Service、一个 TLS Ingress、一个 Sealos App 入口，以及基于 `openebs-backup` 的两个 `1Gi` ReadWriteOnce 卷。应用在端口 `80` 上使用 Apache、PHP 8.3 和 Laravel 13 提供浏览器工作区与 REST API，使用 KubeBlocks 生成的凭据连接 MySQL，并把用户上传文件保存在 `/data/attachments`。

必填输入 `admin_username` 与 `admin_password` 仅在数据库尚无 `app_credentials` 记录时初始化首位管理员。初始账户拥有首个私有工作区，后续可在 **设置 → 账户** 中创建其他管理员。每个账户都拥有相互隔离的目标、习惯、任务、Kanban 看板、财务记录、笔记、偏好与附件。模板生成稳定的 64 字符 `LIFEOS_SECRET_KEY`，用于加密保存可选的邮箱应用密码与 AI 提供方密钥。

2026-12-19 的 Sealos 线上验证完成了首次登录、创建包含指标与清单任务的 SMART 目标、创建便签、创建 Kanban 卡片、上传并重新下载 `logo.svg` 且 SHA-256 一致、退出后重新登录，以及替换 Pod。Pod 替换后全部记录和附件仍然存在，临时会话需要重新登录。MySQL 与附件 PVC 均为 `Bound`，MySQL Cluster 为 `Running`，`mysql-init` Job 完成 `1/1`，StatefulSet 为 `1/1 Running`、重启次数为零、OOM 事件为零。LifeOS 最终验证资源规格为请求 `100m / 12Mi`、上限 `1 / 128Mi`。

## 常见使用场景

- **个人生活操作系统**：在同一个私有工作区中管理每日习惯、SMART 目标、专注时段、任务、项目、财务与复盘。
- **私有多账户规划**：在一个自托管实例中为受信任管理员提供相互隔离的数据工作区、个人设置与附件。
- **Kanban 与项目交付**：使用可拖动卡片、优先级、标签、日期、清单、评论、跨项目移动和文件附件组织看板。
- **习惯与成果联动**：将习惯和 Kanban 清单项关联到目标，跟踪连续记录，并按周、按月或按季度回顾进度。
- **财务与承诺管理**：记录支出、收入、预算、债务、应收款以及一次性或周期承诺，无需额外维护电子表格。
- **Markdown 笔记与视觉思考**：使用全宽 Notepad 文档和彩色便签画布，保留连接关系与本地修订历史。
- **面向 AI 的个人数据**：可添加邮箱与模型凭据以使用可选邮件摘要，或在自定义部署中使用上游 stdio MCP 服务器访问私有 `/api/v1` API。

## LifeOS 托管依赖

- 一个能够调度 LifeOS 已验证规格的 Sealos 工作区：LifeOS 请求 `100m` CPU 与 `12Mi` 内存、上限 `1` CPU 与 `128Mi` 内存；KubeBlocks MySQL 组件请求 `50m / 51Mi`、上限 `500m / 512Mi`。
- 一个 KubeBlocks MySQL `8.0.30` Cluster（`ac-mysql-8.0.30-1`），在 `openebs-backup` 上使用一个 `1Gi` ReadWriteOnce 数据卷。
- 一个位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 附件卷，挂载到 `/data/attachments`。
- 必填启动输入 `admin_username`（1–190 个字符、不含空白）与 `admin_password`（12–72 字节）。首次初始化后，这些输入不会覆盖 MySQL 中保存的账号凭据。
- 一个具有托管 TLS 的公网 HTTPS 主机名。内置 Ingress 接受最高 `32m` 请求体，启用禁用缓冲的 HTTP/1.1 代理，并将读写超时设置为 300 秒。
- 一个支持 JavaScript 的现代浏览器。实时多标签同步通过浏览器请求与 storage 事件完成，无需外部 Redis、队列、搜索引擎或对象存储服务。
- 可选地允许 Pod 通过 HTTPS 出站访问 `api.open-meteo.com` 以显示天气卡片，并访问运维方配置的 AI 或 IMAP 服务。
- 运维方统一备份 MySQL 卷、附件卷和 `LIFEOS_SECRET_KEY`。丢失生成的密钥后，已保存的邮箱密码和 AI 提供方密钥将无法解密。

### 部署依赖

- [LifeOS 官网](https://edrisranjbar.github.io/lifeos/) - 产品介绍、功能概览与公开项目页面。
- [LifeOS GitHub 仓库](https://github.com/edrisranjbar/lifeos) - 源代码、问题追踪、发布历史和贡献指南。
- [LifeOS v2.0.0 发布版](https://github.com/edrisranjbar/lifeos/releases/tag/v2.0.0) - 与本模板固定镜像对应的发布版本。
- [官方部署指南](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/deployment.md) - `v2.0.0` 的 Docker、共享主机、反向代理、升级、配置与备份说明。
- [官方故障排查指南](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/troubleshooting.md) - 登录限流、代理 IP 行为、数据库连接、健康检查和 Secure Cookie 说明。
- [官方 Docker Compose 文件](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docker-compose.image.yml) - 已发布镜像、环境变量、MySQL 依赖和卷布局。
- [官方 Dockerfile](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/Dockerfile) - 多阶段 PHP 8.3 与 Apache 镜像构建定义。
- [LifeOS 容器镜像包](https://github.com/edrisranjbar/lifeos/pkgs/container/lifeos) - 本模板引用的已发布 GHCR 镜像。
- [账户与工作区指南](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/accounts.md) - 多账户隔离、密码规则、凭据更新与迁移行为。
- [HTTP API 参考](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/api.md) - Bearer Token API 路由、载荷、并发规则与错误契约。
- [MCP 服务器指南](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/mcp/README.md) - 使用 `LIFEOS_BASE_URL` 与 `LIFEOS_API_TOKEN` 的可选 stdio AI 集成。
- [GitHub 问题追踪](https://github.com/edrisranjbar/lifeos/issues) 与 [GitHub 讨论区](https://github.com/edrisranjbar/lifeos/discussions) - 上游支持与社区问答。

## 实现细节

**架构组件：**

- **Template CR（`Template/lifeos`）**：声明 `LifeOS` 标题、官网、GitHub 仓库、中英文描述、SVG 图标、官网截图、README 链接、`tool` 分类、生成的 `app_name`、`app_host` 与 64 字符 `lifeos_secret_key`，以及必填的 `admin_username` 和 `admin_password` 输入。
- **MySQL RBAC（`<app>-mysql`）**：为 KubeBlocks 数据库控制器创建 ServiceAccount、Role 与 RoleBinding，并标记为 `<app>-mysql` 数据库提供方资源。
- **KubeBlocks MySQL Cluster（`<app>-mysql`）**：运行一个名为 `mysql` 的 `ac-mysql-8.0.30-1` 组件，采用优先 Pod 反亲和、单副本、`SharedNode` 租户策略、启用监控、`terminationPolicy: Delete`，并在 `openebs-backup` 上使用一个 `1Gi` ReadWriteOnce `data` 卷。组件请求 `50m / 51Mi`，上限 `500m / 512Mi`。KubeBlocks 向 Job 和 StatefulSet 提供 MySQL DNS 与生成的连接凭据。
- **数据库初始化 Job（`<app>-mysql-init`）**：使用固定的 `mysql:8.0.30` 客户端镜像等待 `mysqladmin ping`，创建 `utf8mb4` 与 `utf8mb4_unicode_ci` 的 `lifeos` 数据库并验证其 schema 存在。Job 最多重试 `8` 次，活跃截止时间为 `900` 秒，完成后保留 Job 元数据 `300` 秒。容器以 UID/GID `999:999` 运行，移除全部 capabilities，禁用 ServiceAccount Token 挂载，并仅从 `<app>-mysql-conn-credential` 读取数据库凭据。
- **LifeOS StatefulSet（`<app>`）**：固定运行一个副本，`serviceName` 与生成名称一致，`revisionHistoryLimit: 1`，Launchpad 最小与最大副本注解均为 `1`，禁用 ServiceAccount Token 挂载，`terminationGracePeriodSeconds: 30`，并使用 `RuntimeDefault` seccomp。Pod 以 UID/GID `33:33`、`fsGroup: 33` 和 `fsGroupChangePolicy: OnRootMismatch` 运行，并设置非特权端口 sysctl 为 `0`，使 Apache 能绑定端口 `80`。
- **`wait-for-mysql` 初始化容器**：以 UID/GID `999:999` 使用固定的 `mysql:8.0.30` 客户端镜像，移除全部 capabilities，并最多以两秒间隔轮询 `lifeos` 数据库的 `SELECT 1` 共 `150` 次。资源请求为 `50m / 12Mi`，上限为 `500m / 128Mi`。
- **LifeOS 主容器（`<app>`）**：运行固定的 `ghcr.io/edrisranjbar/lifeos:2.0.0@sha256:0bbb7b2bceb40b686cf34d6cf8be1cfece44e3ab79733e6c3556c7ea10f4c861` 镜像，`imagePullPolicy: IfNotPresent`，UID/GID 为 `33:33`，禁止提权并移除全部 Linux capabilities。Apache 与 PHP 8.3 通过名为 `http` 的 `80/tcp` 端口提供 Laravel 13 和浏览器工作区。容器请求 `100m / 12Mi`，上限 `1 / 128Mi`。
- **附件卷（`vn-datavn-attachments`）**：`volumeClaimTemplates` 在 `openebs-backup` 上请求一个 `1Gi` ReadWriteOnce 卷，挂载到 `/data/attachments`，并在运行时创建 PVC `vn-datavn-attachments-<app_name>-0`。Kanban 附件字节存放在该目录，元数据行保存在 MySQL 表 `card_attachments`。
- **应用 Service（`<app>`）**：ClusterIP Service 暴露名为 `http` 的 `80/tcp` 端口，并转发到 LifeOS 容器的端口 `80`。
- **根路径 Ingress（`<app>`）**：使用托管通配符 TLS 证书发布 `https://<app_host>.<Sealos 域名>`，启用 HTTP 到 HTTPS 跳转、`32m` 请求体上限、64k 请求与代理缓冲区、HTTP/1.1 后端代理、禁用缓冲、300 秒读写超时，并为 JavaScript、CSS、GIF、JPEG 和 PNG 资源配置 30 天缓存规则。
- **Sealos App 入口（`<app>`）**：名为 `LifeOS` 的 `link` App 可从 Launchpad、Sealos Desktop 和 Canvas 打开生成的 HTTPS 地址。
- **运行时资源清单**：一个 Template CR、一组 MySQL ServiceAccount/Role/RoleBinding、一个带 `1Gi` 数据卷的 KubeBlocks MySQL Cluster、一个 `mysql-init` Job、一个包含 `wait-for-mysql` 与 LifeOS 容器的 StatefulSet、一个 `1Gi` 附件卷、一个 ClusterIP Service、一个 TLS Ingress 和一个 App 入口。可选邮件、AI、API、MCP 和浏览器通知集成不会额外创建 Pod。

**配置：**

- **应用镜像与端口**：使用 `ghcr.io/edrisranjbar/lifeos:2.0.0@sha256:0bbb7b2bceb40b686cf34d6cf8be1cfece44e3ab79733e6c3556c7ea10f4c861` 和 `imagePullPolicy: IfNotPresent`。镜像包含 PHP 8.3、Apache、Laravel 13 和带版本的浏览器应用；Apache 监听容器端口 `80`（名称 `http`），Service 将端口 `80` 转发到该目标端口。
- **数据库连接**：`LIFEOS_DB_HOST`、`LIFEOS_DB_PORT`、`LIFEOS_DB_USER` 与 `LIFEOS_DB_PASSWORD` 从 `<app_name>-mysql-conn-credential` 读取；`LIFEOS_DB_NAME=lifeos`。模板因此直接连接生成的 KubeBlocks MySQL Service，不嵌入静态数据库凭据。
- **启动凭据**：必填的 `admin_username` 映射到 `LIFEOS_USERNAME`，必填的 `admin_password` 映射到 `LIFEOS_PASSWORD`。首次数据库连接时，`life_os_initialize_credentials` 创建初始 `app_credentials` 行，迁移 3 将其复制到 `app_users` 作为管理员 `id=1`。之后修改这些输入不会重置现有账号；请在 **设置 → 我的账户** 中管理凭据，或通过 **设置 → 账户** 管理其他管理员。
- **密钥加密**：`LIFEOS_SECRET_KEY` 接收生成的 64 字符 `defaults.lifeos_secret_key`。应用对其做哈希后用于 AES-256-GCM 加密已保存的邮箱应用密码和 AI 提供方密钥。请将该值与数据库、附件一起备份；修改它会使现有加密的第三方凭据无法读取。
- **时区与天气**：`LIFEOS_TIMEZONE=Asia/Shanghai` 与 `TZ=Asia/Shanghai` 设置默认时区。天气卡片通过 Open-Meteo 获取 Qeshm（纬度 `26.9492`、经度 `56.2691`）的天气，需要 HTTPS 出站访问。用户可在 **设置 → 偏好** 中修改账户时区和日历显示方式。
- **反向代理信任**：`LIFEOS_TRUST_PROXY=true` 使应用信任 Sealos Ingress 转发头，在检测到 HTTPS 时为会话 Cookie 添加 `Secure` 属性，并使用最后一个 `X-Forwarded-For` 地址进行按客户端登录限流。该值应仅在托管 Sealos Ingress 后保持为 `true`。
- **API 与秘密便签默认值**：`LIFEOS_API_USER_ID=1` 让已配置的运维 Token 访问原始管理员数据，`LIFEOS_API_ALLOW_SECRET_NOTES=false` 使默认 API 访问排除秘密便签。模板未设置 `LIFEOS_API_TOKEN`，因此在运维方于自定义部署中配置至少 32 字符的 Token 之前，Bearer API 与可选 MCP 服务器保持禁用。
- **附件持久化路径**：StatefulSet 将 `vn-datavn-attachments` 挂载到 `/data/attachments`。`www-data` UID/GID `33` 在 `fsGroup: 33` 下写入上传文件；附件下载与删除在 MySQL 中做所有权检查，并通过需要认证的 `/attachments.php?id=<32 位十六进制 ID>` 提供。
- **健康探针**：启动探针每 `5` 秒调用 `GET /login.php`，超时 `3` 秒，失败阈值 `60`；就绪探针每 `10` 秒调用相同路径，超时 `3` 秒，阈值 `3`；存活探针每 `20` 秒调用相同路径，超时 `5` 秒，阈值 `3`。
- **首次启动顺序**：`mysql-init` Job 创建数据库，`wait-for-mysql` 确认数据库可查询，LifeOS 容器在首次请求时执行最多版本 `5` 的 schema 迁移。随后初始管理员可在 `/login.php` 登录；应用不提供公开注册路由。
- **多账户模型**：每个账户都是管理员，拥有各自隔离的记录与偏好。**设置 → 账户** 支持在确认当前管理员密码后创建管理员、修改用户名、重置其他账户密码、停用与重新启用账户。新密码必须为 12–72 字节，重复用户名会被拒绝。
- **会话与 CSRF 行为**：浏览器登录创建 `edi_life_os` 会话 Cookie，具有 `HttpOnly`、`SameSite=Lax`，在 HTTPS 后带 `Secure`。会话状态与 CSRF Token 保存在容器文件系统中，因此 Pod 替换后需要重新登录，而 MySQL 数据和附件保持完整。浏览器写操作在 `X-CSRF-Token` 中提交当前会话 CSRF Token。
- **登录限流**：同一客户端 IP 在 15 分钟内连续失败 5 次会触发 HTTP `429` 并返回 `Retry-After`，直至时间窗口结束。使用正确凭据会重置计数。
- **可选邮件与 AI**：运维方或账户所有者可在应用中配置 IMAP 邮箱凭据和 AI 提供方密钥。模板不提供邮箱、SMTP、密码重置邮件或 AI 提供方凭据；邮件摘要与 AI 功能需要用户自行提供服务和 HTTPS 出站连接。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| LifeOS 主容器 | 100m | 1 | 12Mi | 128Mi | `openebs-backup` 上挂载到 `/data/attachments` 的 `1Gi` ReadWriteOnce 卷 |
| `wait-for-mysql` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `mysql-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks MySQL `8.0.30` `mysql` 组件 | 50m | 500m | 51Mi | 512Mi | `openebs-backup` 上的 `1Gi` ReadWriteOnce `data` 卷 |

2026-12-19 的线上调优最初测试 `500m` CPU 上限，测得 `8/64` 个 CFS 限流周期（`12.5%`），超过 10% 稳定性目标。最终采用的 `1` CPU 上限与 `128Mi` 内存上限配置完成了登录、目标、习惯、Kanban、财务、笔记、附件上传下载、退出重登和 Pod 替换，稳定窗口记录 `2/154` 个限流周期（`1.22%`）、零 OOM 事件、零重启、持续 Ready，cgroup 内存最大读数 `61,812,736` 字节（约 `59Mi`）。应用请求降低到 `100m` CPU 与 `12Mi` 内存，两个 MySQL 客户端初始化容器均为 `50m / 12Mi`。

## 为什么在 Sealos 上部署 LifeOS？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，为私人和团队工作区整合计算、存储、网络与运维能力：

- **一键部署**：在 [Sealos](https://sealos.io) 上通过一个模板创建 StatefulSet、KubeBlocks MySQL Cluster、数据库初始化 Job、数据库与附件 PVC、Service、TLS Ingress 和 App 入口。
- **带持久化存储的托管 MySQL**：运行已验证的 KubeBlocks MySQL `8.0.30` 拓扑，使用生成凭据与 `1Gi` 数据库卷，并由等待容器和 Job 守卫初始化流程。
- **私有多账户工作区**：通过必填部署输入初始化首位管理员，并在设置中添加受信任管理员，各自拥有隔离数据。
- **自动公网 HTTPS**：获得托管 TLS 主机名、HTTPS 跳转、32 MB 请求体额度、HTTP/1.1 代理行为和 300 秒代理超时，无需自行运维证书与 Ingress。
- **按量付费规格**：从实测的 `100m / 12Mi` 请求足迹与已验证的 `1 / 128Mi` 上限起步，检查实际使用情况，并随记录、账户和附件增长调整资源。
- **Canvas、AI 对话与资源卡片**：在 Canvas 中检查 Pod、PVC、Job、日志、事件和资源压力，并通过资源卡片交互式调整 CPU、内存或存储。
- **开源基础**：部署 MIT 许可的 LifeOS `v2.0.0` 镜像，保持自定义域名，并把数据库、附件和加密密钥纳入自己的备份策略。

## 部署指南

1. 打开 [LifeOS 模板](https://sealos.io/products/app-store/lifeos) 并点击 **Deploy Now（立即部署）**。
2. 输入 `admin_username`（1–190 个字符、不含空白）与 `admin_password`（12–72 字节）。确认生成的应用名与公网主机后提交部署。
3. 镜像可用时，典型部署会在 2-3 分钟内完成。在 Canvas 中查看 LifeOS StatefulSet、`<app_name>-mysql` KubeBlocks Cluster、`<app_name>-mysql-init` Job、`<app_name>` Service、Ingress、App 入口和两个 PVC。
4. 等待 LifeOS Pod 显示 `1/1 Running` 且重启次数为零，KubeBlocks Cluster 显示 `Running`，MySQL Pod 显示 `5/5 Running`，`mysql-init` Job 显示 `1/1` 完成。确认 `vn-datavn-attachments-<app_name>-0` 与 `data-<app_name>-mysql-mysql-0` 均为 `Bound`。
5. 打开生成的 HTTPS 地址或点击 `LifeOS` 应用卡片，在 `/login.php` 使用第 2 步提供的 `admin_username` 与 `admin_password` 登录。
6. 确认 **Overview** 总览加载出全部工作区链接、天气卡片、生产力分数和个人成长维度。打开 **Goals** 创建包含指标、清单任务、分类、优先级和截止日期的 SMART 目标；再创建习惯、卡片、便签和财务记录以验证各工作区。
7. 打开 **Kanban** 创建看板卡片，添加小文件附件并再次下载。比较源文件与下载文件的 SHA-256。打开 **Notes** 创建或编辑便签，并在 **Notepad** 中使用 Markdown 或 HTML 文档。
8. 在 **设置 → 我的账户** 退出登录，再次在 `/login.php` 登录，确认账号、目标、笔记、卡片、财务数据与附件仍然存在。
9. 在 Canvas 中删除 LifeOS Pod，或执行 `kubectl delete pod <app_name>-0`，等待 StatefulSet 重建为 Ready。重新登录并确认同一批记录和附件仍然存在。会话属于临时状态，Pod 替换后需要重新登录。
10. 确认 Pod 日志中没有持续 PHP 错误、SQL 失败、OOM 事件或重启循环。在 **设置 → 偏好** 中检查语言、外观、货币、时区、日历和可选浏览器通知，并在 **设置 → 账户** 中管理其他管理员。
11. 正式使用前删除测试记录，为两个 PVC 与 `LIFEOS_SECRET_KEY` 配置备份；仅在需要可选 API、MCP、邮件或 AI 工作流时再配置 `LIFEOS_API_TOKEN` 与模型或邮箱凭据。

## 登录与首次启动

公网入口为 `https://<app_host>.<Sealos 域名>/`。LifeOS 不包含固定演示账号或硬编码默认密码。模板使用必填部署输入创建首位管理员，之后将该账号保存在 MySQL 中。

1. 打开 `https://<app_host>.<Sealos 域名>/login.php`。
2. 输入随模板提交的 `admin_username` 与 `admin_password`。用户名允许 1–190 个不含空白字符的字符；密码使用 bcrypt 哈希保存，初始化及后续修改时都必须为 12–72 字节。
3. 初始账户为管理员 `id=1`，角色为 `admin`，拥有自己的私有工作区。后续登录都在 `/login.php` 使用保存在 `app_users` 中的用户名与密码。
4. 在 **设置 → 我的账户** 中确认当前密码后可修改自己的用户名或密码。在 **设置 → 账户** 中管理其他管理员；所有变更都需要操作管理员输入当前密码。
5. 模板不提供公开注册页面和内置邮件找回密码流程。管理员忘记密码时，可由另一名受信任管理员在登录后重置，或由运维方从已验证备份恢复 `app_users` 与完整数据库。恢复时需同时恢复 `LIFEOS_SECRET_KEY` 和附件。
6. 同一客户端 IP 在 15 分钟内失败 5 次会返回 HTTP `429`。请等待 15 分钟窗口结束并核对已保存的用户名/密码，同时保持 `LIFEOS_TRUST_PROXY=true`，使 Sealos 传递真实客户端地址。
7. 浏览器会话保存在容器本地会话存储中。删除或替换 Pod 会使当前浏览器会话失效，需要重新登录；密码哈希、工作区、记录与附件仍保存在 MySQL 和附件 PVC 中。

## 使用 LifeOS

### 总览与工作区

登录后，左侧导航提供 **Overview**、**Growth**、**Goals**、**Habittify**、**Focus**、**Finance**、**Todo**、**Kanban**、**Calendar**、**Notepad**、**Notes** 和 **Settings**。Overview 将每日生产力分数、专注分钟、习惯完成情况、活跃目标、Kanban 负载、支出观察、天气、成长维度、趋势和账户设置汇总到一个操作面板中。

### 目标、习惯、任务与 Kanban

在 **Goals** 中通过 Specific、Measurable、Achievable、Relevant、Time-bound 五步对话框创建 SMART 目标。目标可以包含成功指标、截止日期、分类、优先级、理由和一个或多个清单任务。可以在目标详情中勾选清单任务，也可以把 Kanban 卡片移入目标，使其清单成为目标任务。在 **Habittify** 中定义每日习惯、分类、颜色和图标，按日期标记完成并查看连续记录和近期完成率。**Todo** 提供列表、子任务、截止日期、优先级、Today/Upcoming/Completed 视图、搜索、撤销以及周期或一次性任务。

在 **Kanban** 中使用默认看板或创建更多看板。卡片支持列表、标签、优先级、截止日期、清单、评论、自定义字段、跨项目移动和附件。打开卡片并选择 **Attachment** 即可把文件上传到 `/data/attachments`，卡片会显示文件名、大小和下载链接。本次验证上传了 `logo.svg`，并在下载后确认 SHA-256 一致。

### 财务、专注与日历

**Finance** 按账户选择的显示货币保存支出、收入、预算、债务、应收款以及周期或一次性承诺。修改货币只更新标签，不会换算已保存金额。**Focus** 提供带短休息和长休息的番茄钟专注时段、专注音乐、历史记录和景观主题。**Calendar** 在月视图或日程视图中合并 Kanban 卡片截止日期与财务承诺，账户偏好可控制时区、公历或波斯历显示以及截止日期浏览器通知。

### 笔记、Notepad、成长与回顾

**Notes** 是无限便签画布，支持颜色、字体、连接、缩放、平移、适应视图和 Markdown 编辑。**Notepad** 保存长篇 Markdown 或 HTML 文档，支持预览、`.md`/`.html` 导出、全屏模式和修订历史。**Growth** 组织六个生活维度，并将其与目标、习惯、任务以及每周、每月或每季度回顾连接起来。可选的 **Email** 设置可为每个账户连接 IMAP 邮箱以生成只读收件箱摘要；模板不预配置邮箱凭据。

### API、MCP 与健康检查

浏览器使用需要认证的 PHP 端点和会话 Cookie。`/api/v1/*` 下的独立运维 API 需要保存在 `LIFEOS_API_TOKEN` 或 `api_token` 中的 Bearer Token；短于 32 字符或未设置的 Token 会按失败关闭处理。stdio MCP 服务器不会作为 Pod 部署，应在自定义部署中于运维工作站使用 `LIFEOS_BASE_URL=https://<app_host>.<Sealos 域名>` 和 `LIFEOS_API_TOKEN=<至少 32 字符>` 运行。

应用通过 `/login.php` 提供浏览器登录，通过 `/attachments.php` 提供需要认证的附件下载。未认证浏览器请求跳转到 `/login.php?redirect=<编码路径>`，JSON/API 请求返回 HTTP `401` 与 `{"error":"Authentication required."}`。未知或格式错误的附件 ID 返回 HTTP `404`，不支持的应传方法返回 HTTP `405`，受 CSRF 保护的写操作需要当前会话 Token。

## 存储与持久化

LifeOS 在 KubeBlocks MySQL 的 `lifeos` 数据库中保存用户、密码哈希、登录限流记录、文档状态、习惯、习惯日志、分类、Notepad 修订、邮件表和附件元数据，数据卷为 `1Gi` ReadWriteOnce。上传的 Kanban 附件字节保存在 StatefulSet 的 `/data/attachments` 挂载点，对应另一个 `1Gi` ReadWriteOnce 卷。两个卷都使用 `openebs-backup`。

数据库已存在时重新运行 `mysql-init` Job 是安全的：它使用 `CREATE DATABASE IF NOT EXISTS` 并验证 schema 名称。应用在首次数据库连接时执行最多 schema 版本 `5` 的幂等迁移，并在每个版本完成后写入迁移记录。状态文档使用按账户区分的键和修订检查，避免过期浏览器标签页静默覆盖较新数据。

请将 MySQL 数据库、`/data/attachments` 和生成的 `LIFEOS_SECRET_KEY` 作为一个恢复集合一起备份。仅恢复数据库可能丢失文件字节；仅恢复附件可能留下孤立元数据；密钥缺失或变化会使已保存的邮箱密码与 AI 提供方密钥无法解密。仍需数据时不要删除任一 PVC。扩容前先备份，确认 StorageClass 支持卷扩展，或停止写入后迁移到更大卷。

## 扩缩容

模板将 LifeOS StatefulSet 与 KubeBlocks MySQL Cluster 都固定为单副本。LifeOS StatefulSet 设置 `replicas: 1`、Launchpad 最小与最大副本均为 `1` 且 `serviceName` 匹配；该配置与已验证拓扑一致，因为容器本地会话和单个 ReadWriteOnce 附件卷要支持多副本运行，需要额外设计共享会话和共享附件存储。未完成会话存储、共享附件和数据库故障切换设计前，不应把 `replicas` 调高。

可在 Canvas 中或通过 `kubectl set resources` 纵向调整。已验证起始规格为 LifeOS 请求 `100m` CPU / `12Mi` 内存、上限 `1` CPU / `128Mi` 内存；`wait-for-mysql` 与 `mysql-init` 请求 `50m / 12Mi`、上限 `500m / 128Mi`；KubeBlocks MySQL 请求 `50m / 51Mi`、上限 `500m / 512Mi`。每次只调整一个资源阶梯档位，然后重新执行登录、目标、习惯、Kanban、笔记、财务、附件和 Pod 替换检查，同时观察限流、内存工作集、OOM 事件、重启次数和日志。并发用户、邮件摘要或历史记录增长时，应同步提高 MySQL 内存与 CPU。

MySQL 与附件初始存储均为 `1Gi`。可按需要清理旧附件或归档记录；若 StorageClass 支持扩展，可分别扩容两个 PVC 并确认 `Bound` 容量。需要更多独立工作区或容量时，应使用不同的 `app_name`、`app_host`、卷和密钥部署更多实例。模板不包含 HorizontalPodAutoscaler。

## 故障排查

### Pod 停留在 `Init:0/1` 或 MySQL Cluster 未 Ready

`wait-for-mysql` 等待 `lifeos` 数据库，而 `mysql-init` 在 MySQL 响应后创建该数据库。请优先检查 Cluster、Job、PVC 和初始化容器日志。

```bash
kubectl -n <namespace> get cluster,pod,pvc,job,secret | grep <app_name>
kubectl -n <namespace> logs <app_name>-0 -c wait-for-mysql --tail=100
kubectl -n <namespace> logs job/<app_name>-mysql-init --tail=100
```

确认 `<app_name>-mysql` 显示 `Running`，其 MySQL Pod 显示 `5/5 Running`，`mysql-init` Job 显示 `1/1`，且 `data-<app_name>-mysql-mysql-0` 为 `Bound`。检查 `<app_name>-mysql-conn-credential` 存在并包含 host、port、username 和 password 键。若 PVC 或数据库卷异常，应恢复已验证备份，避免直接删除卷声明。

### 登录表单返回 HTTP `429` 或所有用户同时被锁定

LifeOS 对每个客户端 IP 在 15 分钟内允许 5 次失败登录。`429` 响应包含 `Retry-After`；请等待窗口结束并核对账户密码。确认 `LIFEOS_TRUST_PROXY=true`，使应用读取 Sealos Ingress 追加的最后一个 `X-Forwarded-For` 条目。若代理头缺失，所有访问者可能被识别为同一 IP 并共同触发限制。

```bash
kubectl -n <namespace> logs <app_name>-0 -c <app_name> --tail=200 | grep -i -E 'auth|login|throttle|429|error'
```

启动输入只用于初始化首个账户。数据库已存在后修改 `admin_username` 或 `admin_password` 不会更改该账户。已登录时可在 **设置 → 我的账户** 修改，或由其他管理员在 **设置 → 账户** 中重置，也可从数据库备份恢复 `app_users`。

### 页面报告数据库初始化或连接失败

通常是 LifeOS Pod 在 MySQL 凭据或表尚未就绪前启动，或生成的连接 Secret 发生变化。请检查 `mysql-init` Job 完成情况、Cluster 状态、Secret 键和 Pod 启动日志。

```bash
kubectl -n <namespace> get cluster <app_name>-mysql -o yaml
kubectl -n <namespace> get secret <app_name>-mysql-conn-credential
kubectl -n <namespace> logs <app_name>-0 -c <app_name> --tail=200
```

KubeBlocks 管理数据库 Secret 时不要手工编辑。确认 `<app_name>-mysql` Cluster 为 `Running`、`lifeos` 数据库存在，且 `wait-for-mysql` 初始化容器成功退出。删除 MySQL PVC 会清除全部账户和应用数据。

### 附件上传失败、返回 302 或重启后消失

附件路由要求认证。未认证浏览器下载或上传会返回 HTTP `302` 并跳转到 `/login.php?redirect=...`，因此先刷新登录会话。确认附件 PVC 为 `Bound` 且挂载到 `/data/attachments`，Pod 使用 UID/GID `33` 与 `fsGroup: 33`，并且文件大小符合应用上传限制和 Ingress 的 `32m` 代理额度。

```bash
kubectl -n <namespace> get pvc | grep <app_name>
kubectl -n <namespace> exec <app_name>-0 -- sh -lc 'ls -ld /data/attachments && find /data/attachments -maxdepth 1 -type f | head'
kubectl -n <namespace> logs <app_name>-0 -c <app_name> --tail=200 | grep -i -E 'attachment|upload|error'
```

若 Pod 替换前上传的附件缺失，请确认 StatefulSet 保留 `volumeClaimTemplates` 生成的卷声明，且重建时没有更换 `app_name`。一致性恢复时需同时保留附件 PVC 与 MySQL。

### Pod 替换后所有用户被退出登录

PHP 会话保存在容器文件系统而非共享会话存储中。Pod 替换或镜像重启会使浏览器会话失效，这属于预期行为；仓库数据仍保存在 MySQL 与 `/data/attachments`。请使用账户密码重新登录；若用户仍无法登录，请检查 MySQL Cluster、`app_users` 与 `LIFEOS_SECRET_KEY` 是否保持稳定。

### API 或 MCP 请求返回 401

模板未设置 `LIFEOS_API_TOKEN`，因此 `/api/v1/*` 与可选 MCP 服务器返回 HTTP `401` 和 `WWW-Authenticate: Bearer` 质询。请在自定义部署或 `config.php` 中添加至少 32 字符的随机 Token；除非确需暴露秘密便签，否则保持 `LIFEOS_API_ALLOW_SECRET_NOTES=false`，并把同一 Token 配置给 MCP 客户端。浏览器认证需使用有效的 `edi_life_os` 会话 Cookie，写操作还需当前 `X-CSRF-Token`。

### 获取帮助

- [LifeOS 部署指南](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/deployment.md)
- [LifeOS 故障排查指南](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/troubleshooting.md)
- [LifeOS API 参考](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/api.md)
- [LifeOS GitHub 问题追踪](https://github.com/edrisranjbar/lifeos/issues)
- [LifeOS GitHub 讨论区](https://github.com/edrisranjbar/lifeos/discussions)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

LifeOS 采用 [MIT License](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/LICENSE)，版权归 Edris Ranjbar 所有。上游仓库与 GitHub 元数据均声明 `MIT`。本 Sealos 模板遵循 `labring-actions/templates` 仓库许可证。
