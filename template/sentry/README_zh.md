# 在 Sealos 上部署并托管 Sentry

Sentry 是一款开源的错误追踪与性能监控平台，面向生产环境应用。本 Sealos 模板部署完整的自托管 Sentry 26.11.0 服务端，包含 PostgreSQL、Redis、Kafka、ClickHouse、Snuba、Relay、Symbolicator、后台任务进程以及私有对象存储。

![Sentry 问题详情页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/sentry/website-screenshot.webp)

## 托管 Sentry 简介

Sentry 从应用中采集异常、消息、事务、附件和发布产物，再按指纹聚合为问题，并展示堆栈、标签、面包屑和告警流程。自托管服务端由 Web 控制台、接入网关、异步消费者、查询层和多个有状态服务组成。

本模板保留官方完整的服务端拓扑。Nginx 提供公网 HTTPS 入口，并把请求转发给 Sentry Web 和 Relay。Web 提供控制台与 REST API。Relay 接收 SDK 信封（envelope），写入 Kafka。Sentry 消费者处理事件和附件，Snuba 消费者把数据写入 ClickHouse，任务代理与工作进程执行异步任务，Symbolicator 负责解析原生堆栈与 Source Map。

KubeBlocks 负责提供 PostgreSQL `16.4.0`、带 Sentinel 的 Redis `7.2.7` 以及 Kafka `3.3.2`。ClickHouse `26.8.36.3` 保存事件与指标，Memcached 加速 Sentry 缓存。启动任务会先执行数据库迁移、创建 Kafka Topic、初始化 Snuba Schema，再启动应用。

模板提供两种对象存储模式。`enable_s3_storage=true` 时，Sentry 使用三个私有 Sealos `ObjectStorageBucket`，分别保存节点数据、上传文件和性能剖析数据。`enable_s3_storage=false` 时，内置的 SeaweedFS StatefulSet 提供同一套 S3 兼容接口，并把数据写入持久卷。

## 常见使用场景

- **应用错误追踪**：采集后端、前端、移动端和桌面端异常，查看清晰的堆栈信息。
- **发布健康监控**：对比不同版本的崩溃率与会话趋势，快速定位发布引入的回归。
- **Source Map 与符号解析**：上传 JavaScript Source Map 和原生调试符号，还原生产环境堆栈。
- **告警与协作处理**：把高优先级问题推送到邮件、聊天工具或 Issue 系统，并分配给负责人。
- **私有可观测平台**：把事件载荷、附件、Source Map 和用户上下文保存在自己的 Sealos 工作空间。
- **性能问题分析**：采集事务、Span 和性能剖析数据，分析延迟与服务依赖。

## Sentry 托管依赖

模板包含自托管 Sentry 服务端所需的全部运行组件。准备一个现代浏览器即可完成部署与日常使用。

**自动创建的服务：**

- Sentry Web、Relay、Nginx、Taskbroker、Taskworker、Taskscheduler 以及三个 Sentry 消费者
- Snuba API，以及 errors、outcomes、outcomes-billing、group-attributes、replacer 和订阅消费者
- Symbolicator 及其清理 Sidecar
- PostgreSQL、带 Sentinel 的 Redis、Kafka、ClickHouse 和 Memcached
- 关闭对象存储时启用的 SeaweedFS
- 启动 Job、清理 CronJob、Service、Ingress 和应用入口

### 部署依赖

- [Sentry 官网](https://sentry.io/)：产品介绍与官方托管平台
- [Sentry GitHub 仓库](https://github.com/getsentry/sentry)：源代码、版本与 Issue 跟踪
- [自托管 Sentry 文档](https://develop.sentry.dev/self-hosted/)：官方自托管指南
- [自托管仓库](https://github.com/getsentry/self-hosted)：官方 Docker Compose 参考栈
- [Sentry 文档](https://docs.sentry.io/)：SDK、产品与 API 文档
- [Sealos 文档](https://sealos.cn/docs)：平台、网络、存储与运维说明

## 实现细节

**架构组件：**

- **Nginx**：公网入口监听 `80` 端口；把 `/api/<project-id>/envelope/` 和 `/api/<project-id>/store/` 转发给 Relay，其余请求转发给 Sentry Web。
- **Sentry Web**：控制台与 REST API 监听 `9000` 端口；运行两个 uWSGI Worker，每个 Worker 两个线程。
- **Relay**：接入网关监听 `3000` 端口；校验信封、执行过滤与限流，并把通过的事件写入 Kafka。
- **Taskbroker、Taskworker、Taskscheduler**：提供持久化异步任务执行能力，Taskworker 配置两个执行槽位。
- **Sentry 消费者**：`events-consumer`、`attachments-consumer` 和 `post-process-forwarder-errors` 负责事件处理流水线。
- **Snuba API 与消费者**：为错误、结果、分组属性、替换、订阅和事件分析提供查询与索引服务。
- **Symbolicator**：在 `3021` 端口处理符号与 Source Map；清理 Sidecar 维护缓存卷。
- **ClickHouse**：保存事件与指标，使用 1Gi 持久卷。
- **PostgreSQL**：KubeBlocks PostgreSQL `16.4.0`，使用 1Gi 持久卷保存账号、项目、问题和配置。
- **Redis 与 Sentinel**：KubeBlocks Redis `7.2.7`，采用复制拓扑和自动生成认证，使用持久卷。
- **Kafka**：KubeBlocks Kafka `3.3.2`，使用 1Gi 持久卷保存接入 Topic。
- **Memcached**：为 Sentry 元数据和限流结构提供轻量缓存。
- **对象存储**：启用时创建三个私有 Sealos 桶；关闭时使用带 1Gi 持久卷的 SeaweedFS。
- **启动 Job**：等待全部依赖就绪，准备对象桶，初始化 Snuba，执行 Sentry 迁移，创建 Kafka Topic，并写入完成标记。
- **清理 CronJob**：每天 02:00 执行 `sentry cleanup --days 30`。

**配置说明：**

- **Sentry 版本**：`26.11.0`
- **运行镜像**：`ghcr.io/yangchuansheng/sentry:26.11.0-s3.1`，基于官方 Sentry 镜像并加入 S3 节点存储插件
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **数据库**：PostgreSQL 数据库 `postgres`；凭据来自 `${{ defaults.app_name }}-pg-conn-credential`
- **Redis**：连接 KubeBlocks Redis 服务并启用认证；凭据来自 `${{ defaults.app_name }}-redis-redis-account-default`
- **Kafka**：单 Broker 地址 `${{ defaults.app_name }}-kafka-broker:9092`
- **ClickHouse**：单节点集群，使用自动生成的密码和 `default` 数据库
- **密钥**：模板生成 64 位 `system.secret-key`，保存在模板默认值中
- **注册**：启用首用户注册，首个账号拥有默认组织
- **事件保留期**：30 天
- **任务并发**：两个 Taskworker 槽位
- **对象存储开关**：`enable_s3_storage` 默认开启
- **S3 模式**：私有桶 `${{ defaults.app_name }}-nodestore`、`${{ defaults.app_name }}-profiles`、`${{ defaults.app_name }}-files`
- **本地模式**：SeaweedFS 提供 `nodestore`、`profiles`、`files` 三个桶，服务地址为 `${{ defaults.app_name }}-storage:8333`

**资源配置：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sentry Web | 100m | 1 | 102Mi | 1024Mi | 无 |
| Taskworker | 50m | 500m | 102Mi | 1024Mi | 无 |
| 事件、附件、后处理消费者 | 50m | 500m | 102Mi | 1024Mi | 无 |
| Taskscheduler | 50m | 500m | 51Mi | 512Mi | 无 |
| Snuba API 与消费者 | 50m | 500m | 102Mi | 1024Mi | 无 |
| Relay | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Symbolicator | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Symbolicator 清理 Sidecar | 50m | 200m | 25Mi | 256Mi | 共用 1Gi |
| Taskbroker | 50m | 500m | 25Mi | 256Mi | 1Gi |
| Nginx | 50m | 500m | 12Mi | 128Mi | 无 |
| Memcached | 50m | 500m | 12Mi | 128Mi | 无 |
| ClickHouse | 50m | 500m | 102Mi | 1024Mi | 1Gi |
| SeaweedFS | 50m | 500m | 51Mi | 512Mi | 1Gi |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Kafka Broker | 50m | 500m | 51Mi | 512Mi | 1Gi |
| 启动等待与存储准备 | 50m | 500m | 12-25Mi | 128-256Mi | 无 |
| 启动 Snuba 与 Sentry 迁移 | 100m | 1 | 102Mi | 1024Mi | 无 |
| 清理 CronJob | 50m | 500m | 51Mi | 512Mi | 无 |

以上配置来自两种存储模式的实测。Sentry Web 在 `500m` 上限下渲染页面时，CFS 节流比例超过验收阈值；把上限提升到 `1` CPU 后，节流比例降到约 `3%`。Taskworker 在 `500m` 下通过测试，节流比例约 `5%`。ClickHouse 在 `500m` 下通过测试，节流比例低于 `1%`。启动 Job 为数据库迁移保留 `1` CPU。每日清理任务在 `512Mi` 内存下约 20 秒完成。

## 为什么在 Sealos 上部署 Sentry？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，把部署、网络、存储和运维集中在同一个界面。在 Sealos 上部署 Sentry 可以获得：

- **完整自托管栈**：一次创建 Web、Relay、Snuba、Symbolicator、后台进程、PostgreSQL、Redis、Kafka、ClickHouse 和存储。
- **私有对象存储**：在私有 Sealos 桶与内置 SeaweedFS 持久卷之间自由选择。
- **持久化数据服务**：PostgreSQL、ClickHouse、Kafka、Redis 和应用卷在 Pod 重建后继续保留。
- **自动 HTTPS 入口**：通过一个托管域名和证书发布控制台与接入端点。
- **可视化运维**：在 Canvas 或 Sealos AI 对话框中查看 Pod、数据库集群、日志、存储和资源使用情况。
- **简单垂直扩容**：随着事件量和团队规模增长，直接调整经过实测的 CPU 与内存配额。

## 部署指南

1. 打开 [Sentry 模板](https://sealos.cn/products/app-store/sentry)，点击 **Deploy Now**。
2. 确认自动生成的应用名称与公网地址。保留 `enable_s3_storage` 可使用私有 Sealos 对象桶，关闭后改用内置 SeaweedFS。
3. 提交部署。整套服务通常需要 5-10 分钟可用；首次启动会执行数据库迁移，镜像与依赖预热期间耗时会更长。
4. 打开生成的公网地址。新实例会跳转到 Sentry 登录页。
5. 点击 **Create account** 或直接访问 `/auth/register/`，填写姓名、邮箱和强密码。首个注册账号拥有默认 `sentry` 组织和管理员权限。
6. 从项目选择器创建项目，或打开 `/organizations/sentry/insights/projects/new/`。选择平台、填写项目名称并创建。
7. 复制项目设置页显示的 DSN，并配置应用 SDK。同一页面提供各框架的安装与验证示例。
8. 发送一条测试事件，打开 **Issues**，确认事件的消息、标签和时间正常显示。

### 登录与访问

新部署没有预置账号。模板启用注册功能，首个注册账号成为默认组织的所有者。首个账号通过 `/auth/register/` 创建，后续登录使用 `/auth/login/`。根路径会自动跳转到登录页，注册页持续开放以便添加新账号。

请把首个账号的凭据保存在密码管理器中。模板使用 Sentry 的空邮件后端，重置密码邮件不会发出。账号恢复依赖 PostgreSQL 备份，或在 Web Pod 中执行 Sentry 的 Django 管理命令。

组织成员、团队、项目权限、API Token 和认证设置都在 **Settings** 中管理。默认组织 Slug 为 `sentry`，自动创建的首个项目 Slug 为 `internal`。

## 使用 Sentry

**Issues** 视图按指纹聚合事件，展示事件数量、受影响用户、标签以及首次与最后出现时间。打开问题后，可以查看堆栈、面包屑、请求上下文、版本和附件。

**Explore** 通过 Snuba 查询事件与 Trace。**Dashboards** 用于构建跨项目图表。**Monitors** 管理定时任务与可用性检查。**Settings** 管理项目、团队、API Token、集成和告警规则。

本模板的线上冒烟测试完成了首用户注册、创建 `sentry-smoke` 项目、通过公网 DSN 发送 Python 事件、在信息流中确认问题、上传附件、通过 Sentry API 下载附件，并校验 SHA-256 摘要一致。Sealos 对象存储与内置 SeaweedFS 两种模式均通过同一套流程。

## 存储与备份

PostgreSQL 保存账号、组织、项目、问题和配置。ClickHouse 保存事件与指标。Kafka 缓冲接入流量，Redis 协调缓存与队列，对象存储保存节点数据、附件、Source Map 和性能剖析数据。

`enable_s3_storage=true` 时，模板创建三个私有 Sealos 桶。Sentry 通过服务端 S3 客户端读写对象，匿名直接访问对象会返回 `403`。备份时请把三个桶与 PostgreSQL、ClickHouse 一起纳入计划。

`enable_s3_storage=false` 时，SeaweedFS 把同样的数据写入 `nodestore`、`profiles`、`files` 三个桶，并挂载 1Gi 持久卷。备份时请同时备份该持久卷、PostgreSQL 和 ClickHouse。

PostgreSQL 可以使用 KubeBlocks 快照或 `pg_dump`，大版本升级前建议给 ClickHouse 卷创建快照。请把生成的 Sentry 密钥与数据库备份一起保存，它用于保护会话和签名数据。

## 扩容

模板按个人低负载场景为每个运行进程配置一个副本。流量增长时，可以直接在 Canvas 资源卡片中提高 Web、Relay、消费者、Snuba、ClickHouse 和数据库的 CPU 或内存。

接入量继续增长时，可以在自定义部署中水平扩展 Web、Relay 和 Sentry 消费者，同时检查 Kafka 分区数、Snuba 消费组和 ClickHouse 容量。提高 Worker 并发之前，应先增加 PostgreSQL、Redis、Kafka 和 ClickHouse 资源。

## 故障排查

### 部署一直停在启动阶段

启动 Job 会依次等待 PostgreSQL、Kafka、ClickHouse 和 Redis，创建对象桶，执行 Snuba 初始化，再运行 Sentry 迁移。查看 Job 日志和各数据库集群状态，修复依赖后删除失败的 Job，让模板控制器重新创建。

### 注册页只显示 JavaScript 加载提示

Sentry 前端包体较大。请允许生成的域名加载 JavaScript 和静态资源，并关闭广告拦截或内容拦截插件。资源下载完成后刷新页面。

### 事件已接收但 Issues 中没有显示

检查 Relay、Kafka、Sentry 事件消费者、Snuba API 和 Snuba 消费者。确认 DSN 域名与公网 Sentry 地址一致，并确认启动 Job 已完成。事件经过流水线通常需要几秒钟。

### 附件上传失败

使用 Sealos 对象存储时，确认三个 `ObjectStorageBucket` 均为 Ready，并确认桶 Secret 已创建。使用本地存储时，确认 SeaweedFS Pod 已就绪，1Gi 持久卷已挂载到 `/data`。

### 收不到重置密码邮件

模板使用 Sentry 的空邮件后端，邮件发送默认关闭。请妥善保存首个账号凭据，并通过 PostgreSQL 备份恢复。需要邮件能力时，可在派生部署中接入自定义邮件后端。

### 清理 CronJob 执行失败

可以在 Web 容器中手动执行 `sentry cleanup --days 30` 查看输出。确认 PostgreSQL 与 Redis 可访问，并确认启动完成标记表存在。

### 获取帮助

- [自托管 Sentry 文档](https://develop.sentry.dev/self-hosted/)
- [Sentry GitHub Issues](https://github.com/getsentry/sentry/issues)
- [Sentry 社区论坛](https://forum.sentry.io/)
- [Sealos 文档](https://sealos.cn/docs)

## 许可证

Sentry 使用 [Functional Source License 1.1 与 Apache 2.0 未来许可](https://github.com/getsentry/sentry/blob/master/LICENSE.md)。本 Sealos 模板遵循 templates 仓库的许可证。
