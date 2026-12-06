# 在 Sealos 上部署和托管 OpenWA

OpenWA 是一个自托管的 WhatsApp 消息网关，内置管理面板、多会话管理、Webhook 和带认证的 REST API。本 Sealos 模板运行 OpenWA 0.35.0，使用持久化存储保存 SQLite 数据，并在首次启动时生成管理员 API Key。

![OpenWA 网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openwa/website-screenshot.webp)

## 托管 OpenWA 简介

OpenWA 将 WhatsApp Web 引擎、React 管理面板和 NestJS REST API 整合在一个容器中。管理面板负责会话、二维码配对、Webhook 订阅、API Key、联系人、聊天和消息投递；REST API 将同样的能力提供给应用、自动化平台和内部服务。

本模板运行一个 StatefulSet，使用官方 `ghcr.io/rmyndharis/openwa:0.35.0` 镜像并监听 `2785` 端口。应用将运行数据库和密钥材料保存在持久卷上的 `/app/data`，因此会话、Webhook、API Key 和消息状态在 Pod 替换与正常重启后保持不变。

首次启动会创建管理员 API Key，在日志中打印掩码前缀，并将完整密钥写入 `/app/data/.api-key`。打开管理面板，将密钥粘贴到登录框，即可通过一个公网 HTTPS 地址管理网关。

## 常见使用场景

- **客户通知**：通过受控的 WhatsApp 号码发送订单更新、预约提醒和服务告警。
- **客服自动化**：通过 Webhook 和 REST API 将入站消息接入工单系统、帮助台或内部工作流。
- **应用消息投递**：为监控系统、CRM、电商平台和自定义后端增加 WhatsApp 消息通道。
- **团队运营**：为运营人员提供统一面板，管理会话、二维码配对、消息状态和 Webhook 投递。
- **多会话管理**：在一个部署内为不同品牌、区域或业务单元保留独立的 WhatsApp 账号。

## 托管 OpenWA 的依赖

模板包含一个 OpenWA StatefulSet、1Gi 持久数据卷、ClusterIP Service、HTTPS Ingress 和 Sealos 应用入口。公网部署需要 Pod 能够通过 HTTPS 访问 WhatsApp Web。

### 部署依赖

- [OpenWA 官网](https://www.open-wa.org/) - 产品介绍和功能概览
- [OpenWA 文档](https://docs.open-wa.org/) - 安装、配置和运维指南
- [OpenWA API 参考](https://docs.open-wa.org/api-reference) - REST 接口文档
- [OpenWA Docker Compose](https://github.com/rmyndharis/OpenWA/blob/main/docker-compose.dev.yml) - 参考容器拓扑
- [OpenWA GitHub 仓库](https://github.com/rmyndharis/OpenWA) - 源代码和版本说明
- [OpenWA 容器镜像](https://github.com/rmyndharis/OpenWA/pkgs/container/openwa) - 模板使用的发布镜像

## 实现细节

**架构组件：**

- **OpenWA StatefulSet**：单副本运行 `ghcr.io/rmyndharis/openwa:0.35.0`，REST API 和管理面板监听 `2785` 端口。
- **管理面板**：由 API 容器在根路径提供，包含 API Key 登录，以及会话、Webhook、联系人、聊天、消息和密钥管理页面。
- **REST API**：在 `/api` 下提供 WhatsApp 会话、消息、Webhook、联系人、群组、媒体、自动化和管理接口。
- **SQLite 数据库**：`/app/data/main.sqlite` 保存应用记录，`/app/data/openwa.sqlite` 保存内置引擎的数据面记录。
- **API Key 文件**：`/app/data/.api-key` 保存首次启动生成的管理员密钥，后续启动仅在日志中打印掩码前缀。
- **持久卷**：1Gi 数据卷挂载到 `/app/data`，保存两个 SQLite 数据库、API Key、生成的环境数据和插件状态。
- **Service**：ClusterIP `80` 端口转发到 OpenWA 容器端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，配置 32Mi 请求体上限、300 秒代理超时和 30 天静态资源缓存。
- **应用入口**：从 Sealos 桌面打开 OpenWA 管理面板。

**配置：**

- **镜像**：`ghcr.io/rmyndharis/openwa:0.35.0`
- **Web 端口**：`2785`
- **Service 端口**：`80`
- **公网地址**：`BASE_URL` 和 `DASHBOARD_URL` 使用生成的 HTTPS 域名
- **CORS**：`CORS_ORIGINS` 使用生成的 HTTPS 域名
- **可信代理**：`TRUSTED_PROXIES=10.0.0.0/8,172.16.0.0/12`
- **面板 Cookie**：`DASHBOARD_SESSION_COOKIE_SECURE=true` 签发 Secure、HttpOnly、SameSite=Strict 会话 Cookie
- **API Key 哈希**：生成的 `API_KEY_PEPPER` 为 API Key 和浏览器会话令牌启用 HMAC-SHA-256 存储
- **会话启动**：`AUTO_START_SESSIONS=false` 让新会话保持停止状态，由运营人员手动启动
- **更新检查**：通过 `UPDATE_CHECK_ENABLED=false` 关闭
- **时区**：`Asia/Shanghai`
- **运行用户**：非 root UID/GID `997`，移除容器能力并启用默认 seccomp 配置
- **持久化**：1Gi 数据卷挂载到 `/app/data`
- **健康检查**：对 `/api/health/ready` 发起 HTTP 启动、就绪和存活探针

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenWA | 100m | 1 | 102Mi | 1024Mi | 1Gi 数据卷 |

该配置通过冷启动、面板 API Key 登录、浏览器会话创建、会话与 Webhook 创建、API 认证和 Pod 替换验证，重启次数为零。空闲内存占用稳定在约 121-132Mi。一次 `whatsapp-web.js` 连接尝试达到约 320Mi，随后测试集群访问 `web.whatsapp.com` 的出口连接超时。上游指南估算每个活跃 `whatsapp-web.js` 会话需要 300-500Mi，当前 1Gi 上限为单会话保留了余量。

## 为什么在 Sealos 上部署 OpenWA

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将部署、网络、存储和运维整合在一个界面中。在 Sealos 上部署 OpenWA 可以获得：

- **一键部署**：无需手工组装 StatefulSet、Service、Ingress 和持久卷。
- **自动 HTTPS**：为管理面板和 REST API 提供托管域名和 TLS 证书。
- **持久化会话**：SQLite 数据库、API Key、Webhook 记录和会话状态保存在独立数据卷中。
- **凭据简单**：从一个文件读取生成的管理员密钥，同时用于面板登录和 API 请求。
- **托管运行时**：Node.js、NestJS、Chromium 和 SQLite 运行在具备健康探针和重启处理的 Kubernetes 基础上。
- **Sealos 运维能力**：通过 Canvas 或 Sealos AI 对话查看 Pod、日志、存储和资源使用情况。

## 部署指南

1. 打开 [OpenWA 模板](https://sealos.io/products/app-store/openwa)，点击 **Deploy Now**。
2. 确认生成的应用名称和公网域名。模板无需填写部署输入。
3. 等待部署完成，通常需要 2-3 分钟。首次启动会初始化两个 SQLite 数据库并创建管理员 API Key。
4. 打开 Canvas，进入 OpenWA Pod 终端，执行 `cat /app/data/.api-key` 读取密钥。文件末尾没有换行符，复制时需要包含完整密钥。
5. 打开公网地址，将 API Key 粘贴到管理面板登录框。
6. 创建 WhatsApp 会话，点击 **Start**，使用号码所属手机上的 WhatsApp 扫描二维码。
7. 添加 Webhook 地址并选择事件，然后使用同一个管理员密钥或面板中创建的受限密钥调用 REST API。

## 登录与访问

管理面板和 API 共用生成的公网 HTTPS 地址。OpenWA 使用 API Key 认证，模板在首次启动时创建第一个管理员密钥。

从 Pod 读取密钥：

```bash
kubectl -n <namespace> exec <openwa-pod> -- cat /app/data/.api-key
```

前缀用于识别密钥类型，完整值包含原始密钥。将完整值粘贴到管理面板登录页。API 客户端可以通过以下任一请求头发送密钥：

```bash
curl https://<public-host>/api/sessions \
  -H "X-API-Key: <api-key>"

curl https://<public-host>/api/sessions \
  -H "Authorization: Bearer <api-key>"
```

管理面板会将 API Key 换取 HttpOnly 浏览器 Cookie。该 Cookie 使用 Secure 和 SameSite=Strict，Pod 替换后会保留服务端浏览器会话。集成需要更小权限范围时，可以从管理面板创建 operator 或 viewer 密钥。

## 使用 OpenWA

- **会话**：为每个 WhatsApp 账号创建一个会话，启动后扫描二维码，并在管理面板监控连接状态。
- **消息**：通过 REST API 收发文本、媒体、文档、位置、联系人、贴纸、投票、回复、表情回应和批量消息。
- **Webhook**：订阅 `message.received`、`message.sent`、`session.qr`、`session.authenticated` 和 `session.disconnected` 等事件，并配置重试次数、自定义请求头、过滤条件和 HMAC 密钥。
- **API Key**：创建 admin、operator 或 viewer 密钥，并按会话、聊天、IP 地址、有效期或拒绝能力进行限制。
- **面板运维**：管理联系人、群组、频道、标签、模板、自动化规则、审计日志和 Webhook 投递失败记录。
- **持久化**：通过 `/app/data` 数据卷在 Pod 重启后保留会话、API Key、Webhook 和已存消息。

## WhatsApp 连接与账号安全

Pod 需要访问 `web.whatsapp.com` 的 HTTPS 出口，默认 `whatsapp-web.js` 引擎才能工作。连接过程还会使用 WhatsApp 的媒体和 WebSocket 端点，请在集群出口策略中允许访问 WhatsApp 的 TCP `443` 端口。网络阻断该路径时，Pod 会保持 Ready，管理面板可以正常使用，而会话启动会在引擎超时后进入断开状态。

OpenWA 通过社区维护的 WhatsApp Web 逆向客户端建立连接。WhatsApp 可能限制使用非官方自动化的账号。请使用自己控制的号码，面向预期会收到消息的收件人发送，先从小规模测试受众开始，并让消息量与账号的正常活动保持一致。上游项目估算每个 `whatsapp-web.js` 会话需要 300-500Mi 内存。

## 扩缩容

OpenWA 以单副本运行。两个 SQLite 数据库和 ReadWriteOnce 数据卷对应一个 OpenWA 进程，多副本会产生彼此独立的状态。管理面板、消息量或活跃 `whatsapp-web.js` 会话需要更多容量时，可以提高 CPU 和内存上限。多个 WhatsApp 账号或隔离团队可以部署各自独立的 OpenWA 实例、数据卷和公网域名。

已存消息、媒体或插件状态增长时，可以从 Sealos 资源视图扩容存储。1Gi 配置覆盖默认的单会话部署；较大的消息归档适合更大的 PVC。

## 故障排查

### 管理面板拒绝 API Key

重新读取 `/app/data/.api-key`，复制包含 `owa_` 前缀的完整值，并确认粘贴到登录框时没有空格和末尾换行。新的数据卷会在首次启动时获得新的密钥。

### API 请求返回 HTTP 401

通过 `X-API-Key` 或 `Authorization: Bearer` 发送完整密钥。确认密钥属于当前实例，并检查密钥角色、会话范围、聊天范围、IP 白名单和有效期是否允许访问目标接口。

### 会话一直处于 created 或 disconnected 状态

选择会话并点击 **Start**。模板关闭了自动启动，新会话会等待运营人员操作。二维码没有出现时，从 Pod 测试 WhatsApp 出口：

```bash
kubectl -n <namespace> exec <openwa-pod> -- \
  curl -I --max-time 20 https://web.whatsapp.com/
```

允许集群访问 WhatsApp 后，重新启动会话。

### 二维码配对期间 Pod 重启

活跃的 `whatsapp-web.js` 会话可能占用 300-500Mi 内存。在 StatefulSet 资源设置中提高内存上限，在当前配置上保持一到两个活跃会话，并在会话初始化期间通过 Canvas 观察内存使用。

### Webhook 投递失败

确认接收端点可以从公网访问，TLS 证书有效，并且能够接受所选事件负载。使用 Webhook 测试操作，在管理面板查看投递失败记录，并核对订阅的事件名称。

### 公网地址返回 HTTP 502 或 504

确认 OpenWA Pod 处于 Ready，`/api/health/ready` 返回 HTTP 200。修改应用域名后，在 Canvas 中检查 Ingress 域名和 Service 目标。模板为长时间 API 操作配置了 300 秒代理超时。

### 获取帮助

- [OpenWA 文档](https://docs.open-wa.org/)
- [OpenWA API 参考](https://docs.open-wa.org/api-reference)
- [OpenWA GitHub Issues](https://github.com/rmyndharis/OpenWA/issues)
- [OpenWA GitHub 讨论区](https://github.com/rmyndharis/OpenWA/discussions)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

OpenWA 基于 [MIT 许可证](https://github.com/rmyndharis/OpenWA/blob/main/LICENSE)发布。本 Sealos 模板遵循 templates 仓库的许可证。
