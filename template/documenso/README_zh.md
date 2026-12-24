# 在 Sealos 上部署和托管 Documenso

Documenso 是一个开源文档签署平台，支持上传 PDF、放置签署字段、收集收件人签名并保留完整审计记录。本 Sealos 模板运行 Documenso `v2.22.0`，配套 KubeBlocks PostgreSQL、持久化签名密钥、可选的 Sealos 对象存储、SMTP 邮件发送和托管 HTTPS 地址。

![Documenso 官网首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/documenso/website-screenshot.webp)

## 托管 Documenso

Documenso 为合同、表单、审批和入职文件提供私有电子签署流程。用户可以创建团队、上传文档、添加收件人、放置字段、发送签署链接，并下载完成后的 PDF。每一步操作都会记录在文档活动历史中。

本模板运行一个 Documenso StatefulSet 和一个 KubeBlocks PostgreSQL `16.4.0` 集群。专用 `documenso` 数据库将应用表与 PostgreSQL `public` schema 中的监控对象分开。启动阶段会自动创建数据库、等待 PostgreSQL、执行内置 Prisma 迁移，然后在 `3000` 端口启动 Web 应用。

模板会在首次启动时生成 RSA 本地签名证书，并将加密后的 `.p12` 文件保存在 1Gi 持久卷中。签名证书、NextAuth 密钥和字段加密密钥在 Pod 重启后保持一致。文档文件默认存入 PostgreSQL；开启可选存储桶后，文件会通过 S3 兼容接口写入 Sealos 对象存储。

Sealos 负责公网 HTTPS 路由、服务发现、持久化存储、资源控制、健康检查和 App 入口。Documenso 通过邮件发送账号验证、签署通知和完成通知，因此 SMTP 是部署时的必需依赖。

## 常见使用场景

- **销售协议**：在线发送报价单、订单、服务协议和续约文件，收集客户签名。
- **HR 入职**：收集员工确认书、制度文件、承包商协议和入职资料。
- **客户授权**：发布可重复使用的授权与同意流程，并保留可核验的活动记录。
- **采购审批**：将供应商协议和内部签核文件发送给多位收件人。
- **私有电子签署基础设施**：将文档、签名密钥和数据库记录保存在自己的 Sealos 工作区内。

## Documenso 托管依赖

- 一个 Sealos 工作区，容量足以运行一个 Documenso StatefulSet、一个 PostgreSQL 集群、一个 1Gi 应用卷和一个 1Gi 数据库卷。
- 可访问 `ghcr.io` 下载 Documenso 镜像，并可访问 `public.ecr.aws` 下载初始化使用的 PostgreSQL 客户端镜像。
- 一个集群可访问的 SMTP 服务器，用于账号验证、签署通知、提醒和完成文档投递。
- 开启 `enable_s3_storage` 时，需要一个支持对象存储的 Sealos 工作区。
- 一个现代浏览器，用于文档编辑器和收件人签署页面。

### 部署依赖

- [Documenso 官网](https://documenso.com/) - 产品介绍和托管服务
- [Documenso 文档](https://docs.documenso.com/) - 产品、管理和自托管指南
- [自托管概览](https://docs.documenso.com/docs/self-hosting) - 托管要求与架构建议
- [环境变量](https://docs.documenso.com/docs/self-hosting/configuration/environment) - 数据库、邮件、签名、存储和加密设置
- [存储配置](https://docs.documenso.com/docs/self-hosting/configuration/storage) - PostgreSQL 与 S3 兼容文档存储
- [签名证书指南](https://docs.documenso.com/docs/self-hosting/configuration/signing-certificate) - 证书格式、密码和校验方式
- [Documenso GitHub 仓库](https://github.com/documenso/documenso) - 源代码与问题追踪
- [Documenso v2.22.0 版本](https://github.com/documenso/documenso/releases/tag/v2.22.0) - 当前镜像的发布说明
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作指南

## 实现细节

**架构组件：**

- **Documenso StatefulSet**：一个应用容器运行 `ghcr.io/documenso/documenso:v2.22.0`，监听 `3000` 端口，提供 Web UI、签署路由和本地任务调度。
- **PostgreSQL 集群**：KubeBlocks PostgreSQL `16.4.0` 保存用户、团队、文档、收件人、字段、签名、审计事件，以及关闭外部存储时的文档 Blob。
- **数据库初始化**：`pg-init` Job 连接托管的 `postgres` 数据库，并在缺失时创建专用 `documenso` 数据库；`wait-for-database` 初始化容器等待数据库创建完成后再启动应用。
- **签名证书初始化**：`init-signing-certificate` 创建 RSA 2048 自签名证书，导出为 `/opt/documenso/cert.p12`，使用 `NEXT_PRIVATE_SIGNING_PASSPHRASE` 加密 PKCS#12 文件，并在文件已存在时跳过生成。
- **应用卷**：名为 `vn-optvn-documenso` 的 1Gi ReadWriteOnce 卷挂载到 `/opt/documenso`，在 Pod 替换后保留签名证书。
- **存储模式**：模板生成 ConfigMap，在 `s3` 和 `database` 上传通道之间切换。设置 `enable_s3_storage=true` 时还会创建私有 `ObjectStorageBucket`，由 Sealos 管理的 Secret 提供端点、存储桶、访问密钥和私钥。
- **Service 与 Ingress**：ClusterIP 端口 `80` 转发到应用端口 `3000`；根 Ingress 支持最大 `32m` 请求体、使用较长代理超时，并通过 HTTPS 发布生成的 Sealos 域名。
- **App 入口**：在 Sealos 仪表盘中创建 Documenso 地址的快捷入口。
- **健康检查**：启动、就绪和存活探针调用 `/api/health`，同时检查 PostgreSQL 连接与签名证书。
- **运行时安全**：Pod 以 UID/GID `1001` 运行，启用 `runAsNonRoot`、`fsGroup`、`RuntimeDefault` seccomp，关闭权限提升并丢弃全部 Linux capability。

**配置：**

- **镜像**：`ghcr.io/documenso/documenso:v2.22.0`
- **公网地址**：`NEXT_PUBLIC_WEBAPP_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **内部地址**：`NEXT_PRIVATE_INTERNAL_WEBAPP_URL` 使用同一个生成的 HTTPS 地址，用于链接与回调。
- **数据库地址**：`NEXT_PRIVATE_DATABASE_URL` 和 `NEXT_PRIVATE_DIRECT_DATABASE_URL` 通过 KubeBlocks 连接 Secret 指向专用 `documenso` 数据库。
- **SMTP 投递**：必需的 `smtp_host`、`smtp_port` 和 `smtp_from_address` 输入用于验证邮件和签署邮件。可配置 `smtp_username`、`smtp_password`、隐式 TLS 和 STARTTLS 行为。
- **密钥**：NextAuth、主加密密钥、辅助加密密钥和签名密码均通过 `random()` 表达式自动生成。
- **文档存储**：默认使用 PostgreSQL LOB；设置 `enable_s3_storage=true` 后切换到对象存储，并为 Sealos 对象存储启用路径风格寻址。
- **上传限制**：`NEXT_PUBLIC_DOCUMENT_SIZE_UPLOAD_LIMIT=32` 与 Ingress 请求体限制均允许最大 32 MB 的文件。
- **后台任务**：`NEXT_PRIVATE_JOBS_PROVIDER=local` 将清理、提醒和文档签章任务留在应用容器内执行。
- **时区**：`Asia/Shanghai`
- **遥测**：`DOCUMENSO_DISABLE_TELEMETRY=true`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Documenso 应用 | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| `wait-for-database` | 50m | 500m | 25Mi | 256Mi | 无 |
| `pg-init` Job | 50m | 500m | 25Mi | 256Mi | 无 |
| `init-signing-certificate` | 50m | 500m | 25Mi | 256Mi | 共享 1Gi |
| PostgreSQL 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi |

最终 S3 实例约 `2m22s` 达到 Ready，重启次数为零。60 秒内连续 20 次加载仪表盘消耗 `6.95` CPU 秒，约占单核的 `11.6%`，内存保持在 `413Mi` 附近；CFS 限流累计 `3.82s`，占采样窗口的 `6.37%`，涉及 24 个限流周期。浏览器完成了账号创建、邮箱验证、PDF 上传、字段放置、签署和完成邮件投递。私有存储桶中同时出现了原始的 `15KB` PDF 和 `241KB` 签署版 PDF，签署版对象与邮件附件的 SHA-256 一致。

## 为什么在 Sealos 上部署 Documenso？

- **一键部署整套应用**：通过一个模板创建 Documenso、PostgreSQL、存储、TLS 和公网地址。
- **签名材料持久保存**：证书、数据库、加密密钥和生成的文档在 Pod 替换后继续保留。
- **集成邮件发送**：部署时填写 SMTP 服务商信息，直接使用内置验证与通知流程。
- **可选对象存储**：需要让 PostgreSQL 只保存元数据时，可将文档文件放入 Sealos 对象存储。
- **Kubernetes 运维能力**：在 Sealos Canvas 中查看日志、健康状态、CPU、内存和存储。
- **资源可控**：从经过验证的配置起步，随着签署量增长调整 CPU、内存或卷容量。
- **按量付费容量**：根据实际使用量扩展应用与数据库资源。

## 部署指南

1. 打开 [Documenso 模板](https://sealos.io/products/app-store/documenso)，点击 **Deploy Now**。
2. 填写 SMTP 主机、端口、发件人名称和发件人地址。中继需要认证时填写 SMTP 用户名和密码，并按服务商要求设置 TLS 选项。
3. 需要将文档文件存入私有 Sealos 存储桶时开启 **Enable S3 Storage**；保持关闭时文件保存到 PostgreSQL。
4. 保留生成的应用名称和域名，然后开始部署。
5. 等待 2-3 分钟，直到 StatefulSet、PostgreSQL 集群、数据库初始化、迁移、Ingress 和 TLS 证书就绪。
6. 打开生成的 URL，点击 **注册**。
7. 填写姓名、邮箱、密码和签名，创建账号。
8. 打开验证邮件并点击确认链接。
9. 登录后进入个人团队，上传 PDF，添加收件人，放置签名字段，预览并发送文档。
10. 打开收件人签署链接，完成字段，并从完成页面或邮件下载签署版 PDF。

### 登录与访问

注册页面位于 `/signup`，已有账号在 `/signin` 登录。验证邮件通过配置的 SMTP 服务器发送，因此在邀请用户前先完成 SMTP 设置。

新账号默认获得 `USER` 角色。需要启用管理面板时，先验证账号，再在 PostgreSQL 中更新角色：

```sql
UPDATE "User" SET roles = '{ADMIN}' WHERE email = 'owner@example.com';
```

使用数据库管理员账号在 `documenso` 数据库中执行该语句。已有管理员可以在 **Admin Panel > Users** 中为其他用户授予角色。

## 配置

SMTP 通过部署输入管理。常见中继可使用 `587` 端口和 STARTTLS，`465` 端口使用隐式 TLS，`25` 端口适合接受集群源地址的内部中继。内部服务器声明支持 STARTTLS 但无法完成有效升级时，设置 `smtp_ignore_tls=true`。

可选 S3 路径会将文档文件放入私有存储桶，数据库记录继续保存在 PostgreSQL。保持存储桶私有，并在排查上传问题前确认生成的 `object-storage-key-*` Secret 已存在。

自动生成的自签名证书可以立即支持签署。生产流程中，可将 `/opt/documenso/cert.p12` 替换为受信任证书颁发机构签发的证书，并让 `NEXT_PRIVATE_SIGNING_PASSPHRASE` 与新 PKCS#12 文件保持一致。首次部署后保留 NextAuth 和加密密钥，确保已有会话和加密字段继续可读。

文档上传限制为 32 MB。需要更大的文件时，同时提高 `NEXT_PUBLIC_DOCUMENT_SIZE_UPLOAD_LIMIT` 和 Ingress 的 `proxy-body-size`。

## 扩缩容

本模板使用单应用副本，因为本地任务调度和 ReadWriteOnce 证书卷共享同一个 Pod 生命周期。PDF 预览、签署高峰或多人同时编辑导致持续限流时，提高应用 CPU 限制；大文档处理接近 `1024Mi` 内存限制时，提高内存限制。

用户和文档数量增长后，可在 KubeBlocks 资源卡中扩展 PostgreSQL 的 CPU、内存和存储。开启 `enable_s3_storage` 后，对象存储可独立扩展。

运行多个 Documenso 副本需要共享签名证书卷、外部任务提供者和负载均衡后的公网地址。小型团队和私有签署流程继续使用当前单副本配置即可。

## 故障排查

### 收不到验证邮件

检查 StatefulSet 环境中的 SMTP 主机、端口、凭据、发件人地址和 TLS 模式。确认集群能够访问 SMTP 服务器，然后查看 Documenso 日志中的投递错误。中继拒绝发件人地址时，验证邮件和签署邮件都会受到影响。

### 签署时提示证书错误

访问 `/api/certificate-status` 和 `/api/health`。确认 `/opt/documenso/cert.p12` 存在、UID `1001` 可读，并与 `NEXT_PRIVATE_SIGNING_PASSPHRASE` 匹配。初始化容器只在文件缺失时重新生成证书，因此需在持久卷中替换损坏文件后重启 Pod。

### 管理面板返回无权限页面

新注册账号只有 `USER` 角色。先验证账号，在 `documenso` 数据库中将 `roles` 更新为 `{ADMIN}`，然后重新加载管理页面。调整其他用户角色前，至少保留一个已验证的管理员账号。

### 开启 S3 存储后上传失败

确认 `ObjectStorageBucket` 已就绪，`object-storage-key-*` Secret 包含 `external`、`bucket`、`accessKey` 和 `secretKey`。查看 Pod 环境与 Documenso 日志中的端点、区域或权限错误。连接 Sealos S3 兼容端点时，保持 `NEXT_PRIVATE_UPLOAD_FORCE_PATH_STYLE=true`。

### Pod 长时间停留在初始化阶段

检查 `pg-init` Job 和 `wait-for-database` 初始化容器。PostgreSQL 集群需要先发布连接 Secret 并接受连接，Job 才能创建 `documenso` 数据库。数据库持续不可用时，查看 KubeBlocks 集群事件。

### 上传大 PDF 返回 HTTP 413

Ingress 默认接受最大 `32m` 的请求体。同时提高 `nginx.ingress.kubernetes.io/proxy-body-size` 注解和 `NEXT_PUBLIC_DOCUMENT_SIZE_UPLOAD_LIMIT`，然后重启 StatefulSet。

### 获取帮助

- [Documenso 自托管文档](https://docs.documenso.com/docs/self-hosting)
- [Documenso 环境变量参考](https://docs.documenso.com/docs/self-hosting/configuration/environment)
- [Documenso GitHub Issues](https://github.com/documenso/documenso/issues)
- [Sealos 文档](https://sealos.io/docs)

## 更多资源

- [Documenso API 参考](https://docs.documenso.com/docs/developers/api)
- [Documenso 签名证书指南](https://docs.documenso.com/docs/self-hosting/configuration/signing-certificate)
- [Documenso 存储配置](https://docs.documenso.com/docs/self-hosting/configuration/storage)
- [Documenso GitHub Releases](https://github.com/documenso/documenso/releases)

## 许可证

Documenso 采用双许可证模式：社区版遵循 [GNU Affero General Public License v3.0](https://github.com/documenso/documenso/blob/main/LICENSE)，企业版使用商业许可证。本 Sealos 模板是独立部署定义，按 templates 仓库的模板许可证分发。
