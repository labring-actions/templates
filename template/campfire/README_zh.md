# 在 Sealos 上部署和托管 Campfire

Campfire 是一款面向 AI 编程代理的自托管协作 Web 平台，支持多代理会话、实时协作、权限投票、会话回放、定时任务、提示词库、环境配置和共享集体智能层。本 Sealos 模板以单副本 StatefulSet 运行 Campfire `v0.4.2`，提供持久化存储、密码保护、自动生成的 HTTPS 访问地址以及专用 WebSocket 路由。

![Campfire 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/campfire/website-screenshot.webp)

## 关于 Campfire 托管

模板创建一个 Campfire StatefulSet、一个挂载到 `/home/campfire/.campfire` 的 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、两个 TLS Ingress 资源和一个 Sealos 应用入口。根路径 Ingress 发布 SPA 和 REST API，`/ws` Ingress 则为浏览器会话、代理进程和内置终端提供长连接 WebSocket。Bun 服务监听端口 `4567`，在同一容器中提供生产前端和 API。

认证由必填输入 `admin_password` 开启，该值以 `CAMPFIRE_PASSWORD` 注入容器。登录页只包含一个密码输入框，没有用户名、电子邮箱、注册表单或预置默认凭据。服务端签发七天有效的会话令牌，保存在 `/home/campfire/.campfire/auth.json`，并保护所有 `/api/*` 路由和 WebSocket 升级请求。模板还会把 `CAMPFIRE_PUBLIC_URL` 设置为生成的 HTTPS 来源，使分享链接、邀请链接、Gallery 卡片和回放链接使用公网 Sealos 地址。

Campfire 会把会话、录制、设置、环境配置、提示词、代理定义、Webhook、Gallery 条目和集体智能数据保存在 `/home/campfire/.campfire`。官方镜像包含 Bun、Campfire 服务端、前端和 WebSocket 桥接层。Claude Code、Codex、Goose、Aider、OpenHands、OpenClaw 和 OpenCode 等代理 CLI 需要单独安装；当会话需要实际执行某个代理 CLI 时，应使用扩展镜像。本模板则忠实部署官方镜像，并提供持久化存储、认证、探针和 WebSocket 支持。

## 常见使用场景

- **私有 AI 工程工作台**：在自托管浏览器工作区中运行编码代理会话，并共享会话历史、提示词库和环境配置。
- **代理协作评审**：邀请协作者或观察者加入实时会话，对高风险工具调用进行权限投票，并保留每一轮的完整回放记录。
- **受治理的代理运维**：把提供商令牌、环境配置、定时任务、Webhook 和权限策略集中到团队自有工作区。
- **会话回放与审计**：将协议流量录制为 JSONL，按不同速度回放会话，从任意早先消息分叉，并检查成本和工具调用历史。
- **低成本持久控制面**：从经过验证的 `100m / 12Mi` 请求和 `1 / 128Mi` 限制起步，同时保留用于持久保存配置与会话状态的 `1Gi` 数据卷。

## Campfire 托管依赖

- 一个可调度单个 Campfire 副本（`1` 核 CPU、`128Mi` 内存）的 Sealos 工作区。
- 一个位于 `openebs-backup` StorageClass 上的 `1Gi` ReadWriteOnce 卷，挂载到 `/home/campfire/.campfire`。
- 一个用于生成 TLS Ingress、WebSocket 连接和 `CAMPFIRE_PUBLIC_URL` 的公网 HTTPS 主机名。主机名和通配符证书由 Sealos 提供。
- 一个支持 WebSocket 的现代浏览器，用于访问 Campfire 界面、会话时间线、协作功能和回放控制。
- Pod 对已配置模型提供商与集成端点的出站 HTTPS 访问能力，例如 Anthropic、OpenAI、OpenRouter、Ollama、GitHub 或 Linear。
- 一个至少 16 位的高强度随机 `admin_password`。通过 `CAMPFIRE_PASSWORD` 环境变量使用时，服务端最低接受 4 位。
- 当需要运行真实代理任务时，还需要一个扩展镜像，其中包含至少一个受支持的代理 CLI 及其 API 或 OAuth 凭据。官方镜像不包含这些 CLI。

### 部署依赖

- [Campfire 官方网站](https://the-campfire.dev/) - 产品概览、功能演示和快速入门。
- [Campfire GitHub 仓库](https://github.com/stretchcloud/campfire) - 源代码、发布版本、Issue 和功能文档。
- [Campfire v0.4.2 README](https://github.com/stretchcloud/campfire/blob/v0.4.2/README.md) - 完整功能参考、认证行为、环境变量和 Docker 指南。
- [官方 Docker Compose 文件](https://github.com/stretchcloud/campfire/blob/v0.4.2/docker-compose.yml) - 单服务拓扑、端口 `4567` 和 `/home/campfire/.campfire` 卷。
- [官方 Dockerfile](https://github.com/stretchcloud/campfire/blob/v0.4.2/Dockerfile) - Bun 生产运行时、非 root 用户、暴露端口和上游 Docker 健康检查。
- [Campfire 安全指南](https://github.com/stretchcloud/campfire/blob/v0.4.2/SECURITY.md) - 认证、密码保护与部署加固建议。
- [Campfire 许可证](https://github.com/stretchcloud/campfire/blob/v0.4.2/LICENSE) - MIT 许可文本。
- [Campfire GitHub Issues](https://github.com/stretchcloud/campfire/issues) - 上游缺陷、代理 CLI 行为和支持请求。

## 实现细节

**架构组件：**

- **Template CR（`Template/campfire`）**：定义标题、官网、仓库、中英文描述、README 链接、图标、截图、自动生成的 `app_name`、自动生成的 `app_host`，以及带简体中文描述的必填输入 `admin_password`。
- **Campfire StatefulSet（`${{ defaults.app_name }}`）**：以单副本运行，设置 `revisionHistoryLimit: 1`、固定的单副本 Launchpad 注解，并包含一个 Campfire 容器。StatefulSet 身份可让 ReadWriteOnce 存储声明保持挂接到稳定的 Pod 身份。
- **应用容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/stretchcloud/campfire:0.4.2@sha256:ef141ff1cde8980af10f076eb5b48ae5193c5798d2e82cb57947e41d9500ced4`，监听 `4567/tcp`，提供构建后的 SPA、REST API 和 WebSocket 桥接层，并把持久化状态保存到 `/home/campfire/.campfire`。
- **持久化卷（`vn-homevn-campfirevn-campfire-${{ defaults.app_name }}-0`）**：名为 `vn-homevn-campfirevn-campfire` 的 `volumeClaimTemplates` 声明从 `openebs-backup` 申请 `1Gi` ReadWriteOnce 存储，挂载到 `/home/campfire/.campfire`，并在应用名不变时跨 Pod 替换保留数据。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 发布 `80/tcp`，把流量转发到容器名为 `http` 的 `4567` 端口。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：把 `https://<app-host>.<Sealos domain>` 发布到 Service，配置托管 TLS、HTTPS 跳转、`32m` 请求体上限、64k 请求和代理缓冲区、HTTP/1.1 上游支持、禁用代理缓冲、300 秒代理读写超时，以及脚本、样式和图片资源的 30 天缓存。
- **WebSocket Ingress（`${{ defaults.app_name }}-ws`）**：在同一 HTTPS 主机上发布 `/ws` 路径，配置 `backend-protocol: WS`、升级请求头、禁用代理缓冲以及 3600 秒读写超时。该 Ingress 承载 `/ws/browser/:sessionId`、`/ws/cli/:sessionId` 和 `/ws/terminal/:terminalId` 流量。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：在 Launchpad 和 Sealos Desktop 中打开自动生成的 HTTPS 地址。
- **运行时清单**：一个 StatefulSet 及其 Pod、一个 `1Gi` PVC、一个 Service、两个 Ingress 资源、一个应用入口和一个用户输入。模板不创建 KubeBlocks 数据库、Redis、消息队列、对象存储桶、初始化容器或后台 Job。

**配置：**

- **镜像与端口**：使用 `ghcr.io/stretchcloud/campfire:0.4.2@sha256:ef141ff1cde8980af10f076eb5b48ae5193c5798d2e82cb57947e41d9500ced4`，`imagePullPolicy: IfNotPresent`。容器监听 `0.0.0.0:4567`。
- **公网路由**：公网 HTTPS 来源访问 Service 的 `80` 端口，再转发到容器名为 `http` 的 `4567` 端口。`/ws` 由专用 WebSocket Ingress 处理，`/` 和 `/api/*` 由根路径 Ingress 处理。
- **运行时变量**：`NODE_ENV=production`、`PORT=4567`、`CAMPFIRE_PASSWORD=${{ inputs.admin_password }}` 和 `CAMPFIRE_PUBLIC_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **管理员输入**：必填输入 `admin_password` 会成为容器的 `CAMPFIRE_PASSWORD`。请使用至少 16 位的高强度随机值；登录端点使用定长时间摘要比较校验密码，并接受已配置的值。模板不包含默认密码。
- **认证边界**：设置 `CAMPFIRE_PASSWORD` 后，所有 `/api/*` 路由都要求 `Authorization: Bearer <token>` 或 `?token=<token>`，WebSocket 升级要求 `?auth_token=<token>` 或 `Authorization` 请求头。`/api/auth/status` 保持公开，供健康探针和登录页读取认证状态。
- **会话令牌**：成功登录会返回随机令牌，并把其 SHA-256 摘要与时间戳保存到 `/home/campfire/.campfire/auth.json`。令牌七天后过期，跨 Pod 替换保留，并在过期或退出登录前持续有效。浏览器把当前令牌保存在 `localStorage`。
- **公网来源**：`CAMPFIRE_PUBLIC_URL` 为分享链接、邀请链接、Gallery 回放地址和由 Webhook 衍生的链接设置生成来源。请让它与 `defaults.app_host` 及 `SEALOS_CLOUD_DOMAIN` 保持一致。
- **持久化布局**：`/home/campfire/.campfire` 保存 `auth.json`、`sessions/`、`recordings/`、`envs/`、提示词、设置、代理配置、Webhook、Gallery 状态以及 `memory/lancedb` 集体智能数据。容器没有其他持久化挂载。
- **健康探针**：启动、就绪和存活探针都调用命名 `http` 端口上的 `GET /api/auth/status`。启动探针每 5 秒运行、失败阈值 `60`（300 秒窗口）；就绪探针每 10 秒运行、阈值 `6`；存活探针每 30 秒运行、阈值 `3`。该端点返回 HTTP `200` 以及 `enabled`、`hasPassword`、`activeSessions` 和 `isLoggedIn`。
- **上游健康检查差异**：官方 Dockerfile 使用 `GET /api/sessions` 作为 Docker `HEALTHCHECK`。启用密码认证后，该端点在没有 Bearer 令牌时返回 HTTP `401`。本模板的 Kubernetes 探针使用 `/api/auth/status`，因此可以在保持密码保护的同时正常工作。
- **录制行为**：协议录制默认启用（`CAMPFIRE_RECORD=1`），把 JSONL 文件写入 `/home/campfire/.campfire/recordings`，并在达到 `100000` 行时自动轮转（`CAMPFIRE_RECORDINGS_MAX_LINES`）。
- **限流策略**：`/api/*` 响应包含 `X-RateLimit-Limit`、`X-RateLimit-Remaining` 和 `X-RateLimit-Reset`。默认策略允许每个 `60` 秒窗口 `120` 次请求（`CAMPFIRE_RATE_LIMIT_MAX`、`CAMPFIRE_RATE_LIMIT_WINDOW_MS`），超过后返回 HTTP `429` 和 `Retry-After`。
- **运行身份**：Pod 以非 root UID/GID/fsGroup `999` 运行，设置 `fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`allowPrivilegeEscalation: false`，移除全部 Linux capabilities，并设置 `automountServiceAccountToken: false`。
- **代理 CLI 边界**：官方生产镜像安装 Bun 和 Campfire 依赖，代理 CLI 二进制需要外部提供。在提供受支持 CLI 与凭据之前，实时会话显示 `Disconnected`，日志提示 `[cli-launcher] Binary "claude" not found in PATH`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Campfire StatefulSet | 100m | 1 | 12Mi | 128Mi | 1Gi ReadWriteOnce |

2026-12-18 的 Sealos 线上验证从干净的滚动部署开始实测资源档位。`200m / 128Mi` 档位因冷启动 CFS 限流达到 `51.85%`（`14/27` 个周期）而未通过 CPU 余量要求。`500m / 128Mi` 档位完成了全部操作，零 OOM Kill，内存峰值 `26.4Mi`，但不同新滚动实例的冷启动限流在 `7.14%` 到 `23.08%` 之间波动，最终模板运行未达到 10% 门槛。选定的 `1` 核 CPU / `128Mi` 内存档位（请求 `100m / 12Mi`）在已绑定卷上用时 `8.3s` 就绪，冷启动 CFS 限流 `0%`（`0/9`），窗口内限流 `0%`（`0/301`），采样 CPU 峰值 `0.0391` 核，内存峰值 `28.1Mi`，在冷启动、操作和 72 秒稳定窗内通过登录、错误密码 `401`、提示词创建/删除、环境配置创建/删除、设置与认证会话检查，最终零 OOM Kill、零重启。此前 `500m / 256Mi` 档位的内存稳定在 `28Mi` 附近，稳态限流同样为零，说明内存需求较低，可靠的冷启动主要由 CPU 余量保障。

## 为什么在 Sealos 上部署 Campfire？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管 Campfire 控制面提供计算、持久存储、公网 HTTPS 和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久卷声明、Service、根路径与 WebSocket Ingress 资源以及应用入口。
- **托管 Kubernetes 基础**：由 Sealos 处理 StatefulSet 滚动状态、PVC 绑定、Service 端点、Ingress TLS 和 Pod 恢复。
- **默认公网 HTTPS 与 WebSocket 访问**：使用自动生成的主机名和证书访问 SPA、API、协作邀请和长连接代理。
- **持久化存储**：把会话、录制、提示词、环境配置、提供商设置和认证数据库保存在跨 Pod 替换保留的 `1Gi` 声明中。
- **按量使用资源**：从经过验证的 `100m / 12Mi` 请求和 `1 / 128Mi` 上限配置起步，在代理负载或会话保留期增长时提高 CPU、内存或存储。
- **Canvas 与 AI 对话**：在同一 Sealos 工作区中查看 StatefulSet 状态、Pod、日志、事件、PVC、Service 端点以及两个 Ingress 资源。

## 部署指南

1. 打开 [Campfire 模板](https://sealos.io/products/app-store/campfire) 并点击 **Deploy Now**。
2. 保留自动生成的应用名和公网主机，输入至少 16 位的高强度随机 `admin_password`，然后提交部署。
3. 典型部署会在 2-3 分钟内完成。首次部署包含镜像拉取和卷绑定；请在 Canvas 中查看 StatefulSet、Pod、PVC、Service、两个 Ingress 和 App 资源。
4. 等待 StatefulSet Pod 显示 `1/1 Running` 且重启次数为零，并且 `1Gi` 声明显示 `Bound`。
5. 打开应用卡片或自动生成的 HTTPS 地址。在 **Enter password to continue** 页面输入部署时提供的 `admin_password`，然后点击 **Sign In**。
6. 如果出现 **Campfire setup wizard**，可以完成 **Get Started**，也可以点击 **Skip setup — I'll configure later in Settings**。使用扩展代理镜像时，在 **Settings → Providers** 中添加 Claude、OpenAI 或 Anthropic 令牌。
7. 在左侧导航打开 **Prompts**，点击 **+ New Prompt** 保存一条提示词，确认它出现在 Prompt Library。打开 **Settings → Environments → Manage**，点击 **New Profile** 创建一个含单个变量的配置，并确认该配置出现。
8. 打开 **New Session** 并确认会话面板和 WebSocket 连接。默认官方镜像会在日志中提示 `[cli-launcher] Binary "claude" not found in PATH` 并显示 `Disconnected`，因为镜像中没有代理 CLI；需要实际执行代理时，请使用安装了至少一个受支持 CLI 及其凭据的扩展镜像。
9. 使用同一应用名替换 Pod，确认恢复后已认证的浏览器会话、提示词、环境配置和已保存会话仍然存在。
10. 执行下方的健康与权限检查，然后检查 Pod 日志是否存在持续 traceback 或崩溃循环。
11. 在保存生产数据前，确认 `1Gi` 声明健康并建立备份流程。

## 登录与访问

公网入口为 `https://<app-host>.<Sealos domain>/`。首次进入页面显示 **Campfire** 与 **Enter password to continue**。凭据来自必填输入 `admin_password`，并以 `CAMPFIRE_PASSWORD` 注入容器。模板不提供默认凭据、用户名输入框、账号注册或邮件找回流程。

1. 打开自动生成的 HTTPS 地址。
2. 输入部署时提供的准确 `admin_password` 值，然后点击 **Sign In**。
3. 密码正确时返回会话令牌并进入 Campfire 工作区；密码错误时停留在登录页并显示 **Invalid password** 及 HTTP `401`。
4. 如果出现设置向导，点击 **Get Started** 配置初始提供商，或点击 **Skip setup — I'll configure later in Settings** 继续。
5. 使用侧边栏访问新会话、提示词、环境配置、Gallery、Webhook、录制、代理以及路由或集体功能。浏览器把令牌保存在 `localStorage`，并随 API 和 WebSocket 请求一并发送。

如需轮换密码，请更新 `admin_password` 输入或 StatefulSet 的 `CAMPFIRE_PASSWORD` 环境变量，然后重启 Pod。`CAMPFIRE_PASSWORD` 优先于保存在 `auth.json` 中的密码，因此环境变量值是本模板实际生效的登录密码。已有七天令牌会继续保存在 `auth.json` 中直到过期；需要立即撤销时，请退出登录、清除活动会话或替换 `auth.json` 中的会话列表。

服务端还会在 `/home/campfire/.campfire/auth.json` 中保存最近一次认证配置。由于环境变量优先，在 Settings 的 Security 标签页修改设置无法覆盖 `CAMPFIRE_PASSWORD`。请通过部署输入和 Pod 重启轮换密码，并把环境变量值保存在密码管理器中。如果密码遗失，请更新 StatefulSet 中的 `CAMPFIRE_PASSWORD` 或使用新的 `admin_password` 重新部署，然后重启 Pod。

## 使用 Campfire

### 会话、代理后端与 WebSocket 协作

首页提供 **New Session**，可选择后端、模型、工作目录、权限模式和环境配置。容器中存在代理 CLI 时，浏览器与 CLI WebSocket 分别连接到 `/ws/browser/:sessionId` 和 `/ws/cli/:sessionId`，内置终端使用 `/ws/terminal/:terminalId`。线上验证确认浏览器 WebSocket 通过 `/ws` Ingress 以 `role=owner` 成功连接。

官方镜像有意不包含代理 CLI。上游文档列出了七个受支持后端：Claude Code、Codex、Goose、Aider、OpenHands、OpenClaw 和 OpenCode。要在 Sealos 上运行实时会话，请基于 `ghcr.io/stretchcloud/campfire:0.4.2` 构建扩展镜像，安装目标后端所需的 CLI 包，并把 API 密钥、OAuth 令牌或模型端点配置保存在部署环境变量或 Settings → Providers 中。请确保代理二进制位于 UID `999` 可访问的 `PATH` 中。

Campfire 把协议流量录制为 `/home/campfire/.campfire/recordings` 下的 JSONL 文件，支持多倍速回放，并可从较早消息分叉会话。协作邀请沿用上游的 `/#/join/<token>` 路由；有效邀请令牌会授予协作者或观察者角色，并在邀请有效期内为该会话绕过主密码。

### 提示词库与环境配置

**Prompt Library** 可全局或按项目保存可复用提示词。线上验证中，**+ New Prompt** 保存了 `Sealos QA Prompt`，在 Pod 替换后仍显示其全局范围和内容。编辑器可通过 `@` 插入已保存提示词。

**Settings → Environments** 保存供新会话使用的命名环境变量集合。线上验证中，**New Profile** 创建了包含 `SEALOS_QA_MODE=persisted` 的 `Sealos QA` 配置；该配置在 Pod 替换后仍然存在。当变量名重叠时，环境配置会覆盖 Settings 中保存的提供商令牌。

### 设置、提供商与 API 密钥

Settings 工作区包含 General、Providers、API Keys、Memory、Security、Notifications、Appearance 和 Updates 标签页。**Providers** 会把 Claude Code OAuth 令牌、OpenAI API 密钥和 Anthropic API 密钥注入匹配的代理会话。**API Keys** 保存用于自动命名会话的 OpenRouter 密钥和用于 Gallery 发布的可选 Moltbook 密钥。**Security** 显示认证状态和活动会话数量；在本模板中，`CAMPFIRE_PASSWORD` 始终是权威来源。

数据工具包含 **Environments**、**Scheduled**、**Gallery**、**Webhooks** 和 **Recordings**。配置工具包含 **Adapters**、**Commands**、**Agents**、**Prompts**、**Skills**、**Integrations**、**Memory**、**Router**、**Collective** 和 **ClawHub**。这些页面无需代理 CLI 即可加载，适合在接入支持代理的镜像前完成实例配置。

### 健康与运维检查

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/auth/status
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/sessions
curl -s -X POST https://<app-host>.<Sealos domain>/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"password":"<admin_password>"}'
```

`GET /api/auth/status` 返回 HTTP `200`，并包含 `"enabled":true` 和 `"hasPassword":true`。未认证的 `GET /api/sessions` 返回 HTTP `401`。正确的 `POST /api/auth/login` 返回 HTTP `200` 和令牌，错误密码返回 HTTP `401`。把令牌作为 `Authorization: Bearer <token>` 用于 API 调用，并在 WebSocket URL 中使用 `?auth_token=<token>`。

使用以下命令检查集群状态和日志：

```bash
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

健康的启动日志包含会话持久化、录制初始化、`Server running on http://localhost:4567`、CLI 与浏览器 WebSocket 路由，以及来自 `/api/auth/status` 的探针响应。支持代理的部署还会显示所选后端二进制启动；默认镜像在会话请求 Claude 时会显示 `Binary "claude" not found in PATH`。

## 数据持久化与备份

全部持久状态都保存在 `1Gi` ReadWriteOnce PVC 上的 `/home/campfire/.campfire`，包括 `auth.json` 中的认证与令牌摘要、持久化会话、JSONL 录制、环境配置、提示词、设置、提供商配置、代理配置、Webhook、Gallery 条目，以及 `memory/lancedb` 下的本地 LanceDB 存储。使用相同应用名替换 Pod、重启 StatefulSet 或升级镜像都会复用该声明。

本模板不包含集群备份控制器。进行升级或扩容存储前，请把 StatefulSet 缩容到零以停止写入，或在确认处于空闲窗口时通过集群卷快照机制备份 `1Gi` 声明，然后恢复快照并重建 Pod。请把准确的镜像摘要、应用名和 `admin_password` 来源与备份元数据一起保存。`1Gi` 声明适合个人低负载工作区；当录制、长会话、Gallery 产物或集体记忆数据增长时，请在 Canvas 中监控占用，并在写满前通过 StorageClass 扩容。录制默认在 `100000` 行时自动轮转，因此当磁盘占用比回放深度更重要时，可以降低 `CAMPFIRE_RECORDINGS_MAX_LINES` 或设置 `CAMPFIRE_RECORD=0` 关闭录制。

## 扩缩容

本模板通过 `spec.replicas: 1` 和匹配的 Launchpad 最小、最大副本注解把 Campfire 固定为单副本。应用把状态保存在单个 ReadWriteOnce 卷中，使用本地文件和嵌入式 LanceDB 存储，并让 WebSocket 桥接与代理进程绑定在同一容器内。横向扩展会把会话状态和 WebSocket 所有权分散到不同副本，因此请使用单副本拓扑并进行纵向扩容。

通过 StatefulSet 资源卡片调整规格。经过验证的低负载配置使用 `cpu: 100m`、`memory: 12Mi` 请求和 `cpu: 1`、`memory: 128Mi` 上限。每次只沿 Sealos 档位上移一个维度，重启滚动后重新执行登录、提示词和环境操作、浏览器会话检查、`/api/auth/status`、日志检查、OOM 检查、CFS 限流测量以及 60 秒稳定窗验证。安装代理 CLI 并运行真实编码会话、镜像构建或大上下文流时，请按需把内存提高到 `256Mi` 或 `512Mi`、CPU 提高到 `2`，然后重新验证负载。会话录制或仓库工作增长时，请在备份后通过 StorageClass 扩展 `1Gi` 声明。

## 故障排查

### 登录返回 HTTP 401 或拒绝提供的密码

确认部署时 `admin_password` 输入的准确值与 StatefulSet 环境变量一致：

```bash
kubectl -n <namespace> get statefulset <app-name> \
  -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="CAMPFIRE_PASSWORD")].value}'
```

该字段区分大小写，并直接接受已配置的值。更新输入或环境变量后，请重启 Pod 让 Bun 读取新值。登录页也会显示 **Set via CAMPFIRE_PASSWORD env var or Settings**。如果通过 Settings 修改或禁用了认证，请记住 `CAMPFIRE_PASSWORD` 优先于保存在 `auth.json` 中的配置。已有令牌在过期前继续有效；需要立即撤销时，请退出登录或清除 `auth.json` 中的会话条目。

### 新会话显示 Disconnected 且日志提示 `Binary "claude" not found`

官方 Campfire 镜像包含服务端和浏览器界面，但不包含代理 CLI。检查 Pod 日志：

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=200 | grep -E 'cli-launcher|Binary|ws-bridge'
```

`[ws-bridge] Browser connected ... role=owner` 证明 WebSocket 桥接层正常；`[cli-launcher] Binary "claude" not found in PATH` 表示缺少后端二进制。请基于固定摘要的 `0.4.2` 镜像构建扩展镜像，安装 `PATH` 中可见的受支持 CLI，注入其 API 或 OAuth 凭据，并使用该镜像重新部署 StatefulSet。也可以保留默认镜像，用于不启动代理进程的配置与审查工作流。

### Ingress 后的 WebSocket 连接失败或很快断开

确认两个 Ingress 资源都存在：处理 `/` 和 `/api/*` 的根路径 Ingress，以及处理 `/ws` 的 `-ws` Ingress。WebSocket Ingress 必须使用 `nginx.ingress.kubernetes.io/backend-protocol: WS`、HTTP/1.1 升级请求头和较长的读写超时。健康的浏览器连接会在 Pod 日志中写入 `Browser connected`，并通过 `/ws/browser/<sessionId>` 接收事件。在 Sealos 前再放置代理时，请保留 `Upgrade`、`Connection`、`X-Forwarded-Proto` 和长空闲超时。启用密码认证后，请在 WebSocket URL 后附加 `?auth_token=<session-token>`，或发送 `Authorization: Bearer <session-token>`。

### Pod OOMKilled、重启或冷启动被限流

检查 Pod 状态和事件：

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

最终 72 秒验证中，`1` 核 CPU / `128Mi` 内存配置实现了零 OOM Kill、零重启。`200m` 档位在 `51.85%` 冷启动限流下失败，`500m` 在新滚动实例之间出现波动性冷启动限流。默认镜像请保留至少 `1` 核 CPU。若扩展镜像加入 Claude、Codex、Goose、Aider 或重型构建工具，内存和 CPU 需求会明显提高；此时把上限提高到 `2` 核 CPU 和 `512Mi` 内存或更高，重启后重新执行 60 秒稳定测试。

### PVC 持续 Pending 或 Campfire 无法写入 `/home/campfire/.campfire`

检查声明及其 StorageClass：

```bash
kubectl -n <namespace> get pvc
kubectl -n <namespace> describe pvc <pvc-name>
```

模板使用 `openebs-backup` 申请 `1Gi` ReadWriteOnce 并挂载到 `/home/campfire/.campfire`。请确认集群提供该 StorageClass 并具备足够容量。Pod 以非 root UID/GID/fsGroup `999` 运行，并设置 `fsGroupChangePolicy: OnRootMismatch`；如果修改安全上下文或镜像用户，请确保数据目录对新 UID/GID 可写。排查期间请避免删除 PVC，因为其中保存 `auth.json`、设置、提示词、环境配置和会话。

### 启用密码认证后 Docker 健康检查返回 401

上游 Dockerfile 运行 `curl -f http://localhost:4567/api/sessions`，设置 `CAMPFIRE_PASSWORD` 后 `/api/sessions` 会按要求拒绝未带令牌的请求并返回 401。Kubernetes 模板通过探测公开的 `/api/auth/status` 端点为启动、就绪和存活检查，从而避免这一冲突。如果在纯 Docker 或独立编排器中启用认证运行镜像，请把健康检查改为 `GET /api/auth/status` 或提供有效令牌。

### API 请求返回 HTTP 429 Too Many Requests

Campfire 默认把 `/api/*` 限制为每个 `60` 秒窗口 `120` 次请求。响应包含 `Retry-After`、`X-RateLimit-Limit`、`X-RateLimit-Remaining` 和 `X-RateLimit-Reset`。等待窗口重置，或在自动化需要更高突发速率时提高 StatefulSet 上的 `CAMPFIRE_RATE_LIMIT_MAX`。面向公网部署时请保持合理上限，以降低针对共享登录密码的暴力尝试风险。

### 获取帮助

请查阅 [Campfire v0.4.2 README](https://github.com/stretchcloud/campfire/blob/v0.4.2/README.md)、[安全指南](https://github.com/stretchcloud/campfire/blob/v0.4.2/SECURITY.md) 以及 [官方网站](https://the-campfire.dev/)。遇到上游产品缺陷、不支持的代理后端或浏览器错误时，请在 [Campfire GitHub 仓库](https://github.com/stretchcloud/campfire/issues) 中提交 Issue，并附上 Campfire 版本、所选后端、Pod 日志摘录和反向代理信息。

## 许可证

Campfire 采用 [MIT License](https://github.com/stretchcloud/campfire/blob/v0.4.2/LICENSE) 发布。在重新分发或用于生产环境前，请同时审查上游许可证以及你为扩展镜像加入的任何代理 CLI、模型提供商或集成的许可证。
