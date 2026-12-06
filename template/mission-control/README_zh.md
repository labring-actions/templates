# 在 Sealos 上部署和托管 Mission Control

Mission Control 是面向 AI Agent 的自托管控制台，用于派发任务、审查运行、跟踪成本，并从一个 SQLite 驱动的仪表盘协调各类 Agent 运行时。本模板在 Sealos Cloud 上以单个 StatefulSet 部署 Mission Control 2.4.0，提供持久化数据卷和公网 HTTPS 访问入口。

![Mission Control 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mission-control/website-screenshot.webp)

## 关于托管 Mission Control

Mission Control 位于 Agent 运行时之上，为运维人员提供统一的工作管理界面。仪表盘整合任务收件箱、分配与审查流水线、Agent 注册表、活动流、定时任务、Webhook、Token 与成本视图、API 密钥、安全事件、记忆浏览和技能注册表。REST API、CLI、MCP Server、WebSocket 和 SSE 接口把同一套控制平面开放给 Agent 与自动化脚本。

本模板在端口 `3000` 上运行 Mission Control 2.4.0，并在 `/app/.data` 挂载 1Gi 持久卷。该卷保存 SQLite 数据库、认证状态、自动生成的 API Key、定时任务、任务历史、Agent 记录和应用设置。Pod 替换后，管理员账号、已注册 Agent、任务和配置继续保留。

首次启动时，如果用户表为空，系统会使用 `admin_username` 和 `admin_password` 输入创建管理员。Mission Control 在 `/app/.data/.generated-secrets` 中生成控制平面 API Key。部署配置了主机白名单、安全会话 Cookie、非 root 运行、能力丢弃，以及携带公网主机名的 HTTP 探针。独立仪表盘模式覆盖任务、项目、Agent、定时任务、Webhook、告警和成本报表；实时运行时会话在部署 OpenClaw Gateway 后接入。

## 常见使用场景

- **多 Agent 任务运营**：按收件箱、分配、执行、审查和完成状态流转工作，并为每项任务记录负责人。
- **运行时集群可视化**：查看 OpenClaw、Claude Code、Codex 等运行时的注册、心跳、会话和工作区状态。
- **成本与 Token 监管**：在一个运维仪表盘中审查各 Agent 的 Token 用量、成本、失败和活动记录。
- **审批与审计流程**：持久保存安全事件、审批记录、质量审查、完成回执和用户角色。
- **定时自动化**：创建周期任务模板、Webhook 和告警，让 Agent 按计划执行工作。
- **无界面 Agent 接入**：脚本和运行时通过 REST API、CLI 或 MCP Server 使用控制平面密钥完成任务操作。

## Mission Control 托管依赖

模板包含一个 Mission Control StatefulSet、一个 1Gi 持久卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。Agent 运行时在独立主机上运行，或按所选运行时适配器的支持方式在控制平面内运行。实时 Gateway 会话需要 Mission Control 与运维浏览器都能访问的 OpenClaw Gateway。

### 部署依赖

- [Mission Control 官网](https://mc.builderz.dev) - 产品概览和在线演示
- [Mission Control GitHub 仓库](https://github.com/builderz-labs/mission-control) - 源代码、问题跟踪和版本历史
- [Mission Control 快速入门](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/quickstart.md) - 首个 Agent 注册与任务循环
- [Mission Control 部署指南](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/deployment.md) - Docker、持久化数据、反向代理和 Gateway 说明
- [Mission Control 安全加固](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/SECURITY-HARDENING.md) - 主机白名单、Cookie、密钥和网络控制
- [Mission Control CLI 与 MCP 参考](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/cli-agent-control.md) - 无界面命令与 Agent 工具
- [Mission Control 容器镜像](https://github.com/builderz-labs/mission-control/pkgs/container/mission-control) - 本模板使用的 `ghcr.io/builderz-labs/mission-control` 镜像
- [Mission Control 版本发布](https://github.com/builderz-labs/mission-control/releases) - 版本历史和发布说明

## 实现细节

**架构组件：**

- **Mission Control StatefulSet**：一个副本，运行 `ghcr.io/builderz-labs/mission-control:2.4.0`，容器端口为 `3000`。
- **持久卷**：1Gi ReadWriteOnce 卷挂载到 `/app/.data`，保存 SQLite 数据库、API Key、会话、任务、Agent、定时任务和设置。
- **SQLite 控制平面存储**：在 `mission-control.db` 中保存本地控制平面状态，并带有 WAL 附属文件。
- **自动生成密钥文件**：`/app/.data/.generated-secrets` 保存首次启动生成的控制平面 `API_KEY`。
- **健康探针**：启动、就绪和存活探针访问 `/api/status?action=health`，并在 `Host` 头中携带公网主机名。
- **Service**：ClusterIP 端口 `80` 转发到 Mission Control HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，配置 32Mi 请求体上限、300 秒代理超时、更大的请求头和 30 天静态资源缓存。
- **App 入口**：从 Sealos 桌面打开 Mission Control 仪表盘。
- **可选运行时 Gateway**：部署 OpenClaw Gateway 后接入实时会话和运行时事件。

**配置：**

- **镜像**：`ghcr.io/builderz-labs/mission-control:2.4.0`
- **Web 端口**：`3000`
- **Service 端口**：`80`
- **管理员用户名**：必填输入 `admin_username`，默认值为 `admin`
- **管理员密码**：必填输入 `admin_password`，默认生成 16 字符，用于创建首个账号
- **认证密钥**：必填输入 `auth_secret`，默认生成 32 字符
- **主机白名单**：`MC_ALLOWED_HOSTS` 包含生成的公网主机名
- **安全 Cookie**：HTTPS 入口使用 `MC_COOKIE_SECURE=true`
- **运行时扫描**：通过 `MC_DISABLE_RUNTIME_SCAN=1` 关闭
- **Gateway 模式**：`NEXT_PUBLIC_GATEWAY_OPTIONAL=true` 支持独立仪表盘运行
- **数据目录**：通过 `MISSION_CONTROL_DATA_DIR` 设置为 `/app/.data`
- **运行用户**：非 root UID/GID `1001`，配置 `fsGroup: 1001`、`allowPrivilegeEscalation: false`、丢弃全部能力，并使用 `RuntimeDefault` seccomp 配置
- **持久化**：1Gi ReadWriteOnce 卷挂载到 `/app/.data`
- **健康检查**：HTTP 启动探针预留 600 秒，就绪和存活探针访问 `/api/status?action=health`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mission Control | 100m | 1 | 102Mi | 1024Mi | 1Gi 数据卷 |

该配置通过冷启动、管理员登录、Agent 注册、任务创建、Bearer API Key 访问和 Pod 替换验证，重启次数为零。浏览器操作期间内存稳定在约 116Mi。1024Mi 上限为仪表盘、API 和 SQLite 工作负载保留了充足余量；上游部署指南建议在 `/chat` 终端会话与高强度任务派发同时运行时把内存提升到 2G。

## 为什么在 Sealos 上部署 Mission Control？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，把部署、网络、存储和运维集中在同一界面。在 Sealos 上部署 Mission Control 可以获得：

- **一键部署**：直接启动控制平面，省去组装 StatefulSet、Service、Ingress 和持久卷的步骤。
- **自动 HTTPS**：获得由平台管理的公网域名和 TLS 证书，覆盖仪表盘与 API。
- **持久化控制平面状态**：把任务、Agent、会话、API Key 和设置保存在专用数据卷中。
- **托管凭据**：通过部署输入创建首个管理员并生成认证密钥。
- **私有网络默认配置**：主机白名单、安全 Cookie 和非 root 应用容器随部署生效。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、存储和资源用量。
- **Gateway 独立核心流程**：任务、项目、Agent、定时任务、Webhook、告警和成本视图从首次启动即可使用。

## 部署指南

1. 打开 [Mission Control 模板](https://sealos.io/products/app-store/mission-control) 并点击 **Deploy Now**。
2. 保留自动生成的 `admin_password` 和 `auth_secret`，或替换为强度更高的值。记录管理员用户名和密码。
3. 等待部署完成，通常需要 2-3 分钟。Mission Control 会初始化 SQLite 数据库并在首次启动时创建管理员。
4. 打开公网地址，使用 `admin_username` 账号和部署输入中的密码登录。
5. Agent 或脚本需要无界面访问时，打开 **Settings → Security**，复制或轮换控制平面 API Key。
6. 通过 `POST /api/agents/register` 注册 Agent，再通过任务看板、REST API、CLI 或 MCP Server 创建工作。

## 登录与访问

部署输入只在用户表为空时创建首个管理员。后续密码修改在 Mission Control 的用户管理面板中完成。已有账号在 Pod 替换后继续使用当前凭据，部署输入保留其首次引导值的角色。

控制平面 API Key 保存在 `/app/.data/.generated-secrets`，也可以在 **Settings → Security** 中轮换。该密钥和数据卷属于特权资源，因为 API 可以创建任务、注册 Agent 并读取控制平面状态。请把命名空间访问权限限制给负责该部署的运维人员。

Mission Control 对浏览器和 API 请求执行 `MC_ALLOWED_HOSTS` 校验。模板把生成的公网主机名加入白名单，并在每个探针请求中携带该主机名。使用自定义域名时，需要在 `MC_ALLOWED_HOSTS` 和 Ingress 规则中同时配置对应主机名。

## 扩缩容

SQLite 存储与 ReadWriteOnce 卷构成单写拓扑，因此本模板保持一个 Mission Control 副本。需要在 Canvas 中打开 StatefulSet 资源卡，提高 CPU 或内存限制来完成纵向扩容。`/chat` 终端、运行时安装器或高强度任务派发在控制平面内运行时，把内存上限提升到 2G。

数据卷初始容量为 1Gi。存储类支持在线扩容时，可以在 Sealos 存储界面扩展 PVC，并在调整容量前完成备份。团队规模扩大后，保持一个控制平面副本，并通过公网 API 或共享 Gateway 接入更多 Agent 运行时。

## 故障排查

### 部署更新后登录失败

管理员密码只在数据库没有用户时于首次启动创建。后续密码修改通过 Mission Control 的用户管理完成。请使用应用中的当前密码登录，或通过另一个管理员账号重置凭据。

### 健康检查或浏览器请求返回 403

Mission Control 会拒绝主机名不在 `MC_ALLOWED_HOSTS` 中的请求。确认白名单包含完整的公网主机名（包括自定义域名），并确认 Ingress 保留原始 `Host` 头。模板探针已经携带生成的公网主机名。

### Agent API 请求返回 401

请通过 `Authorization: Bearer <API_KEY>` 发送密钥。可以从 `/app/.data/.generated-secrets` 读取自动生成的密钥，或在 **Settings → Security** 中轮换新密钥，然后更新 Agent 配置。

### Pod 启动时间超过预期

启动探针为卷挂载、SQLite 恢复和 Next.js 初始化预留最多 600 秒。启动时间超过该窗口时，请检查 Pod 事件和日志，并确认 1Gi PVC 处于 Bound 状态。

### 获取帮助

- [Mission Control 部署指南](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/deployment.md)
- [Mission Control 安全加固](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/SECURITY-HARDENING.md)
- [Mission Control 问题跟踪](https://github.com/builderz-labs/mission-control/issues)

## 许可证

Mission Control 使用 MIT 许可证。源代码仓库包含完整许可证文本和版权声明。
