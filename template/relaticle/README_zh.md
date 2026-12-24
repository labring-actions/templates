# 在 Sealos 上部署和托管 Relaticle

Relaticle 是自托管 AI CRM，用统一工作区管理公司、联系人、商机、任务、笔记和 AI 代理工作流。本 Sealos 模板运行 Relaticle `3.14.1`，内置 PostgreSQL、Redis、队列 Worker、调度器和 Reverb WebSocket 服务，并提供托管 HTTPS 地址。

![Relaticle AI CRM 官网首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/relaticle/website-screenshot.webp)

## 关于 Relaticle 托管

Relaticle 提供基于工作区的 CRM，包含自定义字段、销售管道、活动时间线、数据导入、REST API 和面向 AI 代理的 MCP 接口。Web 容器在端口 `8080` 上提供 Filament 应用；后台任务、计划任务和 Laravel Reverb 广播分别运行在独立容器中。

本模板使用 KubeBlocks PostgreSQL `16.4.0` 保存 CRM 数据，使用 KubeBlocks Redis `7.2.7` 提供缓存、会话、队列和 Reverb 协调。一个 1Gi 应用卷保存上传媒体、生成文件以及 API 客户端使用的 Passport 签名密钥。四个应用容器运行在同一个 StatefulSet 内，共享持久卷和部署生命周期。

首次启动会执行数据库迁移，根据部署输入创建管理员，并在缺少密钥时生成 OAuth 签名密钥。Pod 替换后，浏览器会话和 API 客户端继续可用，因为签名密钥和数据库记录都保存在持久存储中。

## 常见使用场景

- **销售管道管理**：在共享工作区中跟踪公司、联系人、商机、任务和笔记。
- **客户成功**：把客户历史、健康度记录和后续任务集中放在公司记录旁边。
- **招聘与合作伙伴管理**：通过自定义字段和销售管道适配关系驱动的工作流。
- **AI 辅助 CRM**：通过 REST API 或 MCP 访问令牌连接 AI 客户端，并在工作区中使用 Rela。
- **私有团队部署**：在 Sealos 上使用 PostgreSQL、Redis 和公网 HTTPS 入口运行自托管 CRM。

## Relaticle 托管依赖

- 一个能够容纳一个 Relaticle StatefulSet、一个 PostgreSQL 集群、一个 Redis 集群和四个 1Gi 卷的 Sealos 工作空间。
- 首次拉取 `ghcr.io/relaticle/relaticle:3.14.1` 镜像时需要访问 `ghcr.io`。
- 启用云端 AI 模型或连接外部集成时需要出站 HTTPS 网络。
- 支持 WebSocket 的现代浏览器。
- PostgreSQL 和 Redis 凭据由模板中的 KubeBlocks 资源自动生成。

### 部署依赖

- [Relaticle 官网](https://relaticle.com/) - 产品介绍和托管服务
- [Relaticle 文档](https://relaticle.com/docs) - 功能、API 和自托管指南
- [Relaticle 自托管指南](https://relaticle.com/docs/guides/self-hosting) - 环境变量和架构说明
- [Relaticle AI 助手指南](https://relaticle.com/docs/self-hosting/ai-assistant) - 供应商密钥、模型选择和本地模型配置
- [Relaticle GitHub 仓库](https://github.com/relaticle/relaticle) - 源码和问题跟踪
- [Relaticle 3.14.1 发布页](https://github.com/relaticle/relaticle/releases/tag/v3.14.1) - 当前部署镜像的发布说明
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **Relaticle StatefulSet**：单副本运行四个 `ghcr.io/relaticle/relaticle:3.14.1` 容器，分别是 `8080` 上的 Web 应用、Redis 队列 Worker、Laravel 调度器和 `8081` 上的 Laravel Reverb。
- **应用卷**：一个名为 `vn-varvn-wwwvn-htmlvn-storage` 的 1Gi ReadWriteOnce 卷挂载到四个容器的 `/var/www/html/storage`，保存媒体、生成文件、框架存储以及 Passport 公私钥。
- **PostgreSQL 集群**：KubeBlocks PostgreSQL `16.4.0`，使用一个 1Gi ReadWriteOnce 数据卷；`pg-init` Job 在应用启动前创建 `relaticle` 数据库。
- **Redis 集群**：KubeBlocks Redis `7.2.7` 采用 replication 模式，包含一个 Redis 副本和一个 Sentinel；一个 1Gi 卷保存 Redis 数据，另一个 1Gi 卷保存 Sentinel 状态。
- **初始化流程**：`wait-for-postgres` 和 `wait-for-redis` 控制启动顺序，`init-relaticle` 执行数据库迁移、在缺少密钥时生成 Passport 密钥，并在管理员邮箱不存在时创建管理员账号。
- **Service**：ClusterIP 的 `80` 端口暴露 Web 应用，`8081` 端口暴露 Reverb。
- **HTTP Ingress**：根路径 `/` 转发到应用 Service 的 `80` 端口，请求体上限为 32Mi，代理超时为 300 秒。
- **WebSocket Ingress**：第二个 Ingress 将 `/reverb(/|$)(.*)` 转发到 `8081` 端口，去掉 `/reverb` 前缀，使用 WebSocket 后端协议，代理超时为 3600 秒。
- **App 入口**：打开生成的 HTTPS 地址进入 CRM 工作区。
- **运行安全**：容器以 UID/GID `33` 运行，启用 `runAsNonRoot`、`fsGroup`、`RuntimeDefault` seccomp、`allowPrivilegeEscalation: false`，并丢弃全部 Linux capabilities。

**配置：**

- **镜像**：`ghcr.io/relaticle/relaticle:3.14.1`
- **Web 端口**：`8080`；Service 端口 `80`
- **Reverb 端口**：`8081`；公网 WebSocket 路径 `/reverb`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **管理员邮箱**：必填输入 `admin_email`，首次启动时使用
- **管理员密码**：必填输入 `admin_password`，至少 8 个字符
- **Anthropic 密钥**：可选输入 `anthropic_api_key`，为 Rela 启用 Claude 模型
- **OpenAI 密钥**：可选输入 `openai_api_key`，为 Rela 启用 GPT 模型
- **应用密钥**：通过 `base64(random(32))` 生成 `APP_KEY`
- **数据库**：PostgreSQL 数据库 `relaticle`，连接地址和凭据从 KubeBlocks 连接 Secret 读取
- **缓存与会话**：Redis 使用认证访问，会话 Cookie 启用安全标记，队列由 Redis 承载
- **广播**：Pod 内通过 `127.0.0.1:8081` 连接 Reverb，公网来源为 `defaults.app_host.${{ SEALOS_CLOUD_DOMAIN }}`
- **邮件**：`MAIL_MAILER=log`，密码重置和邀请邮件默认写入容器日志
- **时区**：`Asia/Shanghai`
- **邮箱验证**：管理员创建的账号跳过邮箱验证，首次登录即可使用
- **持久化**：`/var/www/html/storage` 在 Pod 替换和升级后保留
- **健康检查**：Web 的启动、就绪和存活探针携带生成的 Host 头访问 `/up`；队列、调度器和 Reverb 使用镜像健康命令或端口探针
- **首次启动**：执行迁移、生成 Passport 密钥、创建管理员、启动队列 Worker，并进入工作区 onboarding

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Relaticle Web | 100m | 1 | 51Mi | 512Mi | 共享 1Gi |
| 队列 Worker | 100m | 1 | 51Mi | 512Mi | 共享 1Gi |
| 调度器 | 100m | 1 | 51Mi | 512Mi | 共享 1Gi |
| Reverb | 100m | 1 | 51Mi | 512Mi | 共享 1Gi |
| `wait-for-postgres` | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-redis` | 50m | 500m | 12Mi | 128Mi | 无 |
| `init-relaticle` | 50m | 500m | 51Mi | 512Mi | 共享 1Gi |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi |

最终部署的 StatefulSet 容器达到 `4/4 Ready`，重启次数为零。浏览器在 60 秒内完成 16 次认证页面加载，平均导航耗时 `1.28s`，`window.Echo` 在 `wsPath=/reverb` 上保持 `connected`。删除 Pod 后，替换实例达到 Ready 且零重启，管理员会话和 `Sealos QA Company` 继续保留，两个 Passport 密钥的 SHA-256 哈希保持不变。导航采样期间，四个容器合计使用约 `560m` CPU；Web 使用 `169Mi` 内存，队列使用 `139Mi`，调度器使用 `138Mi`，Reverb 使用 `142Mi`。

## 为什么在 Sealos 上部署 Relaticle？

Sealos 将应用、数据库、持久存储、HTTPS 路由和运维视图整合在一个部署流程中：

- **一键部署完整栈**：通过一个模板创建 CRM、PostgreSQL、Redis、队列、调度器、WebSocket 路由和 App 入口。
- **持久 CRM 数据**：PostgreSQL 记录、上传媒体、会话和 Passport 密钥在 Pod 替换后继续保留。
- **托管 HTTPS 与 WebSocket**：在同一个生成域名上发布应用和 Reverb，并使用独立后端路由。
- **Kubernetes 运维能力**：在 Sealos Canvas 中查看容器、日志、资源用量和健康状况。
- **资源可控**：从实测的 CPU 和内存配置起步，在负载卡片中调整每个容器。
- **按量扩容**：工作区和导入数据增长时增加 CPU、内存或存储。

## 部署指南

1. 打开 [Relaticle 模板](https://sealos.io/products/app-store/relaticle)，点击 **Deploy Now**。
2. 填写管理员邮箱和密码。需要内置 Rela 助手回答问题时，添加 Anthropic 或 OpenAI API 密钥。
3. 保留自动生成的应用名称和域名，使用默认 1Gi 应用卷和数据库卷完成部署。
4. 等待 2-3 分钟，直到 StatefulSet、PostgreSQL 集群、Redis 集群、Service、Ingress 和 TLS 证书就绪。
5. 打开生成的地址，登录页位于 `/app/login`。
6. 使用部署输入中的管理员邮箱和密码登录。
7. 在工作区表单中填写姓名、公司名称和工作区 handle。
8. 选择使用场景和适用的销售模式，并按需邀请团队成员。
9. 点击 **Get started** 进入 CRM 工作区，开始添加公司、联系人、商机、任务和笔记。

### 登录与访问

应用入口会跳转到 `/app/login`。管理员账号来自必填输入 `admin_email` 和 `admin_password`，初始化容器只创建一次，后续重启继续使用 PostgreSQL 中的原账号。

登录后，Relaticle 要求填写显示名称、公司名称和工作区 handle。handle 构成 `/app/<workspace-handle>` 形式的工作区地址。onboarding 随后询问使用场景和适用的销售模式，并引导邀请团队成员。

需要恢复管理员密码时，在登录页点击 **Forgot password?**。默认邮件驱动将消息写入容器日志，打开 Web 容器日志即可复制重置链接。新安装实例在首次登录成功前应保留部署输入。

### AI 助手与 Agent 访问

可选输入 `anthropic_api_key` 和 `openai_api_key` 分别启用 Rela 模型选择器中的 Claude 和 GPT 模型。密钥会传入 Web、队列和调度器容器。希望首个工作区即可使用 Rela 时，在部署前添加至少一个供应商密钥。

已有实例可以在 Web、队列和调度器容器的 `ANTHROPIC_API_KEY` 或 `OPENAI_API_KEY` 环境变量中添加密钥，然后重启 StatefulSet。需要使用指定供应商时，在模型选择器中选择具体模型，跳过 Auto 路由。

REST 和 MCP 客户端使用应用设置中的工作区访问令牌。API 和 MCP 接口与应用界面共享 PostgreSQL 记录和角色权限。

## 扩缩容

本模板运行一个 Relaticle 副本，因为四个应用容器共享 ReadWriteOnce 应用卷来保存媒体和 Passport 密钥。单副本适合小团队和私有 CRM 部署，PostgreSQL、Redis 和队列 Worker 承担主要应用负载。

在 Relaticle StatefulSet 资源卡片中调整 CPU 和内存。Web 容器处理界面和同步 API 请求，队列容器处理导入和 AI 回合，调度器运行周期任务，Reverb 承载实时更新。导入、附件或长 AI 回合把容器推向 512Mi 内存上限时增加内存；页面导航或 API 流量持续触发 CPU 限流时增加 Web 容器 CPU。

应用、PostgreSQL、Redis 和 Sentinel 卷用量增长时，在各自的持久卷卡片中扩容。增加 Web 副本需要为 `/var/www/html/storage` 提供 ReadWriteMany 或对象存储后端。PostgreSQL 和 Redis 已提供网络服务，可以连接更多应用副本。

## 故障排查

### 修改部署输入后管理员无法登录

这些输入只在首次启动时创建管理员。已有实例继续使用 PostgreSQL 中的原账号和密码。使用 Web 容器日志中的密码重置链接，或使用另一个管理员账号登录。

### 登录页没有发送密码重置邮件

模板设置 `MAIL_MAILER=log`。打开 Web 容器日志，搜索密码重置消息并访问生成的链接。需要直接发送邮件时，在应用环境中配置 SMTP 驱动。

### Rela 提示没有可用模型或拒绝 AI 回合

在部署输入或 Web、队列和调度器容器环境中添加 Anthropic 或 OpenAI API 密钥。修改环境后重启 StatefulSet，让队列 Worker 重新加载供应商配置。密钥存在而供应商仍拒绝请求时，检查出站 HTTPS 网络。

### 浏览器显示 WebSocket 连接错误

两个 Ingress 需要使用同一个域名和证书。`relaticle` Ingress 将 Web 应用路由到 `80` 端口，`relaticle-reverb` Ingress 将 `/reverb` 路由到 `8081` 端口并使用 WebSocket 协议和长代理超时。确认 Reverb 容器 Ready，并检查 Service 是否同时暴露两个端口。

### Pod 长时间停留在初始化阶段

检查 `wait-for-postgres` 和 `wait-for-redis`。PostgreSQL 和 Redis 集群需要先达到 Ready 并发布连接 Secret。数据库缺失时，查看 KubeBlocks 集群事件和 `pg-init` Job。

### 大文件上传返回 HTTP 413

根 Ingress 接受的最大请求体为 `32m`。同时提高 `nginx.ingress.kubernetes.io/proxy-body-size` 注解和应用上传限制，然后重启相关 Pod。

### 获取帮助

- [Relaticle 文档](https://relaticle.com/docs)
- [Relaticle 自托管指南](https://relaticle.com/docs/guides/self-hosting)
- [Relaticle AI 助手指南](https://relaticle.com/docs/self-hosting/ai-assistant)
- [Relaticle GitHub Issues](https://github.com/relaticle/relaticle/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Relaticle 使用 [GNU Affero General Public License v3.0](https://github.com/relaticle/relaticle/blob/main/LICENSE) 授权。本模板是独立的 Sealos 部署定义，并遵循 templates 仓库的许可证。
