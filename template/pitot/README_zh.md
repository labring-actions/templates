# 在 Sealos 上部署和托管 Pitot

Pitot 是一个自托管 OpenTelemetry 可观测性平台，把 traces、logs 和 metrics 集中存放在一个二进制程序和一个数据目录中。它使用本地 Parquet 存储、DuckDB 查询，并提供看板、告警、查询工作台、调查界面和面向外部 Agent 的 MCP 服务。

![Pitot 可观测性看板](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/pitot/website-screenshot.webp)

## 关于 Pitot 托管

Pitot 把 OTLP 接收、Parquet 存储、DuckDB 分析、看板、告警评估、浏览器客户端和 MCP 端点集成在同一个进程中。容器以非特权用户运行，遥测数据、控制 SQLite 数据库、查询状态、用户、看板、告警和设置都保存在 `/var/lib/pitot/data`。

这个模板运行一个 StatefulSet，并在 `/var/lib/pitot/data` 挂载 1Gi 持久卷。Service 把 `80` 端口转发到应用的 `7520` 端口，Ingress 提供生成的 HTTPS 地址和 `32m` 请求体上限，便于批量写入 OTLP 数据。核心服务无需外部数据库、对象存储或缓存。

首次启动时，Pitot 会把一次性 setup URL 打印到 Pod 日志。打开该 URL 即可创建第一个管理员，并在下一页看到只显示一次的 ingest token。模板自动生成 `PITOT_AUTH_CODE_SECRET`，并把 `PITOT_PUBLIC_URL` 设置为生成的 HTTPS 域名，使浏览器会话和 MCP 发现使用公网地址。

## 常见使用场景

- **应用可观测性**：接收来自服务、Collector 或 SDK 的 OpenTelemetry traces、logs 和 metrics。
- **故障调查**：搜索慢请求、检查错误日志、比较服务，并在同一查询工作台中关联遥测数据。
- **看板与告警**：使用内置系统看板，或为错误率、延迟、吞吐量和日志量创建自定义看板与告警。
- **Agent 辅助运维**：把 MCP 客户端连接到经过认证的 `/mcp` 端点，向外部 Agent 提供类型化的遥测查询能力。
- **本地优先的遥测保留**：在自己的数据卷上保留 30 天可搜索窗口，无需托管可观测性服务。

## Pitot 托管依赖

模板包含应用 StatefulSet、1Gi ReadWriteOnce 数据卷、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。初始化、看板、traces、logs、告警和设置需要现代浏览器。

集群需要访问 Docker Hub 以拉取固定镜像。OTLP 客户端需要访问生成的 HTTPS 域名。只有通过 Pod 环境变量提供 Anthropic 或 OpenAI 服务及密钥后，AI 对话才会启用。SMTP 属于可选配置；未配置 SMTP 时，后续登录使用在容器内生成的短期登录链接。

### 部署依赖

- [Pitot 官方网站](https://pitot.dev) - 产品介绍、文档和在线演示
- [Pitot 文档](https://pitot.dev/docs) - 概念、指南和参考手册
- [安装指南](https://pitot.dev/docs/get-started/install) - 镜像默认值、挂载目录所有权和首次运行说明
- [首次启动指南](https://pitot.dev/docs/get-started/first-boot) - setup URL、管理员创建和登录方式
- [发送遥测指南](https://pitot.dev/docs/get-started/send-telemetry) - OTLP/HTTP、OTLP/gRPC、Collector 和认证示例
- [MCP 指南](https://pitot.dev/docs/guides/mcp) - 远程 MCP 发现与 OAuth 授权
- [GitHub 仓库](https://github.com/labstack/pitot) - 源代码、版本发布和问题跟踪
- [Docker Hub 镜像](https://hub.docker.com/r/labstack/pitot) - 已发布的 Pitot 容器镜像
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维文档

## 实现细节

**架构组件：**

- **Pitot StatefulSet**：一个副本运行 `labstack/pitot:2026.12.1-alpha`，在 `7520` 端口提供浏览器 UI、API、OTLP/HTTP 接收、OTLP/gRPC 接收、MCP、健康检查和指标。
- **持久遥测卷**：一个 1Gi ReadWriteOnce 卷挂载到 `/var/lib/pitot/data`，保存 Parquet 遥测批次、DuckDB 查询状态、控制 SQLite 数据库、用户、看板、告警、已保存查询和保留策略元数据。
- **Service**：ClusterIP Service 监听 `80` 端口，转发到容器的 `http` 端口 `7520`。
- **Ingress**：为生成的 Sealos 域名提供根路径 HTTPS，配置 `32m` 请求体上限、300 秒代理超时、更大的请求缓冲区和静态资源缓存。
- **App 入口**：从 Sealos 桌面打开生成的 Pitot 地址。
- **自动认证密钥**：模板生成 64 位字符密钥并写入 `PITOT_AUTH_CODE_SECRET`，用于签发本地认证码和应急登录。
- **公网来源**：`PITOT_PUBLIC_URL` 使用生成的 HTTPS 域名，确保会话 Cookie 使用安全属性，并让 MCP 发现返回正确的外部地址。
- **Pod 网络**：模板关闭 Service links，避免 Kubernetes 根据 Service 名称注入 `PITOT_*` 变量；Pitot 会拒绝未知的 `PITOT_` 配置键。

**配置：**

- **镜像**：`labstack/pitot:2026.12.1-alpha`
- **端口**：应用端口 `7520`，Service 端口 `80`，Ingress 在生成域名上提供 HTTPS
- **公网路由**：`/` 提供 UI，`/explore`、`/logs`、`/traces`、`/alerts`、`/settings`、`/dashboards/*`、`/mcp`、`/healthz`、`/readyz` 和 `/v1/{traces,logs,metrics}` 由同一应用提供
- **接收端点**：`https://<生成域名>`，请求头使用 `Authorization: Bearer <ingest-token>`，请求体使用 OTLP protobuf
- **服务参数**：`PITOT_ADDR=:7520`、`PITOT_DATA_DIR=/var/lib/pitot/data`、`PITOT_PUBLIC_URL=https://<生成域名>`、`PITOT_TRUSTED_PROXY_CIDRS=10.0.0.0/8`、`PITOT_RETENTION_DAYS=30`
- **认证**：本地模式使用自动生成的 `PITOT_AUTH_CODE_SECRET`；第一个管理员通过 Pod 日志中的一次性 setup URL 创建
- **持久化**：`/var/lib/pitot/data` 使用 1Gi 卷；验证中写入 3 个 span、2 条日志、2 个 metric 并执行看板查询，遥测数据占用小于 1MiB
- **健康检查**：Startup 和 readiness 探针访问 `/readyz`，liveness 探针访问 `/healthz`
- **运行时安全**：`runAsNonRoot`，UID/GID 为 `65532`，`fsGroup: 65532` 且使用 `OnRootMismatch`，`automountServiceAccountToken: false`、`allowPrivilegeEscalation: false`，移除全部 Linux capabilities，并启用 `RuntimeDefault` seccomp 配置
- **Ingress 限制**：`nginx.ingress.kubernetes.io/proxy-body-size: 32m`，代理读写超时 300 秒，静态资源缓存 30 天
- **首次启动**：Pitot 挂载 DuckDB catalog、执行维护任务、打印 setup URL、启动 UI 和两个 OTLP 监听器，并在第一个管理员创建前保持接收关闭

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pitot | 100m | 1 | 204Mi | 2048Mi | 1Gi 数据 |

在一个全新的 Sealos 实例上，Pod 完成了首次管理员创建、3 次 OTLP/HTTP trace 写入、2 条日志、2 个 metric、看板查询、登录链接恢复和 Pod 替换，重启次数为零。空闲 RSS 在 87Mi 到 100Mi 之间，CPU 在 7m 到 22m 之间。2GiB 上限为单节点存储上的 DuckDB 扫描、Parquet 压缩和保留任务保留了余量。

## 为什么在 Sealos 上部署 Pitot？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将部署、网络、存储和运维整合在一个界面中。在 Sealos 上部署 Pitot 可以获得：

- **一键私有可观测性**：从单个模板创建应用、持久卷、Service、HTTPS 入口和 App 入口。
- **自动 HTTPS**：通过托管域名和有效证书访问 UI、OTLP 接收和 MCP 端点。
- **持久遥测数据**：Parquet 批次、看板、用户、告警和设置在 Pod 替换后保留。
- **标准 OpenTelemetry 接入**：现有 Collector 和 SDK 只需指向生成的 HTTPS 域名并携带 Bearer ingest token。
- **Agent 访问**：兼容的 MCP 客户端可以通过认证端点使用类型化查询能力。
- **运行状态可视**：在 Canvas 或 Sealos AI 对话框中检查 Pod、日志、事件、存储和资源卡片。
- **按量增长**：保留周期和查询负载增加时，从应用资源视图调整 CPU、内存和存储。

## 部署指南

1. 打开 [Pitot 模板](https://sealos.io/products/app-store/pitot)，点击 **Deploy Now**。
2. 检查生成的应用名称和公网域名，然后提交部署。模板无需填写凭据。
3. 等待 StatefulSet 就绪，通常需要 2-3 分钟，期间会拉取镜像并初始化 DuckDB。可以在 Canvas 中观察 Pod 和卷状态。
4. 打开 Pod 日志，找到 `PITOT SETUP` 区域，在一小时内打开其中的 `login?setup_token=...` 地址。
5. 输入邮箱和显示名称，点击 **Create admin**，并保存下一页只显示一次的 ingest token。
6. 进入 **System overview**，使用保存的 token 向 `https://<生成域名>/v1/traces`、`/v1/logs` 和 `/v1/metrics` 发送遥测数据。

### 登录与访问

setup URL 是一次性管理员凭据，只在容器日志中打印一次。它在一小时后过期，并在第一个管理员创建后失效。打开前请核对 URL 中的公网域名；Pod 同时打印的回环地址形式只在容器内部可用。

配置 SMTP 后，本地账户可以通过邮件验证码登录。这个模板默认不设置 SMTP，因此后续登录使用针对运行中容器生成的短期登录链接：

```bash
kubectl exec -n <namespace> <pitot-pod> -- pitot login-link admin@example.com
```

在 15 分钟内打开输出的 `login?login_token=...` 地址。该链接只能使用一次。浏览器会话过期后也可以用同一命令恢复登录。该命令会签发管理员级凭据，请限制命名空间 kubeconfig 的访问权限。

也可以通过 Pod 环境变量提供 SMTP：`PITOT_SMTP_HOST`、`PITOT_SMTP_PORT`、`PITOT_SMTP_USERNAME`、`PITOT_SMTP_PASSWORD`、`PITOT_SMTP_FROM` 和 `PITOT_SMTP_FROM_NAME`。修改后需要重启 Pod。

### OpenTelemetry 接入

UI、API、MCP、OTLP/HTTP 和 OTLP/gRPC 共用 `7520` 端口。公网 HTTPS 域名在 `/v1/traces`、`/v1/logs` 和 `/v1/metrics` 接收 OTLP/HTTP protobuf。每个请求都需要 ingest token：

```bash
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
export OTEL_EXPORTER_OTLP_ENDPOINT=https://<生成域名>
export OTEL_EXPORTER_OTLP_HEADERS="authorization=Bearer%20<ingest-token>"
```

OTLP/HTTP JSON 会返回 `415`，请把请求体编码为 `application/x-protobuf`。使用 OTLP/gRPC 时，可以连接生成域名的 `443` 端口并携带同一个 Bearer token。集群内部的 Collector 可以直接访问 Service 或 Pod，绕过公网 Ingress。

### 看板、查询与告警

默认 **System overview** 看板会在第一个 rollup 周期后填充，展示请求速率、错误率、p95 延迟、错误日志、服务趋势、最慢端点、主机与容器容量以及服务版本。**Explore** 页面运行 PitotQL，例如 `spans | count() by service` 或 `spans | p95(duration) by service every 5m`。**Traces** 页面可以打开单个 trace，**Logs** 支持按服务、严重级别和正文过滤。

打开 **Alerts** 查看或创建服务错误率、延迟、吞吐量和日志量规则。默认评估间隔为 30 秒，Webhook 投递和阈值在应用内配置。

### MCP 与 AI

模板把 `PITOT_PUBLIC_URL` 设置为生成的 HTTPS 域名。远程 MCP 客户端可以在 `https://<生成域名>/mcp` 发现服务，并在浏览器中授权权限范围。只有把 `PITOT_AI_PROVIDER` 设置为 `anthropic` 或 `openai`，并向 Pod 环境添加对应 API Key 后，应用内调查 Agent 才会启用。

## 扩缩容

这个模板运行一个 Pitot 副本。Pitot 是单节点系统：接收、Parquet 发布、DuckDB 查询状态、告警评估和控制数据库共享一个数据目录和一个写入方。多副本会在同一个 Service 后产生彼此独立的数据存储。

支持的扩展方式是垂直扩缩容：并发 OTLP 写入和看板查询增加时提高 CPU；大型 DuckDB 扫描、压缩和更长保留周期增加时提高内存。遥测数据增长时扩展 1Gi 卷，或降低 `PITOT_RETENTION_DAYS` 回收空间。需要超出单节点容量时，应改用可水平扩展的可观测性后端。

## 故障排查

### setup 区域缺失、已过期，或管理员已经存在

用户表为空时，Pitot 会打印一次 setup 区域。过期的 setup token 无法复用。尚无管理员时，重启 Pod 会打印新的 setup URL。已有管理员但密码或会话不可用时，使用 `pitot login-link` 生成登录链接。setup URL 泄漏时，重建数据库是恢复路径。

### 一直收不到登录验证码

这个模板默认未配置 SMTP，邮件验证码没有投递通道。请按 **登录与访问** 中的说明使用 `pitot login-link`，或补齐全部 SMTP 设置并重启 Pod。

### OTLP 接收返回 415

Pitot 的 HTTP 接收要求 OTLP protobuf。请把 exporter 协议设置为 `http/protobuf`，内容类型设置为 `application/x-protobuf`。即使结构符合 OTLP JSON，JSON 请求体也会被拒绝。

### OTLP 接收返回 401 或 403

完整复制 ingest token，包括 `foi_` 前缀，并通过 `Authorization: Bearer <token>` 发送。token 只在初始化完成后显示一次。管理员可以在 **Settings** 中查看或轮换 ingest 凭据。

### Pod 启动后因未知环境变量退出

Pitot 会拒绝未知的 `PITOT_*` 键。这个模板关闭了 Service links，避免 Kubernetes 根据 Service 名称注入 `PITOT_<APP>_*` 变量。调整清单时请保留 `enableServiceLinks: false`。添加设置时只使用 Pitot 文档中的名称。

### Pod 无法写入数据卷

镜像以 UID/GID `65532` 运行。请在 Pod 安全上下文中保留 `fsGroup: 65532` 和 `fsGroupChangePolicy: OnRootMismatch`，让新卷获得可写权限。其他工作负载创建且所有权不兼容的卷需要管理员重置所有权。

### Explore 有数据，但看板为空

默认看板读取 rollup 表，rollup 周期结束后才会更新。可以在 **Explore** 中运行 `spans | count() by service` 确认原始数据已经到达，然后等待下一个 rollup。还要检查浏览器时间范围是否覆盖事件时间。

### 大型查询很慢，或 Pod 内存不足

DuckDB 扫描、trace 搜索、压缩和长保留周期共享 2GiB 容器内存。请缩短时间范围、降低保留周期、一次只运行一个重查询，或从 Sealos 资源卡片提高内存上限。压缩运行时观察资源卡片。

### 获取帮助

- [Pitot 文档](https://pitot.dev/docs)
- [Pitot 安装指南](https://pitot.dev/docs/get-started/install)
- [Pitot 首次启动指南](https://pitot.dev/docs/get-started/first-boot)
- [Pitot 发送遥测指南](https://pitot.dev/docs/get-started/send-telemetry)
- [Pitot MCP 指南](https://pitot.dev/docs/guides/mcp)
- [Pitot GitHub Issues](https://github.com/labstack/pitot/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Pitot 使用 [Apache License 2.0](https://github.com/labstack/pitot/blob/main/LICENSE) 发布。这个 Sealos 模板是独立部署定义，按 templates 仓库的许可证分发。
