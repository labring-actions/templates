# 在 Sealos 上部署和托管 Unleash

Unleash 是开源功能开关平台，用于受控发布、渐进式交付、实验和紧急停用。本 Sealos 模板运行 Unleash 8.3.1，并配套独立的 PostgreSQL 16.4 数据库和托管 HTTPS 管理面板。

![Unleash 仪表盘](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/unleash/website-screenshot.webp)

## 关于托管 Unleash

Unleash 为产品和工程团队提供统一的功能开关管理入口，可以创建开关、组织项目、划分环境、定义启用策略并审计变更。客户端 SDK 通过带 Token 的 API 评估开关，Web 面板负责管理开关、项目、用户、API Token、集成和实例设置。

本模板创建一个 Unleash StatefulSet 和一个 KubeBlocks PostgreSQL Cluster。Unleash 监听 `4242` 端口，Service 和 Ingress 通过托管 HTTPS 域名发布管理面板。数据库保存用户、项目、环境、开关、策略、API Token、审计事件和配置。PostgreSQL 使用 1Gi 持久卷，Unleash 容器保持无状态。

必填输入 `admin_username` 和 `admin_password` 会在数据库没有用户时创建首个管理员。模板同时为 `default` 项目和 `development` 环境生成后端 API Token。应用请求为 `200m` CPU 和 `25Mi` 内存，上限为 `2` CPU 和 `256Mi`；数据库使用 Sealos 标准的 `500m / 512Mi` 配置。

## 常见使用场景

- **渐进式发布**：先向小范围用户开放功能，再逐步提高发布比例，出现问题时通过开关快速停止。
- **环境独立控制**：在开发、预发布和生产环境分别启用同一个功能开关。
- **实验与定向投放**：按用户属性、Segment 或自定义策略选择受众并比较行为。
- **运维开关**：停用高成本或异常功能，无需重新部署应用。
- **团队治理**：按项目、环境、API Token、角色和审计历史隔离不同团队。

## 托管 Unleash 的依赖

模板包含 Unleash、PostgreSQL、数据库凭据 Secret、Service、HTTPS Ingress 和 App 入口。管理操作需要浏览器访问。客户端应用需要能够访问公网 HTTPS 端点。Webhook、邮件和 SSO 等可选集成需要集群出网访问对应服务。

### 部署依赖

- [Unleash 官网](https://www.getunleash.io/) - 产品介绍和方案
- [Unleash 文档](https://docs.getunleash.io/) - 部署、功能开关、SDK 和 API 指南
- [Unleash 代码仓库](https://github.com/Unleash/unleash) - 源代码、发布说明和 issue 跟踪
- [Unleash 服务端镜像](https://hub.docker.com/r/unleashorg/unleash-server) - 模板使用的官方镜像
- [Unleash SDK](https://docs.getunleash.io/reference/sdks) - 官方客户端 SDK 参考
- [Sealos 文档](https://sealos.io/docs) - 平台概念、存储、网络和运维手册

## 实现细节

**架构组件：**

- **Unleash StatefulSet**：单副本运行 `unleashorg/unleash-server:8.3.1`，监听 `4242` 端口。
- **PostgreSQL Cluster**：KubeBlocks PostgreSQL 16.4，单副本，1Gi 数据卷和自动生成的凭据。
- **数据库凭据**：应用从 KubeBlocks 连接 Secret 读取主机、端口、用户名和密码。
- **初始化容器**：等待 PostgreSQL 端点可用，再启动 Unleash 数据库迁移和服务进程。
- **Service**：ClusterIP 的 `80` 端口转发到 Unleash 的 `4242` 端口。
- **Ingress**：托管 HTTPS、32Mi 请求体上限、64k 请求头缓冲和 300 秒代理超时。
- **App 入口**：打开 Unleash 仪表盘，未登录访问会跳转到 `/login`。
- **后端 API Token**：部署时生成，并为 `default` 项目和 `development` 环境初始化。

**配置：**

- **镜像**：`unleashorg/unleash-server:8.3.1`
- **容器端口**：`4242`
- **数据库**：PostgreSQL 16.4，数据库名 `postgres`
- **数据库存储**：1Gi ReadWriteOnce 数据卷
- **初始管理员**：输入 `admin_username` 和 `admin_password`
- **认证模式**：`simple`
- **初始后端 Token**：自动生成并保存在 Instance defaults 中
- **健康检查**：`GET /health`
- **版本检查**：关闭
- **遥测**：关闭
- **时区**：`Asia/Shanghai`
- **安全上下文**：以 UID 和 GID `1000` 运行，移除全部 Linux capabilities，禁止权限提升，并启用 `RuntimeDefault` seccomp 配置

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Unleash | 200m | 2 | 25Mi | 256Mi | 无 |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |

最终配置完成了冷启动、管理员登录、功能开关创建、后端 API 读取和 Pod 重启，重启后开关仍处于启用状态。冷启动 CFS 节流为 `1.5%`。60 秒操作窗口没有新增节流，CPU 约 `32m`，内存稳定在约 `89Mi`，Pod 重启次数为零。

## 为什么在 Sealos 上部署 Unleash？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，通过一个界面为 Unleash 提供计算、数据库、存储、网络和运维能力：

- **一键部署**：从一个模板创建 Unleash、PostgreSQL、凭据、Service、HTTPS Ingress 和 App 入口。
- **托管数据库**：通过 KubeBlocks 运行 PostgreSQL，提供持久卷和自动生成凭据。
- **托管 HTTPS**：为管理面板和 SDK API 提供公网 TLS 端点。
- **持久化配置**：在 Pod 重启后保留项目、开关、策略、用户、Token 和审计事件。
- **资源控制**：随着开关流量增长，调整应用和数据库资源。
- **运维可见性**：通过 Canvas 或 Sealos AI 对话查看 Pod、日志、事件和资源使用。

## 部署指南

1. 打开 [Unleash 模板](https://sealos.io/products/app-store/unleash)，点击 **Deploy Now**。
2. 输入管理员用户名和强密码，确认生成的应用名称和公网域名。
3. 等待 2-3 分钟，让 PostgreSQL、数据库迁移、StatefulSet、Service、Ingress 和 TLS 证书就绪。
4. 打开生成的 HTTPS 地址，登录页位于 `/login`。
5. 使用初始管理员凭据登录。界面中标记为 **Email** 的字段接受部署时配置的用户名。
6. 打开 **Projects**，选择 **Default**，创建一个功能开关。
7. 在 **development** 环境中启用该开关。
8. 客户端准备就绪后，在 **Admin settings > API access** 中创建 SDK Token。

### 首次登录与管理员创建

Unleash 只在数据库没有用户时创建初始管理员。部署输入提供首个账号的用户名和密码。后续修改输入不会覆盖数据库中的密码，也不会额外创建管理员。

首次登录后请在用户菜单中修改密码，并保存到密码管理器。需要多人协作时，在 **Admin settings > Users** 中邀请用户。登录页把用户名字段标记为 **Email**，普通用户名同样可以登录。

### 后端 API Token

模板为 `default` 项目和 `development` 环境生成一个后端 Token。完整值的形式为 `default:development.<secret>`，可以在已部署 Instance 的 defaults 中查看。请求时需要在 `Authorization` 头中发送完整值：

```bash
export UNLEASH_URL="https://<生成的域名>"
export UNLEASH_TOKEN="default:development.<生成的密钥>"

curl --fail -H "Authorization: $UNLEASH_TOKEN" \
  "$UNLEASH_URL/api/client/features"
```

可以在 **Admin settings > API access** 中创建更多前端、后端或 Admin Token。为每个客户端分配独立 Token，便于单独轮换和撤销。

## 使用 Unleash

**Projects** 组织开关、环境、成员和 API Token。模板预置 `default` 项目，以及常用的 development、staging 和 production 环境。

**功能开关**可以设置为 release、experiment、kill-switch、operational、permission 或 sunset 类型。每个环境保存独立启用状态和激活策略。策略可以按用户、Segment、渐进式比例、IP 范围、Host 或自定义约束选择流量。

**Flags overview** 提供跨项目视图。**Playground** 可以在变更到达客户端之前，用用户上下文测试策略结果。**Admin settings** 管理用户、角色、认证、API 访问、环境、项目、横幅和实例配置。

客户端 SDK 通过前端 API 轮询或流式获取配置，服务端 SDK 使用客户端 API。两者都使用绑定到项目和环境的 Token 完成认证。模板生成的后端 Token 适合服务端调用；每个应用也可以使用范围更窄的独立 Token。

## 备份与持久化

全部应用状态保存在 PostgreSQL 中。KubeBlocks Cluster 拥有 1Gi 数据卷，模板保留一个数据库副本。可以使用 `-pg-conn-credential` Secret 中的凭据备份 `postgres` 数据库，也可以使用工作空间提供的 KubeBlocks 备份能力。

Unleash 容器不保存本地持久数据。重建 Pod 后，用户、开关、项目、策略、API Token 和审计数据会继续保留，前提是 PostgreSQL Cluster 及其数据卷仍然存在。带有 `Delete` 终止策略的 Cluster 被删除时，数据库和数据卷会一并删除。

## 扩缩容

当管理面板或 SDK API 出现延迟时，先提高 Unleash 的 CPU 或内存上限。已验证的 `2` CPU 和 `256Mi` 配置适合低负载使用；大型项目、大量 API 客户端或高频审计写入可以提高到 `512Mi` 或更高内存档位。

Unleash 无状态，可以连接同一个 PostgreSQL 数据库运行多个副本。模板为紧凑的自托管安装提供单副本。需要高可用时，可以提高 StatefulSet 副本数，并确保每个副本都能访问数据库。数据库 CPU、连接数或磁盘使用增长时，单独提高 PostgreSQL 配置或存储。

## 故障排查

### 登录页拒绝初始凭据

确认部署时使用的用户名和密码。初始管理员只在用户表为空时创建。数据库中已有用户时，部署输入不会重置现有账号。可以使用现有管理员登录，并在用户菜单中修改密码。

### Pod 停留在 `Init` 或报告数据库错误

检查 PostgreSQL Cluster 状态和 `-pg-conn-credential` Secret。`wait-for-postgres` 初始化容器需要可访问的数据库主机和端口。先查看 Cluster 事件、PostgreSQL Pod 日志和应用启动日志，再调整凭据。

### 面板返回 HTTP 502 或 503

Unleash 会先执行数据库迁移，再启动 HTTP 服务。等待启动探针完成，并查看容器日志中的迁移错误。新节点上的镜像拉取和数据库创建可能需要数分钟。

### 前端或客户端 API 返回 `401`

发送完整 Token，包含项目和环境前缀。默认项目的 development 环境后端 Token 形如 `default:development.<secret>`，只发送 `<secret>` 会被拒绝。确认 Token 属于请求使用的环境。

### SDK 响应中缺少某个开关

确认开关在 SDK Token 对应的环境中已启用，并且项目匹配。客户端 API 只返回该 Token 所属项目和环境的启用配置。策略与测试上下文不匹配时，可以在 Playground 或项目开关页面检查结果。

### Pod 因 `OOMKilled` 重启

已验证配置的内存稳定在约 `89Mi`，`256Mi` 可以满足小型安装。大型项目、较长审计历史或大量并发管理会话会提高内存占用。把内存上限提高到 `512Mi` 或资源阶梯的下一档，然后重试。

### 删除应用后数据消失

数据库卷属于 PostgreSQL Cluster。确认 `-pg` Cluster 及其 PVC 仍然存在，并确认 Unleash StatefulSet 仍引用同一个连接 Secret。带有 `Delete` 终止策略的 Cluster 被删除时，数据库和状态会一并删除。

### 获取帮助

- [Unleash 文档](https://docs.getunleash.io/)
- [Unleash GitHub issues](https://github.com/Unleash/unleash/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Unleash 基于 [GNU Affero General Public License v3.0](https://github.com/Unleash/unleash/blob/main/LICENSE)发布。本 Sealos 模板是一个独立部署定义，使用 templates 仓库的许可证分发。
