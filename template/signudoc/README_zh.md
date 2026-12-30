# 在 Sealos 上部署和托管 SignuDoc

SignuDoc 是一个开源电子签名平台，用于制作、发送、签署、封装和审计 PDF 协议。本 Sealos 模板运行 SignuDoc 0.9.9，集成 KubeBlocks PostgreSQL 16.4、自动数据库创建与迁移、持久化本地文档卷、可选的 SMTP 或 Resend 邮件投递、HTTPS Ingress，以及由令牌保护的首次初始化流程。

![SignuDoc 仓库预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/signudoc/website-screenshot.webp)

## 关于 SignuDoc 托管

SignuDoc 为组织提供自有电子签名服务，适用于合同、保密协议、录用通知和内部审批。发送者上传 PDF，按顺序或并行添加签署人，放置签名、缩写、日期、姓名、文本、复选框、数字、下拉框和单选按钮字段，并将常用文档保存为模板。签署人通过安全链接打开文件，同意电子记录声明并在浏览器内完成签署。完成的 PDF 与完成证书带有 PAdES 签名封装，审计记录采用哈希链保存，并可在公开的 `/verify` 页面验证完整性。

本模板部署一个 SignuDoc StatefulSet，使用 KubeBlocks PostgreSQL 16.4 以及挂载到 `/data` 的 1Gi ReadWriteOnce 文档卷。`pg-init` Job 创建 `signudoc` 数据库，`wait-for-database` 初始化容器等待数据库连通，`migrate` 初始化容器在 Node.js 24 应用启动前应用 44 个内置 SQL 迁移。Service、启用 TLS 的 Ingress 与 Sealos App 入口会自动发布生成的 HTTPS 地址。

模板同时提供可选的 SMTP 与 Resend 输入项。两者都留空时，SignuDoc 可以正常启动并支持组织初始化、PDF 上传、字段放置、模板、草稿与持久化；发送邀请时会显示明确的配置提示。必填输入 `setup_token` 保护一次性 `/setup` 页面，用于创建首个管理员账号。初始化完成后，`/setup` 会重定向到 `/login`。

## 常见使用场景

- **私有合同签署**：托管组织专属电子签名工作台，将 PDF、账号数据和审计记录保存在自有 Kubernetes 命名空间内。
- **可复用协议流程**：将准备好的 PDF、签署人角色和字段布局保存为模板，再快速创建新草稿或批量发送。
- **可审计审批**：按顺序收集签名，生成封装后的 PDF 和完成证书，并在 `/verify` 验证文档完整性。
- **API 与嵌入签署**：签发管理员 API Key，通过 `/api/v1` 自动创建信封，接收签署 Webhook，并在允许的应用来源中嵌入签署页面。
- **受监管或团队协作**：在组织设置中管理管理员、团队、保留策略、会话限制、两步登录、SSO 以及可选的 FDA 21 CFR Part 11 模式。

## SignuDoc 托管依赖

本模板提供固定摘要的 SignuDoc 容器、一个 StatefulSet、应用 Service、启用 TLS 的 Ingress、Sealos App 入口、KubeBlocks PostgreSQL 16.4（由 KubeBlocks 自动管理 Pod RBAC）、`pg-init` Job、`wait-for-database` 与 `migrate` 初始化容器、挂载到 `/data` 的 1Gi 应用卷以及 1Gi PostgreSQL 数据卷。两个卷都使用 `openebs-backup` 存储类。

公共 HTTPS 由 Sealos Ingress 通过 `https://<app-host>.<Sealos 域名>` 提供。PostgreSQL 同时承担必需的应用数据库与元数据存储。文件存储使用挂载的 `/data` 卷；本模板不包含外部对象存储桶。上传限制为 PDF 文件不超过 20 MB 且不超过 1,000 页，Ingress 接受最大 32 MB 的请求体。

邮件投递在部署阶段为可选项，并需要外部提供方。发送邀请前可通过模板输入配置 SMTP，或提供 Resend API Key。未配置提供方时，SignuDoc 仍可运行并保留草稿与模板功能，发送操作会显示明确的配置提示。

### 部署依赖

- [SignuDoc GitHub 仓库](https://github.com/NYLLON-SOFTWARE/SignuDoc) - 官方源码、功能文档、版本发布与问题跟踪
- [SignuDoc 自托管指南](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/docs/self-hosting.md) - 0.9.9 版本的官方 Node.js 24、PostgreSQL、迁移、本地存储与 SMTP/Resend 部署说明
- [SignuDoc API 指南](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/docs/api.md) - 信封 API、嵌入签署、Webhook 与签署链接文档
- [SignuDoc 版本发布](https://github.com/NYLLON-SOFTWARE/SignuDoc/releases) - 上游版本历史与发布说明
- [SignuDoc MIT 许可证](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/LICENSE) - 上游开源许可证文本
- [SignuDoc GitHub 问题跟踪](https://github.com/NYLLON-SOFTWARE/SignuDoc/issues) - 上游缺陷报告与社区支持
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、持久化存储、Canvas 与 Kubernetes 运维指南

## 实现细节

**架构组件：**

- **SignuDoc StatefulSet（`${{ defaults.app_name }}`）**：单副本，设置 `revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`，Launchpad 副本上下限均为 `1`。主容器监听 `3000/tcp`，以 UID/GID `1000`、`fsGroup: 1000`、`RuntimeDefault` seccomp 运行，禁用权限提升，移除全部 Linux capabilities，并卸载 ServiceAccount Token。
- **`wait-for-database` init 容器**：使用官方 PostgreSQL 16.4 Alpine 镜像并以 UID/GID `70` 运行，读取自动生成的 KubeBlocks 凭据 Secret，通过 `psql` 最多轮询 180 次数据库 `signudoc`，连通后再启动迁移容器。
- **`migrate` init 容器**：使用固定版本的 SignuDoc 镜像执行 `node db/migrate.mjs`，连接 `DATABASE_URL`，在应用容器启动前幂等地应用全部内置迁移。
- **KubeBlocks PostgreSQL 16.4 集群（`${{ defaults.app_name }}-pg`）**：包含一个 `postgresql` 组件，在 `openebs-backup` 上使用 1Gi ReadWriteOnce 数据卷，关闭 exporter，启用 running 日志，连接信息保存在自动生成的 `${{ defaults.app_name }}-pg-conn-credential` Secret 中。KubeBlocks 自动管理最小权限数据库 Pod RBAC（绑定 `kubeblocks-cluster-pod-role` 的 `kb-<cluster>`），并在删除集群时自动清理。
- **`pg-init` Job（`${{ defaults.app_name }}-pg-init`）**：等待 PostgreSQL 就绪，在数据库不存在时创建 `signudoc`，验证到该数据库的连接，最多重试 10 次，并在完成后 600 秒回收 Job 对象。
- **文档卷（`vn-data-<app-name>-0`）**：由 `vn-data` volumeClaimTemplate 在 `openebs-backup` 上创建的 1Gi ReadWriteOnce 声明，挂载到 `/data`。SignuDoc 将上传与生成的文件保存在 `/data/users/<user-id>/envelopes/...` 和 `/data/users/<user-id>/templates/...` 等路径。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service，对外暴露端口 `80/tcp`，并将流量转发至 SignuDoc 容器的 `http` 端口（`3000/tcp`）。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，将 `/` 路由到应用 Service 的 80 端口。它启用 HTTPS 重定向、HTTP/1.1 上游代理、关闭代理缓冲、64k 客户端与代理缓冲区、`32m` 请求体限制、300 秒读写超时，并为 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 与 `.png` 静态资源启用 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：`app.sealos.io/v1` 链接，使用 SignuDoc 图标从 Launchpad 和 Desktop 打开生成的 HTTPS 地址。
- **生成值与用户配置**：`better_auth_secret` 生成随机 64 位密钥，用于会话签名、PDF 封装加密以及审计或 Webhook 保护。必填输入 `setup_token` 保护首次初始化。可选邮件输入用于配置 SMTP 或 Resend，模板中不保存固定凭据。

**配置：**

- **镜像**：`ghcr.io/yangchuansheng/signudoc:0.9.9@sha256:04827a00b33eab30a99937b9766b32b76351c88be5390ebe3690f37dad682e0c`，基于上游提交 `0a5a508942494474f2541c979c8d3f83061779e5` 构建的非 root Node.js 24 运行镜像，并通过摘要固定。上游自托管文档说明了 Node.js 24、`npm run db:migrate`、`npm run build` 与 `npm run start` 流程。
- **默认生成值**：`app_name` 与 `app_host` 使用 `signudoc-<random>` 形式；`better_auth_secret` 生成随机 64 位值，用于会话签名、PDF 封装加密以及审计或 Webhook 保护。
- **数据库接线**：`PG_HOST`、`PG_PORT`、`PG_USER` 与 `PG_PASSWORD` 来自 `${{ defaults.app_name }}-pg-conn-credential`；`DATABASE_URL` 组合为 `postgres://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/signudoc`。`pg-init` Job 创建该数据库，`migrate` init 容器在每次滚动更新时应用 SQL 迁移。
- **应用运行时**：`NODE_ENV=production`、`HOSTNAME=0.0.0.0`、`PORT=3000`、`APP_URL=https://<app-host>.<Sealos 域名>`、`BETTER_AUTH_SECRET` 来自自动生成的默认值、`SETUP_TOKEN` 来自 `setup_token`、`CLIENT_IP_HEADER=x-real-ip`、`TZ=Asia/Shanghai`。
- **本地文件存储**：`STORAGE_DRIVER=local` 与 `STORAGE_LOCAL_DIR=/data` 将上传的 PDF、缩略图、完成文件、证书与模板文件持久化到挂载的 1Gi ReadWriteOnce 卷。
- **邮件输入**：`smtp_host`（可选，默认空）、`smtp_port`（默认 `'587'`）、`smtp_username`（可选，默认空）、`smtp_password`（可选，默认空）、`smtp_secure`（可选布尔值，默认 `'false'`；隐式 TLS 使用 `465` 端口）、`email_from`（可选发件人地址）以及 `resend_api_key`（可选 Resend 密钥）。提供 `smtp_host` 时选择 SMTP；提供 `resend_api_key` 时选择 Resend。两者同时配置时，除非在 StatefulSet 环境中加入 `EMAIL_DRIVER=smtp`，否则默认继续使用 Resend。
- **模板输入**：

  | 输入 | 必需 | 默认值 | 用途 |
  | --- | --- | --- | --- |
  | `setup_token` | 是 | 无 | 首次访问 `/setup` 创建首个管理员并接管安装时必需的一次性令牌 |
  | `smtp_host` | 否 | 空 | 用于发送邀请、提醒和账号邮件的 SMTP 服务器地址 |
  | `smtp_port` | 否 | `587` | SMTP 服务器端口；搭配 `smtp_secure=true` 时使用 `465` |
  | `smtp_username` | 否 | 空 | 可选的 SMTP 认证用户名 |
  | `smtp_password` | 否 | 空 | 可选的 SMTP 认证密码 |
  | `smtp_secure` | 否 | `false` | 使用隐式 TLS 连接 SMTP；未启用时要求 STARTTLS |
  | `email_from` | 否 | 空 | SMTP 服务器允许的发件人地址；留空时可在组织设置中配置 |
  | `resend_api_key` | 否 | 空 | 事务邮件的 Resend API Key；同时提供两种提供方时优先使用 Resend |

- **端口与路由**：SignuDoc 监听 `3000/tcp`；Service 暴露 `80/tcp`；Ingress 在 `/` 上发布 `https://<app-host>.<Sealos 域名>` 并将 HTTP 重定向到 HTTPS。初始化前 `/` 跳转到 `/setup`；初始化后 `/` 重定向到 `/login`，`/setup` 返回 HTTP `307` 并跳转到 `/login`。
- **健康探针**：startup、readiness 与 liveness 探针均请求 `http` 端口上的 `GET /`，并接受应用正常的初始化或登录重定向响应。startup 每 5 秒检查一次，允许连续失败 60 次；readiness 每 10 秒检查一次，允许连续失败 6 次；liveness 每 30 秒检查一次，允许连续失败 3 次。
- **首次启动行为**：KubeBlocks PostgreSQL 进入 Ready，`pg-init` 创建 `signudoc`，`wait-for-database` 等待连通，`migrate` 应用 44 个迁移，随后 SignuDoc 容器进入 Ready。首次浏览器访问打开 `/setup`，校验 `setup_token`，创建组织和首个管理员，并跳转到 `/settings#organization`。
- **邮件行为**：配置 Resend 或 SMTP 后，系统投递签署邀请、一次性验证码、提醒与完成副本。未配置提供方时，导航栏显示 `Email is not set up yet`，发送草稿时会显示明确的配置提示并保留草稿。
- **运行时权限与上传**：应用以非 root `node` 用户（`1000:1000`）运行，并对 `/data` 卷具备写权限。上游限制 PDF 上传不超过 20 MB 且不超过 1,000 页，Ingress 允许最大 `32m` 请求体与 300 秒上游操作时间。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| SignuDoc 应用容器 | 200m | 2 | 25Mi | 256Mi | `/data` 使用 1Gi ReadWriteOnce |
| `wait-for-database` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `migrate` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL 容器 | 50m | 500m | 51Mi | 512Mi | 1Gi 数据库卷 |

Sealos 线上验证确定了最低通过档位。`128Mi` 内存限制会在 7 秒内导致应用容器 OOMKilled；`256Mi` 通过验证，OOM 次数与重启次数均为零。`1` CPU 限制在冷启动期间产生 `23/37`（`62.2%`）CFS 节流周期；`2` CPU 通过冷启动、登录、仪表盘、模板与设置操作，并在 60 秒稳定窗口中保持零节流。使用最终模板进行全新部署时，冷启动记录为 `0/38` 个节流周期和 `161Mi` 内存；完整初始化、PDF 上传、签名与日期字段放置、模板保存及重启持久化验证结束时累计节流为 `5/203`（`2.5%`），60 秒窗口内无新增节流，`kubectl top` 内存峰值为 `227Mi`，重启次数为零。`wait-for-database` 与 `migrate` init 容器以及冷运行的 `pg-init` Job 均在 `500m` CPU 与 `128Mi` 内存下完成。KubeBlocks PostgreSQL 使用 Sealos 标准数据库配置。

## 为什么在 Sealos 上部署 SignuDoc？

- **一键部署完整应用栈**：通过单个模板创建 SignuDoc StatefulSet、Service、TLS Ingress、持久化文档卷、KubeBlocks PostgreSQL 集群、数据库初始化 Job 与迁移容器。
- **托管公共 HTTPS**：获得 Sealos 域名与 TLS 证书，并预置适合 PDF 签署流程的请求体大小、请求头缓冲区、超时与静态缓存设置。
- **持久化文档与元数据**：将上传的 PDF 保存在挂载的 `/data` 卷，并将用户、信封、签名、模板与审计记录保存在 KubeBlocks PostgreSQL，在 Pod 替换后继续保留。
- **Kubernetes 原生运维**：通过 Sealos Canvas 查看 StatefulSet、Pod、PVC、Service、Ingress、Job 与 KubeBlocks 集群。
- **按量使用资源**：随着文档数量和签署流量增长，通过 Sealos 资源卡片调整 CPU、内存与持久卷容量。
- **安全默认配置**：应用以非 root 用户运行并移除全部 capabilities，首次初始化受令牌保护，会话与封装密钥自动生成，邮件投递可选配置。
- **API、Webhook 与嵌入自动化**：在设置中创建管理员 API Key，自动创建信封，接收签署 Webhook，并在受信任应用中嵌入签署页面。
- **Canvas 与 AI 运维**：使用 Sealos Canvas 与 AI 对话在同一工作台内查看资源、日志、存储与数据库健康状态。

## 部署指南

1. 打开 [SignuDoc 模板](https://sealos.io/products/app-store/signudoc) 并点击 **Deploy Now**。
2. 输入强随机的一次性 `setup_token`。按需填写 `smtp_host`、`smtp_port`、`smtp_username`、`smtp_password`、`smtp_secure` 与 `email_from`，或填写 `resend_api_key`；邮件输入留空也可以在无邮件投递的情况下完成部署。保留自动生成的 `app_name` 与 `app_host`，或填写有效的自定义值，然后提交部署。
3. 典型部署在 2-3 分钟内完成；首次拉取镜像和初始化 KubeBlocks 可能需要更长时间。打开 Canvas 查看 StatefulSet、Pod、两个 PersistentVolumeClaim、Service、Ingress、KubeBlocks Cluster、`pg-init` Job 以及 `wait-for-database` 与 `migrate` init 容器。
4. 等待 SignuDoc Pod 显示 `1/1 Running` 且重启次数为零，KubeBlocks PostgreSQL 集群显示 `Running`，`pg-init` Job 显示 `Completed`，并且两个存储声明均显示 `Bound`。
5. 在浏览器打开 `https://<app-host>.<Sealos 域名>`，新安装会重定向到 `/setup`。
6. 输入 `setup_token`、组织名称、支持邮箱、管理员姓名、邮箱以及 15 至 128 个字符的密码，点击 **Finish setup**。
7. 如需发送邮件，请先配置 SMTP 或 Resend 并验证发件地址。具体检查步骤见 **访问与首次登录**。
8. 新建信封、上传 PDF、添加签署人、放置签名与日期字段、检查签署顺序，然后保存草稿或在邮件配置完成后发送。
9. 通过 **Documents**（`/dashboard`）跟踪草稿与已发送信封，通过 **Templates**（`/templates`）复用已保存的字段布局。
10. 在接入生产用户或较大文档前，通过 Canvas 检查资源使用、PVC 容量、PostgreSQL 状态与 Pod 日志。

## 访问与首次登录

公共入口为 `https://<app-host>.<Sealos 域名>`。SignuDoc 没有内置默认管理员密码。在 `/setup` 创建的首个账号会成为管理员，该页面要求填写部署时提供的 `setup_token`。

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>`，首次访问会重定向到 `/setup`。
2. 在 **Setup token** 中填写 `setup_token`。
3. 填写组织名称、支持邮箱、管理员姓名与邮箱，以及 15 至 128 个字符的密码。如果具备 Resend Key，初始化表单还会显示可选的发件域名字段。
4. 点击 **Finish setup**。SignuDoc 创建组织与管理员，自动登录当前浏览器，并打开 `/settings#organization`。
5. 确认组织资料与邮件配置状态。未配置邮件时，组织页面会显示 `Email is not connected`。
6. 退出登录后访问 `/login`，使用管理员邮箱与密码登录。初始化完成后，`/setup` 返回 HTTP `307` 并跳转到 `/login`。

启用邮件投递：

- **SMTP**：在部署输入中提供 `smtp_host`、`smtp_port`、`smtp_username`、`smtp_password`、`smtp_secure` 与 `email_from`，或在 StatefulSet 环境中加入对应的 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USERNAME`、`SMTP_PASSWORD`、`SMTP_SECURE` 与 `EMAIL_FROM` 变量并重启 Pod。端口 `587` 使用 STARTTLS；端口 `465` 配合 `smtp_secure=true` 使用隐式 TLS。发件域名需要通过邮件提供方的 SPF、DKIM 与 DMARC 验证。
- **Resend**：设置 `resend_api_key`，或将 `RESEND_API_KEY` 加入 StatefulSet 环境并重启 Pod。在 Resend 中配置并验证发件域名，然后在 **Settings > Organization** 设置或确认发件地址。Resend 与 SMTP 同时配置时，除非同时设置 `EMAIL_DRIVER=smtp`，系统会继续使用 Resend。

线上验证确认了使用 `setup_token` 完成首次初始化、自动登录到 `/settings#organization`、通过 `/login` 登录管理员账号、组织与会话在 Pod 替换后保留，以及未配置邮件时的明确发送拦截。

如需在已登录状态下修改管理员密码，请打开 **Settings** 并使用 **Password** 表单。密码重置邮件需要可用的邮件提供方与已验证的发件地址。邮件不可用时，请将管理员凭据保存在安全的密码管理器中，并在凭据丢失时从数据库备份恢复。

## 使用 SignuDoc

- **准备草稿**：打开 **New envelope**（`/envelopes/new`），输入标题并上传不超过 20 MB、1,000 页的 PDF。线上验证已上传示例 PDF，并确认文件写入 `/data`。
- **配置收件人**：按签署顺序添加最多 25 位签署人，可将同一步骤的签署人并行分组，添加抄送收件人，选择签署期限并启用可选提醒。每位签署人可使用无额外检查、邮件一次性验证码或由发送者提供的访问码。
- **放置字段**：在文档编辑器中为每位签署人添加签名、缩写、日期、姓名、文本、复选框、数字、下拉框、单选按钮和 Yes/No 字段。线上验证已为签署人放置签名和日期字段并保存草稿。
- **保存与复用模板**：在信封页面点击 **Save as template**，保存 PDF、角色、字段与签署顺序。线上验证已保存模板、在 `/templates` 确认其存在，并确认模板与草稿在 Pod 重启后仍然保留。
- **发送与签署**：邮件配置完成后在审核页面发送信封。SignuDoc 通知当前签署人、记录同意声明、支持输入或手写签名，并在轮到下一位时发送通知。全部签署完成后，SignuDoc 生成封装后的 PDF 与完成证书。
- **仪表盘与审计**：在 `/dashboard` 筛选草稿、已发送、已完成、已拒绝和已作废信封。每个信封都保留时间线与审计记录，管理员还可以导出站点审计历史。
- **验证完成文件**：打开 `/verify` 并放入完成的 PDF 或证书，将文件指纹与当前安装记录进行比对。
- **API 与自动化**：管理员在 **Settings > API keys** 创建用于 `/api/v1`、Webhook 与嵌入签署的 API Key。`GET /api/v1/openapi.json` 发布接口结构，未携带有效密钥访问 `GET /api/v1/me` 会返回 HTTP `401`。
- **安全与治理**：在 **Settings** 中配置两步登录、会话限制、SSO、允许注册的域名、保留周期、自定义条款与隐私政策链接、签署人声明文本以及可选的 Part 11 模式。

使用最终模板进行的线上验证确认了全新安装的 `/` 跳转到 `/setup`、初始化后的 `/` 跳转到 `/login`、`/verify` 与 `/api/v1/openapi.json` 返回 HTTP `200`、未认证访问 `/api/v1/me` 返回 HTTP `401`、缺失静态资源返回 HTTP `404`、已应用 44 个迁移、`/data` 文件持久化，以及应用日志无持续错误。实际邮件投递需要外部 SMTP 或 Resend 凭据和已验证的发件域名。

## 扩缩容

请将 SignuDoc StatefulSet 保持在单个副本。本模板在单个 ReadWriteOnce 卷上使用本地文件存储，并采用单实例数据库迁移，因此增加应用副本需要在本模板之外配置共享文档存储并协调迁移行为。纵向扩容时，可在 StatefulSet 资源卡片中提高容器 CPU 与内存限制，并保持请求值与 Sealos 资源阶梯一致。

已验证配置为 `200m/25Mi` 请求以及 `2` CPU / `256Mi` 限制。将内存降至 `128Mi` 会在冷启动期间触发 OOMKill，将 CPU 降至 `1` 会产生 `62.2%` 的冷启动 CFS 节流。增加并发签署人或 PDF 大小后，请持续检查 `kubectl top`、CFS 节流、内存事件与重启次数。

文档量超过 1Gi 时，可扩展 `/data` 声明。`openebs-backup` 存储类需要支持所请求的扩容方式，或者重新创建更大的声明。用户、信封、审计事件或已签署副本增多时，可扩展 KubeBlocks PostgreSQL 数据卷。调整容量、升级或恢复应用前，请同时备份 `/data` 与 PostgreSQL。

## 故障排查

### Pod 停留在 Init、反复重启或报告 OOMKilled

`128Mi` 内存限制在冷启动后 7 秒触发 OOMKill，`1` CPU 限制会产生较高 CFS 节流。检查当前用量、节流、终止原因和初始化容器状态：

```bash
kubectl top pod -n <namespace> <app-pod> --containers
kubectl get pod -n <namespace> <app-pod> \
  -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
```

使用已验证的 Sealos 阶梯配置，将主容器设置为至少 `2` CPU 与 `256Mi` 内存。`wait-for-database`、`migrate` 与 `pg-init` 均在 `500m` CPU 与 `128Mi` 内存下成功完成。

### `wait-for-database` 或 `migrate` 一直未完成

检查 KubeBlocks 集群阶段、PostgreSQL Pod 就绪状态、`pg-init` 日志以及生成的凭据 Secret：

```bash
kubectl get cluster,pod,job,pvc -n <namespace> | grep <app-name>
kubectl describe cluster -n <namespace> <app-name>-pg
kubectl logs -n <namespace> job/<app-name>-pg-init --tail=200
kubectl get secret -n <namespace> <app-name>-pg-conn-credential
```

`pg-init` 最多等待 180 个两秒间隔以执行 `pg_isready`，并幂等创建 `signudoc` 数据库。PostgreSQL 进入 `Running` 后，如果等待容器已经耗尽重试窗口，可重启 StatefulSet Pod。`migrate` 容器可以安全重跑，因为 `signudoc_migrations` 会记录已应用的 SQL 文件。

### 发送信封时提示邮件尚未配置

模板在没有邮件提供方时也能正常启动。启用邀请发送时，配置 SMTP 输入或 `RESEND_API_KEY`，重启 Pod 并刷新 **Settings > Organization**。SMTP 需要确认主机、端口、凭据，以及 `587` 端口上的 STARTTLS 或 `465` 端口配合 `smtp_secure=true` 的隐式 TLS。Resend 需要先验证发件域名并确认发件地址。两者同时配置时，加入 `EMAIL_DRIVER=smtp` 即可选择 SMTP。

```bash
kubectl get statefulset -n <namespace> <app-name> \
  -o jsonpath='{range .spec.template.spec.containers[0].env[*]}{.name}={.value}{"\n"}{end}' | grep -E 'SMTP|RESEND|EMAIL'
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'smtp|resend|email'
```

### `/setup` 重定向到 `/login`

当前安装已经完成首次接管。SignuDoc 将 `/setup` 限定用于创建首个管理员，修改 `setup_token` 会保持该页面关闭。请使用初始化时创建的管理员账号访问 `/login`。管理员凭据丢失时，可从备份恢复 PostgreSQL 与 `/data` 卷，或使用新的 `setup_token` 部署全新实例。

### PDF 上传失败或返回 HTTP 413

SignuDoc 接受不超过 20 MB 且不超过 1,000 页的 PDF 文件，Ingress 允许最大 `32m` 请求体与 300 秒上游操作时间。确认 Pod 已 Ready 且 Service Endpoints 已填充：

```bash
kubectl get pod,svc,endpoints,ingress -n <namespace> | grep <app-name>
kubectl describe ingress -n <namespace> <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'pdf|upload|413|error'
```

调整代理限制前，可先拆分或压缩过大的 PDF。提高 Ingress `proxy-body-size` 注解时，请同时评估内存与上传需求。

### 重新部署后草稿、模板或上传文件消失

确认 `vn-data` 声明与 KubeBlocks PostgreSQL 数据声明仍保持 Bound，并正确挂载到新 Pod：

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /data
```

删除 Instance 或命名空间会一并删除这些声明。升级或变更命名空间前，请同时备份 `/data` 与 PostgreSQL，并在恢复时成对还原，以保持数据库元数据与存储文件一致。

### 需要检查应用日志或数据库连接

检查所有容器的近期日志，并查询迁移表确认数据库状态：

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
kubectl logs -n <namespace> <app-pod> -c migrate --tail=100
kubectl logs -n <namespace> <app-name>-pg-postgresql-0 -c postgresql --tail=100
```

应用会为初始化、登录和信封操作输出结构化 JSON 审计事件。检查日志时，可结合审计条目一起排查 `error`、`fatal`、连接失败和重复重启事件。

### 获取帮助

- [SignuDoc 自托管指南](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/docs/self-hosting.md)
- [SignuDoc API 文档](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/docs/api.md)
- [SignuDoc GitHub 问题跟踪](https://github.com/NYLLON-SOFTWARE/SignuDoc/issues)
- [SignuDoc 版本发布](https://github.com/NYLLON-SOFTWARE/SignuDoc/releases)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

SignuDoc 采用 [MIT 许可证](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/LICENSE)。修改或分发应用前，请阅读上游许可证、声明文件与合规文档。
