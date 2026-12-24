# 在 Sealos 上部署和托管 Hoppscotch

Hoppscotch 是面向 REST、GraphQL、WebSocket、Socket.IO、SSE 和 MQTT 工作流的开源 API 开发平台。本 Sealos 模板运行官方 Hoppscotch `2026.11.1` 一体化镜像，配套 KubeBlocks PostgreSQL、邮箱认证、公网 HTTPS 界面和管理后台。

![Hoppscotch API 工作区](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/hoppscotch/website-screenshot.webp)

## 关于 Hoppscotch 托管

Hoppscotch 为开发者提供浏览器 API 工作区，用于构建和执行 API 请求、组织集合、管理环境、查看请求历史，并在个人工作区或团队工作区中协作。管理后台提供用户管理、邀请、工作区控制和服务器设置。

本模板以单个 Deployment 运行官方 `hoppscotch/hoppscotch:2026.11.1` 镜像。镜像包含 Web 客户端、Caddy 路由、NestJS 后端、管理后台和静态 Web 服务。KubeBlocks PostgreSQL `16.4.0` Cluster 保存用户、会话、团队、集合、环境、请求历史和服务端配置，数据库初始化 Job 在应用迁移前创建 `hoppscotch` 数据库。

一个 ClusterIP Service 和 HTTPS Ingress 使用生成的 Sealos 域名发布前端、`/admin` 和 `/backend`。邮箱认证已启用，需要在管理后台配置 SMTP，用户才能接收 magic link 登录邮件和邀请邮件。PostgreSQL 数据卷在 Pod 替换和重新部署后继续保留应用数据。

## 常见使用场景

- **API 开发**：在一个工作区内构建和执行 REST、GraphQL、WebSocket、Socket.IO、SSE 与 MQTT 请求。
- **团队共享工作区**：为团队统一组织集合、环境和请求历史。
- **私有 API 测试**：在自己的 Sealos 工作区内保存 API 定义和请求历史。
- **用户与工作区管理**：从管理后台管理账号、邀请和团队工作区。
- **开发与测试工具**：生成代码片段、共享请求、检查响应并重复执行 API 检查。

## Hoppscotch 托管依赖

模板包含 Hoppscotch Deployment、数据库迁移和初始化 Job、PostgreSQL Cluster、Service、HTTPS Ingress、App 入口以及 1Gi 数据库卷。Web 客户端和管理后台只需要浏览器。

首次使用需要可访问的 SMTP 服务，管理员和受邀用户才能收到登录链接。Pod 需要访问 Docker Hub 拉取应用镜像。生成的 HTTPS 域名和 PostgreSQL 连接 Secret 由模板管理。

### 部署依赖

- [Hoppscotch 官网](https://hoppscotch.io) - 托管 Web 客户端和产品入口
- [Hoppscotch GitHub 仓库](https://github.com/hoppscotch/hoppscotch) - 源代码和发布记录
- [社区版自托管指南](https://docs.hoppscotch.io/documentation/self-host/community-edition/getting-started) - 安装概览
- [社区版前置条件](https://docs.hoppscotch.io/documentation/self-host/community-edition/prerequisites) - SMTP、PostgreSQL 和认证要求
- [管理后台指南](https://docs.hoppscotch.io/documentation/self-host/community-edition/admin-dashboard) - 用户、工作区和 SMTP 管理
- [部署与升级指南](https://docs.hoppscotch.io/documentation/self-host/community-edition/deploy-and-upgrade) - 升级和环境行为
- [Hoppscotch 容器镜像](https://hub.docker.com/r/hoppscotch/hoppscotch) - 本模板使用的 Docker 镜像
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维

## 实现细节

**架构组件：**

- **Hoppscotch Deployment**：单副本运行 `hoppscotch/hoppscotch:2026.11.1`，在 `8000` 端口提供 Caddy、Web 客户端、后端和管理后台。
- **`wait-for-postgres` 初始化容器**：使用 PostgreSQL 客户端等待 `hoppscotch` 数据库接受连接。
- **`migrate` 初始化容器**：在应用启动前执行 `pnpm exec prisma migrate deploy`。
- **PostgreSQL Cluster**：KubeBlocks PostgreSQL `16.4.0` 单副本，使用 1Gi `openebs-backup` 卷，连接凭据保存在 `${{ defaults.app_name }}-pg-conn-credential`。
- **`pg-init` Job**：等待 PostgreSQL，并在 `hoppscotch` 数据库缺失时创建它。
- **Service 与 Ingress**：ClusterIP 的 `80` 端口转发到应用端口；Ingress 通过托管 TLS 发布根路径客户端、`/admin` 和 `/backend`。
- **App 入口**：从 Sealos 桌面打开生成的 Hoppscotch 公网地址。
- **健康检查**：启动、就绪和存活探针请求 `/backend/health`，并要求 PostgreSQL 连接可用。

**配置：**

- **镜像**：`hoppscotch/hoppscotch:2026.11.1`
- **容器端口**：`8000`；Service 端口 `80`
- **公网路由**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/`
- **管理后台路由**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/admin`
- **数据库**：PostgreSQL `16.4.0`，数据库名 `hoppscotch`，连接凭据来自生成的 Secret
- **加密密钥**：生成的 32 字符 `DATA_ENCRYPTION_KEY` 用于保护服务端配置
- **认证提供方**：`VITE_ALLOWED_AUTH_PROVIDERS=EMAIL`
- **子路径路由**：`ENABLE_SUBPATH_BASED_ACCESS=true` 在同一域名提供前端、管理后台和后端
- **反向代理**：`TRUST_PROXY=true` 通过 Sealos Ingress 保留公网 HTTPS 来源
- **SMTP**：在 `/admin` 的初始设置或 Server Settings 中配置服务器地址、端口、凭据和发件人
- **持久化**：PostgreSQL Cluster 使用 1Gi 数据卷，应用状态保存在数据库中
- **运行用户**：UID `1000`，非 root，禁用权限提升并移除全部 Linux capabilities
- **Ingress 限制**：32Mi 请求体、300 秒代理发送和读取超时，以及静态资源缓存
- **首次启动**：数据库 Job 和迁移初始化容器准备 schema，然后应用在 `8000` 端口启动
- **配置重启**：在 `/admin` 保存 Server Settings 后，应用容器会自动重启

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hoppscotch 应用 | 200m | 2 | 51Mi | 512Mi | 无 |
| `wait-for-postgres` 初始化 | 50m | 500m | 12Mi | 128Mi | 无 |
| `migrate` 初始化 | 50m | 500m | 51Mi | 512Mi | 无 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |

最终配置通过冷启动、管理员设置、SMTP magic link 登录、REST 请求执行，以及 60 秒内 15 次已登录页面加载验证。应用使用约 384Mi 内存，CFS 节流周期占 0.76%，初始化配置完成后的 Pod 保持 Ready 且重启次数为零。初始化配置触发的重启属于预期行为，与最终稳定 Pod 的状态分开统计。

## 为什么在 Sealos 上部署 Hoppscotch？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，把部署、网络、存储和运维集中在一个界面。在 Sealos 上部署 Hoppscotch 可以获得：

- **一键 API 平台**：同时创建客户端、管理后台、后端、数据库、迁移、HTTPS 路由和 App 入口。
- **托管 PostgreSQL**：用户、工作区、集合和历史保存在 KubeBlocks 数据库中。
- **邮箱认证**：使用自有 SMTP 服务发送免密码登录链接和邀请邮件。
- **私有工作区**：API 定义和请求历史保留在自己的云工作区内。
- **运维可视化**：从 Canvas 或 Sealos AI 对话查看 Pod、迁移、日志、存储卷和资源用量。
- **简单扩容**：按使用量提升经过验证的 CPU、内存或数据库存储配置。

## 部署指南

1. 打开 [Hoppscotch 模板](https://sealos.io/products/app-store/hoppscotch) 并点击 **Deploy Now**。
2. 检查自动生成的应用名称和公网域名。模板会生成全部应用密钥，直接提交部署即可。
3. 等待部署完成，通常需要 2-3 分钟。使用 Canvas 跟踪 PostgreSQL Cluster、`pg-init` Job、`migrate` 初始化容器和应用 Pod。
4. 打开 `https://<生成域名>/admin`，点击 **Start Onboarding**，选择 **SMTP**，然后点击 **Add Auth Configurations**。
5. 填写 SMTP URL 和发件人地址，然后点击 **Save Auth Config**。应用会自动重启，等待 Pod 恢复 Ready。
6. 返回 `/admin`，输入管理员邮箱，并在该邮箱中打开 magic link。首个登录的账号会成为管理员。按需选择匿名数据共享和邮件订阅选项，然后点击 **Continue to Dashboard**。
7. 打开 `https://<生成域名>/`。管理员会话已生效时会直接进入 Personal Workspace；否则输入邮箱地址，并在该邮箱中打开 magic link。
8. 创建 REST、GraphQL 或 Realtime 请求并发送，确认响应状态和正文。集合与历史会保存到 PostgreSQL。

### 登录与访问

应用入口为 `/`。邮箱认证会向请求的地址发送带有效期的 magic link。链接需要在发起请求的同一浏览器中打开，Hoppscotch 会把 Token 绑定到该浏览器的设备标识。更换浏览器配置或清理本地存储后，请重新申请登录链接。

管理后台位于 `/admin`。首次使用时配置认证提供方及其 SMTP 或 OAuth 参数。应用重启后，在 `/admin` 使用邮箱登录；全新实例上的首个账号会自动成为管理员，并进入数据共享设置页。后续会话使用邮箱认证，后台可以管理用户、邀请、工作区、InfraToken、SMTP、认证提供方和历史记录设置。

在初始设置中或通过管理后台的 **Settings > Server Settings** 配置 SMTP。Hoppscotch 支持 `smtps://user:password@smtp.example.com` 形式的 SMTP URL，也支持分别填写主机、端口、用户名和密码。保存设置后应用会自动重启，等待 Pod 恢复 Ready 后再申请新的 magic link。

## 使用 Hoppscotch

REST 工作区位于应用根路径。输入 `https://echo.hoppscotch.io` 等端点，选择请求方法并点击 **Send**。响应面板显示 HTTP 状态、耗时、大小、Header 和正文。把请求保存到集合后，内容会同步到 PostgreSQL 工作区。

左侧导航可以在 REST、GraphQL、Realtime 和 Settings 之间切换。Personal Workspace 包含集合、环境、历史、共享请求和 Mock Server。团队工作区支持协作和成员管理。管理后台提供实例级用户、工作区和服务端配置控制。

已验证的冒烟流程从 `https://echo.hoppscotch.io` 返回 `200 OK` 和 JSON echo 正文。未携带 GraphQL 请求体访问 `GET /backend/graphql` 会返回 HTTP 400，可以确认后端路由处于活动状态。

## 存储与备份

PostgreSQL 在 1Gi 卷上保存应用状态。升级前和重要工作区变更后，可以使用 KubeBlocks 快照或 `pg_dump` 备份数据库。备份时请同时保留生成的 `DATA_ENCRYPTION_KEY`，因为它用于解密数据库中的服务端配置。

应用容器从 PostgreSQL 读取用户、工作区、集合和历史。Pod 替换后，数据库卷继续提供数据。管理配置（包括 SMTP 和认证提供方）同样保存在 PostgreSQL 中。

## 扩缩容

应用使用一体化镜像，并以单副本运行。镜像在同一个 Pod 中包含前端、后端、Caddy 和管理后台，模板采用单副本模型处理会话和进程内应用状态，团队数据保存在 PostgreSQL 中。

支持的扩缩容路径是纵向调整。大型集合、多个打开的工作区或持续 API 流量产生内存压力时，把 Hoppscotch 内存限制提高到 `512Mi` 以上。响应延迟或 CFS 节流增加时，提高 CPU 限制。PostgreSQL 的 CPU 和内存限制可以独立调整；历史、集合或上传内容增长时，从 Sealos 资源卡片扩容 1Gi 数据库卷。

## 故障排查

### 登录返回 `email/failed` 或 `ECONNREFUSED`

Hoppscotch 尝试发送 magic link，但无法连接 SMTP 服务。打开 `/admin`，进入 Server Settings，保存可访问的 SMTP URL，然后等待应用自动重启。确认集群可以访问 SMTP 主机和端口。

### `/backend/v1/auth/signin` 返回 404

邮箱认证已关闭，或启用列表中缺少邮箱提供方。确认应用环境和管理配置中的 `VITE_ALLOWED_AUTH_PROVIDERS` 包含 `EMAIL`，保存设置并等待重启。

### magic link 提示 “Device Identifier not found”

在申请链接的同一浏览器中打开链接。更换浏览器、使用隐私窗口或清理本地存储都会移除设备绑定。返回登录页重新申请链接，并在原浏览器中打开。

### 完成初始设置后 `/admin` 仍显示设置向导

等待服务端重启完成，然后点击 **Continue to Dashboard**。在 `/admin` 使用管理员邮箱登录；全新实例上的首个账号会自动获得管理员权限。后续配置位于管理后台的 Settings。

### 保存设置后应用返回 502

保存 Server Settings 会触发应用容器重启以应用新环境。等待 Pod 恢复 Ready，通常需要几分钟，然后刷新页面。Pod 持续不可用时，从 Canvas 查看应用日志和启动探针。

### Pod 一直等待数据库或迁移

检查 KubeBlocks PostgreSQL Cluster、连接 Secret 和 `pg-init` Job。`prisma migrate deploy` 运行前，`hoppscotch` 数据库必须存在。确认 PostgreSQL Pod 已 Ready，并确认生成的 Secret 位于同一命名空间。

### 大请求返回 HTTP 413

Ingress 接受最大 32Mi 的请求体。减小上传内容，或在模板中提高 `nginx.ingress.kubernetes.io/proxy-body-size` 后重新部署。

### 获取帮助

- [社区版自托管指南](https://docs.hoppscotch.io/documentation/self-host/community-edition/getting-started)
- [管理后台指南](https://docs.hoppscotch.io/documentation/self-host/community-edition/admin-dashboard)
- [Hoppscotch GitHub Issues](https://github.com/hoppscotch/hoppscotch/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Hoppscotch 基于 [MIT License](https://github.com/hoppscotch/hoppscotch/blob/main/LICENSE) 发布。本 Sealos 模板遵循 templates 仓库许可证。
