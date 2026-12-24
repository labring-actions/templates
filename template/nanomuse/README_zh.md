# 在 Sealos 上部署和托管 nanoMuse

nanoMuse 是一款开源个人 AI 智能体服务端与移动优先 Web 控制台，支持持久化记忆、目标调度、Sentinel 审批、MCP 连接器，以及自带模型密钥或连接 nanoMuse Cloud 中继。本 Sealos 模板以加固的单副本 StatefulSet 运行固定摘要的多架构 `ghcr.io/nano-muse/nanomuse:1.0.12` 镜像，使用两个 `1Gi` ReadWriteOnce 卷分别保存 `/data` 与 `/workspace`，通过两个 TLS Ingress 发布 HTTP 与 WebSocket 路由，使用自动生成的 `NANOMUSE_SERVER_TOKEN` 保护访问，并默认将 `NANOMUSE_CLOUD_REQUIRED` 设为 `false` 以便独立自托管部署。

![nanoMuse 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/nanomuse/website-screenshot.webp)

## 关于 nanoMuse 托管

nanoMuse 是一款面向 Android、iPhone/iPad、桌面端（macOS、Windows、Linux）和浏览器的个人 AI 智能体。Python 运行时服务端（`nanomuse serve`）驱动自托管 Web 控制台、REST API、WebSocket 事件总线、后台目标调度器、提醒、触发器、记忆库、凭据保险库以及 Sentinel 审批守门人。用户可接入任意兼容 OpenAI 的服务商密钥、Anthropic、Google Gemini、OpenRouter、DeepSeek、阿里云百炼、Ollama，或登录 nanoMuse Cloud 中继（社区中继或自建中继）以实现跨设备 Hub 协作和会话同步。

本模板打包官方 `ghcr.io/nano-muse/nanomuse:1.0.12@sha256:072a28931a6b8dfc26022aa463eb62c83821dce6e289460521dacf33eba8af2d` 镜像（`linux/amd64` 与 `linux/arm64`），无需额外数据库或对象存储依赖。状态以 SQLite、JSON 和 JSONL 文件形式保存在 `/data`，工作区文件与上传附件保存在 `/workspace`。两个挂载点均使用 `openebs-backup` 上的 `1Gi` ReadWriteOnce PVC。容器以非 root UID/GID `1000:1000` 运行，丢弃全部 Linux capabilities，启用 `RuntimeDefault` seccomp 并设置 `automountServiceAccountToken: false`。

2026-12-22 在 Sealos 命名空间 `ns-kc811077` 的线上验证确认了裸域名令牌门禁、`#token=<server_token>` 片段登录、首次引导清单、工作区各页面（**聊天**、**动态**、**点子**、**目标**、**资源库**、**设置**）、WebSocket 首帧鉴权与旧版 `?token=` 拒绝、15MB 文件上传下载的 SHA-256 一致性、Pod 重建后目标/记忆/工作区文件的持久化、干净的启动与运行日志，以及经阶梯调优确定的 `1` CPU / `256Mi` 资源规格（零重启、零 OOM）。2026-12-24 在 `ns-pt2kqczm` 对 `v1.0.12` 复测确认了 `/api/health`（`1.0.12`）、`#token=` 登录、跳过引导、全部主标签页切换、WebSocket 首帧鉴权（`hello`）与旧版 `?token=` 关闭（`4401`）、缺失路径 `404`、`0/547` 节流周期以及 60 秒稳定性窗口后 `118.0MiB` 内存占用（零重启、零 OOM）。由于验证部署未提供外部 LLM API 密钥，未实际测试模型对话回复。

## 常见使用场景

- **自托管个人 AI 工作区**：在自有命名空间运行常驻智能体 Web 控制台与 REST/WebSocket 后端，持久化记忆、目标、例行任务和加密本地凭据保险库。
- **自带模型网关**：通过模板输入或应用内 **Connections（连接）** 页面接入 DeepSeek、阿里云百炼、OpenRouter、OpenAI、Anthropic、Gemini、Ollama 或任意兼容 OpenAI 的服务地址。
- **Sentinel 安全审批执行**：对敏感操作弹出审批卡片复核，并将 API 密钥存放在 Fernet 加密保险库中，避免暴露在提示词或日志里。
- **跨设备 Hub 节点**：登录 `https://cloud.nanomuse.cn` 或自建 `nanomuse-cloud` 中继，让手机和桌面端通过 Hub 调用这台常驻运行时。
- **移动优先 PWA 访问**：用手机浏览器打开生成的 HTTPS 地址并添加到主屏幕，通过 Web Push 接收审批、提问与目标跟进通知。

## nanoMuse 托管依赖

- 具备足够配额的 Sealos 命名空间，需容纳一个单副本 StatefulSet、两个 `1Gi` ReadWriteOnce PVC、一个 ClusterIP Service、两个 TLS Ingress 和一个 App 入口。已验证主容器请求 `100m` CPU 和 `25Mi` 内存，上限为 `1` CPU 和 `256Mi` 内存。
- 命名空间内的 `openebs-backup` StorageClass 或兼容替代项。StatefulSet 会创建 `vn-data-<app-name>-0`（挂载到 `/data`）和 `vn-workspace-<app-name>-0`（挂载到 `/workspace`），每个请求 `1Gi`。
- 访问所配置模型服务商的出站 HTTPS 网络（以及按需访问 `https://cloud.nanomuse.cn` 或自建中继以启用账号登录、Hub 与同步，或访问更新检查与搜索服务）。界面在未配置密钥或中继账号时也能正常部署和使用。
- 支持现代 JavaScript 和 WebSocket 的浏览器，用于 Web 控制台、首次引导清单与实时事件推送。
- 要发起真实对话，需要准备 LLM API 密钥（部署时通过 `llm_api_key` 传入，或稍后在 **Connections** 中填写），或登录 nanoMuse Cloud 账号。

### 部署依赖

- [nanoMuse 官方网站](https://nanomuse.cn/) — 产品介绍、浏览器演示、各平台下载与文档入口。
- [nanoMuse GitHub 仓库](https://github.com/nano-muse/nanoMuse) — 源码、发布版本、Issue 与社区链接。
- [官方部署指南](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/docs/deployment.md) — Docker 部署说明、已发布的 GHCR 镜像标签、卷和 TLS 代理说明。
- [自托管指南](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/docs/self-hosting.md) — 自有密钥、自建中继和自托管 Python 运行时三种方式对比。
- [官方 Dockerfile](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/Dockerfile) — 以 UID `1000`（`muse`）运行的 Python 3.12 镜像，暴露 `8787` 端口，声明 `/data` 与 `/workspace` 卷。
- [官方 docker-compose.yml](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/docker-compose.yml) — 上游 `app`、`muse` 和 `daemon` 容器定义。
- [自有密钥配置指南](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/docs/own-key.md) — 支持的服务商、能力范围与密钥获取步骤。
- [GPL-3.0-or-later 许可证](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/LICENSE) — 上游开源许可证。
- [nanoMuse Issues](https://github.com/nano-muse/nanoMuse/issues) — 上游缺陷报告与社区支持。
- [Sealos 文档](https://sealos.io/docs) — 应用商店、Canvas、Kubernetes、网络、存储与资源操作说明。

## 实现细节

**架构组件：**

- **Template CR（`Template/nanomuse`）**：声明 `nanoMuse` 标题、官方网站（`https://nanomuse.cn/`）、Git 仓库、作者 `nano-muse`、中英文描述与 README 链接、方形 SVG 图标、官网截图、`ai` 和 `tool` 分类、自动生成的 `app_name`/`app_host`/`server_token`，以及六个可选输入项（`llm_provider`、`llm_model`、`llm_base_url`、`llm_api_key`、`cloud_base_url`、`cloud_required`）。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行单副本，配置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`、30 秒优雅终止、`automountServiceAccountToken: false`、非 root UID/GID `1000:1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch` 与 `RuntimeDefault` seccomp。
- **应用容器（`${{ defaults.app_name }}`）**：运行固定摘要的 `ghcr.io/nano-muse/nanomuse:1.0.12` 镜像，启动参数为 `["serve", "--host", "0.0.0.0", "--no-qr"]`，监听名为 `http` 的 `8787` 端口，提供 React 单页应用、FastAPI REST 接口（`/api/*`）、健康检查（`/api/health`）和 WebSocket（`/ws`）。
- **数据卷声明模板（`vn-data`）**：在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，创建 `vn-data-<app-name>-0` 并挂载到 `/data`，用于保存 `app-settings.json`、`goals.db`、`memory.db`、`reminders.db`、`scheduled-deliveries.db`、`triggers.db`、`push-vapid.json`、`logs/` 和 `threads/`。
- **工作区卷声明模板（`vn-workspace`）**：在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，创建 `vn-workspace-<app-name>-0` 并挂载到 `/workspace`，用于保存智能体文件和上传附件（`attachments/<date>/`）。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 TCP `80` 端口，并转发到容器端口 `http`（`8787`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：使用 `${{ SEALOS_CERT_SECRET_NAME }}` 发布 `https://<app-host>.<Sealos 域名>`，启用 HTTP 跳转 HTTPS、`32m` 请求体上限（覆盖应用 `25 MB` 附件限制）、`64k` 客户端请求体与代理缓冲区、`64k` 请求头缓冲区和四个 `128k` 大请求头、300 秒代理超时，以及对静态图片和脚本资源的 30 天缓存。
- **WebSocket TLS Ingress（`${{ defaults.app_name }}-ws`）**：在同一 TLS 域名下将 `/ws` 路由到 Service `80` 端口，启用 `nginx.ingress.kubernetes.io/backend-protocol: WS`、关闭缓冲、强制 HTTP/1.1、设置 3600 秒读写超时并透传 `Upgrade`、`Connection`、`Host` 与 `X-Forwarded-Proto`。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `nanoMuse` 的 `link` App，使用 `displayType: normal`、模板图标以及地址 `https://<app-host>.<Sealos 域名>/#token=<server_token>`，点击桌面图标即可自动完成鉴权且不会把令牌发送到 HTTP 请求或访问日志。
- **运行资源清单**：一个 StatefulSet、一个主容器、两个 PVC、一个 ClusterIP Service、两个 TLS Ingress 和一个 App 入口。模板不创建外部数据库、Redis、ObjectStorageBucket、ConfigMap、Secret、init 容器或 Job。

**配置：**

- **镜像与标签**：`ghcr.io/nano-muse/nanomuse:1.0.12@sha256:072a28931a6b8dfc26022aa463eb62c83821dce6e289460521dacf33eba8af2d`（`linux/amd64` 与 `linux/arm64`），`imagePullPolicy: IfNotPresent`。标准运行时镜像不含 Chromium（镜像内 `NANOMUSE_BROWSER_ENABLED=0`），以保持较小的体积与内存占用。
- **生成名称与令牌**：`app_name` 和 `app_host` 默认为 `nanomuse-${{ random(8) }}`。`server_token` 默认为 `${{ random(32) }}`，同时写入 `NANOMUSE_SERVER_TOKEN` 和 App URL 片段（`#token=...`）。
- **可选输入项**：
  - `llm_provider`（默认 `''`）：模型服务协议或目录 ID（`openai`、`openai_responses`、`deepseek`、`bailian`、`openrouter`、`anthropic` 等），映射到 `NANOMUSE_LLM_PROVIDER`。
  - `llm_model`（默认 `''`）：默认对话模型 ID（如 `deepseek-flash` 或 `gpt-5.4-mini`），映射到 `NANOMUSE_LLM_MODEL`。
  - `llm_base_url`（默认 `''`）：可选兼容 OpenAI 的 API 基础地址，映射到 `NANOMUSE_LLM_BASE_URL`。
  - `llm_api_key`（默认 `''`）：可选模型服务商 API 密钥，映射到 `NANOMUSE_LLM_API_KEY`。
  - `cloud_base_url`（默认 `'https://cloud.nanomuse.cn'`）：中继地址，映射到 `NANOMUSE_CLOUD_BASE_URL`。
  - `cloud_required`（默认 `'false'`）：布尔字符串，映射到 `NANOMUSE_CLOUD_REQUIRED`（在 YAML 中加引号以确保按 Kubernetes 字符串环境变量解析）。
- **端口与公网路由**：Service `80` 转发至容器 `8787`（`http`）。实测响应：`GET /api/health` → `200 {"ok":true,"version":"1.0.12","auth":true}`，匿名 `GET /api/state` → `401`，旧版 `GET /api/state?token=...` → `401`，鉴权 `GET /api/state` → `200`，缺失 `GET /api/does-not-exist-xyz` → `404`，缺失静态资源 → `404`，`WS /ws?token=...` → `101` 后返回 `legacy_token` 错误帧并关闭，错误令牌 `WS /ws` → `101` 后以 `4401` 关闭，正确首帧鉴权 `WS /ws` → `101` 后返回 `hello` 状态快照。
- **持久化路径与容量**：`/data`（`1Gi`）存放 `app-settings.json`、`goals.db`、`memory.db`、`reminders.db`、`scheduled-deliveries.db`、`triggers.db`、`push-vapid.json`、`logs/` 和 `threads/`；`/workspace`（`1Gi`）存放工作区文件与上传附件 `attachments/<date>/`。
- **健康探针**：启动探针每 5 秒请求 `GET /api/health`（超时 5 秒、失败阈值 24，共 120 秒窗口）；就绪探针每 10 秒执行（超时 5 秒、失败阈值 6）；存活探针每 30 秒执行（超时 5 秒、失败阈值 3）。
- **运行用户、安全与时区**：以非 root UID/GID `1000:1000`（`muse`）运行，配置 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`allowPrivilegeEscalation: false`、`capabilities.drop: [ALL]`、`seccompProfile: RuntimeDefault` 与 `automountServiceAccountToken: false`。`NANOMUSE_IN_CONTAINER=1` 标识当前运行在容器沙盒中。模板未设置 `TZ`，容器时间保持 UTC，浏览器界面按本地时区格式化时间。
- **首次启动行为**：在空 `/data` 卷首次启动时，nanoMuse 会初始化 SQLite 数据库、生成 `push-vapid.json`、写入 `app-settings.json`、打印含 `http://<pod-ip>:8787/#token=<server_token>` 的就绪横幅，并在 `cloud_required=false` 时直接进入首次引导清单。之后在 **Connections** 与 **设置** 中保存的选项会写入 `/data/app-settings.json`，并在重启时覆盖 `config.toml`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| nanoMuse 主容器（`${{ defaults.app_name }}`） | 100m | 1 | 25Mi | 256Mi | `/data` 的 `1Gi` ReadWriteOnce 与 `/workspace` 的 `1Gi` ReadWriteOnce |

2026-12-22（`v1.0.11`）的线上阶梯调优表明，`500m` CPU / `256Mi` 在冷启动阶段节流了 `61/130` 个 CFS 周期（`46.92%`），超过 `10%` 节流上限；`1` CPU / `128Mi` 在 5MB 上传时内存达到 `125.21MiB`，在 15MB 上传时（低于 `server.max_upload_mb=25`）触发 `OOMKilled`（退出码 `137`、HTTP `503`）。2026-12-24 对 `v1.0.12` 在相同 `1` CPU / `256Mi` 规格（请求 `100m` / `25Mi`）复测记录到 `0/547` 节流周期、60 秒页面切换后 `118.0MiB` 内存、零 OOM、零重启。

## 为什么在 Sealos 上部署 nanoMuse？

- **一键部署个人智能体服务端**：通过单个模板创建多架构 StatefulSet、两个持久化卷、Service、HTTP 与 WebSocket Ingress 以及自动鉴权的 App 卡片。
- **Kubernetes 基础能力**：在自有命名空间内通过 Canvas 或 `kubectl` 查看 Pod、PVC、Service、Ingress、事件和日志。
- **按量使用资源**：从经过实测的 `1` CPU / `256Mi` 规格起步，按实际负载调整算力与存储。
- **持久化存储**：在两个 `1Gi` 卷上跨 Pod 重建保留 SQLite 数据库、记忆、目标、会话记录、加密保险库与上传附件。
- **公网 HTTPS 与 WebSocket**：自动签发并续期 TLS 证书，并通过独立的 3600 秒超时 WebSocket Ingress 保持 `/ws` 长连接稳定。
- **Canvas 运维**：在可视化拓扑中查看、重启 StatefulSet，调整环境变量并监控资源趋势。
- **Sealos AI 对话**：使用内置助手排查事件、日志与存储健康状态。
- **资源卡片**：在控制台直接调整 CPU、内存与磁盘容量，查看历史曲线。

## 部署指南

1. 打开 [nanoMuse 模板](https://sealos.io/products/app-store/nanomuse) 并点击 **Deploy Now**。
2. 保留或自定义 `app_name` 和 `app_host`。可按需填写 `llm_provider`、`llm_model`、`llm_base_url` 与 `llm_api_key` 预配置模型服务商，也可留空并在 Web 控制台中配置。独立自托管部署保持 `cloud_required` 为 `false`。拉取镜像并通过启动探针通常需要 2-3 分钟。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`，Pod 为 `Running` 且重启次数为 0，`vn-data-<app-name>-0` 与 `vn-workspace-<app-name>-0` 均为 `Bound`，且 Service、两个 Ingress 与 App 卡片均存在。
4. 检查部署资源、公网域名和启动日志：

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=60
BASE="https://<app-host>.<Sealos 域名>"
curl -sS "$BASE/api/health"
```

健康检查端点返回 `{"ok":true,"version":"1.0.12","auth":true}`。
5. 点击 Sealos 中的 **nanoMuse** App 卡片打开 `$BASE/#token=<server_token>`。控制台会自动把令牌写入 `localStorage` 并移除地址栏中的 `#token=...`。
6. 按引导清单添加模型密钥（或点击 **跳过设置** 先浏览工作区）。如需跨设备同步或使用社区中继模型，可在 **账号** / **Connections** 中登录 `cloud_base_url`。
7. 不再需要测试部署时，删除 Sealos Instance 及保留的 PVC：

```bash
kubectl -n <namespace> delete instance <app-name>
kubectl -n <namespace> delete pvc vn-data-<app-name>-0 vn-workspace-<app-name>-0
```

删除 PVC 会永久清除数据库、记忆、保险库凭据和工作区附件。

## 访问 nanoMuse 与首次登录

nanoMuse 包含两层相互独立的认证机制：

1. **运行时访问令牌（必选）**：所有 REST API 请求（`Authorization: Bearer <token>`）与 WebSocket 连接（首帧 `{"kind":"auth","token":"<token>"}`）均要求校验 `NANOMUSE_SERVER_TOKEN`。旧版 `?token=` 查询参数会被拒绝（HTTP `401` 与 WebSocket 关闭码 `4401`）。
   - **推荐方式**：直接点击 Sealos 中的 **nanoMuse** App 卡片。其链接自带 `/#token=<server_token>` 片段，浏览器不会将该片段发送到 HTTP 服务器或访问日志，并在加载后立即存入 `localStorage` 且清空地址栏片段。
   - **手动方式（访问裸域名）**：直接打开 `https://<app-host>.<Sealos 域名>/` 会显示 **连接到你的 nanoMuse** 页面，要求粘贴访问令牌。可从 Canvas 中 StatefulSet 的环境变量 `NANOMUSE_SERVER_TOKEN` 或启动日志复制：

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=50 | grep '#token='
```

   - **同标签页跳转说明**：如果已经在当前标签页打开了裸域名，随后在地址栏手动追加 `#token=<token>`，需刷新一次页面（`F5` / `Cmd+R`）让前端重新读取片段，或在新标签页直接打开完整 `#token=` 链接。
   - **令牌轮换与找回**：本模板通过 `defaults.server_token` 注入 `NANOMUSE_SERVER_TOKEN`，如需找回或轮换，在 Canvas 中查看或修改该环境变量并重启 Pod 即可。

2. **可选的 nanoMuse Cloud 账号（默认 `cloud_required=false`）**：
   - Python 运行时本身没有本地账号密码注册体系。
   - `cloud_required=false`（默认）时，控制台跳过云端登录门禁，直接展示引导清单（**添加模型 → 连接邮箱、日历、通讯录（可选）→ 开始**，也可点击 **跳过设置**）。
   - `cloud_required=true` 时，首次访问会显示由 `cloud_base_url`（默认 `https://cloud.nanomuse.cn`）驱动的 **Sign in to nanoMuse** 登录页，支持邮箱或中国大陆手机号验证码注册/登录，也可点击 **Use your own API key instead** 跳过云端登录并使用自有密钥。

## 使用 nanoMuse

- **聊天**：支持主聊天与旁聊、流式输出、工具调用卡片、附件上传（单文件上限 `25 MB`），以及在敏感操作前弹出 Sentinel 审批卡片。
- **动态**：展示每日简报、待办提醒、截止时间卡片以及 **While you were away** 后台汇总。
- **点子**：基于目标、记忆和最近对话生成任务建议。
- **目标**：创建和跟踪目标，设置分类、目标日期、执行计划与定期跟进节奏。
- **资源库**：浏览、预览并管理 `/workspace` 中的文件及 `attachments/<date>/` 下的上传附件。
- **设置与连接**：配置模型服务商、自定义 OpenAI 兼容端点、MCP 服务器、邮箱/日历/通讯录连接器、加密保险库密钥名、Sentinel 模式（`ask` / `strict` / `auto`）、主动性、通知与界面语言（英文与简体中文）。

## 扩缩容

本模板固定为单副本 StatefulSet（`replicas: 1`、`minReplicas: "1"`、`maxReplicas: "1"`）。nanoMuse 在 `/data` 下使用本地 SQLite 数据库（`goals.db`、`memory.db`、`reminders.db`、`scheduled-deliveries.db`、`triggers.db`）和 JSON/JSONL 文件，并在进程内运行调度器与审批队列，两个 PVC 均为 `ReadWriteOnce`，请保持单副本并采用纵向扩缩容。

可在 Canvas 的 StatefulSet 资源卡片中调整 CPU 和内存。当前经过验证的基线为请求 `100m` CPU / `25Mi` 内存、上限 `1` CPU / `256Mi` 内存。若经常上传接近上限的大文件、挂载较多 MCP 服务器，或切换到包含 Chromium 的上游 `-browser` 镜像（需额外内存和 `/dev/shm`），建议按 Sealos 阶梯规格升至 `2` CPU / `512Mi` 或 `1024Mi`，并在滚动重建后复查零 OOM 与 `< 10%` CFS 节流。

两个 PVC 初始均为 `1Gi`。当对话历史、日志或工作区附件接近容量时，在 Canvas 中扩容 `vn-data-<app-name>-0` 或 `vn-workspace-<app-name>-0`。扩容或替换卷前请先备份数据。

## 故障排查

### 打开 `#token=` 后页面仍提示输入访问令牌

**现象：** 访问 `https://<app-host>.<Sealos 域名>/` 显示 **连接到你的 nanoMuse**，或在已打开的裸域名标签页粘贴 `#token=<token>` 后未自动进入界面。

**原因与处理：** 前端仅在首次挂载时读取 URL 片段 `#token=`。请从 App 卡片在新标签页打开，或在粘贴 `#token=<token>` 后手动刷新一次页面。访问令牌可从 StatefulSet 环境变量 `NANOMUSE_SERVER_TOKEN` 或启动日志（`kubectl -n <namespace> logs statefulset/<app-name> --tail=50 | grep '#token='`）读取。避免使用 `?token=` 查询参数，nanoMuse 会按设计返回 HTTP `401`。

### 大文件上传触发 OOMKilled（退出码 137）或冷启动明显变慢

**现象：** 上传较大附件返回 HTTP `503`，`kubectl describe pod` 显示 `OOMKilled`（退出码 `137`），或冷启动远超约 15 秒。

**原因与处理：** 线上测试表明，`128Mi` 内存在 15MB 上传时触发 `OOMKilled`，`500m` CPU 在冷启动阶段节流了 `46.92%` 的 CFS 周期。请至少保留已验证的 `1` CPU / `256Mi` 上限（请求 `100m` / `25Mi`）。若业务常上传接近 `25 MB` 的文件或运行较多 MCP 工具，请将内存升至 `512Mi` 并检查 `/sys/fs/cgroup/memory.events` 与 `cpu.stat`。

### 对话无法开始或日志提示 "No model yet"

**现象：** 启动日志出现 `No model yet`，或引导清单上的 **开始** 按钮始终提示先添加模型。

**原因与处理：** 模板默认不内置模型 API 密钥。请在 Web 控制台的 **Connections** 中添加服务商密钥（保存至加密保险库与 `/data/app-settings.json`），在 **账号** 中登录 nanoMuse Cloud 中继，或在部署时传入 `llm_provider`、`llm_model`、`llm_base_url` 和 `llm_api_key`。

### 页面顶部持续显示「正在重新连接到你的 nanoMuse…」

**现象：** Web 控制台可正常加载 HTML，但状态栏长期提示重连。

**原因与处理：** 检查 `-ws` Ingress 是否存在、是否与根 Ingress 共享相同的域名和 TLS Secret，以及是否设置了 `backend-protocol: WS` 和 `3600` 秒读写超时。运行 `kubectl -n <namespace> get ingress | grep <app-name>` 并确认 Pod 处于 `1/1 Ready`。

上游使用与缺陷反馈请参阅 [nanoMuse 自托管指南](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/docs/self-hosting.md) 与 [nanoMuse Issues](https://github.com/nano-muse/nanoMuse/issues)。平台问题请参阅 [Sealos 文档](https://sealos.io/docs)。

## 许可证

nanoMuse 采用 [GPL-3.0-or-later](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/LICENSE) 许可证。第三方组件说明见 [THIRD_PARTY_NOTICES.md](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/THIRD_PARTY_NOTICES.md)。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
