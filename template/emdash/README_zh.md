# 在 Sealos 上部署和托管 EmDash

EmDash 是一个基于 Astro 的开源全栈 TypeScript CMS。它提供可视化管理后台、草稿、修订版本、定时发布、媒体管理、菜单、分类法、REST API，以及面向智能体工作流的 MCP Server。此 Sealos 模板运行 EmDash 1.8.0 Node.js 服务，使用 SQLite 持久化、Passkey 管理认证和公网 HTTPS 入口，并支持本地媒体存储或私有 Sealos ObjectStorageBucket。

![EmDash 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/emdash/website-screenshot.webp)

## 关于托管 EmDash

模板部署一个包含单个应用容器的 StatefulSet。EmDash 在 `4321` 端口监听，在 `/` 提供公开 Astro 站点，在 `/_emdash/admin` 提供管理后台。SQLite 将账户、会话、内容、修订版本、菜单、设置和发布计划保存在 `/app/data`。

默认部署使用 `enable_s3_storage=false`，并把上传媒体保存在挂载到 `/app/uploads` 的第二个 1Gi 卷中。设置 `enable_s3_storage=true` 后，模板创建一个私有 `ObjectStorageBucket` 来保存媒体，并通过 EmDash 媒体路由提供下载。

首位管理员在 `/_emdash/admin/setup` 完成三步设置：站点信息、账户信息和 Passkey 创建。模板不预置管理员、密码或固定凭据。Passkey 认证需要 HTTPS，Sealos 会为自动生成的公网主机名提供证书。

## 常见使用场景

- **个人内容发布**：通过可视化编辑器、定时发布、修订版本、预览和 Astro 公共前端运行博客或文档站点。
- **小型编辑团队**：为作者和编辑提供角色、署名、分类法、菜单、重定向与媒体复用能力。
- **智能体辅助内容运营**：连接支持 MCP 的客户端，通过 EmDash 内置 MCP Server 起草、搜索、编辑和调度内容。
- **私有媒体归档**：启用对象存储分支，将上传媒体保存在应用 Pod 之外，同时保留后台认证访问。
- **内容迁移**：导入 WordPress 导出文件，在自托管部署中恢复页面、文章、媒体、分类和标签。

## 部署 EmDash 的依赖

- 能够调度一个应用副本的 Sealos 工作区，资源上限为 `1` CPU 和 `128Mi` 内存。
- 一个用于 SQLite 数据的 1Gi 持久化存储声明。本地存储模式再增加一个 1Gi 媒体卷；对象存储模式使用私有 `ObjectStorageBucket`。
- 支持 Passkey 的浏览器，并访问公网 HTTPS 主机名。
- 内容引用远程图片、外部内容源或可选集成时需要出站 HTTPS。
- 模板内置 SQLite 和媒体存储。无需外部数据库、Redis 缓存、消息代理、搜索集群或 sidecar。

### 部署相关链接

- [EmDash 官网](https://emdashcms.com/)：产品概览、在线体验和功能说明。
- [EmDash 文档](https://docs.emdashcms.com/)：配置、数据库适配器、认证、存储、API 和部署指南。
- [EmDash GitHub 仓库](https://github.com/emdash-cms/emdash)：源码、版本、Issue 和产品路线图。
- [EmDash Node.js 部署指南](https://github.com/emdash-cms/emdash/blob/7dc0c9564fdb82a6184ac43e889091f3cfb14b96/docs/src/content/docs/deployment/nodejs.mdx)：官方独立 Node.js 运行时、代理、Passkey 和存储说明。
- [EmDash Dockerfile](https://github.com/emdash-cms/emdash/blob/7dc0c9564fdb82a6184ac43e889091f3cfb14b96/Dockerfile)：作为运行时基准的官方 Node.js 镜像构建文件。
- [EmDash Compose 文件](https://github.com/emdash-cms/emdash/blob/7dc0c9564fdb82a6184ac43e889091f3cfb14b96/compose.yaml)：官方单服务拓扑及数据、上传卷。
- [EmDash Issues](https://github.com/emdash-cms/emdash/issues)：上游缺陷报告和技术支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/emdash`）**：定义本地化标题、官方 URL、源码仓库、双语描述与 README 链接、图标、截图、自动生成的 `app_name`、`app_host`、`emdash_encryption_key`，以及 `enable_s3_storage` 布尔输入。
- **EmDash StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `revisionHistoryLimit: 1`，使用与应用 Service 一致的 `serviceName`，并把 Launchpad 最小和最大副本数固定为 `1`。Pod 禁用 ServiceAccount Token 挂载，并启用 `RuntimeDefault` seccomp。
- **EmDash 容器（`${{ defaults.app_name }}`）**：在名为 `http` 的 `4321/tcp` 端口运行固定版本的 Sealos EmDash 镜像，提供公开 Astro 站点、设置向导、管理后台 SPA、内容与媒体 API，以及 RSS 订阅。
- **SQLite 数据卷（`vn-appvn-data`）**：在 `openebs-backup` 上申请 1Gi ReadWriteOnce 卷，注解为 `path: /app/data`，并挂载到 `/app/data`。其中保存 `data.db`、WAL 文件、账户、会话、站点内容、修订版本、菜单和设置。
- **本地上传卷（`vn-appvn-uploads`）**：仅在 `enable_s3_storage=false` 时创建，是一个挂载到 `/app/uploads` 的 1Gi ReadWriteOnce 卷，作为 EmDash 本地媒体目录。
- **私有对象存储（`${{ defaults.app_name }}`）**：当 `enable_s3_storage=true` 时创建一个私有 `ObjectStorageBucket`。容器从 Sealos 生成的对象存储 Secret 读取 endpoint、bucket、access key 和 secret key。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp` 端口 `http`，转发到容器端口 `4321/tcp`。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过自动生成的 HTTPS 主机名发布站点，启用 TLS、HTTP 到 HTTPS 跳转、32Mi 请求体、64k 请求与代理缓冲区、300 秒代理超时，并为常见脚本、样式和图片资源设置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：从 Launchpad 和 Sealos Desktop 打开生成的 HTTPS 根地址。
- **运行时清单**：渲染后的模板包含一个 StatefulSet、一个 Service、一个 Ingress、一个 App 入口和一个 SQLite 卷。本地模式增加上传卷；S3 模式增加一个私有桶。模板不创建 init 容器、Job、sidecar、外部数据库、Redis 或消息代理。

**配置：**

- **镜像与端口**：使用 `ghcr.io/yangchuansheng/emdash@sha256:d83c279f2ad59e4da0cbd0482b7e36962de476a593e2529debd65842cb495d5d`，基于 EmDash `1.8.0` 的提交 `7dc0c9564fdb82a6184ac43e889091f3cfb14b96` 并加入 Sealos 存储适配器，设置 `imagePullPolicy: IfNotPresent`。
- **运行时**：`HOST=0.0.0.0`、`PORT=4321`、`NODE_ENV=production` 和 `TZ=Asia/Shanghai`。
- **公网源与加密密钥**：`EMDASH_SITE_URL=https://<app-host>.<Sealos domain>` 提供 Passkey 注册和绝对 URL 使用的 HTTPS 源。`EMDASH_ENCRYPTION_KEY` 通过持久化模板默认值生成，部署生命周期内应保持一致。
- **存储选择**：`enable_s3_storage` 默认为 `false`。关闭时设置 `EMDASH_STORAGE_BACKEND=local` 并挂载 `/app/uploads`；开启时设置 `EMDASH_STORAGE_BACKEND=s3` 和区域 `us-east-1`，并从 Sealos 对象存储 Secret 注入私有桶、外部 endpoint、access key 和 secret key。
- **S3 上传行为**：Sealos 镜像禁用浏览器直接向私有桶签名上传，因为私有桶不提供 EmDash 所需的浏览器 CORS 响应。EmDash 使用带认证的服务端上传路由，由应用将经认证的对象写入私有桶。后台媒体 URL 使用 `/_emdash/api/media/file/<object-key>`。
- **持久化路径**：SQLite 始终使用 `/app/data`；本地媒体使用 `/app/uploads`；S3 媒体对象保存在私有桶中。SQLite 存储声明在两种模式下都会创建。
- **健康检查**：启动、就绪和存活探针都请求 `4321` 端口上的 `GET /`。启动探针周期为 5 秒、超时 5 秒、失败阈值 `60`；就绪探针周期为 10 秒、阈值 `6`；存活探针周期为 30 秒、阈值 `3`。
- **安全上下文**：Pod 使用 `RuntimeDefault` seccomp，禁止权限提升，移除全部 Linux capabilities，并且不挂载 ServiceAccount Token。官方 `node:22-slim` 运行时使用默认容器用户。
- **首次启动行为**：SQLite 数据库会自动创建并迁移。EmDash 在设置向导中导入选定的初始内容。首位访客在 `/_emdash/admin/setup` 创建管理员和 Passkey，后续访问在 `/_emdash/admin/login` 登录。
- **Ingress 限制**：公共 Ingress 允许最大 32Mi 请求体，并为编辑器和媒体操作设置 300 秒读写超时。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| EmDash 应用 | 100m | 1 | 12Mi | 128Mi | 本地模式：两个 1Gi 卷；S3 模式：一个 1Gi 卷加一个私有桶 |

2026-12-17 的线上 Sealos 验证使用最终固定镜像覆盖了两种存储分支。`500m` CPU 候选记录了 `29/165` 个受限 CFS 周期（`17.6%`），因此最终配置使用通过验收的更低档位 `1` CPU。在包含 Pod 替换的 75 秒 S3 采样中，应用记录了 `7/130` 个受限周期（`5.38%`）、稳态 CPU 峰值 `0.0895` 核、内存峰值 `67.4MiB`、零 OOM、零重启和持续就绪。最低可用内存档位 `128Mi` 通过了本地与 S3 两种模式的初始化、登录、内容发布、媒体上传和 Pod 替换验证。

## 为什么在 Sealos 上部署 EmDash？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，通过一个工作区提供 EmDash 所需的计算、存储、HTTPS 和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久化存储、Service、TLS Ingress 和 App 入口。
- **面向 Passkey 的托管 HTTPS**：使用自动生成的证书和主机名，无需额外维护反向代理。
- **持久化内容和媒体**：将 SQLite 与本地媒体保存在持久化卷，或将媒体迁移到私有 Sealos 对象桶。
- **Kubernetes 运维**：在 Canvas 中查看 Pod 状态、日志、事件、资源使用和持久化卷。
- **按需计费资源**：从经过验证的 `1` CPU / `128Mi` 档位开始，每次提高一个资源档位。
- **AI 对话与 Canvas**：在同一个 Sealos 工作区查看部署健康状况并获得运维建议。

## 部署指南

1. 打开 [EmDash 模板](https://sealos.io/products/app-store/emdash)，点击 **Deploy Now**。
2. 保留自动生成的应用名称和主机名。使用两个本地 1Gi 卷时保持 `enable_s3_storage` 关闭；需要私有对象存储时开启该选项。
3. 典型部署耗时 2-3 分钟。首次镜像拉取可能更久；部署完成后打开 Canvas，查看 StatefulSet、Pod、PVC、可选对象桶、Service、Ingress 和 App 入口。
4. 等待 EmDash Pod 进入 `1/1 Running` 且零重启，并确认所有预期 PVC 均为 `Bound`。
5. 查看 Pod 日志，确认 `@astrojs/node` 在 `4321` 端口启动。Node.js 22 会输出关于 SQLite 的 `ExperimentalWarning`。
6. 打开 App 卡片或自动生成的 HTTPS URL 并进入管理入口。新部署会跳转到 `/_emdash/admin/setup`。
7. 完成设置向导，创建首位管理员和 Passkey，然后创建或发布一篇文章并上传测试图片。
8. 删除 Pod，确认管理员可以重新登录、已发布内容仍可访问，并确认替换后的媒体字节完全一致。
9. 验证完成后删除临时内容和不再使用的部署。删除生产实例前，请在 Canvas 中检查对象桶和 PVC。

## 登录与首次设置

公开站点为 `https://<app-host>.<Sealos domain>/`。管理入口为 `https://<app-host>.<Sealos domain>/_emdash/admin`，新部署会打开 `/_emdash/admin/setup`。

模板不包含管理员账户或密码。首位访客通过设置向导成为站点管理员：

1. 填写站点标题和副标题，并选择示例内容、空站点或导入现有 EmDash 站点。
2. 填写管理员邮箱地址和显示名称。
3. 选择 **创建通行密钥**。浏览器或设备会调用内置认证器、安全密钥、指纹、面容、PIN 或设备密码。
4. EmDash 保存公钥凭据并让新管理员登录。选择 **打开仪表板** 进入 `/_emdash/admin`。

后续登录使用 `/_emdash/admin/login` 和同一 Passkey。管理员可以在后台管理其他用户、凭据和角色。EmDash 根据 `EMDASH_SITE_URL` 推导 Passkey relying party，使用已有凭据时应保持 HTTPS 主机名稳定。更换主机名后需要注册新的 Passkey。

登录页还显示邮箱链接选项。随附模板配置了 Passkey 认证，未包含外发邮件服务，因此管理访问使用 Passkey 流程。需要邮箱链接的自定义部署应配置受支持的邮件投递集成，并验证回调 URL。

## 使用 EmDash

登录后，**Posts** 和 **Pages** 提供富文本编辑、草稿与已发布版本、预览、修订记录、定时发布、SEO 字段、署名、分类和标签。线上验证创建了 `Sealos EmDash S3 Persistence`，发布后无需认证即可访问 `https://<host>/posts/sealos-emdash-s3-persistence`。

**媒体** 页面上传图片、视频和文档，并显示文件 URL、尺寸、格式和使用位置。S3 线上验证通过管理界面上传了 68 字节 PNG，经 `/_emdash/api/media/file/<object-key>` 下载，并在两次 Pod 替换前后保持相同的 SHA-256 摘要。

管理后台还提供菜单、重定向、小部件、可复用片段、评论、内容类型、署名架构、用户、插件、WordPress 导入和站点设置。公开 Astro 站点在 `/`、内容集合路由、页面路由和 `/rss.xml` 提供已发布内容。

EmDash 为智能体工作流内置 MCP Server，并通过 REST API 和 CLI 提供对应操作。为自动化使用独立账户或角色，检查每个工具的权限，并在站点包含私密编辑内容时限制管理后台主机名访问。

## 媒体存储模式

### 本地存储

`enable_s3_storage=false` 是默认模式。EmDash 将上传文件写入 `vn-appvn-uploads` 存储声明上的 `/app/uploads`，媒体元数据保存在 `/app/data` 的 SQLite 中。应用通过 `/_emdash/api/media/file/<object-key>` 提供媒体访问。

线上验证上传了一张 PNG，确认 `/app/uploads` 中的文件具有相同 SHA-256，通过公共应用路由以 HTTP 200 下载，替换 Pod 后再次下载到相同的 68 字节。本地模式创建两个 1Gi 卷：一个用于 SQLite，一个用于媒体。

### Sealos 对象存储

`enable_s3_storage=true` 会创建一个私有 `ObjectStorageBucket`，并移除本地上传卷。EmDash 通过 API 服务将对象写入桶中，媒体代理路由根据媒体记录的访问策略读取对象并返回给已认证浏览器或公开访客。

私有桶会拒绝未签名的原始对象请求。验证中，应用代理以 HTTP 200 返回上传的 68 字节 PNG，且 SHA-256 一致；直接对象 URL 在 Pod 替换前后都返回 HTTP 403 `AccessDenied`。请保持桶为私有，并通过 EmDash 媒体 URL 提供访问。

在现有部署中切换 `enable_s3_storage` 不会自动迁移媒体。导出或复制现有文件，部署新的存储模式，确认新桶或存储卷可用并更新媒体记录，再删除旧实例。

## 数据持久化与备份

SQLite 数据保存在 1Gi `vn-appvn-data` 卷的 `/app/data/data.db` 及其 WAL、共享内存文件中。账户、Passkey 记录、会话、内容条目、修订版本、设置、媒体元数据、菜单和重定向在 Pod 替换后继续保留。Pod 替换或加密密钥变化后，会话可能失效；管理员可以使用已注册 Passkey 重新登录。

模板将 `EMDASH_ENCRYPTION_KEY` 保留在生成的模板值中。重建部署时应保留该值，因为加密数据库字段和认证状态依赖它。备份时停止写入，复制 `/app/data`，并下载本地 `/app/uploads` 卷或使用 `rclone` 等 S3 兼容工具导出私有桶。

删除 Instance 或 App 后，StatefulSet 存储声明可能仍然存在。确认清理完成前，请在 Canvas 中检查 PVC 和 ObjectStorageBucket。恢复本地部署时，将数据库和上传文件放入具有正确权限的新卷。恢复 S3 部署时，将数据库放入 `/app/data`，并将桶对象保留在原始 key 下。

## 扩缩容

此模板运行一个 EmDash 副本，因为随附配置使用 SQLite 和 ReadWriteOnce 数据库卷。Launchpad 最小和最大副本注解固定为 `1`，共享同一个 SQLite 卷的多个水平副本不在支持拓扑内。

通过 StatefulSet 资源卡进行纵向扩缩容。经过验证的低负载配置使用 `100m` CPU / `12Mi` 内存请求和 `1` CPU / `128Mi` 内存上限。每次提高一个 Sealos 资源档位，执行新发布，并重复 Passkey 登录、内容发布、媒体上传下载、Pod 替换、日志检查、OOM 检查和 60 秒稳定性验证。并发编辑或媒体流量增加时优先提高 CPU；大型导入或插件负载增加时提高内存。

需要 Web 水平副本时，请遵循 EmDash 官方 PostgreSQL 或 libSQL 部署指南，选择 S3 媒体分支，配置共享数据库和会话策略，并测试协同编辑与定时任务。该拓扑需要自定义数据库和多容器配置，超出此模板范围。

SQLite 和上传卷的初始容量均为 1Gi。请在 Canvas 中监控存储增长，并在写满前扩展受支持的存储声明。S3 模式中，本地卷用于 SQLite，同时需要监控桶用量和 Sealos 对象存储配额，以管理媒体保留周期。

## 故障排查

### Passkey 设置没有打开或执行失败

Passkey 需要 `EMDASH_SITE_URL` 中配置的 HTTPS 主机名，本地开发时可以使用 `localhost`。确认浏览器正在访问自动生成的 `https://` URL，并允许该站点使用 Cookie 和 WebAuthn。为旧主机名注册的 Passkey 无法在新主机名上认证。请保持主机名稳定，或在更换后注册新 Passkey。

检查 Pod 日志和浏览器控制台：

```bash
kubectl get pod,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> --tail=200
```

### S3 媒体在后台上传失败

Sealos 镜像通过 EmDash 服务端上传 API 处理 S3 媒体，因为私有 Sealos 桶不提供直接上传所需的浏览器 CORS 响应。确认 `enable_s3_storage=true`、`ObjectStorageBucket` 已创建，并且 `object-storage-key` 与 `object-storage-key-<service-account>-<app-name>` 均可读取。

检查桶和应用状态：

```bash
kubectl get objectstoragebucket,secret,pod -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> --tail=300
```

直接访问 `objectstorageapi` 原始对象 URL 应返回 HTTP 403。请使用 `/_emdash/api/media/file/<object-key>` 通过 EmDash 获取媒体。切换存储模式后需要重新部署并手动迁移旧文件。

### 本地媒体在重建后消失

确认部署使用 `enable_s3_storage=false`、`vn-appvn-uploads` 声明为 `Bound`，且 `/app/uploads` 中包含对象文件。以不同应用名重新创建 StatefulSet 会生成新的存储声明名称，并从空数据库和空上传目录开始。

```bash
kubectl get pvc,pod -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -- sh -c 'find /app/uploads -type f -exec sha256sum {} \;'
```

使用相同 `EMDASH_ENCRYPTION_KEY` 和应用身份恢复备份。不要让两个运行中的副本同时访问同一个 ReadWriteOnce SQLite 卷。

### Pod 已就绪，但设置页面报告服务错误

检查启动日志、PVC 绑定和公网源配置：

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> --tail=300
kubectl get pvc -n <namespace> | grep <app-name>
```

`EMDASH_SITE_URL` 必须是匹配 Ingress 主机名的有效 HTTPS 源。缺失或无效的值会阻止 Passkey 设置或生成错误的绝对链接。确认 `/app/data` 可写、SQLite 可以创建 WAL 文件，并确认 Pod 没有 OOM 终止。

### Pod 被 OOMKilled 或编辑器运行缓慢

最终低负载配置使用 `1` CPU 和 `128Mi` 内存。较低 CPU 档位 `500m` 在验证中超过 CFS 限流阈值。导入大型内容、安装插件或同时运行多个编辑器时，需要提高资源档位。

检查实时用量和重启原因：

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl top pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/memory.events
```

每次提高一个 CPU 或内存档位，执行新发布，并重复完整媒体、发布、登录和 60 秒稳定性检查。

### 上传返回 HTTP 413

Ingress 允许最大 32Mi 请求体。请压缩或拆分文件，或为部署提高 `nginx.ingress.kubernetes.io/proxy-body-size`。确认浏览器和任何上游代理使用相同限制。

### 邮箱链接登录不可用

随附模板验证了 Passkey 管理登录，未配置 SMTP 或其他外发邮件服务。请使用已注册 Passkey。需要使用邮箱链接时，添加并测试 EmDash 运行时要求的邮件集成，配置准确的公网回调源，并在依赖它进行账户恢复前验证投递。

### 公开站点正常，管理后台跳转到登录页

公开 Astro 路由和 `/_emdash/admin` 使用独立会话检查。Pod 替换、Cookie 过期或主机名变化后，请打开 `/_emdash/admin/login` 并使用已注册 Passkey 认证。如果 Passkey 丢失且没有其他管理员，请创建新站点，或恢复数据库并恢复原主机名；模板不包含密码重置后门。

### 获取帮助

- [EmDash 文档](https://docs.emdashcms.com/)
- [EmDash Node.js 部署指南](https://docs.emdashcms.com/deployment/nodejs/)
- [EmDash GitHub Issues](https://github.com/emdash-cms/emdash/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

EmDash 使用 [MIT 许可证](https://github.com/emdash-cms/emdash/blob/7dc0c9564fdb82a6184ac43e889091f3cfb14b96/LICENSE) 发布。此 Sealos 模板遵循 templates 仓库许可证。
