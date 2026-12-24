# 在 Sealos 上部署和托管 Worklenz

Worklenz 是开源项目管理平台，用于规划项目、组织任务、记录工时、绘制报表并与客户协作。此 Sealos 模板运行官方 Worklenz 3.4.6 前端、后端和客户门户镜像，配套 KubeBlocks PostgreSQL、可选的私有 Sealos 对象存储、可选 SMTP、自动 HTTPS 和持久化数据库存储。

![Worklenz 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/worklenz/website-screenshot.webp)

## 关于在 Sealos 上托管 Worklenz

Worklenz 为团队提供统一工作区，覆盖项目、任务、子任务、优先级、负责人、截止日期、文件、评论、工时、报表和容量规划。Web 界面包含列表、看板、甘特图、Planner、报表和客户协作入口。自托管版本启用项目、财务、Planner 和 Client Portal 功能，使用过程不依赖云端订阅。

此模板运行四个应用工作负载：React 前端、Express 后端、Client Portal 前端和客户门户的 Nginx 代理。KubeBlocks PostgreSQL 16.4 集群保存用户、团队、项目、任务、评论、工时、门户记录和应用设置。上传文件存储在私有 Sealos ObjectStorageBucket 或内置 SeaweedFS 中。默认路径使用 SeaweedFS，它保留 1Gi 数据卷，并通过私有 S3 端点签发限时附件地址。

首个注册账号成为工作区 Owner。应用中不存在预配置管理员账号。注册完成后，Worklenz 打开 `/worklenz/setup` 三步向导：Organization、Project 和 Invite Team。后端在首次启动时导入上游基础 schema，随后运行 Worklenz 迁移程序，迁移完成后才启动应用容器。

## 常见使用场景

- **软件交付**：规划迭代、整理待办、分配负责人，并通过列表、看板、甘特图和 Planner 视图跟踪工作。
- **客户项目**：通过品牌化 Client Portal 向客户组织分享指定项目和进度。
- **专业服务**：在同一系统中管理可计费工作、工时估算、利用率、项目财务和客户审批。
- **跨职能团队**：用共享状态和报表协调产品、设计、工程、市场和运营团队。
- **内部项目办公室**：在私有部署中集中查看项目健康度、工作量、容量、依赖和活动历史。
- **私有协作**：在 Kubernetes 上运行完整项目工作区和客户门户，并控制数据库与对象存储。

## Worklenz 托管依赖

模板创建前端、后端、Client Portal、门户代理、PostgreSQL 集群、schema 初始化 Job、数据库迁移 initContainer、私有存储后端、Service、Ingress 和 Sealos App 入口。后端使用 KubeBlocks 暴露的数据库连接。浏览器通过自动生成的 HTTPS 应用域名访问界面和 API，附件使用 Sealos 对象存储 API 或自动生成的 SeaweedFS 端点。

SMTP 为可选项。启用后可发送团队邀请、密码重置邮件和六位 Client Portal 登录验证码。注册、密码登录、项目、任务、工时、报表和附件功能可独立运行；外发邮件需要可达且符合标准协议的 SMTP 中继。

### 部署依赖

- [Worklenz 官方网站](https://worklenz.com) - 产品概览、功能页面和托管服务
- [Worklenz 官方文档](https://docs.worklenz.com/en/start/introduction/) - 项目管理、报表、产品指南和管理说明
- [Worklenz GitHub 仓库](https://github.com/Worklenz/worklenz) - 源代码、发行版本、Issue 和社区
- [Worklenz Docker 指南](https://github.com/Worklenz/worklenz/blob/v3.4.6/DOCKER_SETUP.md) - 支持的 Compose 拓扑、环境变量、升级和备份
- [Worklenz 自托管指南](https://github.com/Worklenz/worklenz/blob/v3.4.6/SELF_HOSTING.md) - 自托管部署、HTTPS、存储和运维说明
- [官方 Docker Compose 文件](https://github.com/Worklenz/worklenz/blob/v3.4.6/docker-compose.yml) - PostgreSQL、SeaweedFS、前端、后端、门户和迁移服务
- [Worklenz v3.4.6 发行版本](https://github.com/Worklenz/worklenz/releases/tag/v3.4.6) - 发行资产和版本说明
- [Worklenz Discord 社区](https://discord.com/invite/6Qmm839mgr) - 社区支持和部署讨论

## 实现细节

**架构组件：**

- **前端 Deployment**：一个副本，运行 `chamikajaycey/worklenz-frontend:3.4.6`，监听端口 `5000`。它提供 React 应用、静态资源和公网入口路由 `/`。
- **后端 Deployment**：一个副本，运行 `chamikajaycey/worklenz-backend:3.4.6`，监听端口 `3000`。它提供认证、项目和任务 API、上传预签名与确认、Client Portal API 和 Socket.IO。
- **后端启动门禁**：`db-wait` initContainer 等待已导入的 schema 标记或非空的 `pgmigrations` 表；`migrate` initContainer 在后端启动前执行 `node scripts/compose-migrate.js`。
- **Client Portal Deployment**：门户前端运行 `chamikajaycey/worklenz-client-portal:3.4.6`，监听端口 `5174`。`nginx-unprivileged` sidecar 监听端口 `8080`，提供门户页面并把上游编译后的 API 源地址改写为 Worklenz 公网应用域名。
- **门户 ConfigMap**：保存代理 sidecar 使用的 Nginx 配置。代理转发门户页面，保留 Host 和转发头，并把 JavaScript 响应中的 Compose 时期地址 `http://backend:3000/api/client-portal` 替换为公网地址。
- **KubeBlocks PostgreSQL**：一个 `postgresql` 组件，版本 PostgreSQL `16.4.0`，使用 1Gi ReadWriteOnce 数据卷。它保存应用数据库、用户、团队、项目、任务、工时、文件元数据和 Client Portal 状态。
- **`pg-init` Job**：以 UID/GID `999` 运行，在数据库不存在时创建 `worklenz_db`，在空数据库中导入模板内置的上游 v3.4.6 基础 schema，并写入可重复执行的初始化标记。
- **私有 Sealos 对象存储**：`enable_s3_storage=true` 时创建一个与应用同名的私有 `ObjectStorageBucket`，通过 Sealos S3 兼容 API 保存附件。后端从 Sealos 对象存储 Secret 获取端点、桶名和凭据。
- **内置 SeaweedFS**：`enable_s3_storage=false` 时，一个 SeaweedFS StatefulSet 运行 `chrislusf/seaweedfs:4.41`，监听端口 `8333`，在 `/data` 使用 1Gi 数据卷。`seaweedfs-init` Job 创建 `worklenz-bucket` 桶。
- **SeaweedFS Ingress**：通过 HTTPS 发布自动生成的 `s3_host`，让上传对象可通过限时预签名地址交付。桶保持私有，未签名的直接对象请求会被拒绝。
- **Service**：ClusterIP Service 分别暴露前端 `5000`、后端 `3000`、Client Portal 代理 `8080` 和 SeaweedFS S3 API `8333`。
- **应用 Ingress**：根 Ingress 把 `/` 发布到前端。后端路由发布 `/api`、`/secure`、`/public`、`/csrf-token`、`/uploads` 和 `/storage`；专用 WebSocket Ingress 使用 3600 秒超时发布 `/socket` 和 `/socket.io`。另一个 Ingress 发布 Client Portal 域名。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源从 Sealos 桌面和 Launchpad 打开自动生成的公网应用地址。
- **持久化**：PostgreSQL 和内置 SeaweedFS 使用 ReadWriteOnce 数据卷。三个应用 Deployment 保持无状态，上传内容存入所选对象存储。

**配置：**

- **版本与镜像**：Worklenz `3.4.6`；前端 `chamikajaycey/worklenz-frontend:3.4.6`，后端 `chamikajaycey/worklenz-backend:3.4.6`，门户 `chamikajaycey/worklenz-client-portal:3.4.6`。
- **支撑镜像**：PostgreSQL `16.4-alpine3.20`、使用摘要固定的 SeaweedFS `4.41`、AWS CLI `2.27.49`，以及使用摘要固定的 `nginxinc/nginx-unprivileged:1.29.5-alpine`。
- **公网应用地址**：`https://<app_host>.<Sealos 域名>`，用于界面、API、Cookie、CORS、Socket.IO 和 Client Portal API 回调。
- **公网 Client Portal 地址**：`https://<client_portal_host>.<Sealos 域名>`，通过 `CLIENT_PORTAL_HOSTNAME` 和门户 Ingress 配置。
- **默认本地存储**：`enable_s3_storage=false`；附件通过 `http://<app-name>-seaweedfs:8333/worklenz-bucket` 使用 SeaweedFS，预签名链接通过 `https://<s3_host>.<Sealos 域名>` 交付。
- **托管存储选项**：`enable_s3_storage=true`；附件使用私有 Sealos 桶和 Sealos 对象存储外部端点。此模式下不创建 SeaweedFS StatefulSet、建桶 Job、Service 和 Ingress。
- **存储凭据**：SeaweedFS 凭据由模板默认值生成；Sealos 对象存储凭据来自 `object-storage-key` 和应用桶 Secret。
- **数据库**：KubeBlocks PostgreSQL 上的 `worklenz_db`，使用自动生成的 `<app-name>-pg-conn-credential` Secret 和 `DB_MAX_CLIENTS=50`。
- **会话安全**：使用 64 字符随机 `SESSION_SECRET`、`COOKIE_SECRET` 和 `JWT_SECRET`；启用安全会话 Cookie；前端和门户源均加入 CORS。
- **SMTP 选项**：默认 `enable_smtp=false`。设置 `smtp_host`、`smtp_port`、`smtp_from`、`smtp_user` 和 `smtp_password`；中继要求从连接建立时启用 TLS 时，将 `smtp_secure=true`，常见端口为 `465`。
- **邮件用途**：邀请、密码找回和 Client Portal 一次性登录验证码需要 SMTP。门户验证码为六位数字，十分钟后失效，只能使用一次。
- **运行模式**：`WORKLENZ_DEPLOYMENT_MODE=self_hosted`，工作区启用项目财务、Planner 和 Client Portal 权限。
- **端口与探针**：前端 `5000` 的 `/`；后端 `3000` 的 `/public/health`；Client Portal `5174` 的 `/auth/login`；代理 `8080` 的 `/auth/login`；SeaweedFS `9333` 的 `/cluster/status`。
- **上传路径**：Ingress 接受最大 `32m` 的请求体。附件上传使用认证后的预签名 `PUT`，随后由应用确认；下载使用限时预签名 `GET`。
- **WebSocket 行为**：`/socket` 和 `/socket.io` 使用 Nginx `WS` 后端协议、HTTP/1.1 Upgrade 和 3600 秒读写超时。
- **时区与运行身份**：`TZ=Asia/Shanghai`；后端以 UID/GID `1000` 运行，Nginx 代理以 UID/GID `101` 运行，数据库初始化 Job 以 UID/GID `999` 运行。
- **遥测**：Worklenz 自托管版本默认发送可选安装心跳。上游文档说明可使用 `WORKLENZ_TELEMETRY_ENABLED=false` 关闭。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 前端 | 50m | 500m | 25Mi | 256Mi | 无 |
| 后端 | 100m | 1 | 51Mi | 512Mi | 无 |
| `db-wait` initContainer | 50m | 500m | 12Mi | 128Mi | 无 |
| `migrate` initContainer | 100m | 1 | 51Mi | 512Mi | 无 |
| Client Portal | 50m | 500m | 25Mi | 256Mi | 无 |
| Client Portal 代理 | 50m | 200m | 12Mi | 128Mi | 无 |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| `pg-init` Job | 50m | 500m | 25Mi | 256Mi | 无 |
| SeaweedFS | 50m | 500m | 25Mi | 256Mi | 1Gi ReadWriteOnce PVC |
| `seaweedfs-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |

Sealos 线上验证覆盖首用户注册、三步设置向导、项目与任务创建、附件上传和确认、逐字节一致的下载、Client Portal 邮箱验证码登录、私有桶分支、内置 SeaweedFS 分支，以及 Pod 替换后的数据持久化。60 秒采样中，前端约 `1m / 28Mi`，后端 `2-4m / 136Mi`，门户 `1m / 48Mi`，PostgreSQL `7-10m / 203Mi`，SeaweedFS `6-7m / 87Mi`。全部应用 Pod 进入 Ready，主容器重启次数为零。

## 为什么在 Sealos 上部署 Worklenz？

- **完整项目栈**：通过一个模板创建应用、数据库、schema 引导、对象存储、Service、HTTPS 路由和桌面入口。
- **持久工作区状态**：项目、任务、工时、报表、用户和 Client Portal 记录保存在托管 PostgreSQL 中，并在 Pod 替换后保留。
- **两种存储模式**：可从内置 SeaweedFS 起步，也可使用私有 Sealos 桶获得外部托管的持久附件存储。
- **客户协作**：发布独立品牌 Client Portal，支持邮箱验证码访问和项目级分享控制。
- **托管 HTTPS 与 WebSocket 路由**：使用自动生成的 TLS 域名承载界面、API、门户、对象下载和实时会话。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、Job、日志、卷、资源卡和事件。
- **按量使用资源**：保持经过测试的较小请求，并在团队、上传量或报表负载增长时提高 CPU、内存或数据卷容量。

## 部署指南

1. 打开 [Worklenz 模板](https://sealos.io/products/app-store/worklenz)，点击 **立即部署**。
2. 保留自动生成的应用、Client Portal 和 S3 域名。工作区需要外发邮件时配置 `enable_smtp=true` 和 SMTP 参数，按需选择 `enable_s3_storage`。
3. 提交部署。典型部署在 2-3 分钟内完成，首次数据库导入和镜像拉取可能需要更长时间。
4. 前端和后端 Deployment 进入 Ready 后，打开公网应用地址。
5. 点击 **Sign up**，输入姓名、邮箱地址，以及包含 8-32 个字符、大小写字母、数字和支持的特殊字符的密码。
6. 完成设置向导：输入 Organization 名称，创建或选择第一个 Project，并按需通过邮箱邀请团队成员。
7. 在新项目中创建任务，打开任务详情并添加一个小附件，确认所选存储路径可以正常上传和下载。
8. 使用 Client Portal 时先配置 SMTP，打开 **Client Portal > Clients**，添加客户组织和用户，分配项目，并为每个共享项目打开门户开关。
9. 投入生产前，在 PostgreSQL 或 SeaweedFS 的 1Gi 初始容量接近预期数据量时先扩容对应数据卷。

## 登录与访问

主登录页面为 `https://<app_host>.<Sealos 域名>/auth/login`，注册页面为 `/auth/signup`。登录名为注册邮箱地址。应用没有默认管理员用户名或密码；在全新数据库上注册的第一个账号成为 Owner。

注册需要姓名、有效邮箱地址和 8-32 个字符的密码，密码需包含大写字母、小写字母、数字，以及 `@ $ ! % * ? & #` 中的一个字符。注册后的首次登录打开 Organization、Project 和 Invite Team 三步设置向导。完成向导会创建团队及第一个项目。

Owner 可以从团队成员或项目成员界面邀请成员。邮件邀请需要 SMTP；界面提供邀请链接时，可通过其他安全渠道复制并分享该链接。受邀用户使用被邀请的邮箱地址登录或注册。

密码找回入口为 `/auth/forgot-password`，重置链接通过 SMTP 发送。投入生产前请妥善保存 Owner 密码，或先配置可用的 SMTP 中继。

## 使用 Worklenz

- **项目**：从模板或空白项目创建项目，设置状态和健康度，分配成员，并打开列表、看板、甘特图或 Planner 视图。
- **任务与子任务**：添加优先级、负责人、截止日期、描述、标签、依赖、评论和附件。
- **工时跟踪**：在任务上记录工时，使用实时计时器，维护估算，并按成员或项目查看工时报表。
- **Planner 与工作量**：查看跨项目排期、团队容量、利用率和工作分配。
- **报表**：查看项目健康度、任务分布、团队进度、工时日志、估算与实际对比和项目盈利能力。
- **Client Portal**：创建客户组织和用户，分配可见项目，选择客户可见的里程碑、任务、文件和讨论，再发布品牌化门户。
- **Client Portal 登录**：客户输入项目团队登记的邮箱地址，接收六位验证码。验证码十分钟后失效，只能使用一次。
- **附件**：上传内容进入所选对象存储。下载链接带有效期，并保持上传文件的原始字节。

## 存储、客户门户与运维

模板支持两种附件后端。`enable_s3_storage=false` 时，内置 SeaweedFS StatefulSet 将对象保存在 `/data` 卷，并通过自动生成的 S3 域名签发预签名地址。`enable_s3_storage=true` 时，Sealos 创建私有桶，后端使用其 S3 兼容端点。两种模式下对象均保持私有，浏览器通过应用流程获得限时签名地址。

PostgreSQL 保存权威工作区状态。`pg-init` Job 只在数据库没有 Worklenz schema 标记和迁移历史时导入上游基础 schema。后端 `migrate` initContainer 随后在每次冷启动时应用当前迁移。升级过程中保留数据库及其连接 Secret。

一致性备份需要同时快照 PostgreSQL 集群和所选附件后端。使用 SeaweedFS 时备份完整 `/data` 卷；使用 Sealos 对象存储时备份桶内容。恢复时保持数据库与对象版本匹配，让附件元数据继续指向现有对象。

SMTP 控制所有外发邮件流程。配置有效的发件人、主机、端口和凭据，并确认中继接受发件域名。`465` 端口上的隐式 TLS 使用 `smtp_secure=true`；中继支持 STARTTLS 时，`587` 端口使用 `false`。

## 扩缩容

模板把每个应用工作负载固定为一个副本，并把 Sealos 最小和最大副本数设置为 `1`。当前单副本后端拓扑在没有共享缓存和跨副本 Socket 适配器的情况下协调附件、Socket.IO 事件和数据库迁移。PostgreSQL 运行一个 KubeBlocks 组件。水平扩缩容需要应用层评审、共享 Socket.IO 状态和超出当前模板验证范围的数据库测试。

支持的扩缩容路径是纵向调整。在工作负载资源卡中调整 CPU 和内存，然后检查后端健康端点和真实项目页面。实测限制为：前端和 Client Portal `500m/256Mi`，后端与迁移容器 `1/512Mi`，PostgreSQL `500m/512Mi`，SeaweedFS `500m/256Mi`。大型项目、大量并发 Socket 客户端、批量导入或重型报表可将后端内存限制提高到 `1024Mi`；提高 PostgreSQL 连接数前先增加其内存。

数据库从 1Gi ReadWriteOnce 数据卷起步，SeaweedFS 也从 1Gi ReadWriteOnce 数据卷起步。PostgreSQL 的增长来自任务、评论、工时、活动、门户记录和报表历史。SeaweedFS 的增长来自附件内容。数据卷接近容量前先扩容对应 PVC，并确认 StatefulSet 在扩容后恢复 Ready。

## 故障排查

### 注册表单拒绝密码

注册要求 8-32 个字符，并包含至少一个大写字母、一个小写字母、一个数字，以及 `@ $ ! % * ? & #` 中的一个字符。请在两个密码字段中输入相同内容，并检查浏览器或密码管理器是否加入了不受支持的字符。

### 注册成功但设置向导未能创建项目

先检查后端和数据库 Job：

```bash
kubectl get pods,jobs -n <namespace> -l app=<app-name>
kubectl logs -n <namespace> job/<app-name>-pg-init
kubectl logs -n <namespace> deploy/<app-name>-backend -c migrate
kubectl logs -n <namespace> deploy/<app-name>-backend -c <app-name>-backend
```

后端迁移容器需要等待 `pg-init` Job 完成。Job 报告连接错误时，检查 KubeBlocks PostgreSQL Cluster 及其连接 Secret。修复数据库或迁移故障期间保留数据库数据卷。

### 登录正常但密码重置或邀请邮件没有送达

设置 `enable_smtp=true`，填写中继主机、端口、发件人、用户名和密码，然后重新部署应用。`465` 端口启用 `smtp_secure`；STARTTLS 中继关闭该选项，并确认端口与 TLS 策略匹配。查看后端日志中的 SMTP 认证、发件人拒绝、超时或 TLS 错误。服务商提供 SMTP 诊断工具时，可用相同凭据进行测试。

### Client Portal 没有发送登录验证码

邮箱验证码需要 SMTP 和有效的 Client Portal 用户。在 **Client Portal > Clients** 和 **Client Portal > Projects** 中确认客户邮箱、启用状态和项目访问权限。检查垃圾邮件目录和后端 SMTP 日志。有效验证码为六位数字，十分钟后失效；超过有效期后重新请求验证码。

### 附件上传或下载失败

默认存储模式下，确认 `seaweedfs-init` Job 已完成、SeaweedFS Pod 为 Ready、`/data` claim 为 Bound，并确认生成的 S3 Ingress 可返回 TLS 响应。使用 Sealos 对象存储时，确认私有 `ObjectStorageBucket` 存在，且后端拥有 `object-storage-key` 和应用桶 Secret。检查文件是否低于 `32m` 请求体限制，以及预签名上传地址是否已过期。

### 启动后公网页面返回 HTTP 502

检查前端、后端、`db-wait` 和 `migrate` 容器日志。后端需要等待基础 schema 标记和完整迁移。数据库重启、迁移失败或连接 Secret 缺失都会让后端保持不可用。确认 PostgreSQL Cluster 为 Ready 且 `<app-name>-pg-conn-credential` Secret 存在，然后在数据库恢复后重启后端 Deployment。

### 实时更新断开或任务看板不再刷新

保持专用 `/socket` 和 `/socket.io` Ingress 使用 `WS` 后端协议和 3600 秒读写超时。部署在 Sealos 前面的自定义代理必须转发 `Upgrade` 和 `Connection` 请求头，并保留这些路径。公网应用域名变化或会话 Secret 轮换后，请重新登录。

### 后端因 `OOMKilled` 被终止

后端实测内存限制为 `512Mi`，空闲加项目操作采样约 `136Mi`。大型导入、大量并发用户、报表导出或长时间 Socket 会话会提高内存使用。将后端限制提高到 `1024Mi`，然后验证健康端点和项目页面：

```bash
kubectl describe pod -n <namespace> -l app=<app-name>-backend
kubectl rollout status -n <namespace> deployment/<app-name>-backend
```

### 获取帮助

- [Worklenz 官方文档](https://docs.worklenz.com/en/start/introduction/)
- [Worklenz Docker 指南](https://github.com/Worklenz/worklenz/blob/v3.4.6/DOCKER_SETUP.md)
- [Worklenz 自托管指南](https://github.com/Worklenz/worklenz/blob/v3.4.6/SELF_HOSTING.md)
- [Worklenz GitHub Issues](https://github.com/Worklenz/worklenz/issues)
- [Worklenz 发行版本](https://github.com/Worklenz/worklenz/releases)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Worklenz 使用 [GNU Affero General Public License v3.0](https://github.com/Worklenz/worklenz/blob/v3.4.6/LICENSE) 发布。此 Sealos 模板使用 templates 仓库许可证。
