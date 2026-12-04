# 在 Sealos 上部署和托管 Password Pusher

Password Pusher 是一个开源敏感信息分享工具，可以通过加密链接发送密码、文本、文件和 URL，并按访问次数或有效期自动失效。这个 Sealos 模板运行 Password Pusher 2.18.2，使用单个 StatefulSet 部署 SQLite、后台任务、持久化上传卷、自动创建的管理员账户和公网 HTTPS 入口。

![Password Pusher 安全自毁链接](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/passwordpusher/website-screenshot.webp)

## 关于 Password Pusher 托管

Password Pusher 使用 AES-256-GCM 加密存储敏感数据。发送者创建 Push，设置访问次数和有效期，可以添加访问口令，然后分享生成的链接。接收者访问链接获取内容，达到设定限制后再次访问会看到过期页面。

这个模板运行官方 `pglombardo/pwpush` 镜像，在同一个 Pod 中包含 Rails 应用、内置 Thruster HTTP 代理、Solid Queue 后台处理和本地文件存储。数据保存在挂载到 `/opt/PasswordPusher/storage` 的 1Gi ReadWriteOnce 卷中，包括 SQLite 数据库和上传文件。

部署支持匿名 Push、登录后的文件 Push、URL Push、二维码 Push、访问口令、按时间过期、按次数过期、管理后台和 API v2 Token。管理员账户在首次启动时根据 `admin_email` 和 `admin_password` 输入创建。

## 常见使用场景

- **凭据交付**：通过临时链接发送数据库密码、API Key 或账户凭据，减少敏感信息留在聊天和邮件历史中的时间。
- **安全文件传输**：分享配置文件、证书或文档，并设置下载次数和有效期。
- **客户与员工入职**：为新员工、承包商或客户提供短期访问链接，通过自动过期收回访问权。
- **支持与运维流程**：传递恢复码或临时密钥，同时保留访问审计。
- **内部团队共享**：为团队提供统一的敏感信息交换入口和过期策略。
- **自动化交付**：通过 API v2 在 CI、脚本和内部工具中创建并跟踪 Push。

## Password Pusher 托管依赖

这个部署需要至少 1Gi 内存、1Gi 持久化存储的 Sealos 工作空间，以及访问 Docker Hub 拉取固定镜像的网络。Ingress、TLS 证书、公网域名、Service 和 App 入口由模板创建。

SQLite 和本地文件存储随 StatefulSet 一起部署，核心 Push、文件、访问口令、过期、管理和 API 功能可以独立运行。需要密码重置邮件或通知邮件时，可以在上游应用中配置 SMTP。

### 部署依赖

- [Password Pusher 官方网站](https://pwpush.com/) - 产品介绍、托管服务和功能概览
- [Password Pusher 安装指南](https://docs.pwpush.com/docs/installation/) - 官方 Docker 和自托管说明
- [Password Pusher 文档](https://docs.pwpush.com/) - 配置、安全、管理和 API 指南
- [Password Pusher 仓库](https://github.com/pglombardo/PasswordPusher) - 源代码、版本和问题跟踪
- [Password Pusher 容器镜像](https://hub.docker.com/r/pglombardo/pwpush) - 模板使用的官方 Docker Hub 镜像
- [Kubernetes 部署指南](https://docs.pwpush.com/docs/self-hosted-kubernetes/) - 上游 Kubernetes、Helm 和 Service 端口说明
- [应用加密指南](https://docs.pwpush.com/docs/application-encryption/) - `PWPUSH_MASTER_KEY`、`SECRET_KEY_BASE` 和密钥轮换说明
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维文档

## 实现细节

**架构组件：**

- **Password Pusher StatefulSet**：一个副本运行固定版本的 `pglombardo/pwpush` 镜像，在 `5100` 端口启动 Thruster，在 `5101` 端口启动 Puma，同时运行 Rails Web 应用和 Solid Queue 后台任务。
- **`bootstrap-admin` 初始化容器**：执行 `bin/rails db:prepare`，只在用户表为空时创建并确认管理员；Pod 重启后保留已有管理员。
- **持久数据卷**：一个 1Gi ReadWriteOnce 卷挂载到 `/opt/PasswordPusher/storage`，保存 SQLite 数据库、上传文件和其他应用状态。
- **Service**：ClusterIP Service 监听 `80` 端口，转发到容器的 Thruster 端口 `5100`。
- **Ingress**：使用生成域名的根路径 HTTPS Ingress，配置 `32m` 请求体上限、300 秒代理超时、大请求头缓冲区和静态资源缓存。
- **App 入口**：从 Sealos 桌面打开生成的 Password Pusher 地址。
- **自动加密密钥**：`SECRET_KEY_BASE` 使用 64 个随机字符；`PWPUSH_MASTER_KEY` 使用模板默认值生成的 64 位十六进制字符串。
- **输入驱动管理员**：`admin_email` 和 `admin_password` 用于初始化首个管理员账户。

**配置：**

- **应用镜像**：`docker.io/pglombardo/pwpush@sha256:0d02fb48d2a7a1876b6787b16abc91440619e3de36b53f3c87fed88afdda0f3a`，运行 Password Pusher `2.18.2`
- **端口**：Thruster 监听 `5100`，Puma 监听 `5101`，Service 发布 `80`，Ingress 为生成域名提供 HTTPS
- **公网 URL 设置**：`PWP__HOST_DOMAIN`、`PWP__OVERRIDE_BASE_URL` 和 `PWP__ALLOWED_HOSTS` 使用生成的 Sealos 域名；`PWP__HOST_PROTOCOL=https`，`PWP__SECURE_COOKIES=true`
- **持久化**：`PWP__FILES__STORAGE=local`，上传文件写入 `/opt/PasswordPusher/storage`；SQLite 数据库共用这个 1Gi 卷
- **Push 功能**：`PWP__ALLOW_ANONYMOUS=true`、`PWP__ENABLE_URL_PUSHES=true`、`PWP__ENABLE_FILE_PUSHES=true` 和 `PWP__ENABLE_QR_PUSHES=true`
- **管理员输入**：`admin_email` 默认为 `admin@example.com`；`admin_password` 为必填项，支持至少 10 个字符的密码
- **首次启动**：初始化容器准备数据库，在没有任何用户时创建管理员，并完成确认和管理员标记
- **健康检查**：Startup、readiness 和 liveness 探针访问 `5100` 端口的 `/up`，并在 `Host` 头中携带生成的公网域名，以便 Rails 主机授权接受请求
- **时区与日志**：`TZ=Asia/Shanghai`、`PWP__LOG_TO_STDOUT=true`，并通过 `PWP__CHECK_FOR_UPDATES=false` 关闭更新检查
- **运行时安全**：UID/GID `1000`、`runAsNonRoot`、`fsGroup: 1000`、`OnRootMismatch`，禁止提权、移除全部 Linux capabilities，并启用 `RuntimeDefault` seccomp 配置
- **Ingress 请求限制**：`nginx.ingress.kubernetes.io/proxy-body-size: 32m`；文件 Push 需要更大请求体时可以提高这个值

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Password Pusher | 100m | 1 | 102Mi | 1024Mi | 1Gi 数据 |
| bootstrap-admin | 100m | 1 | 102Mi | 1024Mi | 1Gi 共享 |

最终实例达到 Ready，重启次数为零，并通过匿名文本、登录文件、访问口令、次数过期、时间过期、API Token 和 Pod 替换检查。在 53 秒内以约 0.9 次/秒发送 48 个请求，全部返回 HTTP 200；内存保持在 412-413Mi，早期功能测试和短时突发的 CPU 峰值约为 176m。

## 为什么在 Sealos 上部署 Password Pusher？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将部署、网络、存储和运维整合在一个界面中。在 Sealos 上部署 Password Pusher 可以获得：

- **一键私有分享平台**：从单个模板创建应用、SQLite 存储、Service、HTTPS 入口和 App 入口。
- **自动 HTTPS**：通过托管域名和 TLS 证书发布加密分享链接。
- **持久化敏感数据状态**：用户账户、Push、审计记录和上传文件在 Pod 替换后保留。
- **自动加密密钥**：首次启动即使用独立的会话密钥和负载加密密钥。
- **资源可视化**：在 Canvas 或 Sealos AI 对话框中检查 Pod、日志、事件和资源卡片。
- **按量扩缩容**：使用量、文件体积和保存时间增长时，调整 CPU、内存和持久存储。

## 部署指南

1. 打开 [Password Pusher 模板](https://sealos.io/products/app-store/passwordpusher)，点击 **Deploy Now**。
2. 输入管理员邮箱和至少 10 个字符的密码，检查生成的应用名称和公网域名，然后提交部署。
3. 等待 StatefulSet 就绪，通常需要 2-3 分钟，期间会拉取镜像并初始化数据库。
4. 打开生成的 URL，选择 **Log In**，在 `/users/sign_in` 使用配置的管理员邮箱和密码登录。
5. 打开 `/admin`，确认账户可以访问 Administration Center。
6. 选择 **Pushes → New** 或打开 `/p/new`，输入敏感内容，设置访问次数和有效期，可以添加访问口令。
7. 创建 Push，复制生成的链接，并在无痕浏览器中打开，确认内容展示和过期行为。
8. 重新登录后使用文件 Push 表单，完成一次文件上传和下载验证。

### 登录与访问

管理员账户在首次启动时根据 `admin_email` 和 `admin_password` 创建，密码至少需要 10 个字符。初始化容器仅在数据库没有任何用户时应用这些输入，后续修改模板输入会保留已有账户和密码。

在 `https://<生成域名>/users/sign_in` 登录，然后打开 `https://<生成域名>/admin`。`/admin` 提供用户、Push、任务和应用设置的数据库管理能力，请把管理员凭据保存在密码管理器中，并只授予可信运维人员访问权。

这个模板通过管理员输入提供首次访问方式。需要密码重置邮件或通知邮件时，可以在上游应用配置 SMTP。需要恢复时，可以按照上游 Administration Dashboard 文档中的控制台命令创建或提升管理员，再通过组织内部的控制台流程设置新密码。使用新的持久卷部署时，模板会根据输入重新创建管理员。

### 匿名与登录 Push

打开 `/p/new` 可以在未登录状态下创建文本或密码 Push。表单支持设置内容、访问次数、有效期和可选访问口令。生成的链接在首次允许访问时显示内容，达到访问次数限制后显示过期页面。

创建包含附件的 Push 前先登录。文件 Push 支持多个附件，并使用持久化卷进行本地存储。Push 处于有效状态时可以继续下载文件，达到设置的时间或次数限制后访问会失效。

### API v2 与审计访问

在登录后的账户设置中创建 API Token，然后通过 Bearer Token 认证。模板已验证版本、活跃 Push、创建和审计接口：

```bash
curl https://<生成域名>/api/v2/version
curl -H "Authorization: Bearer <api-token>" https://<生成域名>/api/v2/pushes/active.json
```

通过 API 创建的 Push 使用与浏览器表单相同的访问次数和有效期规则。审计接口可以按 Push Token 读取访问记录，管理后台提供更完整的数据查看能力。

### 存储与备份

`/opt/PasswordPusher/storage` 的 1Gi 卷保存 SQLite 数据库和本地附件。升级、轮换密钥或调整存储前应备份整个卷。需要一致备份时，停止 StatefulSet 后复制卷，或使用同时覆盖数据库和附件的存储快照。

`PWPUSH_MASTER_KEY` 用于加密 Push 负载。请把这个自动生成的密钥与数据卷一起保存，并在重启和恢复时保持一致。使用不同的主密钥恢复数据库后，既有加密内容无法读取。

## 扩缩容

这个模板运行一个 Password Pusher 副本。SQLite 使用单机写入，上传文件位于一个 ReadWriteOnce 卷，多副本会产生不一致状态。支持的扩展方式是垂直扩缩容：并发用户、API 流量、文件上传或后台任务增加时，提高 CPU 和内存限制。

附件或数据库增长接近 1Gi 上限时，可以在 Sealos 应用资源视图中扩展持久卷。卷需要在部署生命周期内保持绑定；删除实例会同时删除 PVC，以及全部用户、Push、审计记录和文件。

需要水平扩展时，可以把 SQLite 替换为 PostgreSQL，把文件存储迁移到共享 S3 兼容后端，并使用自定义多副本部署，让所有副本共享相同的 `PWPUSH_MASTER_KEY` 和 `SECRET_KEY_BASE`。

## 故障排查

### 创建 Push 返回 HTTP 500 和主密钥错误

日志出现 `Lockbox::Error: Master key must be 32 bytes (64 hex digits)` 时，`PWPUSH_MASTER_KEY` 需要正好 64 位十六进制字符。保留模板生成的默认值，或提供合法的 64 位十六进制字符。已有数据存在后修改密钥会导致既往内容无法读取。

### 初始管理员无法登录

使用部署时设置的 `admin_email` 和 `admin_password`。这些输入用于初始化空数据库，后续修改模板输入会保留已有用户。请在 `/users/sign_in` 确认邮箱，并参考 [上游 Administration Dashboard 文档](https://docs.pwpush.com/docs/admin-dashboard/) 中的控制台命令创建或提升管理员。

### 修改公网域名后 Pod 处于未就绪状态

Rails 主机白名单和 HTTP 探针共用生成的公网域名。修改 `app_host` 时，需要同时更新 `PWP__HOST_DOMAIN`、`PWP__OVERRIDE_BASE_URL`、`PWP__ALLOWED_HOSTS`、探针 `Host` 头和 Ingress 域名。主机不匹配会导致 `/up` 探针失败或返回主机授权错误。

### 大型文件 Push 失败

Ingress 当前接受最大 `32m` 的请求体。需要上传更大文件时，提高 `nginx.ingress.kubernetes.io/proxy-body-size`，并确认 1Gi 卷有足够剩余空间。超大文件还需要适当延长 Thruster 的读写超时。

### 自动化请求返回 HTTP 429

Password Pusher 启用了请求频率保护。来自同一自动化客户端的短时突发请求可能在被应用处理前返回 HTTP 429。降低请求速率、增加带退避的重试，或在上游 Rack::Attack 配置中为受控客户端调整阈值。

### Pod 无法写入数据卷

容器使用 UID/GID `1000`，卷配置 `fsGroup: 1000` 和 `OnRootMismatch`。确认 PVC 状态为 `Bound`，并移除阻止 `/opt/PasswordPusher/storage` 写入的手动属主或权限覆盖。

### 高负载时 Pod 发生 OOM

文件上传、后台任务和 Rails 请求共享 1Gi 内存限制。从资源卡片提高内存限制，并保持一个副本。卷状态正常且内存持续紧张时，可以提升到更大的垂直资源档位。

### 获取帮助

- [Password Pusher 安装文档](https://docs.pwpush.com/docs/installation/)
- [Password Pusher Administration Dashboard](https://docs.pwpush.com/docs/admin-dashboard/)
- [Password Pusher API v2 文档](https://docs.pwpush.com/docs/api-v2/)
- [Password Pusher GitHub Issues](https://github.com/pglombardo/PasswordPusher/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Password Pusher 使用 [Apache License 2.0](https://github.com/pglombardo/PasswordPusher/blob/master/LICENSE)。这个 Sealos 模板是独立部署定义，并遵循 templates 仓库许可证。
