# 在 Sealos 上部署和托管 Puter

Puter 是可自托管的互联网电脑，把桌面、文件管理器、编辑器、应用和开发者服务整合到一个浏览器工作区中。本 Sealos 模板运行官方 Puter 容器，并集成持久化存储、内置 DynamoDB sidecar、反向代理，以及可选的 Sealos 对象存储或 KubeBlocks MySQL。

![Puter 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/puter/website-screenshot.webp)

## 关于 Puter 托管

Puter 提供桌面式 Web 界面，用户可以在其中管理文件、打开应用、编辑文档并构建小型应用。自托管版本保留相同的桌面体验，同时把应用数据保存在自己的命名空间中。

本模板运行一个 StatefulSet，包含三个协作容器：`4100` 端口的 Puter 应用、`8000` 端口的内置 `amazon/dynamodb-local` 服务，以及 `8080` 端口的 Nginx 反向代理。`write-config` 初始化容器在应用启动前生成 `/var/puter/config/config.json`。StatefulSet 挂载一个 1Gi 数据卷到 `/var/puter`，用于 SQLite 数据库、DynamoDB 文件、配置和本地存储。

默认部署使用私有 Sealos 对象存储桶保存媒体和文件对象。把 `enable_s3_storage` 设为 `false` 时，使用 Puter 内置的 `4566` 端口 S3 兼容存储。把 `enable_mariadb` 设为 `true` 时，使用 KubeBlocks MySQL 8.4.2 集群替代 SQLite。

## 常见使用场景

- **个人云桌面**：在同一个浏览器工作区保存文件、笔记、图片和小型应用。
- **私有文件存储**：把文档和媒体保存在受命名空间控制的私有对象存储桶中。
- **Web 开发沙箱**：使用内置编辑器和开发者界面试验小型 HTML、JavaScript 和 Node.js 项目。
- **小型团队工作区**：为小团队提供共享 Puter 实例，无需依赖公共托管服务。
- **自托管评估**：在正式采用前验证 Puter 的桌面、文件管理器、应用运行时和存储模型。

## Puter 托管依赖

模板包含 Puter StatefulSet、配置初始化容器、DynamoDB Local sidecar、Nginx 代理 sidecar、1Gi 应用数据卷、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。默认路径还会创建私有 `ObjectStorageBucket`；可选 MySQL 路径会创建 KubeBlocks MySQL 集群和连接 Secret（最小权限数据库 Pod RBAC 由 KubeBlocks 自动管理）。

### 部署依赖

- [Puter 官网](https://puter.com/) - 产品介绍与托管服务
- [Puter 自托管指南](https://github.com/HeyPuter/puter/blob/main/doc/self-hosting.md) - 官方 Docker Compose 拓扑与配置参考
- [Puter GitHub 仓库](https://github.com/HeyPuter/puter) - 源代码、发布记录与问题跟踪
- [Puter 容器镜像](https://github.com/HeyPuter/puter/pkgs/container/puter) - 本模板使用的官方 GHCR 镜像
- [Puter 配置参考](https://github.com/HeyPuter/puter/blob/main/config.template.jsonc) - 运行时配置默认值
- [DynamoDB Local 镜像](https://hub.docker.com/r/amazon/dynamodb-local) - 模板使用的内置键值存储

## 实现细节

**架构组件：**

- **Puter StatefulSet**：单副本运行 `ghcr.io/heyputer/puter@sha256:d2a07523e44421dae9d5de9e6a3f955456d2c1e9eaf769f053eecdcde1557628`；主容器监听 `4100`，内置本地 S3 监听 `4566`。
- **write-config 初始化容器**：根据模板输入生成 `/var/puter/config/config.json`，包含公网域名、JWT 密钥、URL 签名密钥、数据库模式和存储模式。
- **DynamoDB Local sidecar**：以 `restartPolicy: Always` 运行 `amazon/dynamodb-local:3.3.2` 的初始化容器；Puter 将其用作应用元数据和状态的键值存储。
- **Nginx 代理 sidecar**：`nginxinc/nginx-unprivileged:1.29.8-alpine` 监听 `8080`，把请求转发到 `4100` 的 Puter 容器，并保留原始 Host 头以支持 Puter 的子域名路由。
- **应用数据卷**：`volumeClaimTemplates` 创建 1Gi 卷并挂载到 `/var/puter`，保存 SQLite、配置、DynamoDB 数据、本地 S3 数据和运行时文件。
- **ObjectStorageBucket**：以应用名命名的私有 Sealos 对象存储桶；配置初始化容器从生成的对象存储 Secret 读取端点、桶名、访问密钥和密钥。
- **可选 KubeBlocks MySQL**：MySQL `8.4.2`，单副本，1Gi 数据卷，并通过 `wait-for-mysql` 初始化容器创建 `puter` 数据库。
- **Service 与 Ingress**：ClusterIP Service 把 `80` 端口暴露给代理；一个 HTTPS Ingress 发布根域名以及 Puter 使用的 `api-`、`site-`、`host-`、`app-`、`dev-` 子域名。
- **App 入口**：Sealos 桌面快捷方式打开自动生成的公网 HTTPS 地址。

**配置：**

- **镜像**：`ghcr.io/heyputer/puter@sha256:d2a07523e44421dae9d5de9e6a3f955456d2c1e9eaf769f053eecdcde1557628`
- **容器端口**：Puter `4100`、内置本地 S3 `4566`、DynamoDB Local `8000`、Nginx 代理 `8080`
- **Service 端口**：`80`，指向代理容器
- **公网地址**：`https://<app_host>.<Sealos 域名>`；Puter 同时获得匹配的 `api-`、`site-`、`host-`、`app-`、`dev-` 域名
- **密钥**：`defaults.jwt_secret` 和 `defaults.url_signature_secret` 通过 `random(64)` 生成
- **默认存储**：私有 Sealos `ObjectStorageBucket`；设置 `enable_s3_storage=false` 使用内置本地 S3 兼容存储
- **默认数据库**：SQLite，路径 `/var/puter/puter-database.sqlite`；设置 `enable_mariadb=true` 使用数据库名为 `puter` 的 KubeBlocks MySQL
- **持久化路径**：`/var/puter/config`、`/var/puter/puter-database.sqlite`、`/var/puter/dynamo-data`，本地 S3 数据位于 `/var/puter/fauxqs-data` 或 `/var/puter/fauxqs-s3-data`
- **存储大小**：1Gi
- **时区**：`TZ=Asia/Shanghai`
- **运行时用户**：UID 和 GID 为 `1000`；数据卷使用 `fsGroup: 1000` 和 `OnRootMismatch`
- **健康检查**：对 `4100` 端口的 `/test` 执行 HTTP 启动、就绪和存活探针，并带上公网 Host 头
- **首次启动**：初始化容器写入配置，Puter 初始化 SQLite 或 MySQL，DynamoDB Local 创建数据表

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Puter StatefulSet | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| write-config 初始化容器 | 50m | 500m | 25Mi | 256Mi | 无 |
| DynamoDB Local | 50m | 500m | 51Mi | 512Mi | 无 |
| Nginx 代理 | 50m | 200m | 12Mi | 128Mi | 无 |
| KubeBlocks MySQL（可选） | 50m | 500m | 51Mi | 512Mi | 1Gi |
| MySQL 等待初始化容器（可选） | 50m | 500m | 25Mi | 256Mi | 无 |

线上验证在登录、文件列表、文件写入和文件读取后测得 Puter 约为 `33m` CPU 和 `247Mi` 内存，DynamoDB Local 约为 `15m` 和 `144Mi`，Nginx 代理约为 `1m` 和 `25Mi`。Pod 的三个容器全部 Ready，重启次数为 0。

## 为什么在 Sealos 上部署 Puter？

- **一键创建桌面云**：同时创建应用、代理、DynamoDB、存储、Ingress 和可选数据库。
- **托管 HTTPS 与子域名**：自动获得根域名和 Puter 需要的全部配套域名，无需维护通配符证书或边缘代理。
- **持久化本地状态**：把 SQLite、DynamoDB 数据、配置和运行时文件保存在专用数据卷中。
- **托管私有对象存储**：使用生成的凭据把用户文件保存在私有 Sealos 对象存储桶中。
- **可选托管 MySQL**：无需更换应用镜像即可从 SQLite 切换到 KubeBlocks MySQL 集群。
- **Kubernetes 运维**：在 Canvas 或 Sealos AI 对话中查看日志、Pod 状态、资源用量、存储和 Ingress 健康状态。
- **按量付费资源**：根据使用量在资源卡片中调整 CPU、内存和存储。

## 部署指南

1. 打开 [Puter 模板](https://sealos.io/products/app-store/puter) 并点击 **Deploy Now**。
2. 保留自动生成的应用名和域名，或设置便于识别的域名。Puter 的全部子域名都基于同一个主域名。
3. 保持 `enable_s3_storage=true` 使用私有 Sealos 对象存储，或关闭它使用内置本地 S3 存储。
4. 保持 `enable_mariadb=false` 使用 SQLite，或开启它创建 KubeBlocks MySQL 集群。
5. 开始部署，等待 2-3 分钟，直到 StatefulSet、DynamoDB sidecar、代理和 Ingress 变为 Ready。
6. 打开公网 HTTPS 地址，Puter 桌面会以英文加载。
7. 从 Puter 容器日志中获取自动生成的管理员密码：

```bash
kubectl logs statefulset/puter-<后缀> -c puter-<后缀> | grep "password for admin"
```

8. 使用用户名 `admin` 和日志中的密码登录。
9. 打开 **Files**，创建或上传文件，然后重新打开该文件，或通过文件 API 读取，确认存储正常。
10. 首次登录后，在账户或安全页面修改管理员密码。

## 登录与访问

公网入口为 `https://<app_host>.<Sealos 域名>`。Puter 首次启动时创建内置 `admin` 账号，并生成 16 字节十六进制密码。密码会在首次启动以及之后每次启动时打印到主容器日志，直到密码被修改：

```text
password for admin is: <生成的密码>
```

在 Sealos 中打开应用，选择 Puter 容器并查看日志即可读取同一行。模板设置 `disable_user_signup: true`，访客无法从登录界面创建额外账号；初始配置请使用管理员账号。

文件管理器和文件 API 已完成端到端验证：在 `/admin/` 写入文本文件，读回内容完全一致，写入过程实际使用了私有 Sealos 对象存储桶。浏览器会话在页面刷新后保持有效。

## 使用 Puter

- **Files**：浏览主目录、创建文件夹、上传文件并查看存储用量。
- **Apps**：打开应用启动器和 Dev Center。托管版 App Center 依赖 Puter 的外部应用目录，在隔离的自托管实例中可能显示 `Something went wrong`。
- **Desktop**：像浏览器桌面一样使用任务栏、窗口控制和应用窗口。
- **开发者界面**：使用 Dev Center 和 Puter.js API 构建调用本地 Puter 后端的小型应用。
- **存储**：通过桌面或文件 API 写入的文件保存在配置的 S3 后端，元数据和运行状态保存在 SQLite 或 MySQL 以及 DynamoDB Local 中。

## 扩缩容

模板固定为一个副本，并把 Sealos 的最小和最大副本数都设为 `1`。Puter 使用 `ReadWriteOnce` 数据卷保存 SQLite、配置、DynamoDB 数据和本地 S3 状态，多副本会争用同一份文件。内置 DynamoDB sidecar 和 mock Redis 模式也都是单实例服务。

纵向扩容时，在资源卡片中提高 Puter StatefulSet、DynamoDB Local 和 Nginx 代理的 CPU 与内存；当本地文件、SQLite 或 DynamoDB 数据增长时，扩大 1Gi 数据卷。需要横向扩容时，应把状态迁移到外部 MySQL、Redis、S3 和共享数据库，再把 Puter 作为无状态 Deployment 运行在同一个 Service 后面；本模板保留自包含的单节点拓扑。

## 故障排查

### 登录页拒绝管理员密码

使用 `grep "password for admin"` 从 Puter 容器日志读取当前密码。密码在修改前会在每次启动时重新打印。如果密码已经轮换，请使用新密码，或通过 Puter 安全页面重置账号。

### Pod 已 Ready，但 App Center 显示 `Something went wrong`

App Center 会加载 Puter 的托管应用目录；实例无法访问该目录或上游服务不可用时就会失败。桌面、Files、Dev Center 和本地文件 API 仍然可用。可以稍后重试，或通过开发者界面安装应用。

### 文件可以上传但无法读回

确认私有 `ObjectStorageBucket` 存在，并确认 `object-storage-key-<工作空间>-<应用>` Secret 中的桶名、端点、访问密钥和密钥正确。检查 Puter 日志是否包含 `[s3] configured with remote endpoint`，并查看代理日志中失败的 `/upload` 或 `/read` 请求。关闭 S3 存储时，确认 `/var/puter/fauxqs-data` 和 `/var/puter/fauxqs-s3-data` 对 UID `1000` 可写。

### StatefulSet 卡在 `Init`，或 MySQL 选项一直未 Ready

检查 `wait-for-mysql` 初始化容器和 KubeBlocks MySQL 集群。初始化容器会等待生成的连接 Secret，并创建 `puter` 数据库。冷启动的 MySQL 集群可能需要几分钟；先查看集群状态和初始化日志，再重新滚动发布。

### 日志反复出现 `redisClient.send_command is not a function`

模板在单实例部署中使用 Puter 的 mock Redis 模式。socket 适配器会输出非致命警告，HTTP 会话、文件操作和桌面仍可正常工作。请保持一个副本；多副本部署需要配置真实的 Redis 或 Valkey 服务并关闭 mock。

### 公网地址返回网关错误

确认三个容器都已 Ready，且 Nginx 代理启动探针通过。查看代理日志中的上游连接错误，以及 Puter 日志中的启动失败信息。新建 Ingress 也可能需要短暂时间完成 TLS 和路由配置。

### 获取帮助

- [Puter 自托管指南](https://github.com/HeyPuter/puter/blob/main/doc/self-hosting.md)
- [Puter GitHub Issues](https://github.com/HeyPuter/puter/issues)
- [Puter Discord](https://discord.com/invite/PQcx7Teh8u)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Puter 使用 [GNU Affero General Public License v3.0](https://github.com/HeyPuter/puter/blob/main/LICENSE.txt) 许可证。本 Sealos 模板遵循 templates 仓库的许可证。
