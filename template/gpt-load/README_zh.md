# 在 Sealos 上部署和托管 GPT-Load

GPT-Load 是一个自托管 AI 网关，用同一个 Base URL 和 AccessKey 统一管理多个上游渠道与凭据。本 Sealos 模板运行 GPT-Load 2.0.0-rc.69，内置持久化 SQLite 数据库，管理密钥来自部署表单，并提供公网 HTTPS 地址。

![GPT-Load 自托管 AI 网关](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/gpt-load/website-screenshot.webp)

## 关于 GPT-Load 托管

GPT-Load 通过一个网关提供 OpenAI、Anthropic、Gemini 等客户端协议。上游 API 密钥、订阅凭据、分组、模型、调度策略、重试、请求日志和用量统计都保存在你的 Sealos 工作区内。管理控制台与数据面共享同一个公网 HTTPS 入口。

本模板运行一个 StatefulSet，并在 `/app/data` 挂载 1Gi ReadWriteOnce 数据卷。初始化容器会在应用启动前把卷所有者设置为 UID/GID `10001`，满足 GPT-Load 对托管数据目录的权限检查。应用容器随后以 UID/GID `10001` 运行，移除 Linux capabilities、关闭权限提升、不挂载服务账号令牌，并启用 `RuntimeDefault` seccomp 配置。

管理密钥来自必填的 `AUTH_KEY` 输入，默认生成 24 位随机值。上游凭据和客户端 AccessKey 在登录后创建。内置 SQLite 数据库与 `encryption.key` 一起保存在持久化卷中，因此 Pod 替换后渠道凭据仍可正常解密。

## 常见使用场景

- **统一 AI API 网关**：为应用提供稳定的 Base URL，在后端调度多个供应商和账号。
- **多凭据流量分配**：通过权重、重试、冷却和故障隔离分散多个 API Key 的流量。
- **团队访问管理**：为项目、客户端或团队成员签发独立 AccessKey，并分别统计用量。
- **多协议兼容**：通过一个部署服务 OpenAI 兼容、Anthropic、Gemini、图像、向量、重排和音频客户端。
- **私有 AI 基础设施**：在自己的环境中保存上游凭据、请求日志和计费数据。
- **成本与健康监控**：在内置控制台查看请求日志、用量趋势、凭据健康和费用估算。

## GPT-Load 托管依赖

部署需要一个至少提供 512Mi 可用内存、1Gi 持久化存储的 Sealos 工作区，并允许访问 `ghcr.io` 及后续配置的 AI 上游服务。模板会创建 StatefulSet、数据卷、ClusterIP Service、HTTPS Ingress、TLS 证书、公网域名和 Sealos App 入口。

GPT-Load 默认使用应用托管的 SQLite 数据库。自定义部署可以通过 `DATABASE_DSN` 连接外部 MySQL 或 PostgreSQL，以满足共享数据库场景。

### 部署依赖

- [GPT-Load 官方网站](https://gpt-load.com/en) - 产品概览、架构、渠道覆盖和部署入口
- [GPT-Load 官方文档](https://gpt-load.com/en/docs) - 核心概念、安装、分组、模型、监控、安全和运维
- [快速开始](https://gpt-load.com/en/docs/quickstart) - 首次登录、渠道配置、分组创建和 AccessKey 签发
- [环境变量参考](https://gpt-load.com/en/docs/reference/env) - 运行参数、数据目录、认证、数据库、代理和日志
- [AccessKey 指南](https://gpt-load.com/en/docs/access-keys) - 协议范围、模型过滤、速率限制和客户端接入
- [数据库指南](https://gpt-load.com/en/docs/database) - 内置 SQLite 与外部 MySQL 或 PostgreSQL 配置
- [安全指南](https://gpt-load.com/en/docs/security) - 管理密钥、凭据加密、AccessKey 和部署加固
- [GitHub 仓库](https://github.com/tbphp/gpt-load) - 源代码、发布版本、问题跟踪和上游文档
- [容器镜像](https://github.com/tbphp/gpt-load/pkgs/container/gpt-load) - 官方 `ghcr.io/tbphp/gpt-load` 镜像
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维指南

## 实现细节

**架构组件：**

- **GPT-Load StatefulSet**：一个副本运行 `ghcr.io/tbphp/gpt-load:2.0.0-rc.69`，监听 `3001` 端口，提供管理控制台、`/api` 接口、OpenAI 与 Anthropic 兼容路由、Gemini 路由和 `/health`。
- **卷权限初始化容器**：`busybox:1.37.0` 执行 `chown 10001:10001 /app/data`，让 GPT-Load 在全新的 ReadWriteOnce 数据卷上完成托管目录初始化。
- **持久化数据卷**：1Gi 卷挂载到 `/app/data`，保存 `gpt-load.db`、SQLite 附属文件、`encryption.key`、Models.dev 模型目录和运行状态。
- **Service**：ClusterIP Service 的 `80` 端口转发到容器命名端口 `http` 的 `3001`。
- **Ingress**：根路径 HTTPS Ingress 使用生成的 Sealos 域名，并设置 `32m` 请求体上限、64KiB 缓冲区、300 秒代理读写超时和 30 天静态资源缓存。
- **App 入口**：在 Sealos 桌面提供指向 GPT-Load 控制台的快捷入口。
- **管理认证**：必填 `AUTH_KEY` 输入作为控制台和 `/api` 管理路由的 Bearer 密钥。
- **数据面认证**：控制台创建的 AccessKey 用来认证 `/v1`、`/v1beta` 及其他受支持的网关路由。
- **凭据加密**：GPT-Load 使用数据卷中的 `encryption.key` 加密保存上游凭据。
- **运行安全**：UID/GID `10001`、`fsGroup: 10001`、`fsGroupChangePolicy: OnRootMismatch`、移除 capabilities、关闭权限提升、禁用服务账号令牌，并启用 `RuntimeDefault` seccomp 配置。

**配置：**

- **镜像**：`ghcr.io/tbphp/gpt-load:2.0.0-rc.69`
- **应用端口**：`3001`
- **Service 与 Ingress**：ClusterIP `80` 端口、公网 HTTPS 根路径和生成的 Sealos 域名
- **服务参数**：`HOST=0.0.0.0`、`PORT=3001`、`DATA_DIR=/app/data`、`CLIENT_IP_HEADER=X-Forwarded-For`、`LOG_LEVEL=info` 和 `TZ=Asia/Shanghai`
- **管理密钥**：`AUTH_KEY` 来自必填部署输入，默认值为 `${{ random(24) }}`
- **AccessKey**：在 **访问密钥** 中创建，可设置分组、协议、模型、CIDR、并发、RPM、费用和有效期限制
- **数据库**：默认使用 `/app/data/gpt-load.db` 和 SQLite WAL 文件；自定义部署可通过 `DATABASE_DSN` 连接 MySQL 或 PostgreSQL
- **凭据加密**：`/app/data/encryption.key`，备份时需要与数据库一同保存
- **持久化**：`/app/data` 挂载 1Gi ReadWriteOnce 数据卷
- **健康检查**：启动和就绪探针调用 `/health`，启动窗口允许 180 秒完成卷准备和应用初始化
- **Ingress 请求体上限**：`nginx.ingress.kubernetes.io/proxy-body-size: 32m`，更大的多模态上传需要提高该值

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| GPT-Load | 50m | 500m | 51Mi | 512Mi | 1Gi 数据 |
| 卷权限初始化 | 50m | 500m | 12Mi | 128Mi | 共享数据卷 |

全新 Sealos 实例完成了管理密钥登录、分组与上游凭据创建、AccessKey 认证和 `/v1/models` 请求。替换 Pod 后，分组、凭据、AccessKey、数据库和加密密钥全部保留，应用重启次数为零。重启后的工作负载实测约 `1m` CPU 和 `149Mi` 内存，`512Mi` 限制为路由、日志和用量聚合保留了运行余量。

## 为什么在 Sealos 上部署 GPT-Load？

Sealos 是构建在 Kubernetes 之上的 AI 云操作系统，把部署、网络、存储和运维集中在同一个界面。在 Sealos 上部署 GPT-Load 可以获得：

- **一键网关部署**：通过一个模板创建应用、数据卷、Service、HTTPS 入口和 App 快捷入口。
- **托管公网 HTTPS**：使用生成的 TLS 域名访问控制台和所有受支持的客户端协议。
- **持久保存凭据与用量数据**：数据库和加密密钥保存在独立数据卷中，可跨 Pod 替换和升级。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 StatefulSet、Pod、日志、事件、存储和资源用量。
- **资源可视化**：通过 CPU、内存、网络和存储卡片观察网关运行状态并调整上游并发。
- **按量扩展**：随着流量和日志保留增长，在应用资源视图中提升 CPU、内存和存储。

## 部署指南

1. 打开 [GPT-Load 模板](https://sealos.io/products/app-store/gpt-load)，点击 **Deploy Now**。
2. 保留自动生成的 `AUTH_KEY` 管理密钥，或替换为自己的值；提交部署前请先记录该密钥。
3. 检查生成的应用程序名称和公网域名，然后提交部署。StatefulSet 通常在 2-3 分钟内就绪。
4. 打开生成的 URL，使用部署表单中的 `AUTH_KEY` 登录。
5. 进入 **分组**，按上游渠道类型创建分组，例如 OpenAI Compatible、OpenAI、Anthropic、Gemini 或其他受支持渠道。
6. 添加上游 API Key 或订阅凭据，选择该分组需要暴露的模型，然后保存。
7. 进入 **访问密钥**，为客户端或项目创建密钥，并选择允许使用的分组、协议、模型和限制。
8. 将生成的 AccessKey 和公网 Base URL 填入客户端配置。

### 管理登录

登录地址为 `https://<generated-host>/login`。输入部署表单中的 `AUTH_KEY`。GPT-Load 提供管理密钥登录和 AccessKey 登录两种入口，其中管理密钥拥有完整控制台权限。

GPT-Load 没有邮箱账号找回流程。命名空间用户可以查看 Instance 配置并读取部署输入，也可以设置新的 `AUTH_KEY` 后重启 Pod。部署输入对可读取 Instance 的主体可见，因此需要限制命名空间访问权限。

### 渠道分组与上游凭据

在 **分组 → 添加分组** 中选择上游渠道类型，并添加至少一个凭据。分组决定网关暴露的模型、路由策略、重试、冷却、权重和会话亲和。

对于 OpenAI 兼容供应商，填写供应商 Base URL 和 API Key；当供应商没有公开模型目录时，手动补充模型 ID。把生产流量切到上游之前，先在分组或凭据视图中运行测试。

### 访问密钥与 API 客户端

在 **访问密钥 → 新建密钥** 中创建 AccessKey，并限制到所需的分组、客户端协议和模型。可选控制包括 CIDR 白名单、并发、每分钟请求数、费用上限、请求体记录和有效期。

公网域名就是客户端 Base URL。OpenAI 兼容客户端示例：

```bash
curl https://<generated-host>/v1/models \
  -H "Authorization: Bearer <access-key>"
```

OpenAI 客户端可使用 `https://<generated-host>/v1` 作为 Base URL；Anthropic 和 Gemini 客户端使用 `https://<generated-host>` 及 GPT-Load 文档列出的对应路径。AccessKey 签发弹窗还会提供登录地址，密钥所有者可以查看自己的用量、额度和可用模型。

### 存储、备份与升级

`/app/data` 的 1Gi 数据卷保存 `gpt-load.db`、SQLite WAL 文件、`encryption.key`、Models.dev 模型目录和运行状态。备份时需要把数据库与 `encryption.key` 作为一个整体保存。GPT-Load 使用该密钥解密全部渠道凭据；使用不同密钥恢复数据库会导致已有凭据无法解密。

需要一致性备份时，先停止 StatefulSet，或使用卷快照后复制完整目录。迁移时保留整个数据目录。GPT-Load 会在启动过程中执行数据库迁移，因此切换镜像标签前应先完成备份。

## 扩缩容

本模板按单副本运行 GPT-Load。应用托管的 SQLite 数据库和 ReadWriteOnce 数据卷使用单写入者，多个副本会各自维护本地状态。模板支持的扩展路径是纵向调整：当请求并发、流式响应、日志或用量聚合增加时，在 Sealos 应用资源视图中提高 CPU 和内存限制。

当数据库、请求历史、模型目录和 WAL 文件接近 1Gi 时，扩展持久化卷。需要共享数据库拓扑时，可为 MySQL 或 PostgreSQL 配置 `DATABASE_DSN`，在所有实例上保留同一个 `encryption.key`，并按照上游多实例指南完成验证后再增加副本。

## 故障排查

### Pod 反复 CrashLoopBackOff 并提示数据目录错误

GPT-Load 要求 `/app/data` 归运行用户所有并具备严格权限。检查 `take-data-dir-ownership` 初始化容器，确认 PVC 已绑定且可写。由其他 UID 创建的卷需要先完成管理员权限重置，初始化容器才能成功。

### 控制台拒绝管理密钥

使用部署表单或 Instance 清单中的精确 `AUTH_KEY`。该值区分大小写，修改输入后需要重启 Pod。轮换密钥时清理旧浏览器会话，或使用无痕窗口登录。

### API 返回 401 或模型列表为空

在 `Authorization: Bearer <access-key>` 中发送 AccessKey。管理密钥负责控制台和 `/api`，AccessKey 负责客户端流量。检查密钥是否启用、是否允许目标分组和模型、以及是否已经过期。

### 恢复后上游请求失败

把 `gpt-load.db` 与原始 `encryption.key` 一起恢复。新的 `encryption.key` 会导致已有渠道凭据无法解密。恢复完成后进入分组运行凭据测试，并确认上游供应商仍然接受已保存的密钥。

### 大型多模态请求返回 413

模板 Ingress 允许最大 `32m` 请求体。提高 `nginx.ingress.kubernetes.io/proxy-body-size`，并确认上游供应商接受相同大小的负载。音频、图像和长上下文请求还可能受到控制台中的密钥或分组限制。

### 控制台可访问但上游请求超时

检查 Pod 到供应商的出站连接，并在请求日志中定位失败分组。GPT-Load 会按分组策略重试，随后把失败凭据放入冷却状态。确认上游 Base URL、API Key、模型 ID 和出站策略，再通过凭据测试恢复流量。

### 获取帮助

- [GPT-Load 官方文档](https://gpt-load.com/en/docs)
- [GPT-Load 常见问题](https://gpt-load.com/en/docs/faq)
- [GPT-Load GitHub Issues](https://github.com/tbphp/gpt-load/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

GPT-Load 使用 [MIT 许可证](https://github.com/tbphp/gpt-load/blob/main/LICENSE)。本 Sealos 模板遵循 templates 仓库的许可证。
