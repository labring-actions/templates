# 在 Sealos 上部署和托管 LangBot

LangBot 是一个开源 AI 聊天机器人平台，可连接大语言模型、即时通讯平台、知识库、Agent 和插件。本 Sealos 模板运行 LangBot 4.11.9 及其 Plugin Runtime，配套持久化存储和托管 HTTPS 入口。

![LangBot 仪表盘](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/langbot/website-screenshot.webp)

## 关于托管 LangBot

LangBot 用一个 Web 工作区完成机器人创建、Pipeline 或 Agent 路由、模型提供商配置和插件扩展。平台适配器覆盖 Discord、Telegram、Slack、Lark、企业微信、QQ、微信、钉钉、KOOK、LINE、Satori、Matrix、HTTP 等即时通讯入口。

本模板创建一套 StatefulSet，其中运行两个容器。主容器在 `5300` 端口运行 Quart Web 服务、内置管理界面、平台适配器、Pipeline 引擎、SQLite 持久化和本地向量数据。Plugin Runtime 容器在 `5400` 端口运行 `lbp rt`，通过 Pod 内 WebSocket 和生成的令牌连接主进程。两个容器共享 `/app/data`，数据库、配置、插件和运行时状态会随 Pod 重启一起保留。

部署只通过 HTTPS Ingress 把 `80` 端口转发到应用的 `5300` 端口。模板不启动高权限 Box 沙箱，也不发布 `2280-2285` 平台反向连接端口。HTTP 机器人使用公开 Webhook 路径 `/bots/<bot-uuid>`；依赖独立反向端口的平台连接需要匹配该协议的额外网络设计。

## 常见使用场景

- **搭建多平台助手**：用同一套模型和对话设计连接多个即时通讯平台。
- **创建 RAG 问答机器人**：上传知识文档、建立向量集合，并基于自有资料回答。
- **运行 Agent 工作流**：通过 Pipeline 编辑器、Agent Runner、工具调用和 MCP 集成完成多步骤任务。
- **扩展插件能力**：从内置市场安装 Python 插件，并由 Plugin Runtime 统一运行。
- **提供 HTTP 机器人**：创建 HTTP Bot，把签名或普通 Webhook 事件发送到稳定的公网地址。
- **比较模型配置**：在同一个仪表盘中比较模型提供商、提示词和 Pipeline 设置，再发布机器人。

## 托管 LangBot 的依赖

模板包含 LangBot 应用、Plugin Runtime、生成的运行时控制令牌、一个持久卷、Service、托管 HTTPS Ingress 和 App 入口。首次创建账号和管理需要浏览器。模型调用、平台 Webhook、知识库导入、插件安装和其他外部集成需要 Pod 具备出站网络。

### 部署依赖

- [LangBot 官网](https://langbot.app) - 产品介绍、托管服务和文档
- [LangBot 文档](https://langbot.app/docs) - 安装、平台适配器、Pipeline 和运维说明
- [LangBot 源码仓库](https://github.com/langbot-app/LangBot) - 源代码、版本发布和问题跟踪
- [LangBot 容器镜像](https://hub.docker.com/r/rockchin/langbot) - 模板使用的官方镜像
- [LangBot Kubernetes 指南](https://langbot.app/docs) - 官方清单和部署建议
- [LangBot 插件 SDK](https://github.com/langbot-app/langbot-plugin-sdk) - 插件 API 和运行时实现
- [Sealos 文档](https://sealos.io/docs) - 平台概念、存储、网络和运维

## 实现细节

**架构组件：**

- **LangBot StatefulSet**：单副本运行 `rockchin/langbot:v4.11.9`，监听 `5300` 端口，提供 Web UI、HTTP API、Webhook 路由、平台适配器、Pipeline 与 Agent 运行时、SQLite 数据库和本地向量库。
- **Plugin Runtime 边车容器**：同一镜像通过 `uv run --no-sync -m langbot_plugin.cli.__init__ rt` 启动，监听 `5400` 端口，负责插件发现、安装和运行，并通过 `ws://127.0.0.1:5400/control/ws` 连接 LangBot。
- **运行时控制令牌**：由 `defaults.runtime_control_token` 生成，以 `LANGBOT_PLUGIN_RUNTIME_CONTROL_TOKEN` 注入两个容器，用于本地控制 WebSocket 鉴权。
- **共享持久化存储**：两个容器都把 1Gi 的 `vn-appvn-data` 卷挂载到 `/app/data`，统一保存 `data/langbot.db`、配置、日志、媒体缓存、插件源码和 Plugin Runtime 环境。
- **Box 运行时**：`BOX__ENABLED=false`。模板不部署可选 Box 沙箱，也不挂载 Docker socket；Skill 仍可管理，沙箱执行工具不可用。
- **Service 与 Ingress**：ClusterIP `80` 端口转发到 LangBot 的 `5300` 端口。托管 Ingress 提供 TLS、`32m` 请求体上限、300 秒代理超时和更大的请求头缓冲区。
- **公网地址**：`API__WEBUI_URL` 与 `API__WEBHOOK_PREFIX` 使用 `https://<生成域名>`。HTTP Bot 的 Webhook 地址位于 `/bots/<bot-uuid>`。
- **App 入口**：打开生成的 HTTPS 地址；新实例进入首次设置，已有账号进入登录页。

**配置：**

- **应用镜像**：`rockchin/langbot:v4.11.9`
- **应用端口**：`5300`
- **Plugin Runtime 端口**：`5400`，本模板仅在 Pod 网络内可达
- **数据库**：SQLite，路径 `/app/data/langbot.db`
- **向量存储**：Chroma 数据位于共享的 `/app/data` 卷
- **时区**：`Asia/Shanghai`
- **副本策略**：单副本 StatefulSet，由模板注解固定
- **健康检查**：应用与 Plugin Runtime 均使用 `/healthz`
- **认证**：第一个本地账号通过设置流程创建，并成为 Workspace Owner。模板不预置密码，密码哈希保存在 SQLite 中。
- **Box**：通过 `BOX__ENABLED=false` 关闭
- **反向连接端口**：Service 和 Ingress 均不发布 `2280-2285`

**资源配置：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| LangBot | 200m | 2 | 204Mi | 2048Mi | 共享 1Gi |
| Plugin Runtime | 100m | 1 | 102Mi | 1024Mi | 共享 1Gi |

最终模板达到 `2/2 Ready`，两个容器均保持 0 重启。在 60 秒内完成 94 次页面切换，覆盖仪表盘、机器人、Pipeline、监控、Agent、插件和设置，两个容器均新增 0 个 CFS 节流周期；平均 CPU 分别为 `14.7m` 和 `0.2m`，内存分别约 `461Mi` 和 `137Mi`。Pod 重启后，管理员账号、HTTP 机器人、事件路由和 Plugin Runtime 连接全部保持。通过 `/bots/<uuid>` 投递的签名请求返回 `202`，错误入站密钥返回 `401`。

## 为什么在 Sealos 上部署 LangBot？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，为 LangBot 提供应用运行、持久化存储、网络和运维能力：

- **一键部署**：用一个模板创建 LangBot、Plugin Runtime、控制令牌、卷、Service、Ingress 和 App 入口。
- **Kubernetes 基础**：把两个 LangBot 进程作为一套 StatefulSet 运行，并提供健康检查和资源控制。
- **按量使用资源**：从实测的请求与上限配置起步，在 Canvas 资源卡片中调整 CPU 或内存。
- **持久化存储**：用一个 1Gi 卷跨重启保存数据库、配置、插件和运行时状态。
- **公网 HTTPS**：通过托管 TLS 域名发布仪表盘和机器人 Webhook，无需额外反向代理。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod、日志、事件、资源使用和重启情况。

## 部署指南

1. 打开 [LangBot 模板](https://sealos.io/products/app-store/langbot)，点击 **Deploy Now**。
2. 检查生成的应用名称和 HTTPS 域名。模板没有额外必填参数。
3. 等待 2-3 分钟，直到 StatefulSet、Plugin Runtime、Service、Ingress 和 TLS 证书全部就绪。
4. 打开生成的 HTTPS 地址。首次访问会显示 LangBot 设置流程。
5. 使用邮箱和密码创建初始管理员账号，然后登录。
6. 在 **Models** 中配置模型提供商，并在 **Bots** 中创建机器人。
7. 选择平台适配器，填写凭据，并发送测试消息或 Webhook 事件。
8. 打开 **Extensions** 浏览插件市场，确认 Plugin Runtime 状态为已连接。

### 首次登录与管理员创建

LangBot 通过设置流程初始化本地账号。使用邮箱和强密码创建第一个账号，该账号会成为默认 Workspace 的 Owner。后续账号需要 Workspace 邀请。

模板不提供默认管理员凭据。请在离开设置页面前把首个账号保存到密码管理器。SQLite 数据库和 LangBot 配置都位于 `/app/data`，Pod 重启后账号会保留。

### 连接机器人

在 **Bots** 中创建机器人，选择适配器并填写该平台要求的凭据。仪表盘会显示机器人 UUID，以及支持 HTTP 投递的适配器的 Webhook 地址。

对于 HTTP Bot，把生成的 `https://<域名>/bots/<bot-uuid>` 填入发送平台。适配器支持入站签名或共享密钥时，请一并配置，并确保回调地址与公网域名一致。模板只转发应用端口，需要独立反向 WebSocket 端口的适配器需要另加 Ingress 路径。

入站 HTTP Bot 请求使用 `X-LB-Timestamp` 和 `X-LB-Signature`。签名由 `sha256=` 前缀加十六进制 HMAC-SHA256 组成，计算内容为 `<timestamp>.<原始请求体>`，密钥为入站签名密钥。有效投递返回 HTTP `202`；生成回复需要先配置模型提供商。

### 使用 Plugin Runtime

Plugin Runtime 与主应用一起启动，并共享 `/app/data`。从 **Extensions** 安装插件，然后确认状态从安装中变为运行中。插件包数据、依赖环境和每个安装实例的状态都会保存在共享卷中。

控制 WebSocket 使用生成的令牌，并通过 Pod 内回环地址连接。请保持 `5400` 端口只在 Pod 内使用，不要把该端口加入 Service。

## 使用 LangBot

**Dashboard** 汇总执行次数、成功率、运行中任务、失败数、Token、活跃会话和 Plugin Runtime 状态。**Bots** 管理平台连接、路由和 Webhook。**Processors** 组织 Pipeline 与 Agent。**Knowledge** 管理文档集合和向量检索。**Models** 配置模型提供商。**Extensions** 安装插件。**API Integration** 为外部客户端提供密钥和服务地址。

新机器人自带默认 Pipeline。连接正式平台之前，可以用 **Debug Chat** 测试提示词和模型设置。响应规则、访问控制、限流、长消息处理和 Agent 绑定都在机器人和 Pipeline 编辑器中配置。

## 备份与持久化

备份 `/app/data` 卷可以保留 SQLite 数据库、配置、插件源码、Plugin Runtime 环境、上传的知识文件和向量数据。为获得一致备份，请先停止写入，或使用卷快照。

生成的运行时控制令牌通过 Pod 环境变量注入，并随部署生命周期保持稳定。把备份恢复到新部署时，涉及加密或签名的值需要匹配的应用密钥。请把部署参数与卷备份一起保存。

## 扩缩容

优先纵向扩容。加载大型知识库、并发运行多个 Pipeline 或使用较重 Agent 工作负载时，提高 LangBot 内存上限。多个插件或依赖构建同时运行时，提高 Plugin Runtime 上限。

模板使用单副本 StatefulSet，因为 SQLite、本地向量数据和 Plugin Runtime 状态共享同一个 ReadWriteOnce 卷。水平扩容前，需要先接入外部数据库和共享向量存储，并把 Plugin Runtime 拆成独立服务。

## 故障排查

### Webhook 返回 202 但没有回复

HTTP `202` 表示签名事件已进入 Pipeline。请查看机器人日志中的 `message.received` 路由，再打开绑定的 Processor 并检查运行日志。模型提供商缺少 API Key 时会报 `No API key is configured for this model provider`；在 **Models** 中添加密钥、绑定到 Processor，然后重新发送事件。

### 首次访问没有显示设置页

数据库中已经存在账号，LangBot 会打开登录页。请使用保存的管理员凭据，或由现有 Workspace 邀请新账号。删除卷会重新初始化数据库，并清除当前所有机器人和知识库。

### Plugin Runtime 显示未连接

查看 `plugin-runtime` 容器日志和 `5400` 端口的 `/healthz` 探针。确认两个容器使用相同的 `LANGBOT_PLUGIN_RUNTIME_CONTROL_TOKEN`，并且 `PLUGIN__RUNTIME_WS_URL` 指向 `ws://127.0.0.1:5400/control/ws`。令牌不一致或边车重启都会让主应用无法使用插件。

### 仪表盘返回 HTTP 502 或 503

应用需要先完成数据库、配置和 Web 服务启动，Ingress 才能正常转发。请查看启动探针、Pod 事件和主容器日志中的数据库迁移或卷错误。首次拉取镜像和初始化可能需要数分钟。

### Webhook 返回 404 或 403

请使用机器人页面显示的完整公网地址。机器人被禁用时返回 `403`，UUID 不存在时返回 `404`。确认平台把请求发送到 `/bots/<bot-uuid>`，机器人已经启用，并且回调域名与 `API__WEBHOOK_PREFIX` 一致。

### 平台连接需要反向端口

模板只发布 HTTPS 应用端口。需要 `2280-2285` 入站反向 WebSocket 的适配器，需要增加 Service 和 Ingress，或改用适合该协议的连接方式。`/bots/<bot-uuid>` 的 HTTP Webhook 可以直接使用托管 HTTPS 域名。

### 沙箱执行工具不可用

`BOX__ENABLED=false` 会关闭可选 Box 沙箱。Skill 管理和只读 Skill 资源仍可使用，需要容器执行的工具会被禁用。只有在部署具备所需沙箱运行时和隔离能力时，才应开启 Box。

### 插件安装失败

检查 Pod 访问插件市场和包源的出站网络，然后查看两个容器的日志。Plugin Runtime 需要 `/app/data` 下的可写空间，以及足够构建依赖环境的内存。构建失败后可以在扩展开详情页重试。

### 获取帮助

- [LangBot 文档](https://langbot.app/docs)
- [LangBot GitHub Issues](https://github.com/langbot-app/LangBot/issues)
- [LangBot Discord](https://discord.gg/langbot)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

LangBot 采用 [Apache License 2.0](https://github.com/langbot-app/LangBot/blob/master/LICENSE) 发布。本 Sealos 模板是独立的部署定义，遵循 templates 仓库的许可证。
