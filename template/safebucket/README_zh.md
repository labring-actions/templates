# 在 Sealos 上部署和托管 Safebucket

Safebucket 是开源文件分享平台，浏览器通过预签名 URL 直接与 S3 兼容存储传输文件。本 Sealos 模板运行官方 Safebucket 0.9.3 镜像，配套 Sealos 私有对象存储桶、默认 SQLite 或可选 KubeBlocks PostgreSQL 16.4 集群、持久化数据卷、生成的 HTTPS 地址、预置管理员账号、审计日志和公开分享链接。

![Safebucket 官方文档截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/safebucket/website-screenshot.webp)

## 关于 Safebucket 托管

Safebucket 把 Go API、React Web 界面、后台任务和可插拔存储整合在一个应用容器中。桶元数据、用户、成员关系、分享链接、文件版本、评论和审计记录保存在 SQLite 或 PostgreSQL 中。文件字节保存在私有 S3 兼容桶中，浏览器通过限时预签名 URL 完成传输。

本模板创建 1 个 Safebucket StatefulSet、1 个私有 `ObjectStorageBucket`、1 个 1Gi 数据卷、1 个 ClusterIP Service、1 个根 HTTPS Ingress 和 1 个 Sealos App 入口。默认 SQLite 路径把数据库保存到 `/app/data/safebucket.db`。设置 `enable_postgres=true` 后会增加 1 个 KubeBlocks PostgreSQL 16.4 Cluster、RBAC 资源、数据库创建 Job、`wait-for-postgres` 初始化容器，并从生成的凭据 Secret 注入数据库连接。

模板在每次启动时用 `admin_email` 和 `admin_password` 输入预置管理员。本地邮箱密码认证默认开启，邮箱验证关闭，生成的 HTTPS 域名同时提供 Web 界面和 `/api/v1` API。默认内存限制为 `512Mi`，因为 Go 进程在冷启动阶段会分配高于稳态占用的内存峰值。

## 常见使用场景

- **团队文件交换**：创建共享桶，按 owner、contributor、viewer 角色邀请成员，并记录每次上传和下载的审计日志。
- **客户交付物**：发布带密码、过期日期和查看次数限制的分享链接，同时保持桶为私有状态。
- **个人云存储**：运行带文件夹、评论、版本历史、回收站保留和 MFA 的私有 S3 文件库。
- **合规证据留存**：保留上传、下载、分享、成员变更和管理操作的活动记录。
- **私有基础设施**：把元数据放在 Kubernetes 命名空间，把文件字节放在 Sealos 对象存储，只暴露应用域名。

## Safebucket 托管依赖

模板提供 Safebucket 应用、私有对象存储桶、持久化数据卷、Service、Ingress 和 App 入口。PostgreSQL 路径还提供 KubeBlocks Cluster、对应 RBAC 资源、数据库初始化 Job 和凭据注入。你需要在 Sealos 中准备一个命名空间，配额至少覆盖 1 个应用 Pod、1 个 1Gi 卷，以及选用 PostgreSQL 时 1 个 PostgreSQL Pod 和 1 个 1Gi 卷。

浏览器需要访问 Sealos 对象存储 API 域名 `https://objectstorageapi.<region>.<Sealos 域名>`，预签名上传和下载才能完成。应用 Pod 使用集群内 S3 端点 `object-storage.objectstorage-system.svc.cluster.local`。任一链路被网络策略阻断时，登录和元数据页面仍可使用，文件传输会失败。

本地认证默认开启。OIDC 和 LDAP 提供商在上游受支持，本模板保持关闭。邮件邀请和密码重置依赖上游 notifier，本模板把它设置为 filesystem 提供商，因此通知写入 `/app/data/notifications`，邮件通过 SMTP 发送的路径保持关闭。

### 部署依赖

- [Safebucket 官方文档](https://docs.safebucket.io/) - 产品概览、架构和部署指南
- [Safebucket 功能列表](https://docs.safebucket.io/features) - 桶、分享、审计日志、MFA 和存储功能
- [Local Lite 部署指南](https://docs.safebucket.io/getting-started/local-lite-deployment) - 上游 SQLite 与 RustFS 快速部署拓扑
- [配置参考](https://docs.safebucket.io/configuration/environment-variables) - 应用、数据库、存储、缓存、事件和通知变量
- [PostgreSQL 提供商](https://docs.safebucket.io/configuration/database-providers/postgres) - 托管 PostgreSQL 连接配置
- [SQLite 提供商](https://docs.safebucket.io/configuration/database-providers/sqlite) - 内置数据库配置
- [通用 S3 提供商](https://docs.safebucket.io/configuration/storage-providers/generic-s3) - S3 兼容端点、桶、区域和 path-style 配置
- [认证指南](https://docs.safebucket.io/configuration/authentication) - 本地管理员创建、OIDC、LDAP、角色和会话
- [API 参考](https://docs.safebucket.io/api/safebucket-api) - 桶、文件、分享、用户和活动 REST API
- [Safebucket GitHub 仓库](https://github.com/safebucket/safebucket) - 源码、发行版、Issues 和镜像构建
- [Safebucket v0.9.3 发行版](https://github.com/safebucket/safebucket/releases/tag/v0.9.3) - 本模板使用的发行说明和资产
- [官方 Lite Docker Compose 文件](https://github.com/safebucket/safebucket/blob/v0.9.3/deployments/local/lite/docker-compose.yml) - SQLite、RustFS 和桶初始化拓扑参考
- [Safebucket 容器镜像](https://github.com/safebucket/safebucket/pkgs/container/safebucket) - 发布的 GHCR 镜像和标签

## 实现细节

**架构组件：**

- **Safebucket StatefulSet**：1 个副本和 1 个主容器，运行固定 digest 的 Safebucket 0.9.3 镜像，容器端口为 `8080`。
- **应用进程**：提供 React 单页应用、`/api/v1` REST API、本地认证、桶和分享管理、预签名 URL 生成、outbox worker、通知 worker、回收站清理和垃圾回收。
- **私有对象存储桶**：1 个名为 `<app-name>-private`、`policy: private` 的 `ObjectStorageBucket`，保存全部上传对象和文件版本。
- **对象存储凭据**：应用从 `object-storage-key-<service-account>-<app-name>-private` 读取桶名，从 `object-storage-key` Secret 读取 access key、secret key 和外部端点。
- **应用数据卷**：1 个 1Gi ReadWriteOnce 卷挂载到 `/app/data`。SQLite 模式保存 `safebucket.db`，两种模式都保存通知和活动文件。
- **可选 PostgreSQL Cluster**：KubeBlocks `postgresql` Cluster，版本 `postgresql-16.4.0`，1 个副本、1Gi ReadWriteOnce 数据卷和 `Noop` 切换策略。
- **PostgreSQL RBAC**：为 KubeBlocks provider 配置独立 ServiceAccount、Role 和 RoleBinding。
- **`pg-init` Job**：等待 PostgreSQL 就绪，使用生成的凭据 Secret 连接数据库，并在 `safebucket` 数据库不存在时创建它。
- **`wait-for-postgres` 初始化容器**：使用 `postgres:16.4-alpine`，等待针对 `safebucket` 数据库的 `SELECT 1` 成功后再启动应用容器。
- **Service**：ClusterIP Service 把 `80` 端口映射到名为 `http` 的 `8080` 容器端口。
- **Ingress**：根 `Prefix /` 路由发布 `https://<app_host>.<Sealos 域名>`，启用 TLS、`32m` 请求体上限、64k 代理缓冲、300 秒读写超时和静态资源 30 天缓存。
- **Sealos App 入口**：1 个 `app.sealos.io/v1` link 资源，从 Sealos 桌面和启动台打开生成的公网 HTTPS 地址。
- **安全上下文**：Pod 以 UID/GID `65532` 运行，启用 `RuntimeDefault` seccomp，禁止提权，丢弃全部 Linux capabilities，并关闭 ServiceAccount token 挂载。

**配置：**

- **镜像**：`ghcr.io/safebucket/safebucket:0.9.3@sha256:d6687abe2eb32dcabccc4a4612995d03113b4cbd813ea6a845078fed87df7dc4`
- **端口**：容器 `8080`，Service `80/tcp`，根 Ingress 提供公网 HTTPS
- **公网 URL 变量**：`APP__API_URL`、`APP__WEB_URL` 和 `APP__ALLOWED_ORIGINS` 都使用 `https://<app_host>.<Sealos 域名>`
- **代理信任**：`APP__TRUSTED_PROXIES=10.0.0.0/8,172.16.0.0/12,192.168.0.0/16` 覆盖集群和 Service 网段
- **管理员输入**：`admin_email` 默认 `admin@safebucket.io`；`admin_password` 为必填项，没有默认值。两个值会在每次重启时应用到预置管理员账号。
- **会话与 MFA 密钥**：`APP__TOKEN_SECRET` 使用 64 字符随机值；`APP__MFA_ENCRYPTION_KEY` 使用 32 字符随机值；`APP__MFA_REQUIRED=false`
- **认证提供商**：`AUTH__PROVIDERS__KEYS=local`，本地提供商名称为 `local`、类型为 `local`，并允许分享
- **默认数据库**：`DATABASE__TYPE=sqlite`，`DATABASE__SQLITE__PATH=/app/data/safebucket.db`
- **托管数据库选项**：`enable_postgres=true` 时设置 `DATABASE__TYPE=postgres`，并从 `<app-name>-pg-conn-credential` 读取 host、port、user、password 和数据库名；数据库名为 `safebucket`
- **对象存储接线**：`STORAGE__TYPE=s3`，启用 path-style，区域为 `us-east-1`，内部端点为 `object-storage.objectstorage-system.svc.cluster.local`，外部端点来自对象存储 Secret
- **传输模型**：带认证的上传和下载使用 15 分钟有效期的预签名 URL，文件字节绕过应用 Pod
- **上传上限**：`APP__MAX_UPLOAD_SIZE=53687091200` 字节（50GiB）；Ingress 为元数据和普通 API 请求允许 32Mi 请求体
- **保留策略**：`APP__TRASH_RETENTION_DAYS=7`；回收站清理和存储垃圾回收每 900 秒运行一次
- **配套提供商**：`CACHE__TYPE=memory`、`EVENTS__TYPE=memory`、`NOTIFIER__TYPE=filesystem`、`ACTIVITY__TYPE=filesystem`
- **数据路径**：`/app/data/notifications` 保存通知文件，`/app/data/activity` 保存活动记录；SQLite 额外使用 `/app/data/safebucket.db`
- **运行时参数**：`GOGC=50`、`APP__LOG_LEVEL=info`、`TZ=Asia/Shanghai`
- **健康检查**：startup、readiness、liveness 均请求 `/`；startup 最长 5 分钟，readiness 每 10 秒，liveness 每 20 秒
- **首次启动**：应用执行 Goose 迁移到 schema 版本 18，预置管理员，启动 outbox 和通知 worker，然后监听 `8080`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Safebucket | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| `wait-for-postgres` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |

Sealos 线上验证覆盖管理员登录、创建桶、86,016 字节预签名上传、字节一致的下载、匿名分享链接下载、桶/上传/下载/分享事件审计日志、匿名 S3 请求返回 HTTP 403，以及 Pod 重建后桶、文件和分享仍然保留。60 秒采样中，SQLite 模式占用 `2-3m` CPU 和 `106Mi` 内存，PostgreSQL 模式占用 `3m` CPU 和 `230-231Mi` 内存，PostgreSQL 占用 `6-7m` CPU 和 `126Mi` 内存。`128Mi` 和 `256Mi` 内存限制在冷启动阶段都触发 `OOMKilled`，退出码为 137，因此 `512Mi` 是最低可通过档位。`500m` CPU 限制是 Sealos 对主容器的阶梯下限，采样占用低于该限制的 1%。

## 为什么在 Sealos 上部署 Safebucket？

- **一键文件平台**：通过一个模板创建应用、私有桶、持久化卷、Service、HTTPS 路由和桌面入口。
- **直连对象存储传输**：应用 Pod 专注元数据和访问控制，浏览器传输使用预签名 URL。
- **托管数据库选择**：用同一模板从内置 SQLite 起步，或增加 KubeBlocks PostgreSQL 集群。
- **默认私有**：桶保持私有，未签名 S3 请求被拒绝，公开访问通过显式分享链接开放。
- **持久化元数据**：Pod 重建后保留用户、桶、分享、版本、评论和审计状态。
- **Kubernetes 运维**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、事件、卷和资源卡。
- **按量计费容量**：从 `50m` CPU 请求和 `512Mi` 内存限制起步，按团队规模和审计流量提高限制。
- **命名空间隔离**：把应用元数据、数据库状态和对象存储凭据放在独立命名空间中。

## 部署指南

1. 打开 [Safebucket 模板](https://sealos.io/products/app-store/safebucket)，点击 **Deploy Now**。
2. 保留生成的应用名称和公网域名。设置 `admin_email` 和 `admin_password`；`enable_postgres=false` 使用 SQLite，`true` 使用 KubeBlocks PostgreSQL。
3. 提交部署。典型 SQLite 部署耗时 2-3 分钟；PostgreSQL 路径在集群和数据库 Job 完成前通常需要 2-4 分钟。
4. 等待 Safebucket Pod 变为 `1/1 Running`。PostgreSQL 路径还需要等待 Cluster 变为 `Running`，`<app-name>-pg-init` Job 变为 `Completed`。
5. 打开公网 HTTPS 地址，登录页面位于 `/auth/login`。
6. 使用配置的管理员邮箱和密码登录。首页为 Home 仪表盘，包含 Quick Start、Recent Activity 和 Statistics 卡片。
7. 创建桶、上传文件并创建分享链接。部署完成后可在 Canvas 中查看 StatefulSet、卷、数据库、Job 和 Ingress。
8. 审计和通知文件接近 1Gi 前扩展 `/app/data` 卷。启用托管数据库后同步扩展 PostgreSQL 数据卷。

## 登录与访问

入口地址为 `https://<app_host>.<Sealos 域名>/auth/login`。用户名来自 `admin_email` 输入，默认 `admin@safebucket.io`。密码来自必填的 `admin_password` 输入，由部署者设置。Safebucket 在启动时创建该管理员账号并授予 `admin` 角色，每次重启都会重新应用配置的密码。

首次登录步骤：

1. 打开公网 HTTPS 地址，等待 Safebucket 登录页面加载。
2. 输入模板输入项中的管理员邮箱和密码。
3. 提交表单。浏览器保存安全、HTTP-only 会话 Cookie，并跳转到 Home 仪表盘。
4. 打开 **Administration -> Dashboard**、**Users**、**Buckets**、**Activity** 和 **Settings**，确认管理视图可用。

密码恢复使用同一输入协调路径。在模板或工作负载配置中修改 `admin_password`，重启 StatefulSet，然后用新密码登录。Sealos 验证在运行中的 PostgreSQL 部署上修改密码，新密码返回 HTTP 200，旧密码返回 HTTP 401，随后恢复了原始值。`/auth/reset-password` 页面存在，邮件投递依赖 SMTP notifier；本模板使用 filesystem notifier，因此部署时的管理员输入是可靠的恢复路径。

MFA 通过 TOTP 提供。模板生成 `APP__MFA_ENCRYPTION_KEY`，并设置 `APP__MFA_REQUIRED=false`，每个用户可在账号设置中注册设备。会话由服务端跟踪，退出登录或撤销会话会在下一次请求生效。

## 使用 Safebucket

- **Home**：展示最近活动、Quick Start 步骤、文件总数和桶总数。
- **Buckets**：用名称和可选描述创建桶，打开 Files、Activity、Trash、Members、Share links 和 Settings 标签页，并管理基于角色的成员关系。
- **Files**：通过预签名 `PUT` 上传，通过预签名 `GET` 下载，创建文件夹、预览支持的文件类型、恢复版本、添加评论，并把文件移入回收站。
- **Share links**：用 Quick Share 分享选定文件、文件夹或整个桶。可设置名称、自定义路径、过期日期、查看次数限制和密码。任何持有链接的人都能访问分享内容，无需 Sealos 账号。
- **Activity**：查看桶级和平台级事件，包括创建桶、上传、下载、创建分享和分享下载。
- **Administration**：查看平台仪表盘、全部用户、全部桶、全局活动和应用设置。
- **账号安全**：注册 TOTP MFA、查看活跃会话、撤销其他会话并修改账号信息。

验证使用的分享流程创建了 `/shares/qa-share` 自定义路径，在无会话状态加载分享页面，通过 `/api/v1/shares/qa-share/` 列出分享文件，申请预签名下载 URL，并下载到 SHA-256 与上传文件一致的对象。

## 存储与数据库

私有对象存储桶保存文件字节和全部文件版本。数据库保存用户、桶、成员关系、文件元数据、分享链接、评论、会话和审计记录。备份时把数据库和桶放在同一时间点；只有数据库备份会丢失文件内容，只有桶备份会丢失名称、所有权和分享定义。

SQLite 模式把数据库保存在 `/app/data` 卷上。需要一致性快照时，把 StatefulSet 缩容到 0，对卷和私有桶做快照，再扩容到 1。PostgreSQL 模式把元数据保存在 KubeBlocks Cluster 中，把通知和活动文件保存在 `/app/data`。可用逻辑导出保存数据库，并在同一时间点快照桶：

```bash
kubectl exec -n <namespace> <postgres-pod> -- sh -c \
  'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h 127.0.0.1 -U "$POSTGRES_USER" safebucket' \
  > safebucket.sql
```

模板把通知保存在 `/app/data/notifications`，把活动记录保存在 `/app/data/activity`。两种数据库模式下，1Gi 应用卷都覆盖这些文件。文件内容增长发生在 Sealos 对象存储中，独立于应用卷大小。

## 扩缩容

模板运行 1 个 Safebucket 副本。SQLite 模式需要 ReadWriteOnce `/app/data` 卷上的单写入者。PostgreSQL 模式仍会把通知和活动文件写入 ReadWriteOnce 卷，因此验证后的部署保持 1 个副本。水平扩容需要共享的活动与通知存储以及外部数据库，上游 provider 体系支持这种设计。

垂直扩容通过工作负载资源卡完成。验证配置使用 `50m` CPU 请求、`500m` CPU 限制、`51Mi` 内存请求和 `512Mi` 内存限制。大团队可把 CPU 限制提高到 `1` 或 `2`，审计量、并发 API 流量或 PostgreSQL 连接缓冲增加时可把内存提高到 `1024Mi`。内存限制保持在 `512Mi` 以上，更低档位会在冷启动阶段失败。

从 StatefulSet 卷声明或 Sealos 卷资源卡扩展 `/app/data` 卷。元数据数据库增长时扩展 PostgreSQL 数据卷。对象存储独立增长，桶容量可远超 1Gi 应用卷。

## 故障排查

### Pod 进入 CrashLoopBackOff 且退出码为 137

冷启动阶段的退出码 137 表示容器超过内存限制。Safebucket 的 Go 进程会在稳态占用之上产生启动峰值；验证中 `128Mi` 和 `256Mi` 限制都触发 `OOMKilled`。把内存限制设为 `512Mi` 并重启 StatefulSet。

```bash
kubectl describe pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 --previous
```

### PostgreSQL 路径在应用启动前停滞

检查 Cluster 状态、`pg-init` Job、`wait-for-postgres` 初始化容器和 `<app-name>-pg-conn-credential` Secret。PostgreSQL 接受连接后，Job 会创建 `safebucket` 数据库。Secret 缺失或 Cluster 停留在 `Creating` 会让应用 Pod 一直处于 `Init`。

```bash
kubectl get cluster,job,pod,secret -n <namespace>
kubectl logs -n <namespace> job/<app-name>-pg-init
```

### 界面可用而上传或下载失败

确认 `ObjectStorageBucket` 存在，`object-storage-key` 和桶专属 Secret 都存在，并确认浏览器能访问 Sealos 对象存储 API 域名 `https://objectstorageapi.<region>.<Sealos 域名>`。预签名 URL 使用 Secret 中的外部端点。私有桶对未签名请求返回 HTTP 403；通过应用或分享链接获取带签名 URL。

```bash
kubectl get objectstoragebucket,secret -n <namespace>
kubectl logs -n <namespace> <app-name>-0 --since=10m
```

### 管理员密码失效

预置管理员密码会在每次重启时跟随 `admin_password` 输入。修改输入或 `APP__ADMIN_PASSWORD` 环境变量，等待 rollout 完成，然后用 `admin_email` 中的准确邮箱重试。新值生效后，旧密码返回 HTTP 401。

### 分享链接返回 403 或空白页

在 **Share links** 中检查分享名称、过期日期、查看次数限制和密码设置。浏览器使用 `/shares/<id>` 公共页面，API 使用 `/api/v1/shares/<id>/`。分享 API 为公开接口；桶 API 仍需要已认证会话。

### 获取帮助

- [Safebucket 官方文档](https://docs.safebucket.io/)
- [Safebucket 配置参考](https://docs.safebucket.io/configuration/environment-variables)
- [Safebucket GitHub Issues](https://github.com/safebucket/safebucket/issues)
- [Safebucket GitHub Discussions](https://github.com/safebucket/safebucket/discussions)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Safebucket 采用 [Apache License 2.0](https://github.com/safebucket/safebucket/blob/v0.9.3/LICENSE) 发布。本 Sealos 模板采用 templates 仓库许可证。
