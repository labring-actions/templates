# 在 Sealos 上部署和托管 Windshift

Windshift 是面向项目、看板、待办列表、路线图、服务管理、测试、时间跟踪、知识库和资产管理的开源自托管工作管理平台。本模板在 Sealos Cloud 上以单个 StatefulSet 部署 Windshift v1.0.0-rc1，并支持可选的 KubeBlocks PostgreSQL 与私有 Sealos 对象存储。

![Windshift 项目看板](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/windshift/website-screenshot.webp)

## 关于托管 Windshift

Windshift 在同一个容器内组合 Go 后端和内置 Svelte 前端。模板默认把数据保存在 `/data/windshift.db` 的 SQLite 数据库中，并把附件、插件、提示词和临时文件保存在同一块持久卷。PostgreSQL 与对象存储选项把数据库和附件迁移到托管服务，应用继续通过一个公网 HTTPS 地址访问。

首次访问会打开三步设置向导，依次选择语言、创建首位管理员账号并配置可选模块。第一个账号获得 `system.admin` 权限。模板不生成默认管理员密码，安装实例在完成设置前保持未认领状态。

Windshift 提供看板、待办列表、迭代、路线图、仪表盘、自定义工作流、自定义字段、保存查询、服务管理、客户门户、测试管理、时间跟踪、知识库、资产登记、自动化、源代码管理集成、REST API v2 和 MCP 访问。界面包含简体中文以及另外十二种语言。

## 常见使用场景

- **敏捷软件团队**：在看板和待办列表中规划工作、安排迭代，并关联 GitHub、GitLab、Gitea 或 Forgejo 的拉取请求。
- **Jira 迁移**：把现有 Jira 工作流导入可配置的工作区、工作项类型、界面、字段和状态。
- **客户支持交付**：把服务队列、SLA、审批和公开请求门户与研发工作放在同一平台。
- **QA 与发布管理**：在交付工作项旁组织测试用例、测试集、测试运行、结果和发布报告。
- **知识与运维**：在同一工作区保存项目文档、团队知识、工时记录以及资产或 CMDB 登记。
- **私有团队协作**：把团队数据和附件托管在组织控制的云资源上。

## Windshift 托管依赖

模板创建 Windshift StatefulSet、`prepare-data` 初始化容器、1Gi 持久卷、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。默认部署无需外部数据库、缓存或对象存储桶。

`enable_postgresql` 选项创建 KubeBlocks PostgreSQL 16.4 集群、数据库初始化 Job 和 `wait-for-postgres` 初始化容器（最小权限 Pod RBAC 由 KubeBlocks 自动管理并随集群删除清理）。`enable_s3_storage` 选项创建私有 Sealos `ObjectStorageBucket`，并向应用提供端点与凭据。两个选项可以独立启用。

### 部署依赖

- [Windshift 官方网站](https://windshift.sh) - 产品概览、下载和文档入口
- [Windshift 文档](https://windshift.sh/docs) - 产品与管理指南
- [Windshift 自托管指南](https://windshift.sh/self-hosting) - 安装、部署、CLI、维护和发布说明
- [Docker 部署指南](https://windshift.sh/self-hosting/02-deployment/01-docker) - 官方镜像、卷、环境变量和健康检查
- [生产就绪清单](https://windshift.sh/self-hosting/02-deployment/06-production-ready-self-hosting) - 信任模式和生产配置
- [系统要求](https://windshift.sh/self-hosting/01-getting-started/03-system-requirements) - 评估与生产环境的容量建议
- [GitHub 仓库](https://github.com/Windshiftapp/core) - 源代码、版本、问题和讨论
- [v1.0.0-rc1 版本](https://github.com/Windshiftapp/core/releases/tag/v1.0.0-rc1) - 发布说明和构建产物
- [Kubernetes 部署参考](https://github.com/Windshiftapp/core/blob/v1.0.0-rc1/deploy/kubernetes.md) - 上游清单、PostgreSQL 设置和探针
- [备份与恢复指南](https://github.com/Windshiftapp/core/blob/v1.0.0-rc1/deploy/backup-restore.md) - 数据路径、数据库转储和恢复流程
- [代理信任参考](https://github.com/Windshiftapp/core/blob/v1.0.0-rc1/deploy/proxy-trust.md) - 转发请求头、信任跳数和 Ingress 配置
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **Windshift StatefulSet**：一个副本，运行 `ghcr.io/windshiftapp/windshift:v1.0.0-rc1`，使用名为 `http` 的 `8080` 端口。
- **持久数据卷**：1Gi ReadWriteOnce 卷挂载到 `/data`，保存 SQLite 数据库、附件、插件、提示词和临时文件。
- **数据准备初始化容器**：`prepare-data` 在主容器启动前使用应用的 UID 和 GID 创建 `/data/tmp`、`/data/attachments`、`/data/plugins` 和 `/data/prompts`。
- **PostgreSQL 路径**：启用后，单副本 KubeBlocks `postgresql-16.4.0` Cluster 提供数据库，Job 创建 `windshift` 数据库，`wait-for-postgres` 在数据库接受连接前阻塞应用启动。
- **对象存储路径**：启用后，私有 `ObjectStorageBucket` 保存附件；应用从 Sealos 生成的 Secret 获取外部端点、桶名、区域和访问凭据。
- **Service 与 Ingress**：ClusterIP Service 暴露 `8080` 端口，Sealos 托管的 HTTPS Ingress 发布生成的域名，并设置上传、缓冲、超时和静态资源参数。
- **Sealos App 入口**：桌面快捷方式打开生成的 Windshift 地址。

**配置：**

- **镜像与端口**：`ghcr.io/windshiftapp/windshift:v1.0.0-rc1`，容器端口 `8080`，Service 端口 `8080`。
- **公网来源**：`BASE_URL=https://<生成的域名>`、`USE_PROXY=true` 和 `PROXY_TRUST_MODE=legacy`。
- **代理信任**：Sealos Ingress 的来源地址会在滚动发布时变化，因此模板使用上游的 `legacy` 信任模式。切换到 `strict` 前，必须把所有当前 Ingress 来源地址加入 `ADDITIONAL_PROXIES`。
- **会话密钥**：`SSO_SECRET` 获取固定的随机 64 位值，用于签名会话并加密保存的集成凭据。升级时应保持该值不变。
- **默认数据库**：`DB_TYPE=sqlite` 和 `DB_PATH=/data/windshift.db`；启用 PostgreSQL 后，应用改用 `POSTGRES_*` 连接变量和 `windshift` 数据库。
- **默认附件**：`STORAGE_BACKEND=local` 和 `ATTACHMENT_PATH=/data/attachments`；启用 S3 后使用路径式请求，区域为 `us-east-1`。
- **运行时目录**：`PLUGIN_DIR=/data/plugins`、`AI_PROMPTS_DIR=/data/prompts`、`TMPDIR=/data/tmp` 和 `SQLITE_TMPDIR=/data/tmp`。
- **内存预算**：`WINDSHIFT_MEMORY_LIMIT_MB=512`，这是本版本 Windshift 接受的最低进程预算。
- **日志**：`LOG_LEVEL=info` 和 `LOG_FORMAT=json`，便于通过 `kubectl` 和 Sealos Canvas 读取容器日志。
- **健康检查**：启动与就绪探针调用 `/readyz`；存活探针调用 `/healthz`。
- **Ingress 限制**：请求体上限 `32m`，64k 客户端请求体和代理缓冲，128k 大请求头缓冲，关闭代理缓冲，读写超时为 300 秒。
- **运行时安全**：UID/GID `65534`，非 root 运行，启用 `RuntimeDefault` seccomp，删除全部 Linux capabilities，禁用权限提升，主容器使用只读根文件系统。
- **首次启动**：设置向导创建管理员并授予 `system.admin`；时间跟踪默认启用，测试管理可在设置向导中启用。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Windshift | 50m | 500m | 51Mi | 512Mi | 1Gi 数据 |
| `prepare-data` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 与 Windshift 共享 |
| `wait-for-postgres` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 与 Windshift 共享 |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi 数据 |
| PostgreSQL 初始化 Job | 50m | 500m | 12Mi | 128Mi | 仅数据库 |

线上验证覆盖三个全新 Sealos 实例上的存储配置。默认配置完成首次设置，创建工作区 `Sealos QA` 和工作项 `SEALOSQA-1`，上传并下载 SHA-256 一致的附件，在 Pod 替换后保留数据，并完成登出和重新登录。PostgreSQL 配置初始化 `windshift` 数据库，保存 `PGQA-1`，并在 Pod 替换后读取成功。对象存储配置写入 `items/1/cd8ad03434c4787cc9ed17cfb28ad999.txt`，通过 S3 API 验证对象内容，匿名访问返回 HTTP 403，并在 Pod 替换后保留附件。60 秒采样期间，三个应用 Pod 的 CPU 约为 4-5m，内存约为 37-47Mi，重启次数为零。512Mi 是紧凑的实测配置；上游建议生产环境使用 2GB 内存，因此应在使用量增长时同步提高内存和 CPU。

## 为什么在 Sealos 上部署 Windshift？

- **一键部署**：通过一个应用商店模板创建应用、持久卷、Service、Ingress 和 App 入口。
- **托管 HTTPS**：通过生成的公网域名和 TLS 证书发布 Windshift。
- **持久团队数据**：在 Pod 替换后保留 SQLite 数据库、附件、插件、提示词和临时数据。
- **灵活的数据服务**：在部署表单中启用 KubeBlocks PostgreSQL 和私有 Sealos 对象存储。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、事件、存储和资源卡。
- **工作区安全**：以非 root 用户运行应用，使用只读根文件系统并删除 Linux capabilities。
- **按量付费容量**：从紧凑配置起步，随团队增长提高 CPU、内存或存储。

## 部署指南

1. 打开 [Windshift 模板](https://sealos.io/products/app-store/windshift) 并点击 **Deploy Now**。
2. 检查生成的应用名称和域名。部署计划需要托管数据库或对象存储时，启用 PostgreSQL 或对象存储。
3. 提交部署并等待资源就绪，通常需要 2-3 分钟。首次拉取镜像可能更久。
4. 打开公网地址。全新实例会先进入设置向导，选择安装语言。
5. 填写名字、姓氏、邮箱、用户名和密码，创建管理员账号。该账号获得完整系统管理权限。
6. 检查模块选择，需要发布 QA 时保留测试管理，然后完成设置。
7. 创建工作区和工作项，打开工作项详情，确认看板、待办列表和工作区导航可用。
8. 上传附件后再次下载，确认当前存储后端可读写。

## 登录与访问

设置向导创建首位管理员、自动登录该账号并授予 `system.admin` 权限。后续访问会在公网域名打开登录页。使用管理员邮箱或用户名以及设置时选择的密码登录。模板不创建默认账号或密码。

管理员可以打开 **Admin > Users** 添加或邀请用户、分配角色和权限、停用账号并查看会话。系统中必须保留至少一个管理员，Windshift 会阻止撤销最后一个管理员的 `system.admin` 权限。

恢复管理员账号时，使用另一个系统管理员登录，打开 **Admin > Users**，点击目标用户的菜单并选择 **Reset Password**。对话框可以生成随机临时密码，也可以设置自定义密码。用户随后可在账号资料中修改密码。

Windshift 支持 passkey、OIDC 单点登录、LDAP 和邮件账号流程。基础实例通过最终公网地址可访问后，可在管理面板配置外部身份提供方。

## 数据存储、备份与可选服务

默认部署把所有应用状态保存在 `/data` 的 1Gi 卷中。SQLite 数据库位于 `/data/windshift.db`，附件位于 `/data/attachments`，插件和提示词分别使用 `/data/plugins` 和 `/data/prompts`。备份完整卷可以同时保留数据库、文件和生成的应用状态。

启用 PostgreSQL 后，关系数据迁移到 KubeBlocks 集群，`/data` 卷继续保存附件和其他文件。启用私有对象存储后，附件迁移到桶；关闭 PostgreSQL 时，`/data` 卷继续保存 SQLite 数据库。完整备份包含应用卷、所选数据库和所选附件存储。

切换附件后端会改变活动存储位置。修改开关前，应把现有附件对象复制到新后端。恢复实例时应保留 `SSO_SECRET`，因为它用于签名会话并保护保存的集成凭据。

查看默认卷：

```bash
kubectl exec -n <namespace> <windshift-pod> -- ls -lah /data
kubectl cp <namespace>/<windshift-pod>:/data/windshift.db ./windshift.db
```

复制 SQLite 数据库前应停止工作负载以获得一致备份，或使用上游备份流程协调数据库和文件路径。

## 扩缩容

本模板运行一个 Windshift StatefulSet 副本。SQLite 和本地附件使用 ReadWriteOnce 卷，PostgreSQL 路径也保持应用为单写入端的实测模型。多个用户和并发浏览器会话可以共享该副本。

优先进行垂直扩容。大型导入、自动化、源代码同步或活跃看板提高负载时，从 StatefulSet 资源卡增加 CPU 和内存。保持 `WINDSHIFT_MEMORY_LIMIT_MB` 不高于容器内存限制，并至少保留实测的 512Mi 基线。上游建议生产环境使用 2GB 内存，应把容器限制和应用预算一起提高到该目标。

附件、插件、提示词或临时文件接近容量时，通过 Sealos 存储界面扩展 1Gi 应用卷。数据库使用量增长时扩展 PostgreSQL 卷；启用对象存储后，单独监控桶容量。

水平扩容需要专门的部署评审。共享 PostgreSQL 和对象存储可以外置两类有状态依赖，会话路由、后台任务和实时连接仍需要协调的多副本设计。本模板固定一个副本，并以垂直扩容作为支持路径。

## 故障排查

### Pod 因内存预算错误退出

v1.0.0-rc1 要求 `WINDSHIFT_MEMORY_LIMIT_MB` 至少为 `512`，并且不能高于容器内存限制。先恢复模板值启动 Pod，再同步提高应用预算和容器限制。大型 Jira 导入、附件处理和自动化可能超过空闲工作集。

### 修改地址后登录跳转到错误域名或会话失效

`BASE_URL` 必须与用户打开的公网地址完全一致，并包含 `https`。修改 `app_host` 时，应同时更新 `BASE_URL`、Ingress 域名和 TLS 域名。来源不一致会影响 Cookie、安全链接、WebAuthn 和集成回调，即使 Pod 状态正常也可能无法登录。

### Sealos Ingress 后的客户端 IP 或转发请求头异常

模板使用 `PROXY_TRUST_MODE=legacy`，因为 Sealos Ingress 的来源地址会在滚动发布时变化。切换为 `strict` 前，先把当前 Ingress 来源地址加入 `ADDITIONAL_PROXIES`，再修改模式并测试登录和会话绑定。上游代理信任指南列出了跳数规则和验证步骤。

### 启用 PostgreSQL 后 Windshift 一直停在初始化阶段

确认 KubeBlocks Cluster 状态为 `Running`，`pg-init` Job 已完成，`<app-name>-pg-conn-credential` Secret 已存在。Windshift 会等待 `windshift` 数据库可用。数据库服务正常但初始化未完成时，检查 Job 和 `wait-for-postgres` 日志。

### 对象存储上传返回 AccessDenied

确认私有 `ObjectStorageBucket` 已创建，应用 Pod 已加载生成的 `object-storage-key` 和桶 Secret。端点必须包含 `https://`，请求使用路径式寻址，区域 `us-east-1` 与 Sealos S3 兼容服务一致。匿名对象请求返回 HTTP 403 属于预期行为；请通过已认证的 Windshift 界面上传测试。

### 启用或关闭对象存储后附件缺失

每种后端在各自位置保存附件。修改 `STORAGE_BACKEND` 前，应在 `/data/attachments` 与桶之间复制现有对象，并核对对象键和权限。数据库记录继续引用已保存的附件元数据。

### 大附件上传返回 HTTP 413

Ingress 接受最大 `32m` 的请求体。上传更大文件前，提高 `nginx.ingress.kubernetes.io/proxy-body-size`，并确认本地卷或对象存储桶容量充足。只有在 Ingress 控制器要求时，修改注解后才需要滚动应用。

### 设置页面不再出现

设置是单次完成的流程。首位管理员创建后，公网地址会打开登录页。使用 **Admin > Users > Reset Password** 恢复管理员账号；新实例只有在有意迁移 `/data` 卷时才会保留原数据。

### 获取帮助

- [Windshift 自托管文档](https://windshift.sh/self-hosting)
- [Windshift Docker 指南](https://windshift.sh/self-hosting/02-deployment/01-docker)
- [Windshift 代理信任参考](https://github.com/Windshiftapp/core/blob/v1.0.0-rc1/deploy/proxy-trust.md)
- [Windshift GitHub 问题](https://github.com/Windshiftapp/core/issues)
- [Windshift GitHub 讨论](https://github.com/Windshiftapp/core/discussions)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Windshift 使用 [GNU Affero General Public License v3.0](https://github.com/Windshiftapp/core/blob/v1.0.0-rc1/LICENSE)。本 Sealos 模板使用模板仓库许可证发布。
