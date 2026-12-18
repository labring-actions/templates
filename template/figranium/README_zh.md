# 在 Sealos 上部署和托管 Figranium

Figranium 是开源可视化浏览器自动化平台，可通过网页编辑器和 REST API 构建、调度并执行网页抓取与 AI 智能体工作流。本 Sealos 模板以单副本 StatefulSet 运行固定版本 `0.24.0` 镜像，配套持久化数据、抓取文件与共享内存卷、内置 Playwright Chromium/Xvfb/noVNC 浏览器栈、公网 HTTPS 入口和首次用户管理员初始化流程。

![Figranium 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/figranium/website-screenshot.webp)

## 关于 Figranium 托管

部署会创建单个单副本 Figranium StatefulSet、一个主容器、四个基于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos App 入口。应用监听 `11345` 端口，并通过同一源提供可视化编辑器、认证页面、REST API、执行事件流和内置浏览器查看器。默认应用状态使用 `/app/data` 下的 JSON 文件；本模板不创建外部数据库、Redis、消息队列、对象存储桶、初始化容器、ConfigMap 或 Secret。

官方镜像内置 Playwright Chromium、位于显示 `:99` 的 Xvfb、x11vnc 以及两个 noVNC/websockify 查看器。模板刻意只通过根路径 Ingress 发布应用端口。已认证的有头会话通过同源的 `/websockify` 与 `/websockify-low` 路由访问内置查看器，并使用与登录会话绑定的短时一次性查看票据，因此 `54311` 和 `54312` 端口保持内部使用。`SESSION_COOKIE_SECURE=1` 与 `TRUST_PROXY=1` 让 Cookie 和转发主机处理在 Sealos TLS Ingress 后保持正确。

2026-12-19 的 Sealos 线上验证创建了首个管理员账号，确认 `/api/auth/me` 返回已认证会话，通过 `navigate`、`get_content`、点击 `/projects` 和等待 `h1` 执行了两个已保存的浏览器 Task，并访问到 `https://figranium.dev/projects`。有头会话通过同源 noVNC 查看器显示真实 Chromium 页面。未认证的 `GET /api/tasks` 返回 HTTP `401` 与 `{"error":"INVALID_API_KEY"}`，不存在的 `/api/auth/does-not-exist` 路由返回 HTTP `404` 与 `{"error":"API_NOT_FOUND"}`。删除 Pod 后，用户账号、Task、执行记录和已登录会话均保留；最终 `4` CPU / `1024Mi` 配置通过 60 秒稳定性窗口，零 OOM、零重启。

## 常见使用场景

- **可视化浏览器自动化**：使用导航、点击、输入、等待、滚动、JavaScript、悬停、截图、提取、条件、循环、变量、上传和错误处理动作构建可复用的 Agent 模式 Task。
- **HTTP 抓取与结构化提取**：使用 Scrape 模式执行轻量 HTTP 工作流，在无需启动完整浏览器的情况下提取结构化数据。
- **定时运行与 API 触发**：从编辑器、内置调度器或外部系统启动已保存 Task，并使用作用域 API Key 和运行时变量。
- **有头调试与元素检查**：在内置 noVNC 查看器中观察活动浏览器会话、检查选择器，并在 Executions 中查看截图、录屏和步骤结果。
- **下载与文件工作流**：在 Cabinets 中保存下载文件和上传输入，并将它们传入自动化浏览器 Task。
- **AI 智能体与开发者集成**：通过 REST API 从智能体、CI 任务、内部工具或脚本触发浏览器与抓取 Task，无需维护独立浏览器集群。

## Figranium 托管依赖

- 可调度单个 StatefulSet 副本的 Sealos 工作区，配置已验证的 `4` CPU / `1024Mi` 内存上限和 `400m` CPU / `102Mi` 内存请求。
- 四个基于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷：一个同时挂载到 `/app/data` 和 `/app/src/data` 的共享卷、一个 `/app/public/captures` 卷、一个 `/app/src/public/captures` 卷，以及一个用于 Chromium 共享内存的 `/dev/shm` 卷。
- 支持 WebSocket 与 Canvas 的现代浏览器，用于编辑器、实时执行更新和内置 noVNC 查看器。
- 支持 WebSocket 升级的公网 HTTPS 主机名。模板 Ingress 提供托管 TLS、HTTP 到 HTTPS 重定向、HTTP/1.1 代理、对流式响应关闭缓冲以及 300 秒代理读写超时。
- Pod 可出站访问 HTTPS，以访问 Task 的目标网站以及运维方配置的外部服务或凭据。模板通过 `FIGRANIUM_TELEMETRY_ENABLED=false` 禁用 Figranium 匿名遥测。
- 无需外部 PostgreSQL、Redis、消息队列、S3 桶、对象存储服务、初始化容器或边车容器。保持 `DB_TYPE` 未设置即可使用默认磁盘存储模式。
- 需要一个通过首次运行初始化创建的本地管理员账号。模板不提供预置凭据或部署时密码输入。

### 部署相关链接

- [Figranium 官网](https://figranium.dev)：产品介绍、托管选项与快速开始。
- [Figranium 文档](https://figranium.dev/docs)：功能指南、Task 动作、调度、API 使用与部署文档。
- [Figranium GitHub 仓库](https://github.com/figranium/browsers)：应用源码、Docker 构建定义、问题追踪与版本历史。
- [官方 Docker Compose 部署文件](https://github.com/figranium/browsers/blob/v0.24.0/docker-compose.deploy.yml)：`0.24.0` 版本的上游端口、卷和环境变量契约。
- [官方 Dockerfile](https://github.com/figranium/browsers/blob/v0.24.0/Dockerfile)：多架构构建、Playwright Chromium、Xvfb、x11vnc、noVNC 与入口脚本定义。
- [Figranium 容器镜像包](https://github.com/figranium/browsers/pkgs/container/figranium)：本模板使用的已发布 GHCR 镜像。
- [Figranium v0.24.0 发布页](https://github.com/figranium/browsers/releases/tag/v0.24.0)：与固定镜像摘要对应的版本。
- [Figranium GitHub 问题追踪](https://github.com/figranium/browsers/issues)：上游缺陷报告、支持请求与排障讨论。

## 实现细节

**架构组件：**

- **Template CR（`Template/figranium`）**：定义 Figranium 标题、官网、GitHub 仓库、中英文描述、图标、官网截图、README 链接、`tool` 分类，以及自动生成的 `app_name` 与 `app_host` 默认值。模板不声明用户输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：固定运行一个副本，`revisionHistoryLimit: 1`，`serviceName` 与生成的应用名一致，Launchpad 最小和最大副本注解均为 `1`。Pod 禁用 ServiceAccount token 挂载，设置 `terminationGracePeriodSeconds: 30`，使用 `RuntimeDefault` seccomp，并以 UID/GID `1000:1000`、`fsGroup: 1000` 和 `fsGroupChangePolicy: OnRootMismatch` 运行。
- **Figranium 主容器（`${{ defaults.app_name }}`）**：运行固定镜像 `ghcr.io/figranium/figranium:0.24.0@sha256:3d8caef907374f9465bae73dac2219ebbbe508e2f4055096bbdb6292082fd0f1`，使用 `imagePullPolicy: IfNotPresent`、`allowPrivilegeEscalation: false`，并移除全部 Linux capabilities。它在命名端口 `http` 的 `11345/tcp` 上提供 Web 应用和 API。
- **共享应用数据卷（`vn-appvn-data`）**：`volumeClaimTemplates` 条目请求 `1Gi` ReadWriteOnce 卷，使用 `openebs-backup`，同时挂载到 `/app/data` 和 `/app/src/data`。双挂载让两个运行时路径共享同一个 UID `1000` 可写卷，用于保存用户、会话、API Key、Task、执行记录、调度、Cabinets 和配置。
- **抓取文件卷（`vn-appvn-publicvn-captures` 与 `vn-appvn-srcvn-publicvn-captures`）**：两个独立的 `1Gi` ReadWriteOnce 卷使用 `openebs-backup`，分别挂载到 `/app/public/captures` 和 `/app/src/public/captures`，在 Pod 替换后保留截图与下载文件。
- **共享内存卷（`vn-devvn-shm`）**：独立的 `1Gi` ReadWriteOnce 卷挂载到 `/dev/shm`，为 Chromium 与任务渲染提供共享内存，不使用 `emptyDir`。
- **内置浏览器栈**：镜像在显示 `:99` 启动 Xvfb，在仅本地的 `5900` 和 `5901` 端口启动 x11vnc，并在内部端口 `54311` 与 `54312` 启动两个 websockify/noVNC 监听器。Node 服务端验证升级请求，并将同源 `/websockify` 与 `/websockify-low` 路由代理到这些内部监听器。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 以命名端口 `http` 暴露 `80/tcp`，转发到容器 `11345/tcp`，带有匹配的 `app` 与 `cloud.sealos.io/app-deploy-manager` 标签。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过托管通配符 TLS Secret 发布 `https://<app_host>.<Sealos 域名>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体上限、64k 请求与代理缓冲区、HTTP/1.1 代理、流式响应关闭缓冲、300 秒读写超时，以及对 JS、CSS、GIF、JPEG 与 PNG 资源的 30 天缓存规则。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：名为 `Figranium` 的 `link` App 从 Launchpad、Sealos Desktop 和 Canvas 打开生成的 HTTPS 根地址。
- **运行资源清单**：一个 Template CR、一个包含单个容器的 StatefulSet、四个 `1Gi` ReadWriteOnce PVC、一个 ClusterIP Service、一个 TLS Ingress 和一个 App 入口。模板不创建初始化容器、边车容器、Job、ConfigMap、Secret、数据库集群、Redis 服务或对象存储桶。

**配置：**

- **镜像与监听端口**：`ghcr.io/figranium/figranium:0.24.0@sha256:3d8caef907374f9465bae73dac2219ebbbe508e2f4055096bbdb6292082fd0f1`，`imagePullPolicy: IfNotPresent`。`NODE_ENV=production`、`HOST=0.0.0.0`、`PORT=11345` 将 Node 服务绑定到容器端口；Service 将 `80` 映射到命名端口 `http`。
- **公网主机与 TLS**：Ingress 主机为 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，使用 `secretName: ${{ SEALOS_CERT_SECRET_NAME }}`。App 入口打开 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。默认值为应用名与主机标签生成 `figranium-${{ random(8) }}`。
- **代理与会话设置**：`TRUST_PROXY=1` 让 Express 信任 Sealos 转发头，用于安全 Cookie 和公网主机处理。`SESSION_COOKIE_SECURE=1` 将会话 Cookie 标记为 `HttpOnly`、`Secure` 和 `SameSite=Strict`；`TZ=UTC` 设置容器时区，`FIGRANIUM_TELEMETRY_ENABLED=false` 禁用匿名产品遥测。
- **持久化应用数据**：`/app/data` 是主 `DATA_DIR`，保存 `users.json`、`session_secret.txt`、`sessions/`、`api_keys.json`、`tasks.json`、`executions.json`、`execution-results/`、`cabinets/`、Cookie 状态、代理、凭据和界面设置。同一个 `vn-appvn-data` 卷挂载到 `/app/src/data`，使按 `/app/src` 相对路径解析的数据写入同一个 UID `1000` PersistentVolume。
- **抓取文件与 Chromium 共享内存**：`/app/public/captures` 与 `/app/src/public/captures` 位于独立 `1Gi` 卷上，保存截图与下载文件，并通过需认证的抓取文件路由提供。`/dev/shm` 是独立 `1Gi` 卷，满足容器内存上限下 Chromium 的共享内存需求。
- **首次启动与账号模型**：全新部署时，`GET /api/auth/check-setup` 返回 `setupRequired: true`，界面显示 **Create Account** 初始化页面。首个提交到 `POST /api/auth/setup` 的请求会创建唯一的本地管理员，填写名称、有效邮箱以及 8-128 个字符的密码，在 `/app/data/users.json` 中保存 bcrypt 哈希，轮换会话并登录浏览器。后续初始化请求返回 HTTP `403 ALREADY_SETUP`；之后访问 `/login` 并使用 `POST /api/auth/login`。模板没有默认凭据。
- **会话与可选双因素认证**：会话保存在 `/app/data/sessions`，使用自动生成并持久化的 `session_secret.txt` 签名，Cookie 有效期为滚动的七天。设置中可以启用基于认证器的双因素认证并生成一次性恢复码。应用没有邮件密码重置流程；恢复需要恢复码，或由运维方从备份恢复或替换 `/app/data/users.json`。
- **API Key 与响应契约**：**Settings → API Keys** 可创建具名密钥，选择 `tasks:read`、`tasks:run` 或 `tasks:manage` 权限以及可选 Task 白名单；密钥在静态存储中哈希保存，明文仅显示一次。客户端发送 `x-api-key: <key>` 或 `Authorization: Bearer <key>`。`GET /api/tasks` 支持会话或 API Key，两者都无效时返回 HTTP `401 {"error":"INVALID_API_KEY"}`；未知 API 路由返回 HTTP `404 {"error":"API_NOT_FOUND"}`。`GET /api/health` 为公开健康检查，返回版本 `0.24.0`、存储模式、执行保护状态和验证码状态。
- **资源保护与排队**：内置资源监控器读取 cgroup 内存；当可用内存低于 `max(RESOURCE_MEMORY_RESERVE_MB, 15% of limit)`（默认保留 `512Mi`），或归一化 CPU 负载达到 `RESOURCE_CPU_THRESHOLD=0.9` 时，会暂停获取执行槽位。超额执行进入 FIFO 队列，队列上限 `MAX_EXECUTION_QUEUE=50`，等待超时 `EXECUTION_QUEUE_TIMEOUT_MS=600000`（10 分钟）。因此 `512Mi` Pod 会永久显示 `Busy` 并让 Task 持续排队：默认 `512Mi` 保留值等于全部内存上限。
- **健康探针**：启动、就绪和存活探针均调用命名端口 `http` 上的 `GET /api/health`。启动探针每 5 秒执行一次，超时 3 秒，失败阈值 `60`；就绪探针每 5 秒执行一次，失败阈值 `3`；存活探针每 30 秒执行一次，超时 5 秒，失败阈值 `3`。
- **安全上下文与存储模式**：Pod 以 UID/GID `1000:1000` 非 root 运行，移除全部 Linux capabilities，禁止提权并禁用 ServiceAccount token 挂载。模板保持 `DB_TYPE` 未设置，因此 Figranium 使用 `/app/data` 上的内置磁盘存储；上游文档中的可选 PostgreSQL 或外部集成未在本模板启用。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Figranium 主容器 | 400m | 4 | 102Mi | 1024Mi | 4 x 1Gi ReadWriteOnce：共享 `/app/data` 与 `/app/src/data`、`/app/public/captures`、`/app/src/public/captures`、`/dev/shm` |

2026-12-19 的 Sealos 线上调优在 `1024Mi` 内存下分别测试 CPU 档位。`500m` CPU 上限出现 `148/204` 个 CFS 周期限流（`72.55%`），未通过。`1` CPU / `1024Mi` 峰值达到 `1.0307` 核 CPU 与 `557.91Mi` 内存，CFS 限流 `36.73%`，未通过。`2` CPU / `1024Mi` 峰值为 `1.5934` 核（占上限 `79.7%`）与 `568.24Mi` 内存，CFS 限流 `6.77%`，超过 70% CPU 使用上限。`3` CPU / `1024Mi` 峰值为 `2.6258` 核（`87.5%`）与 `561.4Mi` 内存，CFS 限流 `3.39%`，同样超过上限。`4` CPU / `512Mi` 的 Pod 可以启动并完成首个用户初始化，但可用内存始终无法超过 `512Mi` 保留值，资源监控持续为 `Busy`，Task 一直排队。

最终 `4` CPU / `1024Mi` 配置通过冷启动、首个管理员初始化、两个已保存 Task 执行、有头 noVNC 渲染、API 正向与负向检查，以及替换 Pod 后账号、Task、执行记录和会话的持久化验证。其 135.59 秒证据采集 70 个样本，CPU 峰值 `2.2464` 核（上限 `56.2%`），内存峰值 `559.75Mi`，CFS 限流 `9/1147`（`0.78%`），零 OOM、零重启，所有样本均 Ready。请求值遵循 Sealos 资源阶梯，设置为 `400m` CPU 与 `102Mi` 内存。

## 为什么在 Sealos 上部署 Figranium？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，为私有浏览器自动化工作区提供计算、存储、网络与运维能力：

- **一键部署**：在 [Sealos](https://sealos.io) 上通过单个模板创建 StatefulSet、四个持久化卷、Service、TLS Ingress 和 App 入口。
- **托管 Kubernetes 基础**：在 Canvas 中查看 StatefulSet 状态、Pod、PVC、事件、日志、Service 与 Ingress，同时将浏览器运行环境隔离在单个 Pod 中。
- **持久化自动化状态**：通过专用 ReadWriteOnce 卷在 Pod 重启后保留管理员、会话、API Key、Task、执行历史、Cabinets 与抓取文件。
- **自动公网 HTTPS 与 WebSocket**：通过 Ingress 获得带证书的主机名，支持 TLS Cookie、同源 API 调用，并通过已认证的 `/websockify` 访问有头 Chrome，无需公开 VNC 端口。
- **按量付费资源**：从实测的 `400m / 102Mi` 请求配置起步，为 Chromium 与 Task 执行提供已验证的 `4` CPU 与 `1024Mi` 上限。
- **Canvas、AI 对话与资源卡片**：在一个控制台中查看资源压力、浏览器日志，并随自动化负载交互式调整 CPU、内存或存储。

## 部署指南

1. 打开 [Figranium 模板](https://sealos.io/products/app-store/figranium) 并点击 **Deploy Now（立即部署）**。
2. 确认生成的应用名与公网主机，保持默认值并提交部署。
3. 镜像可用时，典型部署会在 2-3 分钟内完成。在 Canvas 中查看 StatefulSet、Pod、四个 PVC、Service、Ingress 与 App 资源。
4. 等待 Pod 显示 `1/1 Running` 且重启次数为零，并确认四个 PVC 均为 `Bound`。`vn-appvn-data` 同时挂载到 `/app/data` 与 `/app/src/data`，两个抓取文件卷和 `/dev/shm` 卷也必须绑定完成。
5. 打开生成的 HTTPS 地址或点击 Figranium 应用卡片。首次访问时完成 **Create Account**，填写管理员名称、邮箱和至少 8 个字符的密码。
6. 打开 Dashboard，新建 Agent 模式 Task，添加指向目标站点的 `navigate` 动作，并添加 `get_content` 或 `wait_selector`，保存并运行。确认 **Executions** 中显示 `outcome=success` 的执行结果。
7. 打开有头浏览器会话，等待内置查看器通过 `/websockify` 加载，并确认远程 Chromium 画面在应用内正常渲染。保持内部端口 `54311` 与 `54312` 私密。
8. 打开 **Settings → API Keys**，创建最小权限密钥，立即保存一次性显示的 secret，并测试认证与未认证 API 调用。确认未认证 `GET /api/tasks` 返回 HTTP `401`，不存在的 `/api/auth/does-not-exist` 路由返回 HTTP `404`。
9. 删除 Pod 或将 StatefulSet 重新调整为一个副本，确认账号、Task、Executions 和会话仍可从持久化卷中读取。
10. 检查 Pod 日志中的持续就绪、API 错误或 OOM 事件，然后清理临时 Task、抓取文件、API Key 和未使用的测试部署。

## 登录与首次管理员初始化

公网入口为 `https://<app_host>.<Sealos 域名>/`。Figranium 不提供预置管理员、默认密码、演示账号或部署时凭据输入。首位访问者在初始化阶段创建本地管理员，后续访问者在登录页登录。

1. 打开公网 HTTPS 地址。SPA 调用 `GET /api/auth/me` 与 `GET /api/auth/check-setup`。当 `/app/data/users.json` 中没有账号时，页面显示 **Create Account** 初始化界面。
2. 输入显示名称、有效邮箱、8-128 个字符的密码及确认密码，然后点击 **Create Account**。浏览器提交 `POST /api/auth/setup`，服务端以 12 轮 bcrypt 哈希创建管理员、轮换会话并进入 Dashboard。
3. 确认 `GET /api/auth/me` 返回已认证会话。首个账号创建后，`POST /api/auth/setup` 返回 HTTP `403 {"error":"ALREADY_SETUP"}`，`/signup` 重定向到 `/login`。
4. 之后访问 `/login`，输入 **Email** 与 **Password** 并点击 **Authenticate**，浏览器提交 `POST /api/auth/login`。会话保存在 `/app/data/sessions`，Cookie 为 HttpOnly/Secure/SameSite=Strict，并在活跃期间滚动保持七天。
5. 如需更高安全性，可在 **Settings** 启用双因素认证。启用流程返回 TOTP secret 与 `otpauth://` URI，验证 6 位代码后才正式启用，并一次性显示恢复码。
6. 应用没有自助邮件密码重置。管理员密码丢失时，如已启用 2FA，可使用保存的恢复码；也可以从备份恢复 `/app/data/users.json`，或由运维方删除 PVC 中的账号记录，使应用回到首次初始化状态。bcrypt 密码哈希无法反向还原。请备份 PVC 并妥善保存恢复码。
7. 如需 API 访问，打开 **Settings → API Keys** 并点击 **Create API key**。填写名称，选择最小权限级别（`tasks:read`、`tasks:run` 或 `tasks:manage`）以及可选 Task 限制。密钥只显示一次并哈希保存，请立即复制。

## 使用 Figranium

### Task、执行与 Cabinets

侧边栏包含 **Dashboard**、**Templates**、**Executions**、**Vault**、**Cabinets** 和 **Settings**。Agent 模式 Task 可组合浏览器动作、控制流、变量与提取步骤；Scrape 模式 Task 使用轻量 HTTP 请求。保存 Task 后可从编辑器或 API 运行，并在 **Executions** 中查看历史、截图与步骤结果。**Cabinets** 在持久化数据目录中保存下载文件与上传输入。

线上验证中，一个 Agent 模式 Task 使用 `navigate`、`get_content`、点击 `/projects` 和等待 `h1`。两次执行 `run_1797630836068_214` 与 `run_1797630842357_964` 均以 `outcome=success` 完成并到达 `https://figranium.dev/projects`。删除并重建 Pod 后，同一账号、Task、执行历史和浏览器会话仍然存在。

### 有头浏览器查看器

Figranium 内置查看器通过 x11vnc 与 websockify 连接 Xvfb。在应用中打开有头会话并使用内置查看器，客户端依托已登录会话和短时一次性票据通过 `wss://<app-host>.<Sealos 域名>/websockify` 建立升级连接。不要公开容器端口 `54311` 或 `54312`，也不要尝试直接连接 `5900` 端口的 VNC。线上验证中，查看器通过同一 HTTPS 主机名显示了真实的 `figranium.dev` Chromium 会话。

### API 访问

通过 HTTPS 使用作用域 API Key。同源界面使用会话 Cookie，外部客户端发送 `x-api-key` 或 `Authorization: Bearer`：

```bash
BASE=https://<app-host>.<Sealos 域名>
API_KEY=<secret-from-settings>
TASK_ID=<task-id>

curl -fsS "$BASE/api/health"
curl -fsS "$BASE/api/tasks" \
  -H "Authorization: Bearer $API_KEY"
curl -fsS -X POST "$BASE/api/tasks/$TASK_ID/api" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"variables":{"query":"books"}}'
curl -fsS "$BASE/api/executions/list" \
  -H "Authorization: Bearer $API_KEY"
```

`POST /api/tasks/<id>/api` 使用 `{$query}` 等运行时变量排队执行已保存 Task；`GET /api/executions/list` 返回该密钥可见的执行摘要。负向验证确认未认证 `GET /api/tasks` 返回 HTTP `401 {"error":"INVALID_API_KEY"}`，未知 API 路由返回 HTTP `404 {"error":"API_NOT_FOUND"}`；作用域权限不足返回 HTTP `403`。

### 调度

应用内置调度器。可在可视化模式中配置周期、每小时、每日、每周或每月运行，也可在 Advanced 模式使用 5 字段 cron 表达式。调度信息与 Task 元数据一起保存在 `/app/data`，并可通过 Task 界面或 `/api/schedules` 路由查看。定时任务运行期间需要保持单个 Pod 运行；把工作负载缩容到零会暂停全部调度。

## 存储与持久化

全部权威服务端状态保存在四个模板卷上。`vn-appvn-data` 是单个 `1Gi` ReadWriteOnce 卷，同时挂载到 `/app/data` 与 `/app/src/data`，保存 `/app/data/users.json`、`/app/data/sessions`、`/app/data/tasks.json`、`/app/data/executions.json`、`/app/data/execution-results`、`/app/data/cabinets`、API Key、Cookie、凭据和设置。把同一卷挂载到 `/app/src/data` 可使两套路径约定落在同一个 UID `1000` 卷上，避免权限漂移。

`vn-appvn-publicvn-captures` 与 `vn-appvn-srcvn-publicvn-captures` 分别在 `/app/public/captures` 和 `/app/src/public/captures` 提供 `1Gi`，用于截图与下载文件。`vn-devvn-shm` 在 `/dev/shm` 提供 `1Gi` 给 Chromium 使用。删除 StatefulSet 或 Pod 不会删除 StatefulSet 创建的 PVC；显式删除 PVC 会永久清除其中数据。

默认存储后端是 `/app/data` 下的磁盘 JSON。上游文档中的可选 PostgreSQL 可通过 `DB_TYPE` 与 `DB_*` 环境变量配置，但本模板不启用也不创建数据库集群。冷备份时，将 StatefulSet 缩容到零，快照或归档全部四个卷，再恢复运行。若需扩容数据存储，可在 StorageClass 支持卷扩展时调整 PVC 大小，或配置更大的卷并在重建工作负载前复制数据。卷接近容量时清理旧抓取文件、执行结果和 Cabinet 文件。

## 扩缩容

本模板通过 `spec.replicas: 1` 以及 Launchpad 最小和最大副本注解将 StatefulSet 固定为单副本。多个副本无法安全共享 ReadWriteOnce 卷、本地 JSON 文件、进程内执行队列、调度器、Xvfb 显示和 VNC 密码文件。需要更多容量时，应部署具有独立卷和主机名的 Figranium 实例。

可在 Canvas 的资源卡片或通过 `kubectl set resources statefulset/<app-name>` 进行纵向扩容。每次只调整一个 Sealos 资源阶梯档位。已验证基线为 `400m` CPU 与 `102Mi` 内存请求、`4` CPU 与 `1024Mi` 内存上限。低于 `4` 的 CPU 档位在 Chromium 冷启动和 Task 执行期间会超过 70% 使用上限或出现严重限流；`512Mi` 内存上限会永久触发 `512Mi` 内存保留守护，使执行持续排队。每次调整后，都应重新执行冷启动、首次登录验证、两个代表性 Task 执行、有头查看器检查、日志检查、OOM 与重启检查，以及 60 秒稳定性窗口。

存储随四个 `1Gi` 卷增长。`/app/data` 或抓取文件卷接近满载时，删除未使用的抓取文件与 Cabinet 条目、缩短保留周期或迁移执行输出。若需横向吞吐，可运行多个独立单副本实例并使用不同主机名，再将外部任务路由到对应 API 地址。模板不提供水平 Pod 自动扩缩器。

## 故障排查

### Task 一直排队，健康检查显示 Busy

当可用 cgroup 内存低于默认 `512Mi` 或 `15%` 保留值，或归一化 CPU 负载达到 `0.9` 时，Figranium 会暂停获取执行槽位。在 `512Mi` 内存上限下，`max(512Mi, 15%)` 等于全部上限，因此可用内存始终低于保留值，Pod 永久处于 `Busy`。请将内存提高到至少 `1024Mi`，并为 Chromium 保留 `4` CPU 上限；在 `1024Mi` 下，最终实测内存使用约 `560Mi`，零 OOM。

```bash
kubectl -n <namespace> get pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].state}'
kubectl -n <namespace> top pod <pod-name>
curl -fsS https://<app-host>.<Sealos 域名>/api/health
```

确认 `protection` 块显示 `pressure: "Normal"`、`maxConcurrent` 至少为 `1`，并且 `queued` 能逐步清空。如果触发条件是 CPU 负载，应减少并发 Task 或将 CPU 上限提高一个阶梯档位。

### 有头查看器无法连接或 WebSocket 升级失败

请在已登录状态下从 Figranium 界面通过同一 `https://<app-host>.<Sealos 域名>` 源打开查看器。查看器需要会话 Cookie、有效的一次性查看票据、`SESSION_COOKIE_SECURE=1` 和 `TRUST_PROXY=1`；`wss://.../websockify` 与 `wss://.../websockify-low` 通过 `11345` 端口代理。容器端口 `54311`、`54312` 以及仅本地的 x11vnc 端口 `5900`、`5901` 均有意保持不公开。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
kubectl -n <namespace> exec <pod-name> -c <app-name> -- sh -lc 'ss -lntp 2>/dev/null || netstat -lntp 2>/dev/null'
```

确认 Ingress 保持 HTTP/1.1、关闭代理缓冲并设置 300 秒 WebSocket 超时。若 Sealos 前面的代理会改写 `Host`，需一致传递原始主机与 HTTPS 头信息，使同源检查与查看票据保持有效。

### 登录循环、API 返回 401 或初始化被拒绝

会话 Cookie 带 `Secure` 属性，需要 HTTPS；明文 HTTP 访问无法保持已登录会话。受保护路由缺失或使用无效 API Key 时返回 HTTP `401 {"error":"INVALID_API_KEY"}`，未知 API 路由返回 HTTP `404 {"error":"API_NOT_FOUND"}`。首个账号存在后，`POST /api/auth/setup` 返回 HTTP `403 ALREADY_SETUP`。

```bash
curl -i https://<app-host>.<Sealos 域名>/api/tasks
curl -fsS https://<app-host>.<Sealos 域名>/api/auth/me
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

API 客户端使用 `Authorization: Bearer <api-key>` 或 `x-api-key: <api-key>`；密钥丢失时，在 **Settings → API Keys** 创建新密钥，并在不再需要时删除旧密钥以撤销访问。

### Pod 替换后账号、Task 或图标消失

确认四个 PVC 均为 `Bound`，且 `vn-appvn-data` 同时挂载到 `/app/data` 与 `/app/src/data`。容器必须以 UID/GID `1000` 与 `fsGroup: 1000` 运行；修改这些值或移除任意一个挂载点，都可能让 `/app/src/data` 回退到非持久化容器路径。检查事件与存储状态：

```bash
kubectl -n <namespace> get pvc
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> logs <pod-name> -c <app-name> --previous
```

数据被删除时，从 PVC 快照或备份恢复。删除 PVC 后其中数据无法恢复。

### Chromium 启动、截图或共享内存失败

Chromium 需要 `/dev/shm` 容量。模板将独立的 `1Gi` 卷挂载到 `/dev/shm`，不使用 `emptyDir`，同时以 UID/GID `1000` 运行并移除全部 capabilities。如果 Task 日志出现 `Failed to launch browser`、共享内存错误或空截图，请确认 `vn-devvn-shm` 卷处于 `Bound` 且已挂载，检查 Pod 事件中是否存在 OOMKilled 或驱逐状态，并在检查资源守护后提高内存。不要添加 `SYS_ADMIN` 或允许提权。

### 首次探针失败或 Pod 在启动期间重启

容器使用 `GET /api/health` 作为启动、就绪和存活探针。启动阶段最多允许 60 次每 5 秒失败的检查。请确认镜像摘要已成功拉取、四个 PVC 已绑定、`11345` 端口已监听，并且 `/api/health` 返回版本 `0.24.0`。如果受限节点上启动较慢，应按阶梯提高一个 CPU 档位后重测，避免无限延长探针窗口。

### 获取帮助

- [Figranium 文档](https://figranium.dev/docs)
- [Figranium GitHub 问题追踪](https://github.com/figranium/browsers/issues)
- [Figranium v0.24.0 发布页](https://github.com/figranium/browsers/releases/tag/v0.24.0)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Figranium 采用 [GNU General Public License v3.0 only](https://github.com/figranium/browsers/blob/v0.24.0/LICENSE)（`GPL-3.0-only`）。上游 Dockerfile 与包元数据均声明 `GPL-3.0-only`；其打包的第三方包、浏览器组件和可选集成分别遵循各自许可证。重新分发镜像或作为网络服务提供前，请审阅仓库许可证与依赖声明。本 Sealos 模板遵循 templates 仓库许可证。
