# 在 Sealos 上部署和托管 Keygate

Keygate 是面向软件厂商的开源许可证管理平台。本 Sealos 模板运行官方 Keygate 0.1.23 镜像，配套 KubeBlocks PostgreSQL 16.4 数据库、可选的 Sealos 私有对象存储桶（用于发布文件）、自动生成的 HTTPS 访问地址和首次运行设置向导。

![Keygate 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/keygate/website-screenshot.webp)

## 关于 Keygate 托管

Keygate 把 Go 许可证服务器、PostgreSQL 数据库和 React 管理后台整合在一起。产品、套餐、许可证、激活、客户、API 密钥、用量记录、Webhook、审计事件和发布元数据都保存在 PostgreSQL 中。启用对象存储后，发布文件存放在私有 S3 兼容桶中。

本模板创建 1 个 Keygate Deployment、1 个 KubeBlocks PostgreSQL 16.4 Cluster、1 个数据库准备 Job、1 个 `wait-for-postgres` 初始化容器、1 个 ClusterIP Service、1 个根 HTTPS Ingress 和 1 个 Sealos App 入口。可选的 `enable_s3_storage` 输入会额外创建 1 个私有 `ObjectStorageBucket`，并把桶名、Access Key、Secret Key 和外部端点注入应用。

应用启动时会执行内置数据库迁移。首位访问者在 `/setup` 完成设置向导，创建 owner 账号、站点名称、首个产品和默认 `Pro` 套餐。后续登录使用六位邮箱 OTP。未配置 SMTP 时，Keygate 会把 OTP 验证码打印到 Pod 日志中。

## 常见使用场景

- **桌面端和 CLI 授权**：签发带单设备激活上限、试用期、宽限期和签名离线令牌的许可证。
- **订阅与永久授权销售**：接入 Stripe，销售套餐和席位，管理续费、升级、退款和客户自助服务。
- **按量计费产品**：计量 API 调用、存储、带宽或自定义单位，并以原子配额执行限制。
- **软件更新分发**：从私有对象存储发布 Sparkle、Velopack 和 Tauri 签名更新源。
- **内部许可证运营**：在独立 Kubernetes 命名空间中运行私有许可证服务器和客户门户。

## Keygate 托管依赖

模板提供 Keygate Deployment、PostgreSQL Cluster、数据库准备 Job、Service、HTTPS Ingress、App 入口和可选私有对象存储桶。你需要在 Sealos 中准备一个命名空间，配额至少覆盖 1 个应用 Pod、1 个 PostgreSQL Pod 和 1 个 1Gi 数据库卷。

应用通过 `<app-name>-pg-conn-credential` Secret 连接 `5432` 端口的 PostgreSQL。`pg-init` Job 在应用启动前创建 `keygate` 数据库，Deployment 通过 `wait-for-postgres` 初始化容器等待该数据库就绪。

配置 SMTP 后，模板通过邮件投递登录验证码。未配置 SMTP 时，六位验证码出现在 Keygate Pod 日志中。发布文件存储是可选能力，默认部署不启用。

### 部署依赖

- [Keygate 官网](https://keygate.app) - 产品概览、功能演示和托管服务
- [Keygate 官方文档](https://keygate.app/docs) - 安装、配置、API 和 SDK 指南
- [Keygate GitHub 仓库](https://github.com/tabloy/keygate) - 源码、Issues、发行版和部署文件
- [Keygate v0.1.23 发行版](https://github.com/tabloy/keygate/releases/tag/v0.1.23) - 本模板使用的版本
- [官方 Docker Compose 文件](https://github.com/tabloy/keygate/blob/v0.1.23/docker-compose.yml) - Keygate 与 PostgreSQL 拓扑
- [Keygate 容器镜像](https://github.com/tabloy/keygate/pkgs/container/keygate) - 本模板使用的 GHCR 镜像
- [Keygate GitHub Issues](https://github.com/tabloy/keygate/issues) - 上游缺陷报告和支持
- [Sealos 文档](https://sealos.io/docs) - Sealos 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **Keygate Deployment**：1 个副本，运行 Go 服务器和内嵌 React 后台，容器端口为 `9000`。
- **Keygate 容器**：提供 `/setup`、`/login`、`/admin`、`/portal`、公开 SDK 端点、发布更新源和 `/health` 端点。
- **`wait-for-postgres` 初始化容器**：等待针对 `keygate` 数据库的 `SELECT 1` 成功，让应用在准备 Job 创建数据库之后再启动。
- **`pg-init` Job**：等待 PostgreSQL 就绪，并在 `keygate` 数据库不存在时创建它。
- **PostgreSQL Cluster**：KubeBlocks `postgresql` Cluster，版本 `postgresql-16.4.0`，1 个副本、1Gi 数据卷、`Noop` 切换策略，并关闭 exporter。
- **PostgreSQL 凭据**：`<app-name>-pg-conn-credential` Secret 向 Job、初始化容器和 Keygate 容器提供 `host`、`port`、`username` 和 `password`。
- **PostgreSQL RBAC**：为 KubeBlocks PostgreSQL provider 配置独立 ServiceAccount、Role 和 RoleBinding。
- **`keygate-storage` ConfigMap**：启用对象存储时写入 `STORAGE_BACKEND=s3`，否则写入 `STORAGE_BACKEND=disabled`；Deployment 通过 `envFrom` 读取。
- **可选 `ObjectStorageBucket`**：`enable_s3_storage` 为 `true` 时创建名为 `<app-name>-private` 的私有桶。
- **对象存储凭据**：桶专属 Secret 提供桶名，共享 `object-storage-key` Secret 提供 Access Key、Secret Key 和外部端点。
- **Service**：ClusterIP Service 把 `80` 端口映射到名为 `http` 的 `9000` 容器端口。
- **根 Ingress**：发布 `https://<app_host>.<Sealos 域名>`，启用 TLS、`32m` 请求体上限、64k 代理缓冲区、300 秒读写超时和静态资源 30 天缓存规则。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源从 Sealos 桌面和 Launchpad 打开生成的公网 HTTPS 地址。
- **安全上下文**：Pod 使用 `RuntimeDefault` seccomp，以 UID/GID `65534` 运行，禁止提权，移除全部 capabilities，并关闭 ServiceAccount token 挂载。
- **持久化**：PostgreSQL 数据使用 1Gi ReadWriteOnce 卷；Keygate 的状态保存在 PostgreSQL 和可选对象存储桶中。

**配置：**

- **镜像**：`ghcr.io/tabloy/keygate:0.1.23@sha256:7cb714b0326e0beef1edda2853220ce3b4c4a2355419f32099fd47877f65ffc9`
- **端口**：容器 `9000`、Service `80/tcp`，公网 HTTPS 经由根 Ingress
- **公网地址**：`BASE_URL=https://<app_host>.<Sealos 域名>`；该值需要与浏览器来源一致，以满足会话 Cookie 和 CORS 校验
- **数据库**：`DATABASE_URL=postgres://<username>:<password>@<host>:<port>/keygate?sslmode=disable`；所有连接字段来自 `-pg-conn-credential` Secret
- **JWT 签名**：`JWT_SECRET` 接收随机 64 字符串；Keygate 要求至少 32 个字符
- **许可证签名**：`LICENSE_SIGNING_KEY` 接收随机 64 位十六进制值，即 32 字节 Ed25519 种子
- **发布签名加密**：`RELEASE_KEY_ENCRYPTION_KEY` 接收随机 64 位十六进制值，用于加密静态许可证密钥，以及启用存储时的发布签名私钥
- **Owner 邮箱**：必填输入 `admin_email` 写入 `ADMIN_EMAILS`；只有该地址可以完成首次运行设置
- **对象存储输入**：`enable_s3_storage` 是布尔输入，默认值为 `'false'`；设为 `true` 会创建私有桶并启用发布文件存储
- **对象存储注入**：`S3_BUCKET` 来自桶 Secret；`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY` 和 `BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT` 来自 `object-storage-key`；`STORAGE_BUCKET`、`STORAGE_ACCESS_KEY`、`STORAGE_SECRET_KEY` 和 `STORAGE_ENDPOINT` 组合这些值
- **存储客户端**：`STORAGE_REGION=us-east-1`、`STORAGE_FORCE_PATH_STYLE=true`，下载 URL 有效期为 10 分钟
- **代理信任**：`TRUSTED_PROXIES=10.0.0.0/8,172.16.0.0/12,192.168.0.0/16` 让限流使用 Sealos Ingress 转发的客户端地址
- **健康检查**：startup、readiness 和 liveness 探针请求 `/health`；startup 为首次迁移预留 5 分钟
- **时区**：`TZ=Asia/Shanghai`
- **首次启动**：`pg-init` 创建数据库，Keygate 执行 48 个内置迁移，`/setup` 创建 owner 和首个产品，`/login` 启动 OTP 流程

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Keygate 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `wait-for-postgres` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| `enable_s3_storage=true` 时的 `ObjectStorageBucket` | - | - | - | - | 私有桶，随发布文件增长 |
| `keygate-storage` ConfigMap | - | - | - | - | 无 |

Sealos 线上验证覆盖了两条存储分支。默认部署完成了设置、OTP 登录、从管理界面签发许可证，并完成 60 秒稳定性观察，重启次数为 0。对象存储部署通过预签名 URL 上传 32MiB 发布文件，用匹配的服务端 SHA-256 摘要完成 finalize，发布版本，再通过许可证门控的预签名 URL 下载并校验相同摘要，同时确认同一对象在无签名访问时返回 HTTP 403。在 `500m` CPU 和 `128Mi` 内存下，容器完成 32MiB 上传和发布，重启次数为 0，当前内存约 `49MiB`，CFS 限流周期为 `5.1%`。`200m` CPU 候选方案在同一测试中达到 `12.9%` 限流周期，因此模板保留 `500m`。

## 为什么在 Sealos 上部署 Keygate？

- **一键许可证服务器**：用一个模板创建应用、PostgreSQL、凭据、HTTPS 路由和可选对象存储。
- **托管 PostgreSQL**：KubeBlocks 提供 PostgreSQL 16.4、自动生成凭据和持久化卷。
- **私有发布存储**：启用 Sealos 对象存储桶，通过预签名上传和下载分发签名发布文件。
- **公网 HTTPS**：通过生成的 Sealos 域名和证书发布后台与 SDK 端点。
- **持久许可证数据**：Pod 替换后保留产品、许可证、激活、客户和审计历史。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话查看 Pod、Job、日志、事件、卷和资源卡片。
- **按量计费容量**：从实测 requests 起步，并通过工作负载资源卡片提升 CPU 或内存。
- **命名空间隔离**：把许可证数据、数据库凭据和对象存储凭据放在独立命名空间中。

## 部署指南

1. 打开 [Keygate 模板](https://sealos.io/products/app-store/keygate)，点击 **立即部署**。
2. 保留生成的应用名称和公网域名。把 `admin_email` 设置为 owner 地址。需要发布文件存储时开启 `enable_s3_storage`。
3. 提交部署。典型部署在 2-3 分钟内完成；PostgreSQL 启动和 48 个迁移执行期间，首次启动可能更久。部署后打开 Canvas 观察 Cluster、Job 和 Pod。
4. 等待 PostgreSQL Cluster 显示 `Running`、`<app-name>-pg-init` Job 显示 `Completed`、Keygate Pod 显示 `1/1 Running`。
5. 打开 `https://<app-host>/login`。全新实例会跳转到 `/setup`。
6. 用配置的 `admin_email`、管理员名称、站点名称、产品名称、产品 slug 和产品类型完成设置表单。设置会创建 owner 账号和默认 `Pro` 套餐。
7. 在 `/login` 用同一邮箱登录，请求登录验证码，输入六位验证码。未配置 SMTP 时，从 Keygate Pod 日志读取验证码。
8. 打开 `/admin/licenses` 签发许可证，或打开 `/admin/products` 和 `/admin/releases` 配置产品与发布更新源。
9. 启用对象存储后，在 `/admin/releases` 附加发布文件，通过生成的预签名 URL 上传，finalize SHA-256 摘要，然后发布版本。

## 登录与访问

设置入口是 `https://<app-host>/setup`。Owner 邮箱来自必填输入 `admin_email`，该值写入 `ADMIN_EMAILS`。Keygate 在首次运行设置阶段只接受该地址。

常规入口是 `https://<app-host>/login`。Keygate 使用邮箱 OTP 认证：

1. 输入 owner 邮箱并点击 **Send login code**。
2. 配置 SMTP 时，从邮件读取六位验证码。
3. 未配置 SMTP 时，从 Pod 日志读取验证码：

```bash
kubectl logs -n <namespace> deploy/<app-name> | grep 'OTP code'
```

4. 在 `/login` 输入验证码并点击 **Verify**。验证码有效期为 10 分钟，Keygate 允许同一邮箱在 10 分钟内请求 3 次验证码。
5. 登录后，`/admin` 打开仪表盘，`/admin/licenses` 签发许可证，`/admin/api-keys` 创建服务端 API 密钥，`/admin/releases` 管理签名发布更新源。

验证时使用的设置值为 `owner2@example.com`、`Sealos QA`、`Keygate QA`、`QA Product`、`qa-product` 和 `desktop`。首个许可证从管理界面签发，并在许可证表中显示为 `KG-••••-H8PT`。账号没有密码，密码找回不在流程中；重新请求 OTP 或从日志读取当前验证码即可。要改为邮件投递验证码，在 Deployment 环境变量中配置 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USERNAME`、`SMTP_PASSWORD` 和 `SMTP_FROM`。

## 使用 Keygate

- **产品与套餐**：定义产品类型（`saas`、`desktop` 或 `hybrid`），再创建订阅、永久、试用或浮动套餐，并设置激活与席位上限。
- **许可证**：向客户邮箱签发许可证，选择产品和套餐，设置可选到期时间，并查看激活次数和状态。
- **API 密钥**：为 CI/CD、许可证发放、用量导出或发布管理创建带作用域的服务端密钥。
- **客户与门户**：查看客户及其许可证；客户通过门户管理激活、席位和账单链接。
- **发布更新源**：创建产品签名密钥，上传各平台文件，finalize 服务端 SHA-256 值，并为 Sparkle、Velopack 和 Tauri 客户端发布版本。
- **用量计量**：按许可证记录用量，并执行小时、每日、每月或每年配额。
- **审计与分析**：在审计日志和仪表盘中查看许可证、客户、发布和管理操作。

验证流程签发了两个许可证，一个通过公开管理 API 创建，一个通过 **Issue License** 对话框创建，二者都出现在许可证表中。对象存储流程创建了 `1.0.0` 版本，上传 32MiB 文件，finalize 摘要，发布版本，并通过 `/api/v1/license/download` 下载，SHA-256 值一致。无签名的原始对象 URL 返回 HTTP 403。

## 扩缩容

模板运行 1 个 Keygate 副本。内置迁移执行器和内存限流器让单副本成为已验证拓扑。水平扩容需要共享 Redis 限流后端（`REDIS_URL`）、避免并发首次启动迁移的迁移策略，以及负载均衡会话方案；该配置超出本模板的验证范围。

垂直扩容通过 Deployment 资源卡片完成。已验证配置使用 `50m` CPU 请求、`500m` CPU 限制、`12Mi` 内存请求和 `128Mi` 内存限制。32MiB 发布文件上传和发布期间，`200m` CPU 限制产生 `12.9%` CFS 限流周期，`500m` 在相同负载下产生 `5.1%`。Keygate 在内存中签名发布文件，上限由 `MAX_RELEASE_SIGN_SIZE` 控制，默认 500MiB；发布远大于已验证 32MiB 的文件前，请提升内存限制。

PostgreSQL 卷从 1Gi 起步。随着许可证、激活、用量、审计和发布元数据增长，从 Cluster 卷声明或 Sealos 卷资源卡片扩容。启用 `enable_s3_storage=true` 后，发布文件存放在私有桶中，单独消耗对象存储容量。备份时同时备份 PostgreSQL 和桶，以保留同一时间点的元数据与文件。

## 故障排查

### Pod 因 PostgreSQL 不可用停留在 Init

`wait-for-postgres` 初始化容器对 `keygate` 数据库执行 `SELECT 1`。确认 PostgreSQL Cluster 为 `Running`、`<app-name>-pg-conn-credential` Secret 存在、`pg-init` Job 已完成。

```bash
kubectl get cluster,job,pod,secret -n <namespace>
kubectl logs -n <namespace> job/<app-name>-pg-init
kubectl logs -n <namespace> deploy/<app-name> -c wait-for-postgres
```

### 设置页面拒绝 owner 邮箱

`ADMIN_EMAILS` 保存 `admin_email` 输入值。设置表单会精确比较小写后的地址，输入其他地址会返回 `SETUP_EMAIL_NOT_ALLOWED`。使用配置的地址，或在完成设置前更新 Deployment 环境变量中的 `ADMIN_EMAILS` 并重启 Pod。

### 登录验证码没有通过邮件送达

模板未配置 SMTP，Keygate 会把验证码打印到 Pod 日志。用登录章节的日志命令读取最新验证码。要通过邮件投递验证码，在 Deployment 环境变量中加入 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USERNAME`、`SMTP_PASSWORD` 和 `SMTP_FROM` 并重启 Pod。SMTP 未配置期间，应用会记录 `email service disabled: SMTP not configured`。

### 发布上传返回 503 STORAGE_DISABLED

默认 `enable_s3_storage=false` 分支关闭发布文件存储。用 `enable_s3_storage=true` 重新部署，或确认 `<app-name>-private` ObjectStorageBucket 及其桶专属 Secret 存在。S3 路径生效时，Keygate 日志显示带桶名的 `storage: initialized`；未启用时显示 `storage: disabled`。

```bash
kubectl get objectstoragebucket,secret -n <namespace>
kubectl logs -n <namespace> deploy/<app-name> | grep storage
```

### 发布版本时 Pod 以退出码 137 重启

退出码 137 表示容器超过内存限制。Keygate 在内存中读取并签名发布文件，大文件可能超过 `128Mi`。从 Deployment 资源卡片提升内存限制，把 CPU 限制保持在 `500m` 或更高，然后重试发布。已验证的 32MiB 文件在 `128Mi` 限制下使用约 `49MiB` 内存。

### 文件操作期间 CPU 限流升高

`200m` CPU 候选方案在 32MiB 上传和发布期间达到 `12.9%` CFS 限流周期，高于 10% 验收上限。为 Keygate 容器使用 `500m` 或更高配置；已验证的 `500m` 方案在相同负载下为 `5.1%`，重启次数为 0。

### 匿名对象 URL 返回 403

桶为私有桶。使用许可证门控的下载端点或 Keygate 生成的预签名 URL。无签名原始请求返回 HTTP 403，符合私有桶策略的预期结果。

### 获取帮助

- [Keygate 官方文档](https://keygate.app/docs)
- [Keygate GitHub Issues](https://github.com/tabloy/keygate/issues)
- [Keygate Docker Compose 参考](https://github.com/tabloy/keygate/blob/v0.1.23/docker-compose.yml)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Keygate 使用 [GNU Affero General Public License v3.0](https://github.com/tabloy/keygate/blob/v0.1.23/LICENSE) 授权，并附带 Section 7(b) 的附加条款。界面中的 **"Powered by Keygate"** 署名需要保持可见。修改、分发或以网络服务方式提供该应用前，请阅读上游许可证和 NOTICE。
