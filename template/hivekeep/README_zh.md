# 在 Sealos 上部署和托管 Hivekeep

Hivekeep 是一个可自托管的持久化个人 AI 智能体平台，支持长期记忆、工具、消息渠道、工作区与多用户协作。它由单个 Bun 进程和 SQLite 数据库组成，将对话、智能体、工作区文件、插件与加密密钥保存在你自己的基础设施中。

![Hivekeep 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/hivekeep/website-screenshot.webp)

## 关于 Hivekeep 托管

本 Sealos 模板以加固后的单副本 StatefulSet 部署固定镜像 `ghcr.io/marlburrow/hivekeep:1.10.0@sha256:3017d6b05b7bb780216e43f8d4f75a5ba42a745d021c4edf04f5d8023bc275f6`。挂载到 `/app/data` 的 `1Gi` ReadWriteOnce 卷保存 SQLite 数据库、加密密钥、智能体工作区、上传文件、插件、临时文件与 Git 运行时。主容器以非 root UID/GID `1001` 运行，启用只读根文件系统、`RuntimeDefault` seccomp、移除全部 Linux 能力，并禁止挂载服务账号令牌。ClusterIP Service、根路径 TLS Ingress 与 Sealos App 入口共同发布自动生成的 HTTPS 地址。

上游 `v1.10.0` 发布的单容器镜像缺少 `git` 可执行文件。本模板增加带版本检查的 `install-git-runtime` init 容器，从固定 Chainguard 镜像复制 Git `2.56.1`、共享库与 OpenSSL 模块到 `/app/data/git`。这一持久化修复解决了 Files 页面的 `Executable not found in $PATH: "git"` 以及 `/api/workspace/.../git-status` 返回 HTTP `500` 的问题。

2026-12-21 的线上验证覆盖根路径注册与首个管理员引导、退出后重新登录、使用临时 OpenAI 兼容 mock 端点配置 Provider、启用模型、创建 Agent `Verifier`、发送聊天并收到回复、访问 Projects、Models、Files、Settings 与 Providers 页面、检查工作区文件与 Git 状态，以及 Pod 重启后的数据持久化。由于没有可用的真实外部 Provider 账号与消息渠道凭据，未做真实外部凭据的端到端验证；部署后请填写你自己的 Provider 密钥与渠道凭据。模板无需外部 PostgreSQL、Redis、MongoDB、对象存储或消息队列。

## 常见使用场景

- **持久化个人 AI 助手**：让一个或多个 Agent 拥有连续会话、混合长期记忆、定时任务与持久工作区，避免每次聊天都从零开始。
- **家庭或小团队共享智能体**：邀请多名成员加入同一实例，共享同一批 Agent，同时保留各自的登录凭据与个人偏好。
- **自托管自动化工作区**：让 Agent 在你掌控的基础设施中管理项目、文件、Git 仓库、浏览、自定义工具、小程序与插件。
- **全渠道助手**：将 Agent 连接到 Telegram、Discord、Slack、WhatsApp、Signal 或 Matrix，并通过显式审批控制新联系人。
- **私有凭据与集成中心**：将 API 密钥与机器人令牌保存在 AES-256-GCM Vault 中，通过外部 HTTP API 暴露 Agent，并将全部数据保留在持久卷上。

## Hivekeep 托管依赖

- 一个 Sealos 命名空间，需容纳一个 StatefulSet、一个应用容器、两个短时 init 容器与一个 `1Gi` ReadWriteOnce 卷。已验证配置使用 `400m` CPU 与 `51Mi` 内存请求，以及 `4` CPU 与 `512Mi` 内存上限。
- 由 Sealos 通配符证书保护的自动生成公网 HTTPS 主机名。根路径 TLS Ingress 通过 `https://<app-host>.<Sealos 域名>` 暴露 PWA、API、Webhook、邀请链接与外部 API。
- 用于引导与 PWA 的现代浏览器。认证采用邮箱和密码及 HTTP-only 会话；首个注册并完成引导的用户成为管理员。
- 用于 Agent 对话与工具调用的 LLM Provider API 密钥或可访问的 OpenAI 兼容端点。内置 Provider 包括 Anthropic、OpenAI、Google Gemini、OpenRouter、xAI、DeepSeek、MiniMax、Kimi 以及通用 OpenAI 兼容连接器。
- 用于语义记忆与检索的 Embedding Provider，例如 OpenAI 或本地 OpenAI 兼容端点。在配置 Embedding 前，聊天与配置仍可使用。
- 出站 HTTPS 访问能力，用于 Provider API、消息渠道、插件市场或 npm 安装、Git 远端、网页浏览与连接账号。测试集群可访问 GitHub 与外部 HTTPS 端点；你的集群需要能够访问计划配置的服务。
- 使用 Telegram、Discord、Slack、WhatsApp、Signal、Matrix、搜索 Provider 或 OAuth 连接账号时，需要对应的可选凭据。

无需外部 PostgreSQL、MySQL、MongoDB、Redis、Kafka、对象存储桶或消息代理。

### 部署依赖

- [Hivekeep 官网](https://hivekeep.app/) — 产品概览、演示与功能巡回介绍。
- [Hivekeep 文档](https://hivekeep.app/docs/) — 安装、配置、Agent、记忆、Provider、渠道、插件与小程序官方指南。
- [安装指南](https://hivekeep.app/docs/getting-started/installation/) — Docker、Docker Compose 与原生安装说明。
- [配置参考](https://hivekeep.app/docs/getting-started/configuration/) — 数据目录、端口、加密密钥、`PUBLIC_URL`、工作区限制与运行时设置。
- [GitHub 仓库](https://github.com/MarlBurroW/hivekeep) — 源代码、版本发布、容器镜像包、讨论与问题跟踪。
- [Hivekeep v1.10.0 源码树](https://github.com/MarlBurroW/hivekeep/tree/v1.10.0) — 对应提交 `89ba936162f8ed7cff23b4551341fe4ca078435e` 的固定上游版本。
- [官方 Dockerfile](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/docker/Dockerfile) — 多阶段 Bun 构建与生产镜像定义。
- [Docker Compose 文件](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/docker/docker-compose.yml) — 包含 `/app/data` 卷与健康检查的单服务参考配置。
- [上游 README](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/README.md) — 架构、记忆模型、Provider 矩阵、硬件要求与恢复命令。
- [多用户与家庭指南](https://hivekeep.app/docs/features/multi-user/) — 首个管理员引导、邀请、共享 Agent 与个人资料。
- [Vault 与密钥指南](https://hivekeep.app/docs/features/vault/) — AES-256-GCM 存储、占位符、工具与主机限制及备份要求。
- [支持的 Provider](https://hivekeep.app/docs/providers/supported/) — 内置 LLM、Embedding、图像、搜索、语音转文字与文本转语音 Provider。
- [消息渠道概览](https://hivekeep.app/docs/channels/overview/) — Telegram、Discord、Slack、WhatsApp、Signal 与 Matrix 的行为及联系人审批。
- [外部 API 指南](https://hivekeep.app/docs/guides/external-api/) — API 客户端创建、`hk_` Bearer 密钥、主时间线、隔离线程与轮询。
- [容器镜像](https://github.com/MarlBurroW/hivekeep/pkgs/container/hivekeep) — 已发布的 GHCR 标签与摘要。
- [故障排查指南](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/TROUBLESHOOTING.md) — 上游诊断与常见故障恢复。
- [GitHub Issues](https://github.com/MarlBurroW/hivekeep/issues) — 缺陷报告与社区支持。
- [MIT 许可证](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/LICENSE) — 完整上游开源许可证文本。

## 实现细节

**架构组件：**

- **Template CR（`Template/hivekeep`）**：声明 `Hivekeep` 标题、官网、GitHub 仓库、作者 `MarlburroW`、中英文描述与 README 链接、模板图标、官网截图、`ai` 与 `tool` 分类，以及自动生成的 `app_name` 与 `app_host` 默认值。
- **StatefulSet（`${{ defaults.app_name }}`）**：以 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1` 与 `serviceName: ${{ defaults.app_name }}` 运行单副本。设置 `automountServiceAccountToken: false`、`terminationGracePeriodSeconds: 30`、非 root UID/GID `1001`、`fsGroup: 1001`、`fsGroupChangePolicy: OnRootMismatch` 与 `RuntimeDefault` seccomp。
- **ConfigMap（`${{ defaults.app_name }}`）**：保存 `vn-tmpvn-installvn-gitvn-sh` Shell 脚本，并在 Git 运行时 init 容器中以只读方式挂载到 `/tmp/install-git.sh`。
- **Init 容器 `prepare-data-layout`**：以 UID `1001` 运行固定 Hivekeep 镜像，在持久卷上创建 `/app/data/plugins`、`/app/data/tmp` 与 `/app/data/git`，随后退出并交由 Git 安装步骤执行。
- **Init 容器 `install-git-runtime`**：运行 `cgr.dev/chainguard/git@sha256:cb65157af20552ead19a72ed2c119ba6862242bb96ce6b31595bc844e7e40c03`，将 Git `2.56.1`、共享库、`git-core`、模板与 OpenSSL 模块复制到 `/app/data/git`，并将已安装版本写入 `/app/data/git/.version`。后续启动时若版本文件与 init 镜像中的 Git 版本一致，则跳过复制。
- **应用容器（`${{ defaults.app_name }}`）**：运行固定 Hivekeep 镜像，以 `bun src/server/index.ts` 监听 `0.0.0.0:3000`，提供 PWA 与 API，通过 `PATH` 与 `LD_LIBRARY_PATH` 使用持久化 Git 运行时，并保持根文件系统只读。
- **持久卷声明（`vn-appvn-data-${{ defaults.app_name }}-0`）**：在 `openebs-backup` 上申请 `1Gi` ReadWriteOnce 卷并挂载到 `/app/data`。同一卷还通过 `subPath: plugins` 挂载到 `/app/plugins`，通过 `subPath: tmp` 挂载到 `/tmp`，用于插件依赖与运行时临时文件。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露 TCP 端口 `80` 并转发到命名容器端口 `http`（`3000`）。
- **TLS Ingress（`${{ defaults.app_name }}`）**：将 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 的 Prefix `/` 路由到 Service 端口 `80`，使用 `${{ SEALOS_CERT_SECRET_NAME }}`，将 HTTP 重定向到 HTTPS，允许 `32m` 请求体，使用 64k 代理缓冲，关闭请求与响应缓冲，设置 300 秒代理读写超时，并为 JS、CSS、GIF、JPEG 与 PNG 资源缓存 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建一个名为 `Hivekeep` 的 `link` 类型 App，使用 `displayType: normal`、自动生成的 HTTPS 地址与模板图标，供启动台、桌面与 Canvas 使用。
- **运行时清单**：一个 StatefulSet、一个应用容器、两个 init 容器、一个 ConfigMap、一个 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、一个 TLS Ingress 与一个 App 入口。模板不创建独立数据库、缓存、ObjectStorageBucket、Job、CronJob、HorizontalPodAutoscaler 或自定义 Secret 资源。

**配置：**

- **固定运行时镜像**：应用容器与数据目录 init 容器使用 `ghcr.io/marlburrow/hivekeep:1.10.0@sha256:3017d6b05b7bb780216e43f8d4f75a5ba42a745d021c4edf04f5d8023bc275f6`，构建自标签 `v1.10.0` 与提交 `89ba936162f8ed7cff23b4551341fe4ca078435e`。Git init 容器使用 `cgr.dev/chainguard/git@sha256:cb65157af20552ead19a72ed2c119ba6862242bb96ce6b31595bc844e7e40c03`，安装 Git `2.56.1`。
- **生成名称与公网来源**：`app_name` 与 `app_host` 默认值为 `hivekeep-${{ random(8) }}`。`PUBLIC_URL` 设置为 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，使邀请链接、Webhook 与生成地址使用公网 Ingress 地址；登录本身可从同源地址完成。
- **绑定地址与端口**：`HOST=0.0.0.0`、`PORT=3000`、`HIVEKEEP_DATA_DIR=/app/data`。Service 将端口 `80` 转发到 `3000`，Ingress 将根路径路由到 Service。
- **健康探针**：启动、就绪与存活探针均对命名端口 `http` 发起 HTTP `GET /api/health`。启动探针每 5 秒执行一次，超时 3 秒，失败阈值 60；就绪探针每 10 秒执行一次，超时 3 秒，阈值 6；存活探针每 30 秒执行一次，超时 3 秒，阈值 3。
- **持久化数据布局**：`/app/data` 包含用于 SQLite 对话、Agent、设置与记忆的 `/app/data/hivekeep.db`；`/app/data/.encryption-key`；`/app/data/workspaces`；`/app/data/uploads`；`/app/data/plugins`；`/app/data/tmp`；`/app/data/.plugin-install`；以及 `/app/data/git`。`HOME=/app/data`、`TMPDIR=/app/data/tmp`、`TMUX_TMPDIR=/app/data/tmp`，且 `XDG_CACHE_HOME`、`XDG_CONFIG_HOME` 与 `XDG_DATA_HOME` 均指向该卷内部。
- **Vault 加密**：Hivekeep 使用 256 位密钥和 AES-256-GCM 加密 Vault 条目、Provider 配置与文件附件。模板未设置 `ENCRYPTION_KEY`，因此服务首次启动时生成权限为 `0600` 的 `/app/data/.encryption-key`，并在后续重启中复用。`BETTER_AUTH_SECRET` 也会回退到该密钥。更改或丢失密钥会导致现有加密数据不可读，并使当前会话失效。
- **Git 运行时环境**：`PATH` 前置 `/app/data/git/bin`；`LD_LIBRARY_PATH=/app/data/git/lib`；`GIT_EXEC_PATH=/app/data/git/libexec/git-core`；`GIT_TEMPLATE_DIR=/app/data/git/share/git-core/templates`；`OPENSSL_MODULES=/app/data/git/lib/ossl-modules-4`；`SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt`。这些变量让 Files 工作区无需改动上游镜像即可运行 `git status`、`git diff` 与远程 Git 操作。
- **日志与版本信息**：`NODE_ENV=production`、`LOG_LEVEL=info`、`HIVEKEEP_VERSION=1.10.0`。界面显示 `v1.10.0`；自动 GitHub 版本检查保持上游默认关闭状态。
- **Ingress 流式与上传设置**：Ingress 设置 `32m` `proxy-body-size`、64k 客户端与代理缓冲、单个 64k 头缓冲加四个 128k 大头缓冲、关闭代理与请求缓冲，以及 300 秒读写超时，以支持流式响应与长请求。上游默认工作区单文件上传上限为 100 MB；导入更大单文件时请提高 Ingress 请求体上限。
- **运行时安全**：所有容器均以 UID/GID `1001` 运行，设置 `readOnlyRootFilesystem: true`、`allowPrivilegeEscalation: false`，移除全部 Linux 能力，并使用 `RuntimeDefault` seccomp 配置。Pod 禁止挂载服务账号令牌。
- **首次启动行为**：新部署启动时 SQLite 数据库为空，不预置用户、Agent 或 Provider。根路径打开认证页面；首个通过注册并完成引导的账号获得管理员角色，之后公开引导关闭。
- **认证与邀请**：账号使用邮箱和密码，采用 Better Auth HTTP-only Cookie 会话，密码最少 8 个字符。后续账号通过 **Settings > Users** 创建的邀请链接加入；当前所有完成引导的账号都会获得 `admin` 角色。模板不创建默认凭据，也不注入管理员密码。
- **Provider 配置**：LLM、Embedding、图像、搜索、语音转文字与文本转语音 Provider 在 **Settings > Providers** 中配置。密钥与 OAuth 令牌保存在加密 Vault 或加密 Provider 配置中。OpenAI 兼容连接器接受自定义 Base URL，可连接 Ollama、llama.cpp、LM Studio、vLLM、LiteLLM、NewAPI 或类似端点；可同时启用 LLM 与/或 Embedding 能力。
- **消息渠道与外部 API**：Telegram、Discord、Slack、WhatsApp、Signal 与 Matrix 渠道在 **Settings > Channels** 中配置，凭据存入加密 Vault，新联系人默认需要审批。**Settings > External API** 可创建 `hk_` Bearer 密钥，通过 `/api/v1/*` 使用主时间线或隔离线程。
- **时区**：模板未设置 `HIVEKEEP_TIMEZONE` 或 `TZ`，容器使用系统解析的时区，通常为 UTC。定时任务需按本地时间运行时，请将 `HIVEKEEP_TIMEZONE` 设置为 IANA 时区。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hivekeep 容器（`${{ defaults.app_name }}`） | 400m | 4 | 51Mi | 512Mi | `openebs-backup` 上共享的 `1Gi` ReadWriteOnce 卷，挂载到 `/app/data`、`/app/plugins` 与 `/tmp` |
| `prepare-data-layout` init 容器 | 50m | 500m | 12Mi | 128Mi | 共享 `1Gi` 卷，挂载到 `/app/data` |
| `install-git-runtime` init 容器 | 50m | 500m | 12Mi | 128Mi | 共享 `1Gi` 卷，挂载到 `/app/data`，并在 `/app/data/git` 写入 Git 运行时 |

2026-12-21 的线上调优使用全新 StatefulSet 滚动更新与容器 cgroup 指标。`256Mi` 内存上限在 Bun TypeScript 启动期间出现 `OOMKilled`（峰值 `253.88Mi`、退出码 `137`、重启 4 次）。CPU 测试中，`500m` 峰值达到 `0.5102` 核（`102.0%`），记录 `41/713` 个被节流的 CFS 周期（`5.75%`）；`1` CPU 峰值达到 `0.9348` 核（`93.5%`）；`2` CPU 在冷启动窗口超过 70% 验收线；`3` CPU 在首个启动窗口平均达到 `2.4617` 核（`82.1%`）。最终 `4` CPU / `512Mi` 档位在冷启动窗口平均 `2.0331` 核（`50.8%`），稳态峰值 `0.4048` 核（`10.1%`）、内存峰值 `275.29Mi`，就绪后 CFS 节流为 `0/604`，且零 OOM、零重启。固定最终模板后使用验证用 mock Provider 连续运行 65 秒、采集 38 个样本：CPU 峰值 `0.0512` 核，内存峰值 `291.32Mi`，CFS 节流 `0/384`，Pod 保持 Ready 且零重启。

## 为什么在 Sealos 上部署 Hivekeep？

- **一键部署**：通过一个可审查的模板创建加固 StatefulSet、init 容器、持久卷、Service、TLS Ingress 与 App 入口。
- **持久化 Agent 与记忆**：SQLite 历史、Agent 工作区、上传文件、插件与 Git 运行时在重启后仍然保留在持久卷上。
- **零外部基础设施**：一个 Bun 进程与一个 SQLite 数据库替代独立应用栈、数据库、缓存与消息代理。
- **Provider 灵活性**：可使用内置商业 Provider，也可将 OpenAI 兼容连接器指向本地或自托管端点。
- **私有密钥管理**：Vault 条目、Provider 密钥与渠道令牌采用 AES-256-GCM 加密，并通过密钥占位符避免进入模型提示词。
- **多用户协作**：邀请家庭成员或队友，保留各自凭据与资料，共享 Agent 的连续会话。
- **公网 HTTPS 访问**：获得自动生成的 TLS 主机名、HTTP 到 HTTPS 自动重定向、适配流式响应的 Ingress 超时，以及关闭的代理缓冲。
- **Kubernetes 原生运维**：通过 Canvas 与标准 Kubernetes 控制查看 StatefulSet、init 容器、Pod、Service、Ingress、ConfigMap 与 PVC。
- **经过实测的资源基线**：从已验证的 `400m / 51Mi` 请求与 `4` CPU / `512Mi` 上限开始，冷启动 CPU 低于 70%，零 CFS 节流且零 OOM。
- **按量使用资源**：随着 Agent、工作区、插件与历史增长，通过 Canvas 资源卡片调整 CPU、内存与存储。
- **Canvas、AI 对话框与资源卡片**：在同一工作区查看拓扑、日志、事件与资源健康，并直接处理问题。
- **开源可控**：在自有基础设施上运行 MIT 许可的平台。

## 部署指南

1. 打开 [Hivekeep 模板](https://sealos.io/products/app-store/hivekeep) 并点击 **Deploy Now**。
2. 保留生成的 `app_name` 与 `app_host` 值，或按需自定义。模板部署时没有必填凭据输入，因为首个账号与全部 Provider 都在 Web 界面中配置。拉取固定镜像、安装 Git 运行时并通过全部探针通常需要 2-3 分钟。
3. 部署后打开 Canvas，确认 StatefulSet 为 `1/1 Ready`，Hivekeep Pod 为 `Running` 且零重启，`vn-appvn-data-<app-name>-0` PVC 为 `Bound`，并确认 ConfigMap、Service、Ingress 与 App 入口均已创建。
4. 检查启动日志并确认公网健康端点正常响应：

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc,configmap | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=120
curl -fsS "https://<app-host>.<Sealos 域名>/api/health"
curl -fsSI "https://<app-host>.<Sealos 域名>/"
```

5. 在浏览器打开 `https://<app-host>.<Sealos 域名>/`。根路径显示登录页面。选择注册，输入邮箱与至少 8 个字符的密码，并完成引导资料。首个完成引导的账号成为管理员，随后公开注册关闭。
6. 打开 **Settings > Providers**，添加 LLM Provider 与支持 Embedding 的 Provider。使用自托管或本地端点时选择 **OpenAI-compatible**，填写 Pod 可访问的 Base URL（例如 `http://host:8000/v1`）与可选 API 密钥，启用所需能力并测试连接。使用托管 Provider 时粘贴 API 密钥；密钥会加密保存到 Vault。
7. 打开 **Models** 或 Provider 页面，启用供 Agent 使用的模型。创建首个 Agent（例如 `Verifier`），选择模型，打开其会话并发送测试消息，确认应用可以访问 Provider 并收到回复。
8. 访问 **Projects**、**Files** 与 **Settings**，确认工作区、文件浏览器与配置页面正常加载。在 Files 页面打开工作区的 Git 控件，确认 `git status` 可用；模板的 init 容器在 `/app/data/git` 提供了 Git `2.56.1`。
9. 如需添加成员，打开 **Settings > Users**，创建带标签与有效期的邀请链接并分享。受邀用户完成注册与引导，当前会获得 `admin` 角色。
10. 可选集成可在 **Settings > Vault** 管理密钥，在 **Settings > Channels** 配置消息平台，在 **Settings > External API** 创建程序访问用的 `hk_` Bearer 密钥。
11. 删除 Instance 前，请备份 `/app/data`（包括 `hivekeep.db` 与 `.encryption-key`），并导出所需工作区文件。删除 Instance 会移除 StatefulSet、Pod、Service、Ingress、App 入口与派生 PVC。

## 使用 Hivekeep

### 登录与访问

Hivekeep 使用邮箱和密码认证，并通过 Better Auth 管理 HTTP-only Cookie 会话。模板不注入默认管理员，也不注入环境变量形式的初始密码。

1. 打开公网根路径 `https://<app-host>.<Sealos 域名>/`。当尚不存在管理员时，登录页面提供首个用户的注册与引导流程。
2. 使用邮箱与至少 8 个字符的密码注册，并完成引导资料。首个完成引导的用户成为 `admin`。
3. 首个管理员存在后，公开引导关闭。已有用户在 **Settings > Users** 创建邀请链接；受邀用户打开链接、创建账号并完成引导。在 `v1.10.0` 中，受邀账号同样获得 `admin` 角色。
4. 在根路径使用邮箱与密码登录。会话使用由 `BETTER_AUTH_SECRET` 或回退加密密钥签名的 HTTP-only Cookie。
5. 登录后可在 **Account** 页面修改密码。当前模板与上游版本均不提供自助邮件重置密码；登录页面会提示锁定用户联系工作区管理员。请至少保留一个管理员凭据与 `/app/data` 备份。
6. 若 `ENCRYPTION_KEY` 或 `/app/data/.encryption-key` 发生变化，现有 Vault 内容将无法解密，当前会话也会失效。请将原始密钥与 `hivekeep.db` 一起恢复。

浏览器线上验证确认了首个用户注册、管理员引导、退出后重新登录、使用 OpenAI 兼容 mock 端点配置 Provider、启用模型、创建 Agent `Verifier`、成功收到聊天回复，以及 Pod 替换后账号、Agent、聊天与工作区文件仍然保留。

### Agent、记忆与 Queenie

每个 Agent 拥有持久身份、模型与一个由实例内所有用户共享的连续会话。对话不会重置为一次性线程；每条消息都会标记发送者，因此 Agent 能区分不同家庭成员。内置 Queenie Agent 负责引导初始配置，并可通过对话连接 Provider 与创建 Agent。

长期记忆结合压缩期间的自动提取、显式记忆工具，以及使用 sqlite-vec KNN 与 SQLite FTS5 关键词检索、倒数排名融合、重要性与时间衰减的混合检索。依赖语义召回前请先添加支持 Embedding 的 Provider。压缩会保留原始历史，因此较早的细节仍可搜索。

### Provider 与模型

在 **Settings > Providers** 配置 Provider，随后在模型设置中启用模型。内置 Provider 家族包括 Anthropic、OpenAI、Google Gemini、OpenRouter、xAI、DeepSeek、MiniMax、Kimi、Brave Search、SerpAPI、Tavily、Perplexity Sonar、ElevenLabs 与 OpenAI 兼容端点。单个 OpenAI 或 OpenAI 兼容配置在同时启用相应能力时，可提供 LLM 与 Embedding。

Provider 凭据加密保存在 Vault 或加密 Provider 配置中，模型不会收到原始密钥。邮件、日历或联系人连接账号使用 OAuth 或加密凭据。使用本地 Ollama 或 llama.cpp 服务时，请填写 Hivekeep Pod 可访问的地址；Pod 内的 `localhost` 指向 Hivekeep 自身。

线上部署使用 Pod 内临时 OpenAI 兼容 mock 端点完成验证，因此没有外部 API 密钥也能验证完整界面、存储、Agent 创建、消息路径与记忆 Provider 注册。生产环境回复请填写真实 Provider 凭据。

### 文件、工作区、项目与 Git

Agent 与用户在 `/app/data/workspaces` 内工作。Files 页面用于浏览和编辑工作区文件，Projects 区域跟踪共享项目与工单。Agent 在工作区运行 Git 命令时，模板的 `install-git-runtime` init 容器在 `/app/data/git/bin/git` 提供 Git `2.56.1`，并附带共享库与 OpenSSL 模块。

线上验证确认，在修复 init 容器后，`git --version`、`git ls-remote https://github.com/MarlBurroW/hivekeep.git HEAD`、`/api/workspace/.../git-status` 与 `git-changes` 均正常返回。缺少该修复时，上游镜像会报告 `Executable not found in $PATH: "git"`，且 `git-status` 返回 HTTP `500`。

Ingress 允许 `32m` 请求体，与上游单请求设置保持一致并满足日常工作区操作。上游默认工作区文本编辑上限为 5 MB，单文件上传上限为 100 MB；工作负载需要上传更大单文件时，请提高 `nginx.ingress.kubernetes.io/proxy-body-size`。对工作区、插件与临时文件的写入均保留在 `1Gi` 卷上。

### Vault 与密钥

管理员可在 **Settings > Vault** 创建文本、凭据、卡片、笔记、身份或自定义类型条目，并附加加密附件。内容使用 AES-256-GCM 与每次加密生成的 12 字节随机 IV 保存。Agent 只取得 `{{secret:GITHUB_TOKEN}}` 等占位符；Hivekeep 仅在获准工具执行前替换真实值，并在工具输出返回时清除该值。

密钥可限制为特定工具与目标主机。揭示原始值需要显式审批卡，审批后的值也会在当轮结束时从历史中移除。插件获得受限的 Vault 视图，小程序后端则需要逐密钥显式授权。

### 消息渠道与外部 API

**Settings > Channels** 可连接 Telegram、Discord、Slack、WhatsApp（Cloud API 或二维码配对）、Signal 与 Matrix。渠道凭据加密保存到 Vault。新发送者默认等待审批，审批后会重放缓冲消息；关闭审批后，未知发送者可立即触发 Agent。

**Settings > External API** 可创建由管理员管理的客户端与用于 `/api/v1/*` 的 `hk_...` Bearer 密钥。请求可使用 Agent 主时间线或隔离会话线程，支持 `wait`、异步轮询、按客户端限速与密钥吊销。若不需要外部 API，可通过 `HIVEKEEP_EXTERNAL_API_ENABLED=false` 完全关闭。

### 持久化与备份

所有可写状态都位于挂载到 `/app/data` 的 `1Gi` 卷上：

- `/app/data/hivekeep.db` — 保存消息、Agent、用户资料、设置、记忆、任务与渠道状态的 SQLite 数据库。
- `/app/data/.encryption-key` — 自动生成的 AES-256-GCM 密钥；请与 `hivekeep.db` 一起备份，否则加密 Vault 数据无法恢复。
- `/app/data/workspaces/` — Agent 工作区、仓库、文件与 Git 元数据。
- `/app/data/uploads/` 与 `/app/data/storage/` — 创建后的上传文件与存储附件。
- `/app/data/plugins/` 与 `/app/data/.plugin-install/` — 已安装插件与包状态；`/app/plugins` 共享同一 `plugins` subPath。
- `/app/data/tmp/` — 临时文件与 tmux 会话状态；`/tmp` 共享同一 `tmp` subPath。
- `/app/data/git/` — 已安装的 Git `2.56.1`、共享库、模板与 OpenSSL 模块（约 82 MB）。

备份实例时，请复制或快照 `/app/data`，并确保 `.encryption-key` 与 `hivekeep.db` 放在一起。使用不同或缺失的 `.encryption-key` 恢复数据库，会导致 Hivekeep 无法解密 Vault 密钥、Provider 配置与加密附件。

## 扩缩容

模板通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 有意将 StatefulSet 固定为单副本。SQLite、进程内队列与 ReadWriteOnce `/app/data` 卷均绑定单个 Pod，增加副本无法提供安全的共享存储与会话协调。模板不包含 HorizontalPodAutoscaler。

可通过 Canvas 资源卡片或直接编辑 StatefulSet 进行纵向扩缩容，每次只调整一个维度，并等待替换 Pod 就绪。已验证的起始配置为：

- **请求**：`400m` CPU 与 `51Mi` 内存。
- **上限**：`4` CPU 与 `512Mi` 内存。

请至少保留 `512Mi` 内存：`256Mi` 在冷启动期间出现 `OOMKilled`。使用冷启动配置时请至少保留 `4` CPU：`500m`、`1` CPU、`2` CPU 与 `3` CPU 在启动阶段均超过 70% CPU 验收线。每次调整后，请验证 `/api/health`、首页加载、Provider 调用、Agent 聊天、Files Git 状态、零 OOM、零重启与零就绪抖动，并至少采样 60 秒，确认 CPU 峰值低于上限的 70%、CFS 节流低于 10%。

初始 `1Gi` 卷保存 SQLite 数据库、`/app/data/git`（约 82 MB）、工作区、上传文件、插件与临时文件。历史、仓库或上传文件增长时请扩展 PVC。若 `openebs-backup` 支持在线扩容，更新声明后重启 Pod；否则备份 `/app/data`，创建更大容量的声明，恢复数据并更新 StatefulSet 卷声明。数据规模较大时，请将数据库增长、工作区仓库与保留的上传文件纳入容量规划。

## 故障排查

### Files 页面提示缺少 `git` 或 `git-status` 返回 HTTP 500

**症状：** Files 页面显示 `Executable not found in $PATH: "git"`，Git 操作失败，或 `/api/workspace/.../git-status` 返回 HTTP `500`。

**原因与修复：** 上游 `v1.10.0` 镜像未包含 Git。本模板通过 `install-git-runtime` init 容器将 Git `2.56.1` 安装到 `/app/data/git`，并将 `PATH`、`LD_LIBRARY_PATH`、`GIT_EXEC_PATH` 与 `GIT_TEMPLATE_DIR` 指向该目录。请确认 init 容器执行成功且运行时存在：

```bash
kubectl -n <namespace> logs <app-name>-0 -c install-git-runtime
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- git --version
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- git ls-remote https://github.com/MarlBurroW/hivekeep.git HEAD
```

若 `/app/data/git/.version` 缺失或损坏，请删除 Pod，让 StatefulSet 重建 Pod 并重新执行 init 容器。确认 `1Gi` PVC 对 UID/GID `1001` 可写。

### Pod 因 OOMKilled 重启或启动期间持续未就绪

**症状：** `kubectl describe pod` 报告 `OOMKilled` 与退出码 `137`，Pod 在冷启动期间重启，或 Ingress 返回 `502`/`503`。

**原因与修复：** Hivekeep 首次启动会编译并启动 Bun TypeScript 服务。实测中 `256Mi` 上限出现 OOM，且 `500m`、`1` CPU、`2` CPU、`3` CPU 均超过启动 CPU 验收线。请保留 `512Mi` 内存与 `4` CPU，并采用已验证的 `400m / 51Mi` 请求。检查事件、日志与当前 cgroup 指标：

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=120
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c \
  'cat /sys/fs/cgroup/memory.current; cat /sys/fs/cgroup/memory.events; cat /sys/fs/cgroup/cpu.stat'
```

同时确认 `vn-appvn-data-<app-name>-0` PVC 为 `Bound`，且 Ingress 主机与 `PUBLIC_URL` 一致。

### 无法登录、看不到注册入口或需要重置密码

**症状：** 根页面只显示登录，注册返回禁止或不可用，或用户忘记密码。

**原因与修复：** 仅在尚无管理员时开放公开引导。首个管理员完成引导后，后续用户通过 **Settings > Users** 的邀请链接加入。未使用的邀请可在列表查看并撤销。密码至少 8 个字符，当前版本不提供自助邮件重置；已登录用户可在 **Account** 页面修改密码，锁定用户需要由现有管理员签发新邀请。若加密密钥或会话密钥发生变化，请恢复原始 `/app/data/.encryption-key`，或使用有效凭据重新登录。

### Provider 测试失败、模型列表为空或 Agent 回复失败

**症状：** **Settings > Providers** 无法验证 Provider，**Models** 为空，或聊天返回认证、超时、模型不存在错误。

**原因与修复：** 核对 API 密钥或 OpenAI 兼容 Base URL，确认 Provider 上存在该模型，并启用 LLM 能力；如需语义记忆，同时启用 Embedding 能力。使用本地 Provider 时，填写 Hivekeep Pod 可访问的地址，并让 Provider 监听 `0.0.0.0`；Pod 内的 `127.0.0.1` 指向 Hivekeep 自身。检查命名空间的出站 HTTPS 与 DNS，并查看日志中的 Provider HTTP 错误。模板验证使用 Pod 内 mock OpenAI 兼容端点，外部凭据需要由你提供。

### 上传返回 HTTP 413 或长响应连接中断

**症状：** 文件上传返回 HTTP `413`，或长模型响应、流式请求超时。

**原因与修复：** Ingress 设置 `nginx.ingress.kubernetes.io/proxy-body-size: 32m`，关闭请求与响应缓冲，并使用 300 秒代理读写超时。单次上传超过 32 MB 时，请通过 Ingress 注解提高 `proxy-body-size`；上游默认工作区单文件上传上限为 100 MB。保持缓冲关闭与 300 秒超时，以便流式响应与长工具调用正常完成。使用 `kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- df -h /app/data` 检查 `1Gi` `/app/data` 卷剩余空间。

### 插件、市场、消息渠道或 Git 远端无法访问网络

**症状：** 插件安装失败、npm 查询超时、消息渠道无法连接，或 `git ls-remote` 出现 DNS 或 TLS 错误。

**原因与修复：** 插件安装使用 `npm`，渠道与 Webhook 需要出站 HTTPS 到对应平台，Git 远端使用已安装的 Git 运行时。确认命名空间能够解析并通过 HTTPS 访问目标主机，核对 Vault 中的渠道令牌，并确认 `PUBLIC_URL` 与公网 HTTPS 地址一致，因为自动生成的邀请与 Webhook 链接依赖该值。私有 Git 远端请通过 Vault 或工作区环境添加凭据，并确认 `SSL_CERT_FILE` 指向的证书路径正常。

### Vault 条目或 Provider 密钥无法解密

**症状：** Vault 条目无法打开、Provider 凭据无法解密，或恢复数据后现有登录失效。

**原因与修复：** Hivekeep 使用保存在 `/app/data/.encryption-key` 或通过 `ENCRYPTION_KEY` 提供的单一密钥，以 AES-256-GCM 加密 Vault 数据、Provider 配置与附件。请从同一份备份中一起恢复 `.encryption-key` 与 `hivekeep.db`。若密钥被替换，请恢复原始密钥并重启 Pod；使用已丢失密钥加密的数据无法恢复。每次备份数据库时请同时备份 `.encryption-key`。

更多帮助请查阅 [Hivekeep 文档](https://hivekeep.app/docs/)、[上游 README](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/README.md)、[故障排查指南](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/TROUBLESHOOTING.md) 与 [GitHub Issues](https://github.com/MarlBurroW/hivekeep/issues)。

## 许可证

Hivekeep 采用 [MIT 许可证](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/LICENSE) 发布。插件、Provider、消息渠道与可选上游依赖可能采用各自许可证；生产使用前请查阅对应仓库。
