# 在 Sealos 上部署和托管 Traceway

Traceway 是一个原生支持 OpenTelemetry 的开源可观测性平台，统一提供链路、日志、指标、异常、会话回放、告警、状态页和 On-Call 工作流。这个 Sealos 模板运行 Traceway 一体化镜像，使用 SQLite 保存应用状态，并使用 DuckDB 保存遥测数据。

![Traceway OpenTelemetry 可观测性平台](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/traceway/website-screenshot.webp)

## 关于 Traceway 托管

Traceway 通过 OTLP/HTTP 直接接收 OpenTelemetry 数据，应用程序无需额外部署 Collector。控制台把跨服务的链路、日志、指标、异常、发布版本以及用户会话关联起来，内置告警和状态页能力可以直接支撑事件响应流程。

这个模板使用一个 StatefulSet 运行 `ghcr.io/tracewayapp/traceway` 的 `duckdb` 变体。镜像内含 Web 应用和 API，监听 `8082` 端口。应用记录保存在 SQLite，遥测数据保存在 DuckDB，会话录像和 Source Map 保存在 `/data/storage`。

StatefulSet 使用一个 1Gi 持久卷并挂载到 `/data`。在 `/register` 创建的第一个账户会成为唯一组织 Owner，后续用户通过组织邀请加入。模板自动生成 JWT 会话密钥，并把生成的公网 HTTPS 地址配置为 OTLP Backend URL。

## 常见使用场景

- **应用可观测性**：检索链路瀑布图、关联日志与 Span，并查看接口延迟和错误率。
- **异常跟踪**：聚合生产异常、跟踪版本回归，并结合 Source Map 查看调用栈。
- **真实用户监控**：采集浏览器性能、访客路径和会话回放。
- **AI 链路分析**：通过 OpenTelemetry GenAI 属性查看模型调用、Token、成本、工具调用和 Agent 对话。
- **事件响应**：在同一平台配置告警、可用性监控、状态页、升级排班和事后复盘。
- **多服务监控**：集中管理多个应用和项目的遥测数据。

## Traceway 托管依赖

模板包含 Traceway StatefulSet、1Gi 持久卷、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。注册账户和访问控制台需要现代浏览器；应用程序通过公网 HTTPS 地址发送 OTLP/HTTP 数据，并使用项目 Token 认证。

集群需要访问 GitHub Container Registry 以拉取固定版本的 Traceway 镜像。SQLite、DuckDB、控制台静态资源和本地 Blob 存储均包含在镜像和持久卷中。DuckDB 部署无需外部 PostgreSQL、ClickHouse、对象存储或消息队列。

### 部署依赖

- [Traceway 官方网站](https://tracewayapp.com/) - 产品介绍、截图和功能概览
- [Traceway 文档](https://docs.tracewayapp.com/) - 自托管、OpenTelemetry 集成和运维指南
- [Traceway 仓库](https://github.com/tracewayapp/traceway) - 源代码、版本和问题跟踪
- [OpenTelemetry 文档](https://opentelemetry.io/docs/) - Trace、Log、Metric 的 SDK 和 Exporter 指南
- [Traceway 容器包](https://github.com/tracewayapp/traceway/pkgs/container/traceway) - 模板使用的官方容器变体
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维文档

## 实现细节

**架构组件：**

- **Traceway StatefulSet**：一个副本，运行固定版本的 `ghcr.io/tracewayapp/traceway` DuckDB 镜像，在 `8082` 端口提供 Web 应用、API、遥测接收、通知评估、保留期清理任务和合成监控调度器。
- **持久数据卷**：一个 1Gi ReadWriteOnce 卷挂载到 `/data`，保存 SQLite 数据库、DuckDB 遥测数据库、本地录像、Source Map 和生成文件。
- **Service**：ClusterIP Service 监听 `80` 端口，转发到 Traceway 容器的 `8082` 端口。
- **Ingress**：根路径 HTTPS Ingress，使用 32Mi 请求体限制、300 秒代理超时和静态资源缓存。
- **App 入口**：从 Sealos 桌面打开生成的 Traceway 控制台地址。
- **自动会话密钥**：64 字符 `JWT_SECRET` 用于签署控制台会话，并随部署保持不变。
- **无外部数据库组件**：SQLite 保存用户、组织、项目、Dashboard 和设置；DuckDB 保存 Span、Log、Metric、异常和遥测索引。

**配置：**

- **镜像**：`ghcr.io/tracewayapp/traceway@sha256:a1f839f3067c6c55aa2c46f493cf268d917fab1cc05c3572633aabd541e67f7b`，即 DuckDB 一体化版本
- **容器与 Service 端口**：Traceway 监听 `8082`，Service 发布 `80` 端口
- **公网路由**：通过 HTTPS Ingress 访问 `https://<生成域名>/`
- **Backend URL**：`APP_BASE_URL` 使用生成的公网 HTTPS 地址，新项目获得正确的 OTLP 端点
- **会话签名**：`JWT_SECRET` 由 64 个随机字符生成，不暴露为用户输入
- **DuckDB 内存预算**：`DUCKDB_MEMORY_LIMIT=512MB`，与 512Mi 容器限制匹配
- **端口列表**：`PORTS=8082` 让服务使用非特权端口
- **代理信任**：`TRUSTED_PROXIES=172.16.0.0/12` 接收 Sealos Ingress 网络传递的客户端地址头
- **数据保留**：`SQLITE_RETENTION_DAYS=30` 和 `SESSION_RECORDING_RETENTION_DAYS=30` 每小时清理过期遥测和本地录像
- **运行用户**：UID/GID `1000`，启用 `runAsNonRoot`，禁止提权并移除全部 Linux capabilities
- **存储权限**：`fsGroup: 1000` 与 `OnRootMismatch` 保证 Pod 替换后 `/data` 可写
- **健康检查**：HTTP startup、readiness 和 liveness 探针访问 `8082` 端口的 `/health`
- **首次启动**：Traceway 执行 SQLite 和 DuckDB 迁移，启动 Web 服务与后台任务，并在 `/register` 开放首用户注册

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Traceway | 50m | 500m | 51Mi | 512Mi | 1Gi 数据 |

该配置通过冷启动、首用户注册、项目创建、OTLP Trace 上报、认证检索、登录和 Pod 替换验证，重启次数为零。空闲时实测约 16m CPU 和 26Mi 内存；512Mi 限制为 DuckDB 写入、会话录像和临时查询保留余量。

## 为什么在 Sealos 上部署 Traceway？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将部署、网络、存储和运维整合在一个界面中。在 Sealos 上部署 Traceway 可以获得：

- **一键可观测性平台**：同时创建控制台、API、OTLP 接收端点、持久存储和 HTTPS。
- **自动 HTTPS 数据接入**：通过带有效证书的托管域名接收遥测数据。
- **持久化遥测数据**：账户、项目、Trace、Log、录像和 Dashboard 在 Pod 替换后保留。
- **私有项目 Token**：在应用内生成和轮换数据接入凭据。
- **运维可观测性**：在 Canvas 或 Sealos AI 对话框中检查 Pod、日志、持久卷和资源使用。
- **按量使用资源**：遥测规模增长时，在应用资源视图中调整 CPU、内存和存储。

## 部署指南

1. 打开 [Traceway 模板](https://sealos.io/products/app-store/traceway)，点击 **Deploy Now**。
2. 检查生成的应用名称和公网域名，然后提交部署。
3. 等待 StatefulSet 就绪，通常需要 2-3 分钟，首次启动会拉取镜像并执行数据库迁移。
4. 打开生成的公网 URL，选择 **Create account**，或访问 `/register`。
5. 输入姓名、邮箱、密码、组织名称和时区。第一个账户会成为组织 Owner。
6. 创建项目，复制项目 Token 和 Backend URL，然后配置 OpenTelemetry Exporter。
7. 发送一条测试 Trace，在 **Spans** 或 **Traces** 页面确认遥测数据出现。

### 登录与访问

自托管的第一个注册用户拥有唯一组织。组织不存在时开放注册。请使用至少 8 位强密码，并妥善保管首个账户，因为它拥有组织管理权限。

完成引导后，通过 `/login` 退出并重新登录以验证账户。后续用户可以通过组织设置中的邀请加入。控制台会话使用自动生成的 JWT 密钥签署，并在 Pod 替换后保持有效。

### 发送 OpenTelemetry 数据

从 **Project Settings** 获取项目 Token，并使用生成的 Backend URL。通用 OTLP/HTTP Exporter 配置如下：

```text
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
OTEL_EXPORTER_OTLP_ENDPOINT=https://<生成域名>/api/otel
OTEL_EXPORTER_OTLP_HEADERS=Authorization=Bearer <项目 Token>
```

模板启用 Trace、Log、Metric、Profile 和浏览器遥测端点。缺少有效 `Authorization: Bearer <项目 Token>` 的接入请求会返回 HTTP 401。

### 会话录像与 Source Map

模板默认启用本地 Blob 存储，数据写入 `/data/storage`。浏览器会话录像和上传的 Source Map 共用 1Gi 卷。录像、Profile 或 Source Map 占比增加时，应监控剩余空间。

长时间保留会话回放或遥测数据量较大时，将 `STORAGE_TYPE` 改为外部 S3 兼容服务并补充对应配置，或在 Sealos 应用资源视图中扩展持久卷。

## 使用 Traceway

- **项目**：按应用、环境或团队拆分数据，并为每个项目签发独立的接入 Token。
- **Trace 与 Span**：按服务、名称、Trace ID、耗时、状态和属性检索，并查看瀑布图关系和关联日志。
- **Log 与 Metric**：检索结构化日志、绘制属性曲线并查看自动生成的应用 Dashboard。
- **异常**：聚合重复错误、查看调用栈、符号化 JavaScript 或移动端构建，并归档已解决问题。
- **真实用户监控**：查看 Core Web Vitals、用户会话、访客路径和版本回归。
- **AI 链路**：查看模型调用、Prompt、Token、成本、工具调用和对话回放。
- **告警与 On-Call**：配置通知渠道、可用性监控、升级策略、SLO、事件和状态页。
- **API 与 CLI**：使用项目 API Token、Personal Access Token、Traceway CLI、MCP 和 Agent 集成实现自动化。

## 存储与备份

`/data` 的 1Gi 卷保存这个部署的全部持久状态。升级、调整存储或大规模修改数据保留期前，应备份整个卷。需要文件系统一致备份时，停止 StatefulSet，或使用同时覆盖 SQLite、DuckDB 和本地 Blob 的存储快照。

SQLite 和 DuckDB 文件与 Traceway 镜像版本相关。恢复时使用相同或兼容版本，并在修改版本前阅读上游迁移说明。

## 扩缩容

这个模板使用一个 Traceway 副本。SQLite 和 DuckDB 使用 ReadWriteOnce 卷上的本地文件，多副本会产生相互独立的状态。支持的扩展方式是垂直扩缩容：接入量、检索量、会话录像或 Dashboard 负载增加时提高 CPU 和内存限制。

需要持续处理大规模遥测时，使用 ClickHouse 与 PostgreSQL 支撑的 Traceway 部署，并独立扩展这些服务。`/data` 接近容量上限前扩展 Sealos 持久卷；录像和历史遥测导致空间增长较快时，可以缩短数据保留期。

## 故障排查

### Pod 绑定端口失败

模板设置 `PORTS=8082`，并把 Service 的 `80` 端口转发到容器 `8082` 端口。自定义镜像或环境变量重新引入 `80` 端口时，应以非特权用户运行并接受回退端口，或仅授予 `NET_BIND_SERVICE` capability。探针和 Service target 使用 `8082`。

### 注册返回 HTTP 409

这个自托管配置允许一个组织，首次完成的注册会占用该组织。使用 `/login` 登录已有账户，在组织设置中邀请成员；只有在明确需要重置整个实例时，才删除 `/data` 卷。

### OTLP 请求返回 HTTP 401

使用项目设置中的项目 Token 作为 Bearer Token。项目 Token、控制台会话 Token 和 Personal Access Token 是不同凭据。确认 Exporter 发送 `Authorization: Bearer <Token>`，并且端点包含 `/api/otel`。

### 控制台或数据接入返回 HTTP 413

Ingress 接受最大 32Mi 的请求体。降低批次大小、压缩 OTLP Payload，或为大批量工作负载提高 Ingress `proxy-body-size` 注解。大会话录像和 Source Map 也会占用较多卷空间。

### Pod 报告 `/data` 权限错误

保持 UID/GID `1000` 和 `fsGroup: 1000` 与挂载卷一致。来自其他应用的替换卷或手动修改的属主会阻止 SQLite 和 DuckDB 写入。把属主恢复为 UID/GID `1000`，或通过新卷重建部署。

### DuckDB 或服务发生 OOM

`DUCKDB_MEMORY_LIMIT` 必须低于容器内存限制。大查询、高基数遥测或会话回放处理造成持续内存压力时，同时提高容器内存档位和 DuckDB 预算，并保持 DuckDB 预算接近容器限制的一半。

### 获取帮助

- [Traceway 自托管文档](https://docs.tracewayapp.com/server)
- [Traceway OpenTelemetry 指南](https://docs.tracewayapp.com/client/otel)
- [Traceway GitHub Issues](https://github.com/tracewayapp/traceway/issues)
- [Traceway Discord 社区](https://discord.gg/RZq9NT62nc)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Traceway 使用 [MIT 许可证](https://github.com/tracewayapp/traceway/blob/main/LICENSE)。OpenTelemetry 和第三方集成分别遵循各自许可证。这个 Sealos 模板遵循 templates 仓库许可证。
