# 在 Sealos 上部署和托管 humux

humux 是一款自托管个人 AI 代理，在同一个应用中集成了 Web 管理控制台、持久化对话与记忆、多模型服务商支持、Telegram/邮件/日历/通讯录集成、定时任务、加密密钥保险库和编码工作区。本 Sealos 模板以单副本 StatefulSet 运行 humux `v0.47`，配置 `1Gi` 持久卷、自动生成的 HTTPS 地址，以及用于工件和安全链接的公网基础 URL。

![humux 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/humux/website-screenshot.webp)

## 关于 humux 托管

模板创建一个 humux StatefulSet、一个挂载到 `/app/data` 的 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos 应用入口。Python FastAPI 服务监听端口 `8000`，从同一容器提供设置向导、`/login`、HTMX/Alpine.js 管理仪表板、代理生命周期 API 和工件路由。`HUMUX_BASE_URL` 环境变量设置为自动生成的 HTTPS 来源，使安全密钥链接和已发布 Web 工件使用公网 Sealos 地址。

首次启动时，应用以仅设置模式运行并打开 `/setup`。向导把配置保存在 SQLite 数据库中，并创建 `/login` 使用的管理员凭据。模板采用官方镜像的本地 SQLite 与本地文件系统模式；KubeBlocks 数据库、Redis、对象存储以及官方 Docker Compose 中用于浏览器自动化、嵌入、语音转文本、文本转语音和 SearXNG 的可选 Sidecar 均不部署。镜像已在 `/app/models` 内置本地嵌入模型，服务商密钥、机器人令牌、邮箱账号、日历、搜索和浏览器 CDP 端点均可在之后的管理界面中配置。

## 常见使用场景

- **个人 AI 代理控制面**：为一个或多个代理身份提供私有运行环境，持久保存对话历史、长期记忆、技能、权限和定时任务。
- **多模型助手**：连接 Anthropic、OpenAI、Grok、Google、DeepSeek 或 OpenRouter 等服务商，在不改变部署拓扑的情况下切换模型。
- **消息与日常办公自动化**：让代理通过 Telegram、邮件、日历和通讯录工作流执行任务，并应用明确的 `ALWAYS`、`ASK` 和 `NEVER` 权限规则。
- **加密凭据管理**：把服务商密钥和登录密钥保存在机器密钥或管理员密码保险库中，避免在提示词或配置文件中直接粘贴。
- **低成本自托管实验室与个人工作区**：从经过验证的个人低负载资源起步，把全部状态保存在一个持久卷上，并使用内置编码工作区工具处理文件和仓库任务。

## humux 托管依赖

- 一个可调度单个 StatefulSet 副本、CPU 上限为 `2` 且内存上限为 `256Mi` 的 Sealos 工作区。
- 一个位于 `openebs-backup` StorageClass 上、挂载到 `/app/data` 的 `1Gi` ReadWriteOnce 卷。
- Sealos 提供的公网 HTTPS 主机名和通配符证书，用于 TLS Ingress 和自动生成的 `HUMUX_BASE_URL`。
- 一个启用 JavaScript 的现代浏览器，用于设置向导、管理仪表板、HTMX 局部更新和本地保存管理员令牌。
- 对模型服务商及任意可选集成的出站 HTTPS 访问能力，例如 Anthropic、OpenAI、OpenRouter、Telegram、Tavily 或 GitHub。
- 用于保存首次设置向导生成的管理员密码，以及 Secrets 步骤创建的 `/app/data/master.key` 机器密钥的密码管理器或安全笔记。

### 部署依赖

- [humux 官方网站](https://humux.dev/) - 产品概览、定位和项目信息。
- [humux GitHub 仓库](https://github.com/mattmezza/humux) - 源代码、发布版本、Issue 和文档。
- [humux v0.47 README](https://github.com/mattmezza/humux/blob/v0.47/README.md) - 功能列表、架构、管理界面、服务商、记忆、工具和设置概览。
- [humux 文档](https://docs.humux.dev/) - 官方管理界面、部署、配置、代理、记忆、权限、密钥、调度器、语音和工作区指南。
- [官方 Docker Compose 文件](https://github.com/mattmezza/humux/blob/v0.47/humux/docker-compose.yml) - 单代理拓扑、`/app/data` 卷、端口 `8000` 和可选 Sidecar profile。
- [官方 Dockerfile](https://github.com/mattmezza/humux/blob/v0.47/humux/Dockerfile) - Python 3.14 运行时、humux 非 root 用户、内置 CLI 工具和 `/app` 目录布局。
- [部署指南](https://github.com/mattmezza/humux/blob/v0.47/docs/content/docs/deployment.mdx) - Docker 部署、卷布局、持久化和安全注意事项。
- [配置参考](https://github.com/mattmezza/humux/blob/v0.47/docs/content/docs/configuration.mdx) - 环境变量、配置章节和双层 SQLite 配置。
- [humux 许可证](https://github.com/mattmezza/humux/blob/v0.47/LICENSE) - MIT 许可文本。
- [humux GitHub Issues](https://github.com/mattmezza/humux/issues) - 上游缺陷报告、功能请求和支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/humux`）**：定义中英文元数据、官方网站、GitHub 仓库、图标、官网截图、自动生成的 `app_name`、自动生成的 `app_host` 和 Sealos 应用入口。模板不定义用户输入；初始身份、服务商和管理员凭据由应用自带设置向导收集。
- **humux StatefulSet（`${{ defaults.app_name }}`）**：以单副本运行，设置 `revisionHistoryLimit: 1`、单副本 Launchpad 最小/最大注解、稳定的 StatefulSet 身份和一个以自动生成应用名命名的容器。StatefulSet 让 ReadWriteOnce 数据声明在 Pod 替换期间保持挂接到同一工作负载身份。
- **应用容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/mattmezza/humux:v0.47@sha256:4299c9e475a3f265c4d08a594bfef8338323c83c20c7b015d000b92010f24997`，使用命名 `http` 端口监听 `8000/tcp`，以 UID/GID `10001` 运行，并把持久卷挂载到 `/app/data`。镜像包含上游介绍的 Python 代理、FastAPI 管理服务器、HTMX/Alpine.js 模板、SQLite 库、内置嵌入模型和编码工具链。
- **持久卷声明（`vn-appvn-data-${{ defaults.app_name }}-0`）**：名为 `vn-appvn-data` 的 `volumeClaimTemplates` 条目从 `openebs-backup` 申请 `1Gi` ReadWriteOnce 存储，带有标准应用和 Launchpad 标签，并挂载到 `/app/data`。它保存 `config.db`、`agents.db`、`skills.db`、`jobs.db`、`master.key` 和其他运行时状态；仅替换 Pod 时会保留该声明。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 发布 `80/tcp`，把流量转发到容器端口 `8000` 上的命名 `http` 端口。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过托管 TLS 密钥发布 `https://<app-host>.<Sealos domain>`，配置 HTTPS 跳转、`32m` 请求体上限、64k 请求和代理缓冲区、HTTP/1.1 上游、禁用代理缓冲、300 秒读写超时，以及脚本、样式和图片的 30 天缓存。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：可在 Launchpad、Sealos Desktop 和 Canvas 应用卡片中打开自动生成的 HTTPS 地址。
- **运行时清单**：一个包含一个 Pod 的 StatefulSet、一个 `1Gi` PVC、一个 Service、一个 Ingress 和一个应用入口。模板不创建 KubeBlocks 集群、Redis、消息代理、ObjectStorageBucket、Secret、ConfigMap、初始化容器或 Job。

**配置：**

- **镜像与端口**：`ghcr.io/mattmezza/humux:v0.47@sha256:4299c9e475a3f265c4d08a594bfef8338323c83c20c7b015d000b92010f24997`，`imagePullPolicy: IfNotPresent`。Uvicorn 服务监听 `0.0.0.0:8000`，提供 `/health`、`/setup`、`/login`、`/admin` 和 API 路由。
- **运行时变量**：`PORT=8000`、`PYTHONUNBUFFERED=1` 和 `HUMUX_BASE_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。`HUMUX_BASE_URL` 会注入工件链接、安全密钥请求链接和其他生成的公网 URL。
- **公网路由**：根路径 TLS Ingress 把所有路径转发到 Service 的 `80` 端口，再转发到 `8000` 端口上的 `http`。Ingress 应用 TLS、代理缓冲设置、300 秒超时和静态资源缓存；应用通过集群 Ingress 控制器接收明文 HTTP。
- **首次运行行为**：`/app/data` 为空时，进程以仅设置模式启动，`/` 重定向到 `/setup`。向导依次经过 Welcome、LLM、Identity、Agent、Telegram、Email、Calendar、Search、Browser、Image generation、Admin Password、Secrets vault 和 Done。可选服务商和集成步骤可以留空；向导把值保存到 `/app/data/config.db`。
- **管理员凭据生命周期**：在 **Admin Password** 向导步骤中点击 **Generate random key** 生成 48 位十六进制密码，或粘贴自定义密码，并在继续前保存。向导先把它临时写为 `admin.api_key`，同时保存在浏览器 `localStorage` 中；首次重启 Pod 时，`ensure_admin_password()` 将其迁移为 `admin.password_hash` 和 `admin.password_salt`，并删除 `admin.api_key`。此后管理局部视图和 API 路由要求 `Authorization: Bearer <admin password>`。
- **认证边界**：`/health`、`/setup`、`/login`、静态资源和 `/admin` 的 HTML 外壳保持公开可访问。`/partials/dashboard`、`/partials/status`、`/agent/status`、`/agents`、`/skills`、`/permissions` 和 `/jobs` 等受保护数据路由在没有正确 Bearer 令牌时返回 HTTP `401`，携带正确令牌时返回 HTTP `200`。此发布版本中 `/openapi.json` 和 `/docs` 返回 HTTP `404`。
- **密钥保险库**：向导的 **Secrets vault** 步骤可通过 **Generate & save key** 创建 `/app/data/master.key`。该密钥在启动时加密保存服务商密钥和机器人令牌的基础设施保险库，与管理员登录密码相互独立。代理/登录密钥使用由管理员密码派生的密钥包裹的数据密钥，因此必须另行保存管理员密码。线上验证同时生成了管理员密码和 `master.key`。
- **持久化布局**：`/app/data` 包含 `config.db`（身份、管理员哈希、代理配置、权限、任务和保险库元数据）、`agents.db`（代理定义）、`skills.db`（内置和用户技能）、`jobs.db`（定时任务）以及权限为 `0600` 的 `master.key`。对话历史、记忆数据库、已安装技能、工作区文件和 Go 模块/构建缓存在使用时也保存在 `/app/data`。模板未定义其他持久化挂载。
- **时区**：模板不设置容器 `TZ`；设置向导把选定的代理时区（已验证 `Asia/Shanghai`）保存在 `config.db` 中，界面按该时区格式化代理活动。
- **健康探针**：启动、就绪和存活探针都通过命名 `http` 端口调用 `GET /health`。启动探针每 5 秒运行一次，失败阈值 `60`（最长 300 秒启动窗口）；就绪探针每 10 秒运行一次，阈值 `6`；存活探针每 30 秒运行一次，阈值 `3`。
- **健康响应说明**：没有连接消息渠道时，`/health` 返回 HTTP `200` 和 `{"status":"ok","setup_complete":true,"agent_running":false}`，因为上游根据活跃渠道是否存在来设置 `agent_running`。未配置 Telegram 或 WhatsApp 渠道时，认证后的 `/agent/status` 仍返回 `{"running":true,"status":"RUNNING","channels":[],"scheduler_jobs":1}`。
- **安全上下文**：Pod 以非 root UID/GID/fsGroup `10001` 运行，设置 `fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`allowPrivilegeEscalation: false`，移除全部 Linux capabilities，并设置 `automountServiceAccountToken: false`。
- **可选集成**：模板仅运行主镜像。浏览器自动化需要在 Tools 中配置单独部署的 CDP 目标；Whisper/faster-whisper 或外部 STT 端点、Kokoro TTS、SearXNG、Telegram、邮件、CalDAV 和图像生成都在管理界面中配置，不会作为额外 Pod 提供。线上日志显示预期信息级警告 `Web search disabled` 和 `faster-whisper not installed and no stt_api_base_url — STT unavailable`，同时核心代理保持健康。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| humux StatefulSet | 200m | 2 | 25Mi | 256Mi | 1Gi ReadWriteOnce |

2026-12-18 在 Sealos 上完成的资源调优从冷启动滚动运行到认证、管理页面访问、技能创建/读取/删除、权限创建/删除、定时任务创建/暂停/删除、缺失路由检查和 60 秒稳定窗。初始 `500m / 256Mi` 档位因 `0.5169` 核采样峰值和 `31.6%` CFS 限流而未满足 CPU 余量要求；`1 / 256Mi` 也触达冷启动限制，初始 CFS 限流为 `14.81%`（`4/27` 个周期）。`2 / 128Mi` 档位在代表性操作期间被 `OOMKilled`（`exitCode: 137`，`restartCount: 1`），证明 `128Mi` 不足。选定的 `2 / 256Mi` 档位配合 `200m / 25Mi` 请求，在已绑定卷上约 `14.1s` 就绪，记录到 `1.3335` 核峰值（2 核上限的 `66.7%`，低于 70% 余量上限）、`3/384` 个 CFS 限流周期（`0.78%`，低于 10% 上限）、`0/33` 个冷启动限流周期和 `166.86Mi` 内存峰值，且零 OOM Kill、零重启、零就绪波动，无错误 traceback。

## 为什么在 Sealos 上部署 humux？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管个人代理提供计算、存储、公网 HTTPS 和运维层：

- **一键部署**：通过单个模板创建 StatefulSet、持久卷声明、Service、TLS Ingress 和应用入口。
- **托管 Kubernetes 基础**：使用 Sealos 管理 StatefulSet 滚动更新、PVC 绑定、Service 端点、Ingress TLS 和 Pod 恢复。
- **公网 HTTPS 与自动生成的来源**：获得带证书的主机名，用于设置向导、管理控制台、登录页、安全密钥链接和已发布 Web 工件。
- **持久化存储**：把配置、代理、技能、任务、保险库元数据和 `master.key` 保存在 `1Gi` 声明中，应用名不变时可在 Pod 替换后保留。
- **按量使用资源**：从实测的 `200m / 25Mi` 请求和 `2 / 256Mi` 上限起步，在工具、模型工作负载或保留历史增长时提高 CPU、内存或存储。
- **Canvas 与 AI 对话**：在同一 Sealos 工作区和资源卡片中查看 StatefulSet 状态、Pod、事件、日志、PVC、Service 端点和 Ingress 健康状态。

## 部署指南

1. 打开 [humux 模板](https://sealos.io/products/app-store/humux) 并点击 **Deploy Now**。
2. 保留自动生成的应用名和公网主机，然后提交部署。模板没有额外部署输入，因为 humux 使用内置设置向导收集初始配置。
3. 典型部署会在 2-3 分钟内完成。部署后可使用 Canvas 跟踪 StatefulSet、Pod、PVC、Service、Ingress 和应用资源，同时等待镜像拉取和声明绑定。
4. 等待 StatefulSet Pod 显示 `1/1 Running` 且重启次数为零，`1Gi` 声明显示 `Bound`。
5. 打开应用卡片或自动生成的 HTTPS 地址。设置完成前，`/` 会重定向到 `/setup`。
6. 完成 **Agent Setup** 向导。在 **Admin Password** 步骤点击 **Generate random key**（或粘贴自定义密码），并立即保存；在可选的 **Secrets vault** 步骤点击 **Generate & save key** 创建 `/app/data/master.key`。点击 **Finish**，然后点击 **Start agent**。
7. 使用同一应用名重启 Pod 一次，例如执行 `kubectl -n <namespace> rollout restart statefulset/<app-name>`，并等待其变为 Ready。该操作会把向导的 `admin.api_key` 转换为加盐密码哈希，并启用管理 API 的 Bearer 认证。
8. 打开 `https://<app-host>.<Sealos domain>/login`，输入保存的管理员密码并点击 **Log in**。错误密码会显示 **Invalid API key**；正确密码会打开 `/admin?tab=overview`，并显示代理状态为 **RUNNING**。
9. 打开 **Skills**，点击 **Create new skill** 并保存一个技能，确认其出现在列表中。打开 **Permissions**，点击 **+ Add rule** 添加一条规则，确认其出现。打开 **Jobs**，点击 **+ Add new job** 保存一个任务，确认其显示下次运行时间。
10. 执行下方的健康与权限检查，然后检查 Pod 日志是否存在持续 traceback 或崩溃循环。
11. 在保存生产数据前，确认 PVC 健康，并为 `/app/data`、管理员密码和 `master.key` 建立备份流程。

## 登录与访问

公网入口为 `https://<app-host>.<Sealos domain>/`。设置完成后，`/` 重定向到 `/admin`，专用登录页为 `https://<app-host>.<Sealos domain>/login`。登录页没有用户名输入框、默认账号、公开注册或基于邮件的密码重置流程。凭据是向导 **Admin Password** 步骤创建的 **Admin Password**：点击 **Generate random key** 会生成 48 位十六进制密码，该值只在此步骤显示，请在离开前保存。

向导先临时把密码保存为 `admin.api_key`。首次重启 Pod 前，管理端点可能尚未强制 Bearer 认证。完成向导后请立即重启 StatefulSet Pod：启动时 humux 会把 `admin.api_key` 替换为 `admin.password_hash` 和 `admin.password_salt`，删除明文密钥，并在受保护的管理路由上要求输入密码。由于 `setup_complete` 为 true，首次重启也会自动启动代理。

1. 完成设置向导，点击 **Finish**，然后点击 **Start agent**。
2. 重启 Pod 一次，并等待其显示 `1/1 Running` 且重启次数为零。
3. 打开 `/login`，把保存的管理员密码粘贴到 **Admin password**。
4. 点击 **Log in**。正确密码会把 `admin_api_key` 保存在浏览器 `localStorage` 中，并跳转到 `/admin?tab=overview`；错误密码会显示 **Invalid API key**，认证检查返回 HTTP `401`。
5. 使用导航栏打开 **Overview**、**Agents**、**LLM**、**Tools**、**Permissions**、**Skills**、**Jobs**、**Vaults**、**Inspect** 和 **Admin**。

如需轮换密码，请打开 **Admin → Change password**，输入当前密码、新密码和确认值，然后点击 **Update password**。该操作会更新保存的哈希，并重新包裹代理保险库数据密钥。系统没有邮件找回流程；请把密码和 PVC 备份保存在安全位置。**Secrets vault** 机器密钥（`master.key`）与管理员密码相互独立，并在启动时保护基础设施密钥。

## 使用 humux

### 首次设置与代理控制

设置向导为首次部署刻意保持精简：服务商密钥、Telegram、邮件、日历、搜索、浏览器和图像生成均可在之后通过仪表板配置。线上验证时保存的身份设置为代理名 `Clio`、所有者 `Sealos QA` 和时区 `Asia/Shanghai`，并在 Pod 替换后保留。左上角状态控件显示 `STOPPED`、`STARTING` 或 `RUNNING`，**Overview → Manage** 控件可打开代理启动、停止和重启操作。设置完成并重启 Pod 后，`/agent/status` 返回 `RUNNING` 以及调度任务数量。

### 管理控制台：代理、技能、权限和任务

- **Overview** 显示代理状态、推理支出、令牌用量，并提供进入 **Inspect → Logs** 的近期活动链接。
- **Agents** 列出默认 `Clio` 身份，并允许创建其他代理、编辑角色、技能、工具、语音、密钥范围与账号绑定，或通过 kill switch 停用代理。
- **Skills** 初始包含 15 个内置技能，支持创建、编辑、删除、验证、从 Git 仓库安装以及重置内置技能。线上验证创建并持久化了 `sealos-qa-skill`。
- **Permissions** 显示预置 glob 规则，并允许按代理范围添加或编辑 `ALWAYS`、`ASK` 和 `NEVER` 规则。线上验证添加了 `tool:sealos_qa_test`（`ALWAYS`），并在重启后确认仍存在。
- **Jobs** 支持 cron 和一次性任务、暂停/恢复、立即运行任务以及子代理视图。线上验证创建了 `sealos-qa-job`（`0 0 1 1 *`），执行了暂停和删除，并在清理前确认原始任务成功持久化。
- **Vaults**、**LLM**、**Tools**、**Accounts**、**Workspace** 和 **Inspect** 提供密钥、加密机密、集成、工作区隔离和实时日志入口。

### 服务商、集成与可选 Sidecar

humux 支持 Anthropic、OpenAI、xAI Grok、Google Gemini、DeepSeek 和 OpenRouter。可在向导或 **LLM → Providers/Inference** 中设置服务商和模型；在机器密钥存在后保存的服务商密钥会以 `${vault:...}` 引用形式保存在基础设施保险库中，避免明文配置。Telegram、Himalaya 邮件、CalDAV 日历、CardDAV/Google 通讯录、Tavily 或 SearXNG 搜索、图像生成、GitHub CLI 和工作区目录均为可选功能。官方 Compose 文件描述了可选的 browserless、embeddings、Whistle、Kokoro 和 SearXNG 服务；本模板运行单个主容器，因此如需这些能力，请配置外部 CDP 浏览器 URL 或 STT/TTS 端点。基础聊天和管理流程不依赖这些 Sidecar。

### 健康与运行检查

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/partials/dashboard
curl -fsS -H "Authorization: Bearer <ADMIN_PASSWORD>" https://<app-host>.<Sealos domain>/agent/status
```

健康端点返回 HTTP `200`；未配置消息渠道时，它报告 `setup_complete:true` 和 `agent_running:false`，而认证后的状态端点报告 `RUNNING` 和调度任务数量。使用空令牌或错误令牌访问受保护的仪表板数据会返回 HTTP `401`，使用正确密码则返回 HTTP `200`。可通过以下命令查看日志：

```bash
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

正常启动日志包含 `Setup complete — starting agent`、`Scheduler started`、`Application startup complete` 以及周期性的 `GET /health HTTP/1.1 200` 探针日志。在配置可选集成前，有关禁用 Web 搜索或 STT 不可用的警告属于预期输出；请重点检查 `Traceback`、`500 Internal Server Error` 或反复 OOM Kill。

## 数据持久化与备份

全部持久化状态保存在 `1Gi` ReadWriteOnce 声明的 `/app/data` 下。线上验证确认，在 StatefulSet 和应用名不变时，`config.db`、`agents.db`、`skills.db`、`jobs.db` 和 `master.key` 在 Pod 删除与替换后保留。管理员密码哈希和盐值、身份设置、创建的技能、权限规则和定时任务都经历了两次 Pod 替换并保持完整。

`master.key` 是由 Secrets vault 向导步骤创建的 44 字节机器密钥，用于启动时解密基础设施保险库。请把它与管理员密码一起备份；丢失任一凭据都可能导致对应保险库条目无法恢复。可使用 `openebs-backup` 声明快照或在应用停止时复制一致的 `/app/data` 副本，并在备份记录中保存准确的镜像摘要、应用名、管理员密码和 `master.key`。使用新应用名部署会创建空 PVC；复用相同应用名会复用现有声明及其状态。

上游部署指南把数据卷描述为 SQLite 数据库、会话、技能文件和 Go 模块/构建缓存。请随着对话历史、已安装技能、工作区仓库和记忆数据库增长而监控剩余空间，并在填满前通过 StorageClass 扩容 PVC。除非已有经过验证的备份，否则不要在故障排查时删除 PVC。

## 扩缩容

本模板有意使用单副本 StatefulSet：`spec.replicas: 1`、Launchpad 最小/最大副本数 `1`、SQLite 数据库、ReadWriteOnce 卷，以及进程内渠道机器人和 APScheduler 任务。运行多个副本会产生 SQLite 写竞争、重复调度任务与机器人回复，并把同一存储声明的访问拆分到多个实例。请保持单副本并改为纵向扩容。

可以通过 Sealos 资源卡片或 `kubectl set resources` 调整 StatefulSet 资源，每次只改动一个维度，并按 Sealos 梯级逐步调整。经过验证的个人低负载配置为 `requests: cpu 200m, memory 25Mi` 和 `limits: cpu 2, memory 256Mi`。线上测试显示 `500m` 和 `1` CPU 未满足冷启动 CPU 余量/CFS 指标，`128Mi` 内存在代表性操作期间会被 OOM Kill；请把 `2 / 256Mi` 作为起点。每次调整后都应滚动重启新 Pod，并检查 `/health`、`/login`、`/agent/status`、技能与任务操作、CFS 限流、OOM Kill、重启次数以及 60 秒稳定窗。更大的工作区、内置编码工具链、更长历史保留或未来 Sidecar 需要更高内存；当操作接近选定 CPU 上限的 70% 时提高 CPU。持久化数据增长时，通过 StorageClass 扩容 `1Gi` PVC。

## 故障排查

### 设置后管理数据无需密码即可加载，或 `/login` 拒绝该密钥

完成向导后请重启 Pod 一次。在首次重启前，临时 `admin.api_key` 仍保存在 `config.db` 中，且 Bearer 认证尚未生效。重启后请确认 `admin.api_key` 已消失，并且存在 `admin.password_hash` 和 `admin.password_salt`：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- python3 -c \
  'import sqlite3; c=sqlite3.connect("/app/data/config.db"); print(dict(c.execute("select key,value from config where key like \"admin.%\"")))'
```

请勿把保存的哈希或密码输出到共享日志。如果 `/login` 返回 **Invalid API key**，请确认输入的是 **Admin Password** 步骤生成的密码，而不是 Secrets vault 步骤单独生成的 `master.key` 或服务商 API 密钥。清除浏览器 `localStorage` 中旧的 `admin_api_key` 值并重新登录；认证后，不带令牌访问 `/partials/dashboard` 应返回 HTTP `401`，携带 `Authorization: Bearer <ADMIN_PASSWORD>` 应返回 HTTP `200`。

### Pod 被 OOMKilled、重启或缺乏 CPU 余量

检查 Pod 事件和容器状态：

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

线上验证中，`2 / 128Mi` 以 `reason: OOMKilled` 和退出码 `137` 终止，而 `500m / 256Mi` 与 `1 / 256Mi` 超过了 CPU 余量或 CFS 限流门槛。请恢复或设置 `cpu: 2`、`memory: 256Mi` 上限和 `200m / 25Mi` 请求，然后重启 StatefulSet。如添加外部工具或更大工作负载，请每次提高一个梯级并重新执行 60 秒验证。如果 `kubectl logs` 中出现反复的 `Error`、`Traceback` 或 `500`，请检查已启用的集成，并在管理界面中配置或禁用它。

### Web 搜索、语音 STT 或浏览器工具不可用

默认部署不包含 Sidecar 和服务商凭据。在完成配置前，`Web search disabled` 和 `faster-whisper not installed and no stt_api_base_url — STT unavailable` 等日志信息属于预期输出。打开 **Tools** 启用并配置 Tavily 或 SearXNG 搜索与浏览器自动化，或配置外部 browserless CDP 端点并设置浏览器 CDP URL。语音功能需要部署 STT/TTS Sidecar，或把语音设置指向兼容端点。没有这些可选工具时，主代理和管理控制台仍可正常使用。

### `/health` 显示 `agent_running:false`，而仪表板显示 RUNNING

在 humux `v0.47` 中，`/health` 根据活跃消息渠道计算 `agent_running`，`/agent/status` 则报告代理生命周期状态和调度器。未配置 Telegram 或 WhatsApp 凭据的新部署因此会返回 `{"status":"ok","setup_complete":true,"agent_running":false}`，同时认证后的 `/agent/status` 返回 `{"running":true,"status":"RUNNING",...}`。如果希望健康标志反映活跃渠道，请在向导或 **Tools/Agents** 中配置一个渠道；请使用携带 Bearer 令牌的 `/agent/status` 作为权威运行时检查。

### PVC 保持 Pending 状态或 humux 无法写入 `/app/data`

检查命名空间是否提供 `openebs-backup` StorageClass，并查看声明：

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc <pvc-name>
```

Pod 以 UID/GID `10001` 和 `fsGroup: 10001` 运行，并设置 `fsGroupChangePolicy: OnRootMismatch`；如果修改安全上下文，请保持 `/app/data` 对该身份可写。解决挂载问题时不要删除声明，因为其中保存数据库和 `master.key`。新的应用名会创建新声明；复用原始名称可重新连接现有数据。

### 已发布工件或密钥请求链接使用 localhost

模板把 `HUMUX_BASE_URL` 设置为 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。如果修改主机名或通过自定义域名暴露应用，请更新 StatefulSet 的 `HUMUX_BASE_URL` 并重启 Pod，使工件链接、`/vault/fill/...` 安全链接和 Telegram 链接指向可达地址。请保持 Ingress 主机、`app_host` 与 `HUMUX_BASE_URL` 一致。

### 设置未完成或首个向导页面反复出现

验证 `GET /health` 和配置数据库：

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
kubectl -n <namespace> logs statefulset/<app-name> --tail=150
```

如果 `setup_complete` 为 false，请打开 `/setup`，完成剩余必填向导步骤，点击 **Finish**，然后点击 **Start agent**。如果向导已经完成，但 Pod 仍处于仅设置模式，请重启 Pod 以加载已保存的 SQLite 状态。检查日志中向导返回的具体步骤或服务商错误；可选集成失败可以跳过，并在之后配置。

### 获取帮助

请查看 [humux 官方文档](https://docs.humux.dev/)、[v0.47 部署指南](https://github.com/mattmezza/humux/blob/v0.47/docs/content/docs/deployment.mdx) 和 [humux GitHub Issues](https://github.com/mattmezza/humux/issues)。报告问题时请提供部署命名空间、镜像标签、Pod 状态、已脱敏的近期日志、相关向导步骤以及受影响路由返回的准确 HTTP 状态码。

## 许可证

humux 基于 [MIT License](https://github.com/mattmezza/humux/blob/v0.47/LICENSE) 发布，版权归 2026 Merola Software & Services 所有。在重新分发或在生产环境使用本模板之前，请审阅该许可证，以及所连接的任何可选模型服务商、Telegram、邮件、日历、搜索、浏览器或语音服务的条款。
