# 在 Sealos 上部署和托管 PicPeak

PicPeak 是面向摄影师和活动团队的开源自托管照片与视频图库平台。本 Sealos 模板运行官方 PicPeak 一体化镜像，提供密码保护、限时客户图库、客户上传、品牌定制、数据分析，默认使用 SQLite 和本地存储，也可选用 KubeBlocks PostgreSQL 16.4 集群与 Sealos 私有对象存储桶，并配套持久化数据卷、自动生成的 HTTPS 地址和预置管理员账号。

![PicPeak 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/picpeak/website-screenshot.webp)

## 关于 PicPeak 托管

PicPeak 把 Web 界面、Node.js API、后台媒体任务和存储集成整合在一个一体化容器中。图库、客户、照片、过期规则、品牌和分析元数据保存在 SQLite 或 PostgreSQL 中。照片原图、缩略图、下载归档、日志和内置备份保存在持久化 `/data` 卷中；启用对象存储后，照片字节会迁移到私有 S3 兼容桶。

本模板创建 1 个 PicPeak StatefulSet、1 个 1Gi ReadWriteOnce 数据卷、1 个 ClusterIP Service、1 个根 HTTPS Ingress 和 1 个 Sealos App 入口。默认部署使用 SQLite 和本地存储。设置 `enable_postgres=true` 后会增加 1 个 KubeBlocks PostgreSQL 16.4 Cluster、对应 RBAC 资源、数据库创建 Job 和 `wait-for-postgres` 初始化容器。设置 `enable_s3_storage=true` 后会增加 1 个私有 `ObjectStorageBucket`，并把应用存储后端从本地文件切换为 S3。

当数据库没有管理员时，模板会用 `admin_email` 和 `admin_password` 输入创建超级管理员。PicPeak 要求首次登录后立即修改该密码。生成的 HTTPS 域名同时提供公开图库页面和 `/admin` 管理控制台。

## 常见使用场景

- **客户照片交付**：为婚礼、人像、活动和商业拍摄发布带密码、带过期时间的客户图库。
- **活动选片**：让客户浏览、收藏、评论和下载选片，同时由摄影师保留原图。
- **访客上传**：从客户或活动参与者收集照片，无需开放管理控制台权限。
- **白标工作室门户**：在客户界面应用自定义品牌、字体、颜色、邮件模板和公开落地页。
- **私有媒体基础设施**：把元数据留在 Kubernetes 命名空间，把原图存入持久化 Sealos 卷或私有对象存储桶。

## PicPeak 托管依赖

模板提供 PicPeak 应用、持久化数据卷、Service、HTTPS Ingress 和 App 入口。PostgreSQL 选项还提供 KubeBlocks Cluster、对应 RBAC 资源、`pg-init` Job 和凭据注入。对象存储选项提供私有桶和桶专属凭据。你需要在 Sealos 中准备一个命名空间，配额至少覆盖 1 个应用 Pod 和 1 个 1Gi 卷；启用 `enable_postgres=true` 时还需要 1 个 PostgreSQL Pod 和 1 个 1Gi 卷。

PostgreSQL 模式下，PicPeak 容器需要访问 `5432` 端口的 PostgreSQL Service。S3 模式下，容器和浏览器都使用 `object-storage-key` Secret 中的公网对象存储端点；PicPeak 的生产 SSRF 策略会拒绝私有或集群内 S3 端点。桶保持私有，未签名对象请求返回 HTTP 403。

模板不配置 SMTP。PicPeak 在无外发邮件时仍可正常使用，管理员可以稍后在 **Admin -> Settings -> Email** 中配置 SMTP。图库密码、客户访问和下载不依赖邮件投递。

### 部署依赖

- [PicPeak 官网](https://www.picpeak.app) - 产品概览、功能演示和在线 Demo
- [PicPeak 官方文档](https://docs.picpeak.app) - 部署、管理、API、备份和功能指南
- [首次登录指南](https://docs.picpeak.app/getting-started/first-login) - 上游 setup token 和管理员引导流程
- [单容器部署指南](https://docs.picpeak.app/deployment/single-container) - 一体化镜像卷布局、环境变量、PostgreSQL、HTTPS 和 NAS 说明
- [存储后端指南](https://docs.picpeak.app/features/storage-backends) - 本地和 S3 兼容存储配置
- [备份与恢复指南](https://docs.picpeak.app/guides/backup-restore) - 数据库、媒体和清单密钥备份说明
- [PicPeak GitHub 仓库](https://github.com/PicPeak/picpeak) - 源码、Issues、发行版和容器定义
- [PicPeak v3.212.4 发行版](https://github.com/PicPeak/picpeak/releases/tag/v3.212.4) - 本模板使用的版本
- [生产 Docker Compose 文件](https://github.com/PicPeak/picpeak/blob/v3.212.4/docker-compose.production.yml) - 上游 PostgreSQL、Redis、前端、后端和备份拓扑
- [一体化容器镜像](https://github.com/PicPeak/picpeak/pkgs/container/picpeak%2Faio) - 本模板使用的 GHCR 镜像
- [PicPeak API 参考](https://docs.picpeak.app/api) - 认证、事件、照片和 Webhook 接口
- [PicPeak GitHub Issues](https://github.com/PicPeak/picpeak/issues) - 上游缺陷报告和支持

## 实现细节

**架构组件：**

- **PicPeak StatefulSet**：1 个副本和 1 个主容器，运行固定 digest 的 PicPeak 3.212.4 一体化镜像，容器端口为 `3000`。
- **应用进程**：提供 React 前端、Node.js API、管理员和图库会话、媒体处理、缩略图生成、下载归档、分析和 `/health` 端点。
- **应用数据卷**：1 个挂载到 `/data` 的 1Gi ReadWriteOnce 卷。SQLite 数据库位于 `/data/db/picpeak.db`，照片位于 `/data/storage`，日志位于 `/data/logs`，内置备份位于 `/data/backup`。
- **存储模式 ConfigMap**：`<app-name>-storage` 默认设置 `STORAGE_BACKEND=local`，启用对象存储时设置 `STORAGE_BACKEND=s3`。
- **可选私有对象存储桶**：1 个名为 `<app-name>-private`、`policy: private` 的 `ObjectStorageBucket`。S3 模式下保存原图、缩略图和下载归档。
- **对象存储凭据**：应用从 `object-storage-key-<service-account>-<app-name>-private` 读取桶名，从 `object-storage-key` Secret 读取 access key、secret key 和外部端点。
- **可选 PostgreSQL Cluster**：KubeBlocks `postgresql` Cluster，版本 `postgresql-16.4.0`，1 个副本、1Gi ReadWriteOnce 数据卷和 `Noop` 切换策略。
- **PostgreSQL RBAC**：为 KubeBlocks provider 配置独立 ServiceAccount、Role 和 RoleBinding。
- **`pg-init` Job**：等待 PostgreSQL 就绪，使用 `<app-name>-pg-conn-credential` 连接数据库，并在 `picpeak` 数据库不存在时创建它。
- **`wait-for-postgres` 初始化容器**：使用 `postgres:16.4-alpine`，等待针对 `picpeak` 数据库的 `SELECT 1` 成功后再启动应用容器。
- **Service**：ClusterIP Service 把 `80` 端口映射到名为 `http` 的 `3000` 容器端口。
- **Ingress**：根 `Prefix /` 路由发布 `https://<app_host>.<Sealos 域名>`，启用 TLS、`32m` 请求体上限、64k 代理缓冲、300 秒读写超时和静态资源 30 天缓存。
- **Sealos App 入口**：1 个 `app.sealos.io/v1` link 资源，从 Sealos 桌面和启动台打开生成的公网 HTTPS 地址。
- **安全上下文**：Pod 启用 `RuntimeDefault` seccomp，禁止提权，并关闭 ServiceAccount token 挂载。一体化镜像以 root 启动以接管数据卷，随后把 Node.js 进程降权到 UID/GID `1001`。

**配置：**

- **镜像**：`ghcr.io/picpeak/picpeak/aio:v3.212.4@sha256:ed22b5c11b3a91349bfe2a3c78024db4ad65aa88f5f58f13ae7ab7ec669cbe6c`
- **端口**：容器 `3000`，Service `80/tcp`，根 Ingress 提供公网 HTTPS
- **公网 URL**：`FRONTEND_URL=https://<app_host>.<Sealos 域名>`；`TRUST_PROXY=1` 信任直接相连的 Sealos Ingress 跳数
- **安全 Cookie**：公网路由仅使用 HTTPS，因此 `COOKIE_SECURE=true`、`ENABLE_HSTS=true`
- **JWT 签名**：部署时 `JWT_SECRET` 使用 64 字符随机值；重启和备份时应保持稳定
- **管理员输入**：`admin_email` 默认 `admin@picpeak.app`；`admin_password` 为必填项。仅当数据库没有管理员时创建首个超级管理员，该账号首次登录后必须修改密码。
- **默认数据库**：`DATABASE_CLIENT=sqlite3`，数据库位于 `/data/db/picpeak.db`
- **托管数据库选项**：`enable_postgres=true` 时设置 `DATABASE_CLIENT=pg`，并从生成的凭据 Secret 读取 `DB_HOST`、`DB_PORT`、`DB_USER`、`DB_PASSWORD` 和 `DB_NAME=picpeak`
- **默认存储**：`STORAGE_BACKEND=local`，照片文件保存在 `/data/storage`
- **对象存储选项**：`STORAGE_BACKEND=s3`，启用 path-style，区域为 `us-east-1`，端点使用对象存储 Secret 中 `external` 值拼成的 `https://<外部端点>`
- **S3 凭据**：`STORAGE_S3_ACCESS_KEY` 和 `STORAGE_S3_SECRET_KEY` 继承 `object-storage-key` Secret；`STORAGE_S3_BUCKET` 来自桶专属 Secret
- **Ingress 限制**：照片和归档上传使用 `32m` 请求体上限、300 秒代理读写超时和 64k 代理缓冲
- **时区**：`TZ=Asia/Shanghai`
- **健康检查**：startup、readiness、liveness 均请求 `/health`；startup 最长 5 分钟，readiness 每 10 秒，liveness 每 20 秒
- **首次启动**：PicPeak 执行数据库迁移，用模板输入创建管理员，生成缺失的机器密钥，建立媒体目录结构，然后启动 HTTP 服务

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| PicPeak | 100m | 1 | 25Mi | 256Mi | 1Gi ReadWriteOnce PVC；临时存储请求 1Gi / 限制 2Gi |
| `wait-for-postgres` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |

Sealos 线上验证使用 PostgreSQL 与私有 S3 组合部署，上传了 3 张 4000x4000 JPEG 原图。上传完成后应用占用约 `23m` CPU 和 `188Mi` 内存，首张上传前约 `165Mi`。`128Mi` 内存限制在冷启动阶段触发 `OOMKilled`。`256Mi` 限制配 `500m` CPU 在上传阶段触发 `OOMKilled`，`256Mi` 配 `1` CPU 则完成冷启动和 3 张上传，重启次数为 0。采样窗口内 `1` CPU 限制约有 13% 的 CFS 周期被节流。Pod 重建后约 16 秒恢复 Ready，管理员、图库、照片、访客会话和对象元数据全部保留。测试后私有桶共有 7 个对象：3 张原图、3 张缩略图和 1 个下载归档；3 张原图的 SHA-256 与上传文件逐张一致，匿名 S3 访问返回 HTTP 403。

## 为什么在 Sealos 上部署 PicPeak？

- **一键照片平台**：通过一个模板创建应用、持久化卷、Service、HTTPS 路由和桌面入口。
- **数据库选择**：用同一模板从内置 SQLite 起步，或增加 KubeBlocks PostgreSQL 托管集群。
- **存储选择**：把媒体保存在应用卷，或把原图和缩略图迁入私有 Sealos 对象存储桶。
- **客户数据持久化**：Pod 重建后保留图库、照片、访客和管理员状态。
- **默认私有**：只暴露生成的 HTTPS 域名，对象存储桶保持私有。
- **Kubernetes 运维**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、事件、卷和资源卡。
- **按量计费容量**：从 `100m` CPU 请求和 `256Mi` 内存限制起步，按上传规模或并发访问提高资源。
- **命名空间隔离**：把应用状态、数据库凭据和对象存储凭据放在独立命名空间中。

## 部署指南

1. 打开 [PicPeak 模板](https://sealos.io/products/app-store/picpeak)，点击 **Deploy Now**。
2. 保留生成的应用名称和公网域名。设置 `admin_email` 和 `admin_password`；`enable_postgres=false`、`enable_s3_storage=false` 使用 SQLite 和本地存储，也可启用任一托管选项。
3. 提交部署。典型 SQLite 与本地存储部署耗时 2-3 分钟；PostgreSQL 和对象存储路径在集群、桶和初始化 Job 完成前通常需要 3-5 分钟。
4. 等待 PicPeak Pod 变为 `1/1 Running`。PostgreSQL 模式还需要等待 Cluster 变为 `Running`，`<app-name>-pg-init` Job 变为 `Completed`。
5. 打开公网 HTTPS 地址并进入 `/admin`。
6. 使用配置的 `admin_email` 和 `admin_password` 登录。PicPeak 会立即打开强制改密页面；设置新密码后进入管理员仪表盘。
7. 创建活动或图库、上传照片、设置图库密码和过期时间，然后在无痕浏览器中打开访客链接确认客户体验。
8. 原图、缩略图、归档、日志和内置备份接近 1Gi 前扩展 `/data` 卷。PostgreSQL 模式下元数据增长时同步扩展 PostgreSQL 数据卷。

## 登录与访问

管理员入口地址为 `https://<app_host>.<Sealos 域名>/admin`。用户名来自 `admin_email` 输入，默认 `admin@picpeak.app`。初始密码来自部署时必填的 `admin_password` 输入。PicPeak 仅在数据库没有管理员时创建该超级管理员。

首次登录步骤：

1. 打开公网 HTTPS 地址并进入 `/admin`。
2. 输入配置的管理员邮箱和部署密码。
3. 提交表单。PicPeak 会打开强制改密页面。
4. 设置至少 12 位的新密码，包含大小写字母、数字和特殊字符，且不同于部署密码。
5. 继续进入仪表盘，然后打开 **Events**、**Gallery**、**Analytics**、**Settings** 和 **System Status** 确认管理视图可用。

密码恢复使用运行中 Pod 内的上游重置脚本。脚本生成 16 位密码，写入文件，并要求下次登录时再次改密：

```bash
kubectl exec -n <namespace> <app-name>-0 -- \
  node scripts/reset-admin-password.js --non-interactive \
  --credentials-file /data/ADMIN_PASSWORD_RESET.txt
kubectl exec -n <namespace> <app-name>-0 -- \
  cat /data/ADMIN_PASSWORD_RESET.txt
```

记录新密码后删除 `/data/ADMIN_PASSWORD_RESET.txt`。该重置路径已在 SQLite 部署中实测。`admin_email` 和 `admin_password` 输入仍是初始账号来源；之后修改输入不会覆盖应用内已经修改的密码。

## 使用 PicPeak

- **仪表盘**：查看活动、存储占用、最近活动和系统状态。
- **活动与图库**：创建带客户名称、图库标题、密码、过期时间和下载策略的活动。
- **照片**：通过浏览器上传 JPEG、PNG 和相机文件，由 PicPeak 生成缩略图和预览，调整顺序并发布图库。
- **客户体验**：访客打开生成的图库链接，输入图库密码，在移动端优化的界面中浏览，并按活动设置下载原图或 ZIP 归档。
- **品牌定制**：在 **Settings** 中修改站点标题、Logo、颜色、字体、邮件模板和公开落地页。
- **分析与运维**：在管理控制台查看图库访问、下载、存储占用、备份状态和系统健康。

验证流程创建了 1 个带密码的图库、1 个客户和 3 张 4000x4000 JPEG。独立浏览器会话打开访客地址，输入图库密码，显示全部 3 张照片，并下载到 SHA-256 与上传文件一致的原图。管理员图库、照片和访客会话在 Pod 重建后仍然保留。

## 存储与数据库

`/data` 卷是一体化镜像的唯一持久化根目录。SQLite 把元数据保存在 `/data/db/picpeak.db`；本地存储把原图、缩略图和归档保存在 `/data/storage`；日志和内置备份位于 `/data/logs` 和 `/data/backup`。备份整个卷可以同时保留数据库、媒体、日志和备份签名材料。

启用 `enable_s3_storage=true` 后，PicPeak 把照片字节存入私有 `<app-name>-private` 桶，数据库和运维文件仍保存在 `/data`。备份时把数据库和桶放在同一时间点；只有数据库备份会丢失照片内容，只有桶备份会丢失图库名称、密码、客户和所有权。

PostgreSQL 模式把元数据迁移到 KubeBlocks Cluster，媒体仍保存在 `/data` 或 S3。可用逻辑导出保存数据库，并在同一时间点快照媒体存储：

```bash
kubectl exec -n <namespace> <postgres-pod> -- sh -c \
  'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h 127.0.0.1 -U "$POSTGRES_USER" picpeak' \
  > picpeak.sql
```

S3 端点必须使用 `object-storage-key` 中 `external` 键保存的公网端点。PicPeak 的生产 SSRF 防护会拒绝私有和集群内端点，因此模板使用 `https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`。私有桶会正确拒绝匿名请求；访问通过 PicPeak、图库密码和限时应用路由完成。

## 扩缩容

模板运行 1 个 PicPeak 副本。SQLite 模式需要 ReadWriteOnce `/data` 卷上的单写入者。PostgreSQL 模式仍把媒体、日志和备份文件保存在该卷上，一体化容器又把 Web、API 和媒体 worker 合并在一个进程中，因此验证后的拓扑保持 1 个副本。水平扩容需要共享 S3 存储、外部 PostgreSQL 数据库和跨副本一致的 JWT 密钥；上游支持该拓扑，本模板的测试配置未覆盖。

垂直扩容通过工作负载资源卡完成。验证配置使用 `100m` CPU 请求、`1` CPU 限制、`25Mi` 内存请求和 `256Mi` 内存限制。大批量上传、多客户端并发或更重的缩略图生成可将内存提高到 `512Mi` 或 `1024Mi`；内存限制保持在 `256Mi` 以上，完整尺寸照片上传时保留 `1` CPU。大批量任务可把 CPU 限制提高到 `2`。

从 StatefulSet 卷声明或 Sealos 卷资源卡扩展 `/data` 卷。元数据数据库增长时扩展 PostgreSQL 数据卷。对象存储独立增长，S3 模式把照片内容从 1Gi 应用卷限制中移出，应用卷继续承载数据库、日志和备份。

## 故障排查

### Pod 进入 CrashLoopBackOff 且退出码为 137

退出码 137 表示容器超过内存限制。PicPeak 在生成缩略图前会解码完整尺寸图片，因此上传和首次启动需要高于空闲图库的内存。验证中 `128Mi` 在冷启动失败，`256Mi` 配 `500m` CPU 在上传阶段失败。把内存限制设为 `256Mi`、CPU 限制设为 `1`，然后重启 StatefulSet。

```bash
kubectl describe pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 --previous
```

### S3 上传失败但界面仍可用

确认 `enable_s3_storage=true`、`<app-name>-private` 桶存在、桶专属 Secret 存在，且 `object-storage-key` 包含 `accessKey`、`secretKey` 和 `external`。PicPeak 会拒绝私有或集群内 S3 端点，因此要通过 `BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT` 使用公网端点。私有桶对未签名请求返回 HTTP 403 属于预期行为。

```bash
kubectl get objectstoragebucket,secret -n <namespace>
kubectl logs -n <namespace> <app-name>-0 --since=10m
```

### PostgreSQL 路径在应用启动前停滞

检查 Cluster 状态、`pg-init` Job、`wait-for-postgres` 初始化容器和 `<app-name>-pg-conn-credential` Secret。PostgreSQL 接受连接后，Job 会创建 `picpeak` 数据库。Secret 缺失或 Cluster 停留在 `Creating` 会让应用 Pod 一直处于 `Init`。

```bash
kubectl get cluster,job,pod,secret -n <namespace>
kubectl logs -n <namespace> job/<app-name>-pg-init
```

### 修改密码后管理员无法登录

部署输入仅在数据库没有管理员时创建账号。如果修改后的密码丢失，运行 **登录与访问** 中的重置脚本，读取 `/data/ADMIN_PASSWORD_RESET.txt`，用生成的密码登录。该密码同样要求下次登录时修改。

### 图库链接返回 403、404 或过期页面

在 **Events** 中检查活动状态、图库密码、过期时间和下载设置。过期图库会按活动策略进入归档。使用管理控制台显示的完整访客地址，并在同一浏览器会话中输入图库密码。

### 获取帮助

- [PicPeak 官方文档](https://docs.picpeak.app)
- [PicPeak 首次登录指南](https://docs.picpeak.app/getting-started/first-login)
- [PicPeak 单容器指南](https://docs.picpeak.app/deployment/single-container)
- [PicPeak GitHub Issues](https://github.com/PicPeak/picpeak/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

PicPeak 采用 [MIT License](https://github.com/PicPeak/picpeak/blob/v3.212.4/LICENSE) 发布。本 Sealos 模板采用 templates 仓库许可证。
