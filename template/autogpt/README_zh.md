# 在 Sealos 上部署和托管 AutoGPT

AutoGPT 是一个可自托管的 AI Agent 平台，用于构建、运行和共享自动化工作流。本 Sealos 模板以单个有状态应用运行 AutoGPT Platform 0.12.1，内置数据库、队列、缓存、图数据库、Web 代理和持久化存储，并提供公网 HTTPS 入口。

![AutoGPT 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/autogpt/website-screenshot.webp)

## 关于托管 AutoGPT

AutoGPT Platform 提供 AI 专家团队界面、基于 Block 的工作流编辑器、定时与事件驱动运行、Marketplace 列表、凭据管理和共享文件空间。团队可以用自然语言描述任务，由协调专家分派工作，并在平台中查看生成的文件和运行记录。

官方 `significantgravitas/autogpt:v0.12.1` 镜像在单个容器内打包了 Next.js 前端、FastAPI 后端服务、PostgreSQL 15、三节点 Valkey 集群、RabbitMQ、FalkorDB、nginx 和进程 supervisor。nginx 是唯一公网监听器，对外暴露 `3000` 端口。`/data` 使用 1Gi 卷保存完整应用状态，`/dev/shm` 使用 1Gi 卷为 PostgreSQL 和浏览器工具提供共享内存。

Sealos 会创建 StatefulSet、两个卷、ClusterIP Service、HTTPS Ingress 和 App 入口。模板开启新账号注册并关闭邮件验证，便于立即创建首个账号。依赖模型的任务可以在 AutoGPT 界面或单容器运行时环境中配置模型提供方。

## 常见使用场景

- **AI 专家团队**：为研究、内容、销售、支持、财务和工程工作创建专属专家。
- **Agent 工作流开发**：在 Block 编辑器中组合多步骤自动化，并直接在平台内测试。
- **定时运营任务**：运行周期性报告、监控检查、内容准备和内部跟进任务。
- **团队知识工作**：在共享空间中保存生成的文档、研究笔记和工作文件。
- **原型交付**：把可复用的 Agent 和 workflow 发布到私有团队或 Marketplace 风格目录。

## AutoGPT 托管依赖

模板包含平台所需的全部运行时服务。Sealos 工作空间需要能够承载已验证的 `8 CPU / 16Gi` 限额，提供两个 1Gi 卷，并具备镜像拉取和模型提供方访问所需的出站网络。

StatefulSet 的调度请求为 `800m` CPU 和 `1638Mi` 内存，运行上限为 `8` CPU 和 `16Gi` 内存。较高的限额用于覆盖完整应用栈和首次启动迁移。首个账号的密码至少需要 12 个字符。

依赖模型的功能需要受支持的 AI 提供方。账号管理、Block 编辑器、文件操作和不依赖模型的 Block 在配置模型前即可使用。

### 部署依赖

- [AutoGPT 官网](https://agpt.co/) - 产品介绍和功能导览
- [AutoGPT 代码仓库](https://github.com/Significant-Gravitas/AutoGPT) - 平台源码和 issue 跟踪
- [单容器指南](https://github.com/Significant-Gravitas/AutoGPT/blob/master/docs/platform/single-container.md) - 上游运行时、账号、存储和代理说明
- [模型与记忆](https://github.com/Significant-Gravitas/AutoGPT/blob/master/docs/platform/single-container.md#models-and-memory) - 模型提供方和 Graphiti 记忆配置
- [Platform 0.12.1 发布说明](https://github.com/Significant-Gravitas/AutoGPT/releases/tag/autogpt-platform-beta-v0.12.1) - 模板使用的版本
- [容器镜像](https://hub.docker.com/r/significantgravitas/autogpt) - 官方单容器镜像
- [Sealos 文档](https://sealos.io/docs) - 平台概念和操作手册

## 架构组件

**AutoGPT 应用：**

- **StatefulSet**：单副本运行官方一体化镜像，保持单写入者布局。
- **Supervisor 进程组**：入口启动数据库迁移、前端、REST API、WebSocket 服务、调度器、执行器、批处理执行器、通知服务、Copilot 执行器和数据库管理器。
- **PostgreSQL 15**：在 `/data/postgres` 保存用户、组织、Agent、Graph、运行记录、凭据和平台元数据。
- **Valkey 集群**：三个本地节点为应用服务提供队列和缓存状态。
- **RabbitMQ**：在 API 和工作进程之间传递后台任务。
- **FalkorDB**：保存 Agent 记忆功能使用的图记忆数据。
- **Nginx**：在 `3000` 端口提供唯一公网 HTTP 服务；`/healthz` 报告代理健康状态，应用路由保持同源。
- **数据卷**：1Gi 卷挂载到 `/data`，保存 PostgreSQL、RabbitMQ、Valkey、FalkorDB、运行时密钥、前端状态、工作空间和生成媒体。
- **共享内存卷**：1Gi 卷挂载到 `/dev/shm`，为 PostgreSQL 和浏览器工具提供共享内存。
- **认证权限初始化器**：ConfigMap 驱动的 `postStart` 脚本等待首次启动完成，并为前端角色授予认证函数和审计表访问权限。
- **Service 和 Ingress**：ClusterIP 的 `3000` 端口转发到 nginx；Ingress 提供托管 HTTPS、64k 请求头缓冲、32Mi 请求体上限和 300 秒代理超时。
- **App 入口**：打开生成的公网地址并进入 AutoGPT 登录页。

**配置：**

- **镜像**：`significantgravitas/autogpt:v0.12.1`
- **公网端口**：`3000`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **新账号**：`AUTH_ALLOW_NEW_ACCOUNTS=true`
- **邮件验证**：`AUTH_REQUIRE_EMAIL_VERIFICATION=false`
- **持久化**：`/data` 使用 1Gi 卷，`/dev/shm` 使用 1Gi 卷
- **健康检查**：对 `3000` 端口执行 TCP 检查，启动阶段每 10 秒一次，共 180 次
- **Pod 安全**：关闭 ServiceAccount Token 自动挂载，终止宽限期为 30 秒

**资源配置：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| AutoGPT 应用 | 800m | 8 核 | 1638Mi | 16Gi | 两个卷共 2Gi |

该配置已在 Sealos 上完成账号注册、onboarding、退出和重新登录验证。60 秒内依次浏览 Home、Team、Marketplace、Build 和 Files，平均使用 `0.36` CPU，内存峰值约 `9.19GiB`，窗口内没有 CFS 节流。启动阶段节点采样约为 `5.7` CPU。Pod 保持 Ready，重启次数为零。

## 为什么在 Sealos 上部署 AutoGPT？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，为自托管 Agent 平台提供计算、存储、网络和生命周期管理：

- **一键部署**：通过一个模板创建完整 AutoGPT 栈、两个卷、Service、Ingress 和 App 入口。
- **内置数据服务**：在应用内运行 PostgreSQL、Valkey、RabbitMQ 和 FalkorDB，无需另外组装数据库。
- **托管 HTTPS**：通过生成的公网域名和边缘 TLS 证书访问平台。
- **持久化工作空间**：Pod 重启后保留用户、Agent、文件和运行记录。
- **资源控制**：随着 Agent 使用量和模型流量增长，在资源卡片中调整 CPU 和内存。
- **运维可见性**：通过 Canvas 或 Sealos AI 对话框查看 Pod、日志、卷和资源使用。

## 部署指南

1. 打开 [AutoGPT 模板](https://sealos.io/products/app-store/autogpt)，点击 **Deploy Now**。
2. 确认生成的应用名称和公网域名，然后提交部署。
3. 等待 2-3 分钟创建 StatefulSet 和卷，首次启动还需要额外时间拉取镜像和执行数据库迁移。可在 Canvas 中跟踪 Pod 和卷状态。
4. 打开 App 卡片，选择 **Sign up**，使用邮箱和至少 12 个字符的密码创建首个账号。
5. 完成 onboarding。平台会创建初始专家团队并进入 Home 工作空间。
6. 打开 **Settings > Integrations**，连接 AI 提供方后运行依赖模型的任务。
7. 创建所需账号后，在 StatefulSet 环境中设置 `AUTH_ALLOW_NEW_ACCOUNTS=false`，或添加 `AUTH_SIGNUP_ALLOWLIST` 限制公网注册。

### 首个账号

模板为首次使用开启注册，并保持邮件验证关闭。创建账号后先限制访问，再分享公网地址；可以关闭注册，或配置精确邮箱和域名白名单。

为账号授予管理员权限时，在 AutoGPT 容器内运行内置管理命令，然后退出并重新登录：

```bash
autogpt-admin promote owner@example.com
```

### 模型提供方

AutoGPT 在没有模型密钥时也能启动、创建账号和使用 Block 编辑器。依赖模型的聊天、专家任务和记忆功能会返回明确的凭据缺失提示，直到配置提供方。

可以在 **Settings > Integrations** 中连接受支持的提供方，也可以提供单容器镜像支持的模型凭据。把模型密钥保存在部署环境或平台凭据库中，避免写入模板文件。

## 使用 AutoGPT

Home 页面为协调专家 Otto 提供输入框和建议任务列表。每个专家拥有独立聊天，每个任务保留自己的对话和输出记录。

Team 页面列出当前专家及其职责。Marketplace 提供可复用的 Agent，可添加到工作空间。Build 页面提供 Block 编辑器，用于创建和测试 Graph、触发器、定时任务和 Webhook。

Files 页面保存生成和上传的文件。Settings 页面管理集成、凭据、账号信息和平台连接。界面会显示存储用量、专家活动和任务状态。

## 数据与备份

`/data` 卷保存应用的持久状态，包括 PostgreSQL、RabbitMQ、Valkey、FalkorDB、运行时配置、前端状态、工作空间和生成媒体。Pod 重启和重新调度会继续使用同一个卷。

需要一致性备份时，先暂停应用写入，再归档完整 `/data` 卷。PostgreSQL、RabbitMQ、Valkey 和 FalkorDB 目录需要一起保存，因为应用状态跨越四个服务。归档文件包含 `/data/config/runtime.env` 中的生成凭据，应按敏感数据处理。

`/dev/shm` 卷保存共享内存，其内容属于运行时状态，重启后重置。删除 Instance 及其卷会同时删除账号数据库、Agent、文件和运行记录。

## 扩缩容

保持单副本运行。PostgreSQL、RabbitMQ、Valkey 和 FalkorDB 内置在 Pod 中并使用 ReadWriteOnce 卷，多副本会产生彼此独立的应用状态。

通过提高 CPU 和内存上限进行纵向扩容。已验证的 `8 CPU / 16Gi` 配置为常规平台使用保留了余量；更大的 Agent 负载、本地模型或大量并发运行可以选择更高资源档位。工作空间和生成文件接近容量时，扩容 `/data` 卷。

## 故障排查

### Pod 长时间处于 Pending

确认节点有足够的可分配内存容纳 `16Gi` 限额，并确认两个 1Gi 卷可以绑定。在 Canvas 中查看 Pod 事件和 PVC 状态。

### 首次启动页面返回 HTTP 502 或 503

内置代理会先接受连接，应用服务随后完成首次启动迁移。持续查看容器日志，等待 watchdog 报告初次健康状态，然后刷新 App 地址。新节点上的镜像拉取和首次启动可能需要数分钟。

### 登录时报数据库权限错误

模板包含幂等的 `postStart` 辅助脚本，在数据库就绪后为 `autogpt_frontend` 授予认证函数和审计表权限。确认 ConfigMap 已挂载到 `/opt/sealos/configure-auth-permissions.sh`；旧部署出现 `permission denied` 时检查 Pod 事件。

### 页面提示没有连接 AI 模型

打开 **Settings > Integrations** 配置受支持的提供方。聊天、专家任务和记忆功能需要模型提供方才能运行。

### 注册入口对公网开放

首次使用配置会开启新账号注册。创建所需账号后，设置 `AUTH_ALLOW_NEW_ACCOUNTS=false`，或将 `AUTH_SIGNUP_ALLOWLIST` 设置为逗号分隔的精确邮箱或 `@domain` 条目。

### Pod 重启或达到内存上限

在资源卡片中提高内存上限。已验证配置在浏览测试中内存峰值约 `9.19GiB`，启动阶段 CPU 约 `5.7`，`16Gi` 内存和 `8` 核上限为活跃 Agent 保留了余量。

### 重新部署后数据为空

确认新部署仍引用原来的 `/data` 卷声明。删除 Instance 及其 PVC 会删除平台数据库和工作空间。

### 获取帮助

- [AutoGPT 单容器文档](https://github.com/Significant-Gravitas/AutoGPT/blob/master/docs/platform/single-container.md)
- [AutoGPT GitHub issues](https://github.com/Significant-Gravitas/AutoGPT/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

`autogpt_platform` 目录使用 [PolyForm Shield License 1.0.0](https://github.com/Significant-Gravitas/AutoGPT/blob/master/LICENSE)。AutoGPT 仓库的其他部分使用 MIT License。本 Sealos 模板使用 templates 仓库许可证分发。
