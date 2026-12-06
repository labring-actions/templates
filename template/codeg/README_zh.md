# 在 Sealos 上部署和托管 Codeg

Codeg 是自托管的多 Agent 编码工作台，把 Claude Code、Codex、Gemini CLI、OpenCode 等运行时集中到一个浏览器界面，并提供会话、Diff、终端、Worktree、自动化和 Token 用量视图。本模板在 Sealos Cloud 上以单个 StatefulSet 部署 Codeg 0.52.0，提供持久化数据卷和 HTTPS 访问入口。

![Codeg 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/codeg/website-screenshot.webp)

## 关于托管 Codeg

Codeg 把编码 Agent 工作区、会话历史、文件浏览、Diff 审查、Git 操作、终端、项目启动、自动化和多 Agent 协作整合到一个 Web 应用。服务器把工作区元数据、会话、设置、上传文件、模型提供商配置和运行时集成状态保存在 `/data` 下的 SQLite 数据库中。

本模板在端口 `3080` 上运行 `codeg-server`，包含一个 StatefulSet、一个 1Gi 数据卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。访问令牌来自 `access_token` 部署输入，登录页验证令牌后保存浏览器会话。容器保留上游镜像的进程用户，以便 Agent 运行时和包安装器写入其管理的路径。

服务通过公网 HTTPS 主机提供带认证的控制 API 和 WebSocket 传输。携带 Bearer Token 的 `POST /api/health` 返回应用状态和版本。Agent 启动的开发服务器端口桥默认关闭，使部署集中在一个 HTTPS 主机；Agent 编辑、Git、终端、会话和自动化流程保持可用。

## 常见使用场景

- **多 Agent 开发**：在一个工作区运行 Claude Code、Codex、Gemini CLI、OpenCode 和其他 ACP 兼容 Agent。
- **远程编码会话**：从任意设备打开持久化浏览器工作区，无需保持桌面应用在线。
- **会话搜索与交接**：导入、搜索、恢复会话，并在受支持的运行时之间交接。
- **Git 与 Worktree 流程**：在内置 Git 界面审查 Diff、管理分支和 Worktree、暂存文件并提交。
- **定时 Agent 工作**：配置自动化与待办队列，在隔离 Worktree 中运行任务。
- **Token 与成本监管**：查看用量趋势、缓存命中率、活动、模型、Agent 和按 API 标价估算的成本。
- **团队工作区**：让多名运维人员通过一个访问令牌和 HTTPS 入口共享编码工作区。

## Codeg 托管依赖

模板包含一个 Codeg StatefulSet、一个 1Gi 持久卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。Agent 运行时、模型提供商凭据、Git 远程仓库和可选聊天频道集成在部署后通过 Codeg 配置。

### 部署依赖

- [Codeg 文档](https://docs.codeg.app) - 产品文档和功能指南
- [Codeg 部署指南](https://docs.codeg.app/getting-started/deployment) - Docker、令牌、反向代理和存储说明
- [Codeg 配置参考](https://docs.codeg.app/getting-started/configuration) - 环境变量、上传限制和运行时设置
- [Codeg GitHub 仓库](https://github.com/spacering-net/codeg) - 源代码、问题跟踪和版本历史
- [Codeg 容器镜像](https://github.com/spacering-net/codeg/pkgs/container/codeg) - 本模板使用的 `ghcr.io/spacering-net/codeg` 镜像
- [Codeg 版本发布](https://github.com/spacering-net/codeg/releases) - 版本历史和发布资产

## 实现细节

**架构组件：**

- **Codeg StatefulSet**：一个副本，运行 `ghcr.io/spacering-net/codeg:0.52.0`，容器端口为 `3080`。
- **持久卷**：1Gi ReadWriteOnce 卷挂载到 `/data`，保存 SQLite 数据库、上传文件、设置、Agent 配置、模型提供商元数据和 CLI 端点文件。
- **Codeg Web 工作区**：提供浏览器界面、带认证的 REST API 和 WebSocket 传输。
- **Codeg Supervisor**：作为镜像入口运行服务器，并支持容器存活期间的应用内更新。
- **Service**：ClusterIP 端口 `80` 转发到 Codeg HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，配置 32Mi 请求体上限、300 秒代理超时、更大的请求头和 30 天静态资源缓存。
- **App 入口**：从 Sealos 桌面打开 Codeg 登录页。

**配置：**

- **镜像**：`ghcr.io/spacering-net/codeg:0.52.0`
- **Web 端口**：`3080`
- **Service 端口**：`80`
- **绑定地址**：`0.0.0.0`
- **访问令牌**：必填输入 `access_token`，默认生成 32 字符，并通过 `CODEG_TOKEN` 传入
- **数据目录**：使用镜像默认的 `/data`，并挂载持久卷
- **端口桥**：通过 `CODEG_BRIDGE_PORTS=off` 关闭
- **时区**：`Asia/Shanghai`
- **运行用户**：沿用上游镜像进程用户，配置 `allowPrivilegeEscalation: false`、丢弃全部 Linux 能力，并使用 `RuntimeDefault` seccomp 配置
- **持久化**：1Gi ReadWriteOnce 卷挂载到 `/data`
- **健康端点**：带认证的 `POST /api/health` 返回 `{"status":"ok","version":"0.52.0"}`
- **健康检查**：HTTP 端口上的 TCP 启动、就绪和存活探针

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codeg | 100m | 1 | 102Mi | 1024Mi | 1Gi 数据卷 |

该配置通过令牌登录、工作区加载、认证健康检查、会话标签创建和 Pod 替换验证，重启次数为零。启动后内存稳定在约 50Mi，远低于 1024Mi 上限。Agent 进程、终端会话和运行时安装会占用更多内存；多个大型 Agent 并发运行时，可以把上限提高到 2Gi 或 4Gi。

## 为什么在 Sealos 上部署 Codeg？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，把部署、网络、存储和运维集中在同一界面。在 Sealos 上部署 Codeg 可以获得：

- **一键部署**：直接启动完整的编码 Agent 服务器，省去组装 StatefulSet、Service、Ingress 和数据卷的步骤。
- **自动 HTTPS**：获得由平台管理的公网域名和 TLS 证书，覆盖工作区与 API。
- **持久化会话**：把 SQLite 状态、设置、上传文件和 Agent 配置保存在专用数据卷中。
- **托管访问令牌**：通过部署输入生成服务器令牌，并在 Deployment 环境中轮换。
- **浏览器工作区**：从笔记本、平板和其他浏览器访问同一套编码环境。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、存储和资源用量。
- **简洁更新流程**：通过更新的镜像标签重建，或在容器存活期间使用应用内更新器。

## 部署指南

1. 打开 [Codeg 模板](https://sealos.io/products/app-store/codeg) 并点击 **Deploy Now**。
2. 保留自动生成的 `access_token`，或替换为强值并记录首次登录凭据。
3. 等待部署完成，通常需要 2-3 分钟。
4. 打开公网地址，在登录页输入访问令牌。
5. 从工作区打开本地文件夹、克隆仓库或创建聊天会话。
6. 在 Agents 设置中安装或认证计划使用的 Agent 运行时，并按需添加模型提供商凭据。

## 登录与访问

Codeg 登录页在保存浏览器本地存储前会校验令牌。每个 API 和 WebSocket 请求都携带该凭据。在 StatefulSet 环境中更换令牌会让之前的浏览器会话失效，需要使用新值重新登录。

该令牌允许执行命令、访问文件、操作 Git 并控制 Agent。请把它视为管理员凭据，并把 Sealos 命名空间访问权限限制给可信运维人员。`/data` 卷包含 SQLite 记录、上传文件和已保存的工作区配置，请用同等标准保护数据卷访问。

自动化请求使用 `Authorization: Bearer <access_token>`。带认证的 `POST /api/health` 是轻量连接检查，工作区操作使用 `/api/*` 控制端点。

## 扩缩容

Codeg 的 SQLite 数据库和活动 Agent 进程位于一个 StatefulSet，因此本模板运行一个副本。多个 Agent、终端或长时间构建同时执行时，可以在 StatefulSet 资源卡中提高 CPU 或内存。

数据卷初始容量为 1Gi。存储类支持在线扩容时，可以通过 Sealos 存储界面扩展 PVC，并在调整容量前完成备份。安装规模扩大后，保持一个控制平面副本，让更多运维人员通过公网 HTTPS 地址接入。

## 故障排查

### 登录页提示令牌无效

请确认输入值与 StatefulSet 环境中的 `CODEG_TOKEN` 一致。轮换令牌后，从登录表单清除旧值并重新登录。部署输入值代表当前服务器令牌。

### 登录后请求返回 404 或 401

API 调用需要携带 Bearer Token，并使用 `/api/` 前缀。Codeg 只公开少量静态资源，工作区数据和 WebSocket 传输都需要令牌。

### Agent 卡片提示适配器缺失

打开 Agents 设置并安装所选运行时的适配器。各 Agent 的认证独立于 Codeg 访问令牌。容器包含 `git`、`ssh` 以及 Codeg MCP 和 CLI 配套组件。

### 开发服务器预览不可用

模板设置 `CODEG_BRIDGE_PORTS=off`，Agent 启动的开发服务器留在容器内部。需要预览时，可以增加额外 Service 和 Ingress 启用端口桥，或使用 Codeg 的工作区终端和文件预览。DNS 与 Ingress 支持时，通配符主机模式也是可选方案。

### 重启后工作区短暂提示 no healthy upstream

Pod 替换后，Ingress 需要几秒观察新的就绪端点。请确认 Pod 达到 `1/1 Ready`，且 1Gi PVC 保持 Bound。启动完成后会继续使用已有的 `/data` 状态。

### 获取帮助

- [Codeg 部署指南](https://docs.codeg.app/getting-started/deployment)
- [Codeg 配置参考](https://docs.codeg.app/getting-started/configuration)
- [Codeg GitHub 问题](https://github.com/spacering-net/codeg/issues)

## 许可证

Codeg 使用 Apache License 2.0。源代码仓库包含完整许可证文本和版权声明。
