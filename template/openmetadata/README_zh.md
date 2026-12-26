# 在 Sealos 上部署和托管 OpenMetadata

OpenMetadata 是开源的统一元数据平台，覆盖数据发现、血缘追踪、数据质量、可观测性与数据治理。此 Sealos 模板部署 OpenMetadata 2.1.2，包含 KubeBlocks PostgreSQL 16.4 集群、OpenSearch 3.10.1、数据库初始化与迁移任务、持久化日志与索引卷以及 Sealos 托管的 HTTPS Ingress。

![OpenMetadata 官网首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openmetadata/website-screenshot.webp)

## 关于托管 OpenMetadata

OpenMetadata 将技术元数据、业务术语库、数据域、血缘图谱、可观测指标与数据契约统一在 schema-first 目录中。本模板封装 OpenMetadata 服务端（`8585` HTTP UI/API、`8586` 管理健康检查）、单节点 OpenSearch `3.10.1` 搜索引擎（`9200`）与 KubeBlocks PostgreSQL `16.4.0` 数据库，各组件通过内网 ClusterIP Service 互通。

首次启动时，`-pg-init` 任务创建 `openmetadata_db` 数据库，`-migrate` 任务执行 `./bootstrap/openmetadata-ops.sh -d migrate --force` 创建全部 233 张 PostgreSQL 表。主服务等待 `user_entity` 表与 OpenSearch 健康检查就绪后启动，自动播种内置管理员与机器人账号并初始化搜索索引。为保持部署精简，本模板未附带 Airflow，设置 `PIPELINE_SERVICE_CLIENT_ENABLED=false` 与 `NoopClient`，元数据管理、搜索、治理与 API 开箱可用。

## 常见使用场景

- **数据发现与全文检索**：将数据库、数据表、仪表板、管道与术语写入 OpenSearch，提供毫秒级检索体验。
- **业务术语库与数据域管理**：按团队和业务领域组织术语、标签、分级分类、所有者与数据产品。
- **数据治理与质量管理**：在同一控制面配置数据管家角色、访问策略、评审流程与数据契约。
- **AI 上下文与血缘追踪**：通过 REST API 与 MCP 接口向 AI 助手和智能体提供可信的元数据与血缘上下文。

## OpenMetadata 托管依赖

本模板自动部署 KubeBlocks PostgreSQL `16.4.0` 集群、`-pg-init` 建库任务、`-migrate` 迁移任务、带持久索引卷的单节点 OpenSearch `3.10.1` StatefulSet、带持久日志卷的 OpenMetadata `2.1.2` StatefulSet、ClusterIP Service、HTTPS Ingress 与 Sealos App 入口。

### 部署依赖

- [OpenMetadata 官方网站](https://open-metadata.org) - 产品概览、架构说明与版本更新
- [OpenMetadata GitHub 仓库](https://github.com/open-metadata/OpenMetadata) - 源代码、Docker Compose 配置与发布版本
- [OpenMetadata 官方文档](https://docs.open-metadata.org) - 自托管、安全认证、连接器与 API 文档
- [OpenMetadata Docker Hub 镜像](https://hub.docker.com/r/openmetadata/server) - 官方多架构容器镜像（`2.1.2`）

## 实现细节

**架构组件：**

- **PostgreSQL（`-pg`）**：KubeBlocks `postgresql-16.4.0` 单副本集群，挂载 `1Gi` `openebs-backup` 持久卷，并配套 RBAC（`ServiceAccount`、`Role`、`RoleBinding`）。
- **数据库初始化任务（`-pg-init`）**：使用 `postgres:16.4-alpine` 等待 PostgreSQL 就绪后幂等创建 `openmetadata_db` 数据库。
- **迁移任务（`-migrate`）**：等待 `openmetadata_db` 就绪后运行 `./bootstrap/openmetadata-ops.sh -d migrate --force`，使用与主服务相同的 `FERNET_KEY` 创建 233 张表。
- **OpenSearch（`-opensearch`）**：单副本 StatefulSet，运行 `opensearchproject/opensearch:3.10.1`（内网端口 `9200`），挂载 `1Gi` `ReadWriteOnce` `/usr/share/opensearch/data` 持久卷（`fsGroup: 1000`、`node.store.allow_mmap=false`、`DISABLE_SECURITY_PLUGIN=true`）。
- **OpenMetadata 主服务（`openmetadata`）**：单副本 StatefulSet，以非特权用户 `65532:65532` 运行 `openmetadata/server:2.1.2`，挂载 `1Gi` `ReadWriteOnce` `/opt/openmetadata/logs` 持久卷，启动前等待 `user_entity` 表与 OpenSearch `/_cluster/health` 就绪。
- **Service、Ingress 与 App**：为 `-opensearch`（`9200`）和 `openmetadata`（`8585` HTTP、`8586` 管理端口）创建 ClusterIP Service；Sealos 托管 HTTPS Ingress 将 `/` 路由至 `8585`（`proxy-body-size: 32m`）并注册 Sealos App 入口。

**配置：**

- **镜像**：`docker.io/openmetadata/server:2.1.2@sha256:0a9eebfc52f076373d3e4b2fb7cc9986b638f0ee3d75a2ef532ee3eee2ced515`、`docker.io/opensearchproject/opensearch:3.10.1@sha256:e4376b22e50c281676aba06a35eefcb28c6481d956ac751c71f2a4551eb4a108` 与 `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`
- **端口**：Web UI 与 API `8585`（经 HTTPS Ingress 对外）、Dropwizard 管理接口 `/healthcheck` `8586`（内网）、OpenSearch `9200`（内网）
- **公网与内网地址**：`OPENMETADATA_SERVER_URL`、`OIDC_SERVER_URL`、`OIDC_CALLBACK` 指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`；`SERVER_HOST_API_URL` 使用内网 Service DNS 的 `8585` 端口；`AUTHENTICATION_PUBLIC_KEYS` 为 `["http://127.0.0.1:8585/api/v1/system/config/jwks"]`
- **数据库配置**：`DB_DRIVER_CLASS=org.postgresql.Driver`、`DB_SCHEME=postgresql`、`DB_PARAMS=sslmode=disable`、`OM_DATABASE=openmetadata_db`，连接池 `min=2`/`initial=2`/`max=20`（迁移任务 `max=10`）
- **JVM 与内存**：主服务配置 `OPENMETADATA_HEAP_OPTS="-Xms512m -Xmx1024m -XX:+UseG1GC -XX:MaxGCPauseMillis=200"`；迁移任务配置 `JAVA_TOOL_OPTIONS="-Xms256m -Xmx768m"`；OpenSearch 配置 `OPENSEARCH_JAVA_OPTS="-Xms512m -Xmx512m"`
- **安全与密钥**：`FERNET_KEY` 通过 `${{ base64(random(32)) }}` 自动生成并在 `-migrate` 与主服务间共享（OpenMetadata 内部会将标准 Base64 归一化为 base64url）；默认 `SECRET_MANAGER=db`、`AUTHENTICATION_PROVIDER=basic`、`AUTHENTICATION_ENABLE_SELF_SIGNUP=true`、`PIPELINE_SERVICE_CLIENT_ENABLED=false`、`PIPELINE_SERVICE_CLIENT_CLASS_NAME=org.openmetadata.service.clients.pipeline.noop.NoopClient`
- **持久化与健康探针**：OpenSearch 挂载 `1Gi` `/usr/share/opensearch/data`，主服务挂载 `1Gi` `/opt/openmetadata/logs`；启动/就绪/存活探针分别探测主服务 `8586` `/healthcheck` 与 OpenSearch `9200` `/_cluster/health`
- **运行用户**：OpenMetadata 以 `65532:65532` 运行，OpenSearch 以 `1000:1000` 运行，均启用 `runAsNonRoot: true`、`allowPrivilegeEscalation: false`、`capabilities.drop: [ALL]` 与 `RuntimeDefault` seccomp

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenMetadata 主服务（`openmetadata`） | 300m | 3 | 204Mi | 2048Mi | 1Gi（`/opt/openmetadata/logs`） |
| OpenSearch（`-opensearch`） | 300m | 3 | 204Mi | 2048Mi | 1Gi（`/usr/share/opensearch/data`） |
| PostgreSQL（`-pg`） | 50m | 500m | 51Mi | 512Mi | 1Gi |
| 迁移任务（`-migrate`） | 200m | 2 | 204Mi | 2048Mi | - |
| 数据库初始化与等待容器 | 50m | 500m | 12Mi | 128Mi | - |

在 Sealos Cloud 线上实测确认 PostgreSQL 自动建好 233 张 `openmetadata_db` 表、OpenSearch 达到 `GREEN` 健康状态、`/api/v1/system/version` 返回 `2.1.2`、未认证 `/api/v1/tables` 与 `/api/v1/glossaries` 返回 `401`、缺失静态资源返回 `404`，基础认证登录、术语库与术语创建、OpenSearch 检索（`hits.total=1`）以及 `/`、`/explore`、`/glossary/sealos_qa_glossary`、`/domain`、`/settings/members/users` 页面巡检全部通过且重启后数据完整保留、0 次重启；调优中 OpenMetadata 从 `2` 核（CFS 限流 `189/1132 = 16.7%`）升至 `3` 核（冷启动 `29/935 = 3.10%`、60 秒稳态 `0/598 = 0%` CFS 限流，内存 `825.5Mi`），OpenSearch 从 `1` 核（`55.9%`）和 `2` 核（`60.9%`）升至 `3` 核（冷启动 `13/354 = 3.67%`、60 秒稳态 `1/724 = 0.14%` CFS 限流，内存 `951.0Mi`）。

## 为什么在 Sealos 上部署 OpenMetadata？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将容器部署、公网访问、持久化存储与运维统一在同一界面。在 Sealos 上部署 OpenMetadata 可获得：

- **一键部署**：自动完成 KubeBlocks PostgreSQL、233 张表迁移任务、OpenSearch `3.10.1` 与 OpenMetadata `2.1.2` 全链路编排。
- **按量计费**：按实测稳态 3 核 / 2048Mi 基准配置两套 Java 服务，目录规模增长后再按需升配。
- **自动 HTTPS 与路由**：自动通过托管 TLS 对外发布 UI 与 REST API，免去手动配置 Nginx 与证书。
- **持久化托管存储**：元数据保存在 KubeBlocks PostgreSQL，索引保存在 `1Gi` OpenSearch 持久卷，日志保存在 `1Gi` 主服务持久卷。
- **Canvas 与 AI 对话运维**：在 Sealos Canvas 中直观查看迁移任务、OpenSearch 状态、服务端日志与资源配额。

## 部署指南

1. 打开 [OpenMetadata 模板](https://sealos.cn/products/app-store/openmetadata)，点击 **立即部署**（Deploy Now）。
2. 无需额外填写必填参数（`FERNET_KEY` 自动生成），保持默认配置并确认部署。
3. 等待 2-3 分钟，直至 Sealos Canvas 中 PostgreSQL、`-pg-init`、`-migrate`、`-opensearch` 与 `openmetadata` 全部就绪（节点首次拉取 OpenSearch 镜像及 JVM 初始化索引可能额外需要 1-2 分钟）。
4. 打开生成的公网地址进入 `/signin`，使用默认管理员账号登录。

## 登录与访问

OpenMetadata 默认启用基础认证（`AUTHENTICATION_PROVIDER=basic`）并开启自助注册（`AUTHENTICATION_ENABLE_SELF_SIGNUP=true`）：

1. 打开 `https://<app_host>.<domain>/`（未登录时自动跳转至 `/signin`）。
2. 使用首次启动自动播种的上游默认管理员凭据登录：
   - **电子邮箱**：`admin@open-metadata.org`
   - **密码**：`admin`
3. 登录后请立即在个人资料页或 **设置 -> 成员 -> 管理员** 修改默认密码；私有部署建议将 `AUTHENTICATION_ENABLE_SELF_SIGNUP` 设为 `false`。
4. **核心入口**：**探索**（`/explore`）、**术语库**（`/glossary`）、**域**（`/domain`）与 **设置 -> 成员 -> Users**（`/settings/members/users`）。
5. **未授权响应**：未携带有效 Bearer Token 请求 `/api/v1/tables` 或 `/api/v1/glossaries` 返回 HTTP `401`；`/api/v1/system/version` 与 `/api/v1/system/config/auth` 允许匿名读取。
6. **密码找回**：本模板未内置 SMTP 服务，自助找回密码邮件需在 `openmetadata` StatefulSet 中补充 `AUTHORIZER_ENABLE_SMTP=true` 及 `SMTP_SERVER_*` 环境变量；管理员也可直接在 **设置 -> 成员 -> Users** 重置密码。

## 扩缩容

建议保持 PostgreSQL 为 `1` 副本（`1Gi` `ReadWriteOnce` 持久卷）、OpenSearch 为 `1` 副本单节点（`1Gi` `ReadWriteOnce` 持久卷）以及 OpenMetadata 主服务为 `1` 副本（`1Gi` `ReadWriteOnce` 日志卷）。随着数据资产与检索并发增长，可在 Sealos Canvas 纵向提升主服务与 OpenSearch 的 CPU/内存（同步调整 `OPENMETADATA_HEAP_OPTS` 与 `OPENSEARCH_JAVA_OPTS`）并扩容 PostgreSQL 与 OpenSearch 持久卷；如需定时元数据摄取，可外部部署 Airflow 或摄取 worker 并通过机器人 Token 接入。

## 故障排查

### OpenSearch 启动报错 `setting [plugins.security.disabled] already set`

OpenSearch `3.10.1` 不允许同时设置 `DISABLE_SECURITY_PLUGIN=true` 与 `plugins.security.disabled=true`。本模板仅保留 `DISABLE_SECURITY_PLUGIN=true`；自定义环境变量时请勿重复添加 `plugins.security.disabled`。

### OpenMetadata 长期停留在 `PodInitializing`

`wait-for-deps` 初始化容器会等待 `openmetadata_db` 出现 `user_entity` 表（由 `-migrate` 创建）以及 OpenSearch 的 `http://<app>-opensearch.<ns>.svc.cluster.local:9200/_cluster/health` 可访问。请在 Sealos Canvas 检查 `-pg-init`、`-migrate` Job 与 `-opensearch` StatefulSet 日志定位异常。

### 界面内摄取管道功能未启用

为控制部署体积，本模板未内置 Apache Airflow，并设置了 `PIPELINE_SERVICE_CLIENT_ENABLED=false` 与 `NoopClient`。可通过 REST API（`/api/v1`）、OpenMetadata Python SDK 或外部 Airflow/摄取 worker 配合机器人 JWT Token 写入元数据。

### 获取帮助

- [OpenMetadata 官方文档](https://docs.open-metadata.org)
- [OpenMetadata GitHub Issues](https://github.com/open-metadata/OpenMetadata/issues)

## 许可证

本 Sealos 模板遵循模板仓库许可证发布。上游 OpenMetadata 采用 Apache-2.0 许可证开源。
