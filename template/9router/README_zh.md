# 在 Sealos 上部署和托管 9Router

9Router 是一个自托管 AI 网关，通过一个 OpenAI 兼容端点把编码工具连接到多个模型供应商。本 Sealos 模板以持久化仪表盘和 API 服务的形式运行 9Router 0.5.123，并提供托管 HTTPS。

![9Router AI 路由平台](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/9router/website-screenshot.webp)

## 关于托管 9Router

9Router 提供 Web 仪表盘、OpenAI 兼容 API、供应商连接、故障转移路由、用量分析、配额跟踪和 API Key 管理。应用把 SQLite 数据库和运行时状态保存在 `/app/data`，因此供应商设置、仪表盘密码、API Key 和用量历史在 Pod 重启后保持不变。

本模板运行一个 StatefulSet，其中包含一个监听 `20128` 端口的 9Router 容器。1Gi 持久卷挂载到 `/app/data`，Service 和 Ingress 通过托管 HTTPS 域名发布仪表盘和 API。部署过程无需外部数据库或缓存。

首次登录密码由必填部署输入 `initial_password` 提供。模板会自动生成会话、API Key 派生和机器身份所需的运行时密钥。线上验证使用的配置为 `200m` CPU 和 `12Mi` 内存请求，`2` CPU 和 `128Mi` 内存上限。

## 常见使用场景

- **模型供应商聚合**：通过一个 Base URL 把 Claude Code、Codex、Cursor、Cline 等客户端连接到多个上游供应商。
- **自动故障转移**：当供应商达到配额或返回错误时，把请求路由到备用模型或账号。
- **团队 API 网关**：签发独立的 9Router API Key，并按工具、供应商和模型检查用量。
- **成本可见性**：在仪表盘中跟踪 Token 消耗、估算成本和请求历史。
- **本地 AI 运维**：把路由配置、凭据和用量数据保存在自管基础设施中。
- **协议兼容**：提供 OpenAI 兼容工作负载，并把请求转换为受支持的供应商 API。

## 托管 9Router 的依赖

模板包含 9Router StatefulSet、一个持久卷、Service、HTTPS Ingress 和 App 入口。仪表盘需要浏览器访问。模型路由需要集群能够通过 HTTPS 出网访问每个已配置供应商，并提供有效的供应商凭据或 OAuth 会话。

### 部署依赖

- [9Router 官网](https://9router.com/) - 产品介绍、设置指南和供应商文档
- [9Router 代码仓库](https://github.com/decolua/9router) - 源代码、发布说明和 issue 跟踪
- [容器镜像](https://hub.docker.com/r/decolua/9router) - 模板使用的镜像
- [0.5.123 版本信息](https://github.com/decolua/9router/blob/main/package.json) - 应用版本和运行时依赖
- [9Router 文档](https://9router.com/) - 仪表盘、供应商和 CLI 集成参考
- [Sealos 文档](https://sealos.io/docs) - 平台概念、存储、网络和运维手册

## 实现细节

**架构组件：**

- **9Router StatefulSet**：单副本运行 `decolua/9router:0.5.123`，其中包含 Next.js 仪表盘、API 网关、SQLite 数据库和后台运行时进程。
- **应用卷**：1Gi 卷挂载到 `/app/data`，保存 SQLite 数据、生成的密钥、供应商连接、API Key 和用量记录。
- **Service**：ClusterIP 的 `80` 端口转发到容器 `20128` 端口。
- **Ingress**：Sealos 托管 HTTPS 域名，配置 32Mi 请求体上限和 300 秒代理超时。
- **App 入口**：打开 `/dashboard`，未登录访问会跳转到密码登录页。

**配置：**

- **镜像**：`decolua/9router:0.5.123`
- **容器端口**：`20128`
- **数据目录**：`/app/data`
- **仪表盘登录**：`https://<生成的域名>/login`
- **首次登录密码**：部署输入 `initial_password`
- **OpenAI 兼容端点**：`https://<生成的域名>/v1`
- **健康检查**：`GET /api/health`
- **会话 Cookie**：为 HTTPS 公网入口启用安全模式
- **运行时身份**：自动生成会话、API Key 和机器身份密钥
- **请求日志**：默认关闭，可在 Settings 中开启可观测性
- **安全上下文**：以 UID 和 GID `1000` 运行，移除全部 Linux capabilities，禁止权限提升，并启用 `RuntimeDefault` seccomp 配置

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 9Router | 200m | 2 | 12Mi | 128Mi | 1Gi |

最终配置通过了冷启动、首次仪表盘登录、Providers、Usage 和 Settings 导航，以及 60 秒稳定性验证，重启次数为零。新建的 API Key 在 Pod 重启后仍然可用。内存稳定在约 `59Mi`。`1` CPU 上限在启动阶段超过 CFS 节流验收阈值，`2` CPU 完成了采样启动并且没有节流周期。

## 为什么在 Sealos 上部署 9Router？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，通过一个界面为 9Router 提供计算、存储、网络和运维能力：

- **一键部署**：从一个模板创建 StatefulSet、卷、Service、Ingress 和 App 入口。
- **托管 HTTPS**：为仪表盘和 OpenAI 兼容 API 提供公网 TLS 端点。
- **持久化配置**：在重启后保留供应商连接、API Key、密码状态和用量历史。
- **资源控制**：随着请求量增长，在资源卡片中调整 CPU 和内存。
- **运维可见性**：通过 Canvas 或 Sealos AI 对话查看 Pod 日志、事件和指标。
- **自托管数据**：把路由元数据和模型供应商配置保存在自己的工作空间中。

## 部署指南

1. 打开 [9Router 模板](https://sealos.io/products/app-store/9router)，点击 **Deploy Now**。
2. 输入至少 12 个字符的 `initial_password`，确认生成的应用名称和公网域名。
3. 等待 2-3 分钟，让 StatefulSet、卷、Service、Ingress 和 TLS 证书就绪。
4. 打开生成的 HTTPS 地址，登录页位于 `/login`。
5. 使用部署时填写的 `initial_password` 登录。
6. 打开 **Providers**，连接 OpenAI/Anthropic 兼容端点，或完成供应商 OAuth 流程。
7. 打开 **Endpoint & Key** 查看 `/v1` 端点，复制 API Key，并在客户端准备就绪时启用 API Key 强制校验。
8. 首次登录后在 **Settings** 中修改仪表盘密码，并把新密码保存到密码管理器。

### 首次登录与客户端设置

仪表盘使用单一密码登录，没有独立的管理员用户名。在 `/login` 页面输入部署输入对应的密码即可。供应商 OAuth 会话和账号凭据在登录后配置；首次登录密码只保护仪表盘。

把 OpenAI 兼容客户端指向 `https://<生成的域名>/v1`，然后在 **Endpoint & Key** 中创建或复制 API Key。当端点对其他用户可见时，保持 **Require API key** 开启。端点、供应商连接和 Key 状态都保存在持久卷中。

## 使用 9Router

**Providers** 管理 OAuth 账号和自定义 OpenAI/Anthropic 兼容连接。自定义供应商需要提供 Base URL、API Key 和模型列表。**Combo & Vision Adapter** 定义跨供应商和模型的故障转移或多模态组合。

**Endpoint & Key** 展示 OpenAI 兼容 Base URL 和 API Key 控制项。默认 Key 可以显示，并限制到指定客户端。**Usage** 展示请求、Token 消耗、估算成本、供应商汇总、模型汇总和请求历史。**Quota Tracker** 汇总账号配额，**Token Saver** 提供请求压缩选项。

运行时把 SQLite 数据库保存在 `/app/data/db/data.sqlite`。Settings、供应商连接和生成的密钥都保存在同一个 `/app/data` 卷下。Pod 重启会保留登录会话和已配置连接；删除 PVC 会删除全部应用状态。

## 备份与持久化

备份完整 `/app/data` 卷，以保留数据库、生成的密钥和运行时文件。仪表盘 Settings 中同时提供 **Download Backup** 和 **Import Backup**。备份文件可能包含供应商 Token、API Key 和账号元数据，需要按敏感数据保护。

应用使用 SQLite 和本地文件，请保持单副本运行。StatefulSet 和 PVC 使用 ReadWriteOnce 存储。扩大规模时先提高内存和 CPU；供应商并发、长请求日志和较大的用量数据库是主要增长来源。

## 扩缩容

当大量请求并发路由时提高 CPU 上限，当用量数据库或供应商连接状态增长时提高内存。保持请求值与资源阶梯一致，并为 Next.js 路由加载和后台供应商任务保留余量。

默认 SQLite 和本地文件配置不支持水平扩容。每个持久卷运行一个 9Router 副本。需要团队隔离时，部署多个独立实例，并为每个实例配置独立卷和 API Key。

## 故障排查

### 登录页拒绝部署密码

打开 `/login`，确认密码与 `initial_password` 完全一致。仪表盘密码区分大小写。如果部署从旧模板升级，密码可能已保存在应用数据库中，可以在 Settings 中修改。

### 仪表盘一直显示 `Loading...`

首次路由加载需要 Node.js 准备仪表盘 bundle。等待 Pod 进入 Ready，并在冷启动后允许最多一分钟。如果页面持续空白，检查容器日志中的 JavaScript 启动错误，并确认 `128Mi` 内存上限没有触发 `OOMKilled` 重启。

### 供应商校验失败

检查供应商 Base URL、API Key、账号状态和出网访问。部分供应商有地区或账号限制。当供应商提供兼容 API 但不在内置 OAuth 列表中时，使用自定义 OpenAI/Anthropic 连接。

### API 请求返回 `401` 或 `403`

在客户端授权头中发送 9Router API Key，并确认仪表盘中的 **Require API key** 已开启。启用强制校验后，公网 `/v1` 端点会拒绝没有有效 Key 的请求。API Key 与仪表盘密码独立管理。

### Pod 因 `OOMKilled` 重启

`128Mi` 配置通过了本模板使用的低负载验证。大型仪表盘会话、长请求日志或供应商工作负载会提高内存占用。把内存上限提高到 `256Mi` 或资源阶梯的下一档，然后重试。

### 供应商请求超时

检查集群到供应商端点的出网访问和上游服务状态。流式响应或工具调用可能超过 Ingress 代理窗口。查看仪表盘请求历史和 Pod 日志，区分上游故障与应用路由错误。

### 重新部署后修改消失

确认 StatefulSet 仍使用 `vn-appvn-data` 卷声明，且 PVC 保持 `Bound`。替换或删除卷会创建全新数据库，并删除供应商连接、API Key 和密码状态。

### 获取帮助

- [9Router 文档](https://9router.com/)
- [9Router GitHub issues](https://github.com/decolua/9router/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

9Router 基于 [MIT 许可证](https://github.com/decolua/9router/blob/main/LICENSE)发布。本 Sealos 模板是一个独立部署定义，使用 templates 仓库的许可证分发。
