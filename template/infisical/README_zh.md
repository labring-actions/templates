# 在 Sealos 上部署和托管 Infisical

Infisical 是开源安全平台，可集中管理应用密钥、项目环境、机器身份和集成。本 Sealos 模板运行官方 Infisical 镜像，配套 KubeBlocks PostgreSQL、KubeBlocks Redis、Sentinel、私有凭据和公网 HTTPS 界面。

![Infisical 开发者安全平台](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/infisical/website-screenshot.webp)

## 关于 Infisical 托管

Infisical 为开发和安全管理团队提供私有工作区，用于集中管理应用密钥、环境配置、访问控制、审计历史、机器身份和密钥集成。团队可以在浏览器中管理项目，并通过 Infisical API、CLI、SDK 和平台集成连接工作负载。

本模板以单个 Deployment 运行 `infisical/infisical:v0.167.21`。KubeBlocks PostgreSQL `16.4.0` 保存用户、组织、项目、加密密钥、审计记录和应用配置。KubeBlocks Redis `7.2.7` 通过 Redis 副本和 Sentinel 提供应用队列、缓存、Cron 协调和事件总线。

一个 ClusterIP Service 和 HTTPS Ingress 通过生成的 Sealos 域名发布 Web 控制台与 API。PostgreSQL 和 Redis 使用持久化 `openebs-backup` 卷，因此账号、项目和加密密钥在应用 Pod 替换后继续保留。

## 常见使用场景

- **应用密钥管理**：集中管理开发、预发布和生产环境中的 API Key、数据库凭据、Token 和环境配置。
- **私有安全工作区**：在自己的 Sealos 工作区和云账号内保存密钥与审计历史。
- **机器身份管理**：通过项目身份和服务令牌，为应用、CI 任务和自动化提供受控访问。
- **团队访问控制**：为开发和运维团队组织项目、环境、成员和角色。
- **环境配置分发**：通过 Infisical API、CLI、SDK 和受支持的集成提供一致配置。

## Infisical 托管依赖

模板包含 Infisical Deployment、PostgreSQL 与 Redis Cluster、数据库初始化 Job、两个依赖等待初始化容器、Service、HTTPS Ingress、App 入口和持久化数据卷。初始化与日常密钥管理只需要现代浏览器。

应用 Pod 需要访问 Docker Hub 拉取镜像，并在启用邮件能力时访问 SMTP 服务器。全新部署使用内部 PostgreSQL 和 Redis 服务，不需要外部数据库。

### 部署依赖

- [Infisical 官网](https://infisical.com) - 产品介绍和托管平台
- [Infisical GitHub 仓库](https://github.com/Infisical/infisical) - 源代码、发行版和问题跟踪
- [自托管概览](https://infisical.com/docs/self-hosting/overview) - 官方部署方式与升级指南
- [环境变量参考](https://infisical.com/docs/self-hosting/configuration/envars) - 数据库、Redis、加密、认证和 SMTP 配置
- [Infisical 容器镜像](https://hub.docker.com/r/infisical/infisical) - 本模板使用的 Docker Hub 镜像
- [社区论坛](https://community.infisical.com/) - 产品讨论和自托管支持
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维

## 实现细节

**架构组件：**

- **Infisical Deployment**：单副本运行官方 Web 控制台与 API，容器端口为 `8080`，使用 `Recreate` 策略和自动生成的公网域名。
- **`wait-for-postgres` 初始化容器**：等待生成的 PostgreSQL 凭据 Secret 和 `infisical` 数据库可用，然后启动应用。
- **`wait-for-redis` 初始化容器**：使用生成的 KubeBlocks Redis 密码完成认证，并等待 `PONG` 响应。
- **`pg-init` Job**：在数据库缺失时创建 `infisical`。
- **PostgreSQL Cluster**：KubeBlocks PostgreSQL `16.4.0`，单服务副本，自动生成凭据，并使用 1Gi `openebs-backup` 卷。
- **Redis Cluster**：KubeBlocks Redis `7.2.7` 复制拓扑，包含一个 Redis 副本和一个 Sentinel 副本，自动生成认证信息，并为每个组件提供 1Gi 持久卷。
- **Service 与 Ingress**：ClusterIP Service 暴露 `80` 端口并转发到应用 `8080`；Ingress 通过 HTTPS 发布同一域名，配置 32Mi 请求体限制和长代理超时。
- **App 入口**：从 Sealos 桌面打开生成的 Infisical 地址。
- **健康检查**：启动、就绪和存活探针请求 `/api/status`。

**配置：**

- **镜像**：`infisical/infisical:v0.167.21`
- **容器与 Service 端口**：应用端口 `8080`；Service 端口 `80`
- **公网路由**：`https://<生成域名>/`
- **站点地址**：`SITE_URL` 使用生成的公网 HTTPS 域名构建链接、跳转和浏览器会话
- **PostgreSQL**：数据库名为 `infisical`；主机、端口、用户名和密码来自 KubeBlocks 生成的连接 Secret
- **Redis**：Standalone 客户端模式连接生成的 KubeBlocks Redis Service；密码来自生成的账号 Secret
- **Redis URL**：使用生成的主机、端口和密码构建，用于队列、缓存、Cron 协调和事件总线
- **加密密钥**：模板生成 32 字符十六进制 `ENCRYPTION_KEY`，用于加密存储的密钥
- **认证密钥**：模板生成 64 字符 `AUTH_SECRET`，用于会话和令牌签名
- **SMTP 输入**：可选服务器地址、端口、用户名、密码和发件地址，用于邀请、邮箱验证和密码找回
- **遥测**：关闭 Infisical 遥测
- **持久化**：PostgreSQL 和每个 Redis 组件使用 1Gi 持久卷；应用代码与运行时文件来自容器镜像
- **运行隔离**：应用以 UID `1001` 运行；PostgreSQL 与 Redis 初始化工具使用非 root 用户，关闭权限提升并移除全部 Linux capabilities
- **Ingress 限制**：32Mi 请求体、64k Header 与 Buffer 配置、300 秒代理发送和读取超时，以及静态资源 30 天缓存
- **首次启动**：先执行 PostgreSQL 和 Redis 等待检查，数据库 Job 创建 `infisical`，应用随后执行 schema 迁移并提供 `/api/status`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Infisical Deployment | 200m | 2 | 204Mi | 2048Mi | 无 |
| `wait-for-postgres` 初始化 | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-redis` 初始化 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi |

最终配置完成首用户设置、Super Admin 访问、组织与项目创建、密钥创建与更新、完整 Pod 替换、退出和密码登录，Pod 重启次数为零。替换后的 Pod 在约 87 秒内进入 Ready。验证流程结束后的空闲阶段，应用约使用 `824Mi` 内存和 `12m` CPU。

## 为什么在 Sealos 上部署 Infisical？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，把部署、网络、存储和运维集中在一个界面。在 Sealos 上部署 Infisical 可以获得：

- **一键安全平台**：同时创建 Infisical、PostgreSQL、Redis、Sentinel、HTTPS 和 App 入口。
- **托管数据服务**：使用 KubeBlocks 提供持久化 PostgreSQL 和 Redis，并保留自动生成的私有凭据。
- **私有密钥存储**：在自己的工作区内保存应用密钥和审计数据。
- **持久工作区**：在 Pod 替换后保留用户、组织、项目和加密密钥。
- **运维可视化**：从 Canvas 或 Sealos AI 对话查看 Pod、数据库集群、日志、卷和资源用量。
- **简单纵向扩容**：随着使用规模增长，调整已验证的 CPU、内存和数据库存储配置。

## 部署指南

1. 打开 [Infisical 模板](https://sealos.io/products/app-store/infisical) 并点击 **Deploy Now**。
2. 检查自动生成的应用名称和公网域名。需要邀请和密码找回邮件时，填写可选 SMTP 参数。
3. 提交部署并等待完成，通常需要 2-3 分钟。首次部署在镜像拉取、PostgreSQL 和 Redis 初始化期间可能耗时更长。
4. 打开 `https://<生成域名>/admin/signup`。
5. 输入首位管理员姓名、邮箱和至少 14 个字符且包含字母与数字或特殊字符的密码，点击 **Continue**。
6. 输入组织名称并点击 **Create organization**。
7. 选择账号创建规则和允许的认证方式，然后点击 **Continue**。
8. 检查配置摘要并点击 **Finish setup**。首个账号会成为实例 Super Admin。
9. 点击 **Go to dashboard**，打开 **Secrets Management**，创建项目并添加密钥。

### 登录与访问

全新实例没有默认账号。首个完成 `/admin/signup` 的用户会成为 Super Admin，创建初始组织并选择初始注册策略。后续访问使用 `/login`，通过已注册邮箱和密码登录。

管理员可以从 **Server Console** 管理用户、认证方式、注册策略和实例设置。项目内的 **Access Control** 管理项目成员和角色。请把 Super Admin 凭据保存在密码管理器中，并在重要升级前备份 PostgreSQL。

密码认证在未配置 SMTP 时仍可使用。SMTP 参数用于启用邀请、邮箱验证和密码找回邮件，依赖这些邮件流程前请配置可访问的 SMTP 服务。

## 使用 Infisical

**Secrets Management** 是应用密钥的第一个工作区。创建项目、选择环境，然后添加 Key 和 Value。使用 **Commit History** 查看版本历史，使用 **Access Control** 管理项目成员和角色。

本次验证创建了 `SEALOS_QA_SECRET` 密钥，更新其值，替换应用 Pod，并在退出和重新登录后读取更新后的值。项目和组织在 Pod 替换后仍然可用。

项目支持按环境管理密钥、文件夹、导入、导出和密钥分享。**Integrations** 连接受支持的外部服务，**Server Console** 提供实例级认证、用户和配置管理。

## 存储与备份

PostgreSQL 保存用户、组织、项目、环境元数据、加密后的密钥版本和审计记录，其 1Gi 持久卷在 Pod 替换后继续保留。Redis 保存队列和协调状态，同样使用持久卷。

升级前和重大访问控制变更后，可以使用 KubeBlocks 快照或 `pg_dump` 备份 PostgreSQL。请把 `ENCRYPTION_KEY` 和 `AUTH_SECRET` 与数据库备份一起保存。加密密钥保护已存储的密钥值，认证密钥用于会话和令牌签名。

请同时保留自动生成的 KubeBlocks PostgreSQL 与 Redis 凭据。替换任一凭据时，需要同步更新应用配置，确保应用继续访问两个数据服务。

## 扩缩容

当前模板使用一个 Infisical 应用副本。Deployment 采用 `Recreate` 策略和单副本模型，PostgreSQL 与 Redis 保持为独立的有状态 Cluster。

支持的扩缩容路径是纵向调整。密钥数量、项目活动、审计历史或集成流量增加内存压力时，把应用内存限制提高到 `2048Mi` 以上。冷启动或交互请求产生 CFS 节流时，提高 CPU 限制。PostgreSQL 与 Redis 的 CPU 和内存限制可以独立调整。数据增长后，从 Sealos 资源卡片扩容各自的 1Gi 数据库与缓存卷。

## 故障排查

### 应用 Pod 长时间停留在 `Init`

检查 `wait-for-postgres` 和 `wait-for-redis` 初始化容器。确认 PostgreSQL 与 Redis Cluster 已 Ready，并存在生成的连接 Secret。应用启动前，`pg-init` Job 必须完成，`infisical` 数据库必须可以接受连接。

### 部署后 `/api/status` 返回 HTTP 503

应用尚未通过就绪探针。打开 Pod 日志，检查 `Migrations completed successfully`、Redis 初始化和 `Running Infisical` 启动信息。等待 Pod 显示 `1/1 Ready`，然后刷新公网地址。新部署在数据库 schema 初始化期间可能耗时数分钟。

### 配置变更后无法读取已有密钥

确认 Deployment 继续使用原始 `ENCRYPTION_KEY`。替换密钥后，已有加密值无法解码。恢复原始密钥并重启 Pod，或者把数据库备份与匹配的密钥一起恢复。

### 密码找回邮件不可用

默认部署没有 SMTP 服务。在部署时填写可选 SMTP 地址、端口、用户名、密码和发件地址，然后重启应用。测试账号找回前，请确认 Pod 可以访问 SMTP 端点。

### 唯一管理员账号丢失

恢复包含管理员用户和组织状态的 PostgreSQL 备份，并保留匹配的 `AUTH_SECRET` 与 `ENCRYPTION_KEY`。生产部署请配置 SMTP，并在依赖密码找回前创建第二个管理员账号。

### Pod 报告 Redis 连接错误

确认生成的 Redis Service 存在 Ready 主节点，应用环境使用匹配的主机和生成密码。检查 Sentinel 就绪状态和应用日志中的 `redis` 或 `ECONNREFUSED` 信息。Redis Cluster 恢复健康后，重启应用 Pod。

### 获取帮助

- [自托管概览](https://infisical.com/docs/self-hosting/overview)
- [环境变量参考](https://infisical.com/docs/self-hosting/configuration/envars)
- [Infisical GitHub Issues](https://github.com/Infisical/infisical/issues)
- [Infisical Community](https://community.infisical.com/)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Infisical 中 `ee` 目录之外的内容采用 [MIT Expat License](https://github.com/Infisical/infisical/blob/main/LICENSE)。企业版目录使用各自 `ee/LICENSE` 文件中的许可证。本 Sealos 模板遵循 templates 仓库许可证。
