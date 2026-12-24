# 在 Sealos 上部署和托管 Ryot

Ryot 是一个自托管的个人生活追踪平台，覆盖影视、阅读、游戏、健身和日常活动，并提供统一数据面板和隐私优先的统计分析。本模板将 Ryot 10.6.0 部署到 Sealos Cloud，以单副本 Deployment 运行，由 KubeBlocks PostgreSQL 16 保存数据，并可选使用私有 Sealos 对象存储处理浏览器上传。

![Ryot 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ryot/website-screenshot.webp)

## 关于托管 Ryot

Ryot 镜像同时包含 Caddy 反向代理、React 前端服务器和 Rust 后端。Caddy 监听 `8000` 端口，将浏览器请求转发到 `127.0.0.1:3000` 的前端，并将 API 与集成请求转发到 `127.0.0.1:5000` 的后端。PostgreSQL 保存用户、元数据、追踪历史、评论、集合和偏好设置。

模板将应用状态保存在 KubeBlocks PostgreSQL 中，因此 Ryot Pod 可以在没有独立应用卷的情况下被替换。在 `/auth?intent=register` 创建的首个账号会获得 `ADMIN` 角色，新用户注册默认保持开启。

文件存储属于可选能力。启用 `enable_s3_storage` 后，模板会创建私有 Sealos `ObjectStorageBucket`，并让 Ryot 通过浏览器生成的预签名 URL 上传图片和导出文件。默认模式保留完整的关系型追踪能力，并关闭 S3 文件存储。

## 常见使用场景

- **媒体历史**：在一个资料库中追踪电影、剧集、图书、漫画、播客、音乐、游戏和视觉小说。
- **健身记录**：在媒体活动之外记录训练、身体测量、动作和个人进展。
- **个人分析**：查看连续记录、评分、观看历史、目标、日历和长期趋势。
- **自定义条目**：为公共元数据提供商未覆盖的小众作品创建私有元数据。
- **私有数据管理**：将个人追踪数据保存在自己控制的数据库和可选对象存储中。

## 托管 Ryot 的依赖项

模板包含 Ryot Deployment、单副本 KubeBlocks PostgreSQL 集群及其 1Gi 数据卷、ClusterIP Service、HTTPS Ingress、Sealos App 入口，以及可选的私有对象存储桶。

### 部署依赖

- [Ryot 官网](https://ryot.io/) - 产品介绍、功能演示和在线 Demo
- [Ryot 文档](https://docs.ryot.io/) - 配置、集成、导入和管理说明
- [Ryot 部署指南](https://docs.ryot.io/deployment.html) - 官方容器、数据库和备份指引
- [Ryot 文件存储指南](https://docs.ryot.io/guides/file-storage.html) - S3 兼容上传、CORS 和提供商示例
- [Ryot GitHub 仓库](https://github.com/IgnisDa/ryot) - 源码、Issue 和版本记录
- [Ryot 版本发布](https://github.com/IgnisDa/ryot/releases) - 版本说明和升级记录
- [官方 Helm values](https://github.com/IgnisDa/ryot/blob/v10.6.0/ci/helm/ryot/values.yaml) - 上游 PostgreSQL、Service、探针和资源配置

## 实现细节

**架构组件：**

- **Ryot Deployment**：单副本运行 `ghcr.io/ignisda/ryot:v10.6.0`，使用 UID 和 GID `1001`。
- **应用容器**：在 `8000` 端口启动 Caddy，在 `127.0.0.1:3000` 启动 Node 前端，在 `127.0.0.1:5000` 启动 Rust 后端。
- **数据库等待 init 容器**：启动应用前，使用自动生成的凭据执行 `SELECT 1` 检查，等待 PostgreSQL 可用。
- **KubeBlocks PostgreSQL 集群**：PostgreSQL `16.4.0`，单副本，1Gi 数据卷，使用默认 `postgres` 数据库。
- **数据库凭据**：Deployment 从 `ryot-<后缀>-pg-conn-credential` 读取主机、端口、用户名和密码。
- **可选私有 ObjectStorageBucket**：启用 `enable_s3_storage` 时保存上传图片和导出文件。
- **对象存储凭据**：Deployment 从 Sealos 管理的 Secret 读取端点、桶名、访问密钥和私有密钥。
- **存储模式 ConfigMap**：对象存储关闭时记录禁用模式，并向应用提供空的 S3 URL。
- **Service 与 Ingress**：ClusterIP Service 暴露 `80` 端口，HTTPS Ingress 将生成的 Sealos 域名转发到容器。
- **App 入口**：在 Sealos 桌面创建指向公网 HTTPS 地址的快捷入口。
- **健康检查**：启动、就绪和存活探针访问 `/health`，同时检查前端和后端路径。

**配置：**

- **镜像**：`ghcr.io/ignisda/ryot:v10.6.0`
- **首位管理员**：实例中首个注册账号自动获得 `ADMIN` 角色。
- **用户注册**：`USERS_ALLOW_REGISTRATION=true` 允许后续个人账号注册。
- **数据库地址**：`DATABASE_URL` 使用 KubeBlocks 凭据连接 `postgres` 数据库。
- **公网地址**：`FRONTEND_URL` 使用自动生成的 Sealos HTTPS 域名。
- **管理令牌**：`SERVER_ADMIN_ACCESS_TOKEN` 自动生成 64 位随机值。
- **时区**：`TZ=Asia/Shanghai`，可在 Deployment 中修改。
- **遥测**：`DISABLE_TELEMETRY=true` 关闭 Ryot 应用遥测。
- **代理信任**：`CADDY_TRUSTED_PROXIES=private_ranges` 接收 Sealos Ingress 转发的客户端信息。
- **运行时安全**：容器以非 root 身份运行，移除全部 capability 后仅保留上游 Caddy 二进制执行所需的 `NET_BIND_SERVICE`。
- **可选 S3 输入**：`enable_s3_storage` 为布尔值，默认 `'false'`。
- **S3 环境变量**：启用分支设置 `FILE_STORAGE_S3_URL`、`FILE_STORAGE_S3_BUCKET_NAME`、`FILE_STORAGE_S3_REGION`、`FILE_STORAGE_S3_ACCESS_KEY_ID` 和 `FILE_STORAGE_S3_SECRET_ACCESS_KEY`。
- **端口**：容器暴露 `8000`，Service 暴露 `80`，HTTPS 在 Sealos Ingress 终止。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ryot Deployment | 100m | 1 | 51Mi | 512Mi | 无 |
| PostgreSQL 等待 init | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL 集群 | 50m | 500m | 51Mi | 512Mi | 1Gi |

线上验证覆盖首位用户注册、管理员角色确认、自定义媒体创建、已完成观看历史、Pod 替换、私有 S3 浏览器预签名上传、预签名下载图片、匿名访问拒绝，以及再次替换 Pod 后图片继续可用。稳定运行的应用 Pod 使用约 `8-20m` CPU 和 `203-210Mi` 内存，重启次数为零。使用最终模板的全新部署在 42 秒内完成 PostgreSQL 等待 init，并在 106 秒内达到 Pod Ready。

## 为什么在 Sealos 上部署 Ryot？

- **一键部署**：同时创建应用、托管 PostgreSQL 集群、Service、Ingress、App 入口和可选存储桶。
- **托管 HTTPS**：直接获得公网 TLS 域名，无需配置证书和反向代理。
- **持久化数据库**：用户、历史、元数据、偏好和评论在 Pod 替换后继续保留。
- **私有对象存储**：使用 Sealos S3 存储处理上传，同时阻止匿名对象访问。
- **Kubernetes 运维**：通过 Canvas 或 Sealos AI 对话框查看日志、Pod、数据库、存储和资源使用。
- **资源可控**：随着资料库增长，在资源卡片中调整应用和数据库的 CPU、内存与存储。
- **按量计费基础设施**：为私有个人追踪系统分配实际需要的计算与存储资源。

## 部署指南

1. 打开 [Ryot 模板](https://sealos.io/products/app-store/ryot)，点击 **Deploy Now**。
2. 关系型追踪场景可保持 `enable_s3_storage` 关闭；需要上传图片和导出文件时启用该选项。
3. 保留自动生成的应用名和域名，然后开始部署。
4. 等待应用和 PostgreSQL 集群就绪，通常需要 2-3 分钟。
5. 打开公网地址，Ryot 会跳转到 `/auth`。
6. 点击 **Create a new account**，输入用户名和两次一致的密码，注册首个账号。
7. 使用新凭据登录，首个账号拥有 `ADMIN` 角色。
8. 打开 **Media** 添加条目，并记录进度或已完成历史。

## 登录与访问

认证页面位于 `/auth`。首个注册账号成为管理员，后续账号获得普通用户权限。可在 **Settings** 中更新偏好，并从管理员区域管理用户。

模板自动生成 `SERVER_ADMIN_ACCESS_TOKEN`。该令牌用于 Ryot 管理 API，可通过 Deployment 环境变量读取，界面中不会展示。

部署完成后，打开公网域名并使用首次注册的账号登录。会话和应用数据保存在 PostgreSQL 中，Pod 替换后可以继续访问。

## 可选 S3 文件存储

部署时设置 `enable_s3_storage=true` 可创建私有 Sealos 存储桶。模板会将外部 S3 端点、桶名、区域 `us-east-1`、访问密钥和私有密钥注入 Ryot 容器。Ryot 随后从后端获取预签名 PUT URL，并由浏览器直接上传文件。

启用分支适合保存自定义封面、运动资产和导出任务。线上验证通过浏览器向私有桶上传 PNG，使用两分钟有效的预签名 GET URL 渲染图片，并确认匿名访问返回 HTTP `403`。

## 扩缩容

模板将 Ryot 固定为单副本，并保持官方单实例拓扑。可在 Ryot Deployment 和 PostgreSQL Cluster 的资源卡片中提高 CPU 和内存进行纵向扩容。资料库增长后，可通过 KubeBlocks 存储界面扩展 PostgreSQL 数据卷。

水平扩容应用需要修改副本注解与 Deployment 副本数，并验证连接池、会话和共享 S3 访问。上游 Helm chart 建议普通个人使用保持单副本。多个用户同时浏览大型资料库或执行迁移与后台任务时，应提高 Ryot 内存上限。

## 故障排查

### Caddy 退出并提示 `Operation not permitted`

上游 Caddy 二进制带有文件 capability，执行时需要容器 capability 边界中保留 `NET_BIND_SERVICE`。保持 `capabilities.drop: [ALL]` 并添加 `capabilities.add: [NET_BIND_SERVICE]`，同时保留官方 `/usr/local/bin/run-container.sh` 入口。

### Pod 持续停留在 `Init:0/1`

`wait-for-postgres` init 容器会使用自动生成的连接 Secret 检查数据库，最长等待 300 秒。查看 init 容器日志，确认 PostgreSQL 集群状态为 `Running` 且 PostgreSQL Pod 为 Ready。init 容器重试耗尽后，等待数据库端点可用后的下一次滚动更新。错误持续时，优先检查 `*-pg-conn-credential` Secret 是否缺失或过期。

### 启动后 `/health` 返回 HTTP 500

`/health` 同时检查前端和后端。首次启动时 PostgreSQL 迁移会让后端在数十秒内保持不可用。查看容器日志中的迁移进度，等待启动探针成功后重试。

### 登录页要求已有会话

直接打开 `/auth?intent=register` 创建首个账号。需要初始化账号时保持 `USERS_ALLOW_REGISTRATION=true`。注册完成后在 `/auth` 登录。

### 启用 S3 后图片上传失败

确认存储桶已创建、Deployment 包含 `FILE_STORAGE_S3_*` 环境变量，并确保浏览器可以访问外部对象存储端点。预签名上传要求桶的 CORS 策略允许 Ryot 域名发起 `PUT` 请求并携带 `content-type` 请求头。

### 公共元数据搜索没有结果

外部元数据提供商需要各自的 API 凭据。按照 [Ryot 配置参考](https://docs.ryot.io/configuration.html) 添加相应变量，或使用 **Create custom metadata** 直接管理条目。

### 获取帮助

- [Ryot 文档](https://docs.ryot.io/)
- [Ryot GitHub Issue](https://github.com/IgnisDa/ryot/issues)
- [Ryot Discord](https://discord.gg/D9XTg2a7R8)

## 许可证

本 Sealos 模板供 Sealos Cloud 使用。Ryot 使用 GPL-3.0 许可证；完整文本见 [Ryot 仓库](https://github.com/IgnisDa/ryot/blob/main/LICENSE)。
