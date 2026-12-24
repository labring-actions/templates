# 在 Sealos 上部署和托管 Swetrix

Swetrix 是自托管、无 Cookie 的网站分析平台，提供流量报表、自定义事件、漏斗、错误跟踪、性能监控和可选的会话回放存储。本 Sealos 模板运行 Swetrix Community Edition 5.5.4，并包含 nginx、ClickHouse、KubeBlocks Redis、私有对象存储桶、公网 HTTPS 地址和实测资源规格。

![Swetrix 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/swetrix/website-screenshot.webp)

## 关于 Swetrix 托管

Swetrix 为产品、营销和工程团队提供无需 Cookie、无需跨站跟踪的网站分析工作区。应用在同一个界面中整合实时流量、来源、营销活动、设备、国家、自定义事件、会话、漏斗、性能、错误和项目级访问控制。

本模板创建 6 个长期运行 Pod：1 个 nginx 入口 Deployment、1 个前端 Deployment、1 个 API Deployment、1 个 ClickHouse StatefulSet，以及包含 1 个 Redis Pod 和 1 个 Sentinel Pod 的 KubeBlocks Redis Cluster。nginx 把 `/` 路由到前端，把 `/backend/` 路由到 API。ClickHouse 保存分析事件，Redis 保存应用缓存与会话，可选的 Sealos ObjectStorageBucket 在私有桶中保存会话回放分片。

首个注册账户会成为实例管理员。模板设置 `DISABLE_REGISTRATION=true`，Swetrix 会在用户表为空时允许首个账户注册，随后关闭自助注册。分析数据和回放元数据采用独立持久化路径：ClickHouse 使用 1Gi 卷，Redis 与 Sentinel 各使用 1Gi 卷，对象桶使用 Sealos 对象存储。

## 常见使用场景

- **隐私优先的网站分析**：无需 Cookie 或同意横幅，即可统计访客、页面访问、来源、活动、设备和位置。
- **产品分析**：为 SaaS 产品、商店或内容网站记录自定义事件、会话、目标、用户画像和转化漏斗。
- **前端可观测性**：在流量报表之外收集真实用户性能指标和客户端错误。
- **转化研究**：在同一个项目中查看用户旅程、流失节点、实验和会话回放。
- **多站点报表**：为营销网站、文档站点和应用创建独立项目及跟踪代码。
- **自主掌握分析数据**：把项目数据、事件历史和回放录制保存在 Sealos 命名空间内。

## Swetrix 托管依赖

模板提供 nginx、前端、API、ClickHouse、Redis、Sentinel、生成凭据、健康探针、HTTPS Ingress 和 Sealos App 入口。命名空间需要容纳 6 个 Pod，声明限制合计最高 `6` CPU、`2.5Gi` 内存、`3Gi` 持久化存储，以及可选私有对象桶。

核心分析功能由模板内置服务提供。会话录制需要设置 `enable_s3_storage=true`，模板会自动创建并连接私有 S3 兼容桶。SMTP 使用 `SMTP_MOCK=true`，密码找回邮件会写入 API 日志。需要在命名空间外发送 SMTP 邮件时，再配置外部 SMTP 服务。

被跟踪网站需要能够访问 Swetrix 公网地址，因为浏览器会把事件提交到 `https://<app-host>/backend`。广告拦截器可能拦截分析请求；排查页面访问缺失时，可暂时关闭保护再测试跟踪代码。

### 部署依赖

- [Swetrix 官方网站](https://swetrix.com/) - 产品介绍、在线演示、云服务方案和功能对比
- [Swetrix 文档](https://swetrix.com/docs/) - 产品、分析、API 和项目指南
- [自托管指南](https://swetrix.com/docs/selfhosting/how-to) - Community Edition 的 Docker 安装流程
- [自托管配置参考](https://docs.swetrix.com/selfhosting/configuring) - 环境变量、SMTP、认证和存储设置
- [会话回放设置](https://swetrix.com/docs/selfhosting/session-replays) - 私有 S3 兼容桶配置和回放保留策略
- [Swetrix GitHub 仓库](https://github.com/Swetrix/swetrix) - 源码、版本、Issue 和贡献文档
- [Swetrix 5.5.4 版本](https://github.com/Swetrix/swetrix/releases/tag/v5.5.4) - 本模板采用的上游版本
- [官方自托管 Compose 拓扑](https://github.com/Swetrix/selfhosting/blob/7b277ab1975e9471a76f2c94e7253f8c0077eb0f/compose.yaml) - 前端、API、ClickHouse、Redis、nginx 和环境变量连接方式
- [Swetrix API 容器](https://hub.docker.com/r/swetrix/swetrix-api) - 已发布 API 镜像标签
- [Swetrix 前端容器](https://hub.docker.com/r/swetrix/swetrix-fe) - 已发布前端镜像标签
- [Swetrix GitHub Issues](https://github.com/Swetrix/swetrix/issues) - 上游缺陷报告和支持
- [Swetrix Discord](https://swetrix.com/discord) - 社区支持
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **nginx Deployment 与 ConfigMap**：1 个 nginx `1.31.8-alpine` 副本；ConfigMap 挂载 `/etc/nginx/conf.d/default.conf`，把 `/` 代理到前端，把 `/backend/` 代理到 API，设置转发 Header，并允许最大 15 MiB 的回放请求。
- **前端 Deployment**：1 个官方 Swetrix 前端容器，监听 `3000` 端口，使用 `BASE_URL` 和内部 `API_ORIGIN`。
- **API Deployment**：1 个官方 Swetrix API 容器，监听 `5005` 端口，处理事件采集、账户与项目 API、会话回放协调和公网 `/backend/` 流量。
- **API init 容器**：`wait-for-clickhouse` 和 `wait-for-redis` 在 API 启动前轮询对应服务，最长等待 6 分钟。
- **ClickHouse StatefulSet**：1 个 ClickHouse `26.8.36.3-alpine` 副本，监听 `8123` 和 `9000` 端口，并使用挂载到 `/var/lib/clickhouse` 的 1Gi 卷。
- **ClickHouse ConfigMap**：挂载网络、内存、日志、用户配置和密码设置，以降低运行时资源占用。
- **KubeBlocks Redis Cluster**：Redis `7.2.7` 与 Redis Sentinel `7.2.7` 各 1 个副本，各使用 1Gi 卷。Sentinel 提供 API 使用的内部 Redis 发现路径。
- **KubeBlocks 支持资源**：ServiceAccount、Role 和 RoleBinding 为 KubeBlocks 管理的 Redis Cluster 资源提供支持。
- **ObjectStorageBucket**：设置 `enable_s3_storage=true` 时创建，桶保持私有，并在 `session-replays/` 下保存会话回放分片。
- **禁用存储 ConfigMap**：设置 `enable_s3_storage=false` 时创建，API 使用空回放端点和桶名运行核心分析功能。
- **应用 Service**：ClusterIP Service 在命名空间内暴露 nginx `80`、前端 `3000`、API `5005`、ClickHouse `8123/9000` 和 KubeBlocks Redis/Sentinel 端口。
- **根 Ingress**：发布 `https://<app_host>.<Sealos 域名>` 的 `/` 和 `/backend/`，启用 TLS、`32m` 请求体限制、64k 缓冲区、300 秒上游超时和静态资源 30 天缓存。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源，可从 Launchpad 和 Desktop 打开生成的 HTTPS 地址。
- **安全上下文**：ClickHouse、API、前端和 init 容器在支持时使用明确非 root 用户；seccomp 使用 `RuntimeDefault`，关闭权限提升并丢弃容器 capabilities。

**配置：**

- **镜像**：API `swetrix/swetrix-api:v5.5.4@sha256:4444c3445e1d7b233e20371771ed044b335c1d952cd20b8fb2cc984ddedb653d`；前端 `swetrix/swetrix-fe:v5.5.4@sha256:29edb8211782bf6a4487d09b460861fbf740d12520920b2e608b7d990e2eb4ed`；nginx `nginx:1.31.8-alpine@sha256:fed7e14be83cbd2661a75cdc5b872d936cf155d46c327084d30b8df19ae88d72`。
- **数据镜像**：ClickHouse `clickhouse/clickhouse-server:26.8.36.3-alpine@sha256:f5443f9ffa48f0154cdd50cab39fed732201762574a27f04f1f564bbba81832d`；Redis 与 Sentinel 使用 KubeBlocks `redis-7`、`redis-sentinel-7` 服务版本 `7.2.7`。
- **生成默认值**：`app_name` 和 `app_host` 使用 `swetrix-<random>`；`secret_key_base` 是生成的 64 位值；`clickhouse_password` 是生成的 32 位值。
- **存储输入**：`enable_s3_storage` 是布尔值，默认 `false`。部署时设为 `true` 可创建私有桶，并启用回放上传、播放、保留期清理和 MP4 导出。
- **回放存储连接**：`SESSION_REPLAY_S3_ENDPOINT`、`SESSION_REPLAY_S3_BUCKET`、访问密钥、区域 `us-east-1` 和 path-style 访问均来自 Sealos 桶 Secret。
- **公网地址**：`BASE_URL`、Ingress host 和 App 入口统一使用 `https://<app_host>.<Sealos 域名>`。
- **端口与路由**：前端 `3000/tcp`、API `5005/tcp`、nginx `80/tcp`、ClickHouse `8123/tcp` 和 `9000/tcp`；只有 nginx 对外公开，API 通过 `/backend/` 提供公网接口。
- **认证行为**：`DISABLE_REGISTRATION=true` 会在首个账户存在后关闭公开注册。通过 `/signup` 创建的首个账户会成为实例管理员。
- **生成数据库凭据**：ClickHouse 使用模板输入密码；KubeBlocks 生成 Redis 密码和账户 Secret。
- **ClickHouse 调优**：分析写入使用 `async_insert=0`，请求并行度降低，软查询线程限制为 1，日志被精简，mark cache 限制为 512MiB。
- **邮件行为**：`SMTP_MOCK=true`；恢复链接指向 `/password-reset/<token>`，在 Redis 中有效 12 小时，邮件内容写入 API 日志。
- **关闭的集成**：外部集成、Telegram 和 Sentry 保持关闭，OIDC 保持未配置。
- **持久化**：ClickHouse 在 `/var/lib/clickhouse` 使用 1Gi；Redis 使用 1Gi；Sentinel 使用 1Gi。启用后，回放对象使用 Sealos 对象存储。
- **健康检查**：前端、API、ClickHouse 和 nginx 使用 HTTP startup、readiness 和 liveness 探针。API 启动阶段为 ClickHouse 和 Redis 预留最长 6 分钟。
- **时区**：应用、ClickHouse、前端和 nginx 容器使用 `Asia/Shanghai`。
- **请求限制**：nginx 回放路由接受 15 MiB，Sealos Ingress 接受单个请求最大 32 MiB。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| nginx 容器 | 50m | 500m | 12Mi | 128Mi | - |
| 前端容器 | 200m | 2 | 51Mi | 512Mi | - |
| API 容器 | 200m | 2 | 51Mi | 512Mi | - |
| `wait-for-clickhouse` init 容器 | 50m | 500m | 12Mi | 128Mi | - |
| `wait-for-redis` init 容器 | 50m | 500m | 12Mi | 128Mi | - |
| ClickHouse 容器 | 50m | 500m | 51Mi | 512Mi | `/var/lib/clickhouse` 1Gi |
| Redis 7.2.7 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel 7.2.7 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi |

Sealos 线上验证完成了首用户注册、引导流程、项目 `Final QA` 创建、1 个用户与 3 次页面访问记录，并在播放器 Canvas 中打开了包含 3 个事件的会话回放。回放播放后，6 个应用 Pod 保持 Ready，重启次数为零；即时采样显示 API 约 `269Mi`、前端约 `207Mi`、ClickHouse 约 `140Mi`，其余组件合计约 `98Mi`。`2` CPU 上限把 API 冷启动节流控制在 `6.38%`，把前端节流控制在 `7.47%`。私有桶上传与回读的 SHA-256 一致，匿名桶请求返回 HTTP `403`。

## 为什么在 Sealos 上部署 Swetrix？

- **一键分析平台**：用 1 个模板创建公网入口、前端、API、ClickHouse、Redis、Sentinel、存储、HTTPS 路由和 App 入口。
- **私有回放存储**：连接 Sealos 管理的私有桶保存会话录制，并把访问密钥保留在命名空间内。
- **持久化分析历史**：在 Pod 替换后继续保留 ClickHouse 事件、Redis 状态、回放对象、项目和账户。
- **公网 HTTPS 跟踪端点**：任意网站都可通过 Sealos 自动生成的证书和域名提交事件。
- **实测资源规格**：采用经过注册、引导、跟踪、回放录制和播放验证的 CPU 与内存档位。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话查看工作负载、日志、事件、Service、Ingress、PVC、KubeBlocks 资源和对象存储。
- **按量使用容量**：从资源卡调整工作负载 CPU 与内存，并独立扩展每个持久化卷。
- **紧凑社区部署**：在 1 个命名空间内运行分析、错误、性能、漏斗和回放工作流。

## 部署指南

1. 打开 [Swetrix 模板](https://sealos.io/products/app-store/swetrix)，点击 **Deploy Now**。
2. 保留自动生成的应用名和 host；需要会话回放时，把 `enable_s3_storage` 设为 `true`。
3. 提交部署。典型部署耗时为 2-3 分钟；在 Canvas 中观察 6 个 Pod、3 个 PVC、Service、Ingress、Redis Cluster、对象桶和 App 入口。
4. 等待 nginx、前端、API 和 ClickHouse 显示 `1/1 Running`，并确认两个 Redis 组件 Ready。
5. 立即打开 `https://<app-host>/signup` 创建首个账户，该账户会成为实例管理员。
6. 完成 `/onboarding`：选择语言、填写项目名称和网站 URL。跟踪代码步骤可以跳过，稍后再配置。
7. 把生成的跟踪代码加入被监控网站，并确认 **Traffic** 中出现页面访问。
8. 需要验证回放存储时，使用当前 tracker 启动会话录制，并确认项目 **Replays** 页面出现该录制。

## 访问与首次登录

访问入口为 `https://<app-host>`，登录页面为 `/login`，首账户页面为 `/signup`。即使设置了 `DISABLE_REGISTRATION=true`，Swetrix 仍允许首个账户注册；该账户存在后，后续自助注册会被拒绝。

首次登录步骤：

1. 打开 `https://<app-host>/signup`。
2. 输入电子邮件地址和至少 8 个字符的密码，提交表单。
3. 完成 `/onboarding`：选择界面语言、填写项目名称、填写网站 URL，并完成项目设置。
4. 打开 **Traffic**，确认项目仪表盘正常加载。
5. 从账户菜单退出，再打开 `/login` 登录，确认管理员账户已持久化。
6. 从项目设置创建更多项目或邀请协作者。

密码找回入口为 `/recovery`。API 会生成有效期 12 小时的令牌，并发送 `/password-reset/<token>` 链接。本模板使用 `SMTP_MOCK=true`，恢复邮件会写入 API 日志：

```bash
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200 | grep -i -A8 'password'
```

需要把恢复邮件发送到命名空间外时，配置 SMTP_HOST、SMTP_PORT、SMTP_USER、SMTP_PASSWORD、FROM_EMAIL，并把 `SMTP_MOCK` 设为 `false`。

## 使用 Swetrix

- **流量分析**：查看访客、页面访问、来源、活动、国家、设备、浏览器、页面、入口页和退出页。
- **事件与目标**：从 tracker 发送自定义事件和属性，并在目标和报表中使用。
- **会话与用户画像**：检查访问、用户旅程、会话元数据和已识别用户画像。
- **漏斗**：定义有序步骤，衡量步骤之间的转化与流失。
- **性能监控**：采集 TTFB、DNS、TLS、渲染和其他真实用户计时数据。
- **错误跟踪**：聚合浏览器错误，并打开受影响的会话。
- **功能开关与实验**：配置项目级开关，并比较实验结果。
- **团队访问**：邀请项目协作者并管理角色。
- **数据导出**：下载报表数据，或通过统计 API 自动化处理数据。

### 分析与会话回放

初始化 tracker 时使用公网 API 前缀：

```javascript
swetrix.init("YOUR_PROJECT_ID", {
  apiURL: "https://<app-host>/backend",
});

await swetrix.startSessionReplay({ privacy: "total" });
```

会话录制需要 `enable_s3_storage=true`；关闭桶分支后，核心分析功能仍可使用。录制品保持私有，可在项目的 **Replays** 页面播放，默认保留 30 天，并可导出为 MP4。ClickHouse 与对象桶应使用同一备份计划，因为完整恢复同时需要项目元数据和回放对象。

## 扩缩容

模板为 nginx、前端、API、ClickHouse、Redis 和 Sentinel 各运行 1 个副本。ClickHouse、Redis 和 Sentinel 使用 ReadWriteOnce 卷，API 作为单一主节点协调回放。该布局提供经过验证的单写入部署、可预测的回放清理和对象保留行为。

前端保持无状态。API 与 ClickHouse 横向扩容需要经过评审的拓扑，包括共享回放存储、协调的主节点行为、ClickHouse 复制和生产级 Redis 拓扑。在当前模板中应保持 6 个 Pod 各 1 个副本，除非已经明确处理这些约束。

纵向扩容可以从各工作负载资源卡完成。已验证 API 与前端规格为 `200m` CPU 请求、`51Mi` 内存请求，`2` CPU 上限和 `512Mi` 内存上限。大量回放导出或高事件并发前应优先提高 API 内存；并发仪表盘会话增多时应提高前端内存。ClickHouse、Redis 和 Sentinel 各使用 `50m` CPU 与 `51Mi` 内存请求，`500m` CPU 与 `512Mi` 内存上限；持续高流量采集前应优先提高 ClickHouse CPU 与内存。

ClickHouse、Redis 和 Sentinel 都从 1Gi 起步。事件历史、回放元数据和索引增长时，扩展 `/var/lib/clickhouse`；会话和缓存键增长时，扩展 Redis 卷。回放数量、保留期和 MP4 导出保留策略变化时，应相应扩展或替换对象桶。

## 故障排查

### 首用户注册返回 HTTP 500

API 写入账户行后会读取生成的标识符。ClickHouse 异步插入可能在行可读之前返回，导致该请求失败。模板在 ClickHouse 用户配置中设置 `async_insert=0`，保证注册读取的一致性。

确认挂载配置并检查 API 日志：

```bash
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200
kubectl get configmap -n <namespace> <app-name>-clickhouse -o yaml | grep -A3 async_insert
```

首个账户存在后，`/signup` 拒绝后续注册属于预期行为。应通过项目邀请添加成员，或使用已有账户管理管理员。

### 首次启动期间公网页面返回 HTTP 502

API init 容器会等待 ClickHouse 和 Redis 后再启动应用。首次镜像拉取、ClickHouse 初始化和 Redis Cluster 创建可能需要数分钟：

```bash
kubectl get pod,pvc,service,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> deployment/<app-name>-api -c wait-for-clickhouse --tail=100
kubectl logs -n <namespace> deployment/<app-name>-api -c wait-for-redis --tail=100
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200
```

等待 ClickHouse、Redis、Sentinel、API、前端和 nginx Ready。需要先解决 Pending PVC 或镜像拉取事件，再重启工作负载。

### 会话回放缺失或无法播放

确认部署使用了 `enable_s3_storage=true`，再检查 API 环境、桶资源和 API 日志：

```bash
kubectl get objectstoragebucket -n <namespace> | grep <app-name>
kubectl get deployment -n <namespace> <app-name>-api -o yaml | grep -A4 SESSION_REPLAY
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200 | grep -i -E 's3|replay|storage'
```

tracker 必须使用公网 `/backend` 路由并调用 `startSessionReplay`。匿名桶访问应返回 HTTP `403`；回放播放通过 API 完成，无需公开桶访问权限。

### 密码找回邮件没有送达

本模板设置 `SMTP_MOCK=true`，恢复链接会写入 API 日志，不会通过邮件发送。使用 **访问与首次登录** 中的命令读取日志；需要外部投递时，提供真实 SMTP 设置并把 `SMTP_MOCK` 设为 `false`。

### 页面访问没有出现在报表中

确认 tracker 使用 `https://<app-host>/backend`，公网 host 可以解析，且浏览器没有拦截分析请求。检查 nginx 与 API 的 `/backend/` 流量，并确认项目标识与项目设置中的值一致：

```bash
kubectl logs -n <namespace> deployment/<app-name> --tail=100
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200
```

### ClickHouse 报告可用磁盘空间偏低

卷接近启动预留空间时，ClickHouse 会输出警告。应在卷填满前扩展 `/var/lib/clickhouse` 声明，并让对象桶采用匹配的保留周期。可通过 Sealos 卷资源卡扩容，然后检查 StatefulSet 和 ClickHouse readiness。

### 获取帮助

- [Swetrix 文档](https://swetrix.com/docs/)
- [自托管指南](https://swetrix.com/docs/selfhosting/how-to)
- [会话回放设置](https://swetrix.com/docs/selfhosting/session-replays)
- [Swetrix GitHub Issues](https://github.com/Swetrix/swetrix/issues)
- [Swetrix Discord](https://swetrix.com/discord)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Swetrix Community Edition 采用 [GNU Affero General Public License v3.0](https://github.com/Swetrix/swetrix/blob/v5.5.4/LICENSE) 许可证。修改、分发或运营该应用前，请阅读上游许可证。
