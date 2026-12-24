# 在 Sealos 上部署和托管 FolderHost

FolderHost 是一个用于存储、整理、分享和协同编辑文件的自托管文件云。此 Sealos 模板运行官方 FolderHost v26.11.0 镜像，并提供 SQLite、持久数据卷、自动 HTTPS、基于 WebSocket 的实时编辑、用户权限、公开分享链接、回收站和审计日志。

![FolderHost 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/folderhost/website-screenshot.webp)

## 关于在 Sealos 上托管 FolderHost

FolderHost 以 Go 服务端和 React Web 界面提供熟悉的文件浏览器。用户可以在同一个应用中创建目录、上传和下载文件、重命名或移动项目、在浏览器编辑器中打开文本文件、发布带密码的分享链接，并查看近期活动。

此模板运行一个 StatefulSet 和一个 `5000` 端口的主容器。位于 `/data` 的 1Gi ReadWriteOnce 数据卷保存 SQLite 数据库、`config.yml`、共享文件树、回收站、临时文件和可选的 Docker 服务定义。`prepare-data` 初始化容器负责创建所需目录，并仅在 `/data/config.yml` 不存在时复制初始配置。

管理员账号由部署输入创建。应用提供管理员登录，并提供普通用户创建入口，管理员用户名和密码会写入 `/data/config.yml`；后续修改管理员账号时需要编辑该文件并重启 StatefulSet。其他用户从 Users 页面创建，并可配置独立目录范围和细粒度权限。

## 常见使用场景

- **个人文件云**：在一个私有 Web 界面中保存文档、图片、压缩包和项目文件。
- **小团队文件共享**：创建多个账号，通过目录范围和权限设置隔离团队成员的数据。
- **客户交付**：为单个文件生成带密码或有效期的分享链接，避免暴露完整文件树。
- **轻量代码协作**：在浏览器中打开小型文本、配置和源码文件，并由多名用户实时编辑。
- **可恢复的共享存储**：把删除文件保留在七天回收站中，并查看上传、重命名、下载和删除记录。
- **私有基础设施**：在独立 Kubernetes 命名空间中运行完整文件服务，并使用持久存储和 HTTPS。

## FolderHost 托管依赖

模板会创建 FolderHost StatefulSet、启动配置 ConfigMap、`prepare-data` 初始化容器、应用容器、1Gi 数据卷、ClusterIP Service、HTTP 边缘 Ingress、专用 `/ws` WebSocket Ingress 和 Sealos App 入口。应用镜像包含 Web 服务、SQLite、文件管理器、分享服务、WebSocket 编辑器、账号数据库、回收站和审计日志。FolderHost 不需要外部数据库、缓存、对象存储或消息队列。

### 部署依赖

- [FolderHost 官方网站](https://folderhost.org/) - 产品概览、快速开始、功能说明和文档入口
- [FolderHost GitHub 仓库](https://github.com/MertJSX/folderhost) - 源代码、发行版本、Issue、讨论和贡献指南
- [官方 Docker 说明](https://github.com/MertJSX/folderhost/blob/v26.11.0/README.md#docker) - Docker 运行命令、端口、数据卷和默认配置
- [官方生产 Compose 文件](https://github.com/MertJSX/folderhost/blob/v26.11.0/docker-compose.prod.yml) - 上游单服务端口和数据卷映射
- [官方生产 Dockerfile](https://github.com/MertJSX/folderhost/blob/v26.11.0/Dockerfile.prod) - Linux 镜像构建和运行时定义
- [FolderHost 发行版本](https://github.com/MertJSX/folderhost/releases) - 版本标签、二进制包和发行说明
- [FolderHost Docker Hub 镜像](https://hub.docker.com/r/mertjsx/folderhost) - 已发布容器镜像
- [FolderHost Issues](https://github.com/MertJSX/folderhost/issues) - 问题反馈和部署支持

## 实现细节

**架构组件：**

- **FolderHost StatefulSet**：一个副本，一个主应用容器，使用摘要固定的 FolderHost v26.11.0 镜像并监听容器端口 `5000`。
- **应用容器**：运行 Go Web 服务并承载 React 界面、文件操作 API、SQLite 数据库、分享 API、WebSocket 编辑器、用户管理、回收站和审计日志。
- **`prepare-data` 初始化容器**：运行 `busybox:1.37.0`，复制初始 `config.yml`，创建 `/data/host`、`/data/recovery_bin` 和 `/data/tmp`，并在后续启动时保留已有配置。
- **启动配置 ConfigMap**：使用路径转换后的键名保存初始 `config.yml`，并以只读方式挂载到初始化容器的 `/bootstrap/config.yml`。
- **持久数据卷**：位于 `/data` 的 1Gi ReadWriteOnce 数据卷，保存 `config.yml`、`database.db`、`host`、`recovery_bin`、`tmp` 和自动生成的 `services.yml`。
- **Service 和 Ingress**：ClusterIP Service 将端口 `80` 转发到名为 `http` 的容器端口。HTTP 边缘 Ingress 发布自动生成的 Sealos 域名，支持 32Mi 请求体、关闭代理缓冲、HTTP/1.1 上游传输和标准 300 秒读写超时。`/ws` WebSocket Ingress 把读写超时提高到 3600 秒。
- **Sealos App 入口**：桌面和 Launchpad 快捷入口，打开自动生成的公网 HTTPS 地址。
- **安全上下文**：Pod 以 UID/GID `1000` 运行，启用 `RuntimeDefault` seccomp，禁止权限提升并移除全部 Linux capabilities。

**配置：**

- **镜像**：`mertjsx/folderhost:v26.11.0@sha256:71b8b347cf18dfc701506f240ae678b03112b20ddfb9e0cf3329e541c2a047cf`
- **容器端口**：`5000`；Service 监听 `80` 并转发到名为 `http` 的端口
- **运行目录**：`workingDir=/data`、`HOME=/data`，主进程命令为 `/app/folderhost`
- **管理员输入**：`admin_username` 默认为 `admin`；`admin_password` 为必填项；建议使用 8-64 个字符的强密码并避免双引号
- **存储输入**：`storage_limit` 默认为 `10 GB`，用于设置 FolderHost 的逻辑共享目录配额；留空会移除应用级配额
- **首次启动**：初始化容器将渲染后的配置复制到 `/data/config.yml`，FolderHost 随后创建 `database.db`，并根据配置文件同步管理员记录
- **管理员修改**：编辑 `/data/config.yml` 后重启 StatefulSet；已存在部署仅修改模板输入时，持久配置会保持不变
- **JWT 签名**：`secret_jwt_key` 在每次部署时由 `random(64)` 生成并保存到 `config.yml`；保持该值不变可让现有会话继续有效
- **SQLite 与分享状态**：`database.db` 保存用户、权限、分享记录和回收站元数据；文件树位于 `/data/host`
- **回收站**：默认启用，应用级容量限制为 `5 GB`，并在 `7d` 后自动清理；删除的文件会移动到 `/data/recovery_bin`
- **审计日志**：默认启用并保留七天；Logs 页面记录登录、上传、下载、重命名、删除、恢复、分享和用户管理操作
- **时区与运行身份**：`TZ=Asia/Shanghai`；Pod 使用固定 UID/GID `1000` 和 `fsGroup` `1000`
- **健康检查**：启动、就绪和存活探针请求 `/`；启动窗口最长 300 秒，就绪检查每十秒执行一次，存活检查每二十秒执行一次
- **上传路径**：Ingress 和 Fiber 服务都接受最大 32Mi 的请求体；Web 客户端将较大文件拆分为 16Mi 请求
- **编辑器路径**：浏览器编辑器接受最大 200KiB 的文本文件，并通过 `/ws/<path>` 同步编辑内容
- **分享路径**：公开链接使用 `/share/<id>`，可设置密码和过期时间
- **可选 Docker 服务**：此 Kubernetes 模板不暴露 Docker socket，因此 Services 页面保持为空；文件存储、分享、编辑、用户、回收站和日志均可正常使用

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| FolderHost | 100m | 1 | 25Mi | 256Mi | `/data` 1Gi ReadWriteOnce PVC |
| `prepare-data` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 共享 `/data` PVC |

Sealos 线上验证覆盖管理员登录、目录创建、1MiB 文件上传和逐字节一致的下载、重命名、带密码公开分享、回收站恢复、只读范围用户、两个客户端之间的 WebSocket 实时编辑，以及 Users、Recovery、Services 和 Logs 页面；Pod 重建后文件、用户、配置、分享记录和回收站记录全部保留，且重启次数为零。最终的 `1` CPU 和 `256Mi` 内存档位约 13 秒进入 Ready，在 60 秒窗口中采样到 `7-30m` CPU 和 `71-139Mi` 内存，CFS 节流周期占比为 8.2%。`128Mi` 内存档位在上传过程中触发 `OOMKilled`，已排除。

## 为什么在 Sealos 上部署 FolderHost？

- **一键文件云**：通过一个模板创建应用、数据卷、启动准备、Service、Ingress 和桌面入口。
- **托管 HTTPS 与 WebSocket 路由**：通过 TLS 域名发布界面，并由专用 `/ws` Ingress 保持长时间编辑器连接。
- **持久应用状态**：Pod 重建后保留账号、权限、文件、分享、回收站记录和审计历史。
- **可扩展存储**：从持久 1Gi 数据卷起步，并可通过 Sealos 数据卷资源卡扩容文件树。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、资源卡和事件。
- **命名空间隔离**：把完整文件服务和 SQLite 数据库放在独立命名空间中。
- **按量使用资源**：使用较小的 CPU 请求，并在用户数量或文件操作增加时调整限制或数据卷。

## 部署指南

1. 打开 [FolderHost 模板](https://sealos.io/products/app-store/folderhost)，点击 **立即部署**。
2. 设置管理员用户名和密码，保留自动生成的应用名称和域名，并按需修改默认的 `10 GB` 逻辑存储配额。
3. 提交部署。典型部署会在 2-3 分钟内完成，首次拉取镜像可能需要更长时间。
4. StatefulSet 进入 Ready 后打开公网 HTTPS 地址，使用第 2 步输入的管理员凭据登录。
5. 在存储超过 1Gi 文件前，通过 StatefulSet 数据卷或 Sealos 数据卷资源卡扩容 `/data`。`storage_limit` 输入是逻辑配额，可用容量由数据卷决定。
6. 创建目录、上传小文件并下载，确认浏览器到 Pod 的完整路径。
7. 打开文件操作菜单创建分享链接，并用无痕窗口访问生成的 `/share/<id>` 页面。
8. 打开 **Users > Add User** 创建普通账号，设置目录范围和权限，再以该用户登录验证受限文件视图。
9. 在升级或大幅调整权限前，备份完整的 `/data` 数据卷。

## 登录与访问

登录入口为 `https://<app_host>.<Sealos domain>/login`。用户名来自 `admin_username` 部署输入，默认值为 `admin`；密码来自必填输入 `admin_password`。FolderHost 不生成随机管理员密码，也不提供首用户注册流程。

首次登录时输入管理员用户名和密码，然后进入 **Explorer**。管理员可以创建文件和目录、管理全部用户、查看回收站和日志，并发布分享链接。其他账号从 **Users > Add User** 创建；每个账号包含用户名、密码、可选目录范围（例如 `/team`）以及读取、上传、下载、编辑、删除、回收站、用户和日志权限。

管理员记录会在每次启动时根据 `/data/config.yml` 同步，Web 面板无法修改该记录。修改管理员用户名、密码、邮箱或权限时，在运行中的 Pod 内编辑配置并重启 StatefulSet：

```bash
kubectl exec -n <namespace> -it <app-name>-0 -c <app-name> -- vi /data/config.yml
kubectl rollout restart -n <namespace> statefulset/<app-name>
```

当前管理员密码不可用时，也可以使用这条流程完成密码恢复。编辑时保持 `secret_jwt_key` 不变；替换该值会让全部登录会话失效。镜像包含 `vi` 和 `sed`，当新密码不包含需要 Shell 或 sed 转义的字符时，也可以执行非交互式替换。

## 使用 FolderHost

- **Explorer**：使用 **Create a new item** 创建目录或空文件，使用 **Upload files** 打开浏览器上传器，并通过项目菜单完成重命名、复制、移动、下载、分享和删除。
- **实时编辑器**：在浏览器编辑器中打开文本文件。连接到同一 WebSocket 路径的多个客户端会接收彼此的插入、删除和替换事件；服务端将结果写入共享数据卷。
- **公开分享**：从文件创建分享，可按需设置密码和过期时间，并访问 `/share/<id>`。受密码保护的分享需要先提交正确密码，随后才会签发下载链接。
- **用户与权限**：为普通用户设置目录范围和所需权限。范围用户把配置的子树视为根目录，超出授权范围的操作会返回 HTTP `403`。
- **回收站**：删除项目时会将其移动到 Recovery Bin。用户可以把项目恢复到原父目录，或永久删除回收站记录。
- **日志**：Logs 页面记录用户操作并支持按账号筛选。自动清理会移除七天前的记录。
- **存储配额**：Explorer 顶部显示逻辑配额；真实容量由 `/data` 数据卷大小决定。

## 文件存储、分享与实时编辑

持久 `/data` 数据卷包含用于结构化应用状态的 `database.db`、运行配置 `config.yml`、共享文件树 `host` 和删除项目目录 `recovery_bin`。上传文件保留原始名称和字节。分享记录、密码哈希、过期时间、下载次数和回收站路径保存在 SQLite 中。

HTTP 边缘 Ingress 对普通请求使用标准 300 秒读写超时。`/ws` WebSocket Ingress 使用 `WS` 后端协议、HTTP/1.1、关闭代理缓冲和 3600 秒读写超时，以维持编辑器连接。部署在 Sealos 前面的自定义反向代理需要转发 `Upgrade` 和 `Connection` 请求头，对 `/ws/` 关闭响应缓冲，并使用同样较长的超时时间。

公开分享通过 `/share/<id>` 暴露单个文件。受密码保护的分享在提交正确密码前不返回下载链接。过期或指向已删除文件的分享会在下一次请求时被删除或拒绝。分享链接适用于单个文件，应用不会把完整 Explorer 发布为未认证目录。

## 备份与恢复

备份完整的 `/data` 数据卷，其中包含 SQLite 数据库、管理员配置、JWT 签名密钥、用户账号、分享记录、`host` 文件树、回收站项目和审计状态。仅复制 `/data/host` 会保留上传文件，但缺少账号和分享元数据。

一致性备份建议使用 Sealos 数据卷快照或存储级 PersistentVolumeClaim 复制。执行手工文件系统复制时，先把 StatefulSet 缩容到零，复制 `/data`，再恢复到一个副本：

```bash
kubectl scale -n <namespace> statefulset/<app-name> --replicas=0
# 复制或快照 /data 数据卷。
kubectl scale -n <namespace> statefulset/<app-name> --replicas=1
```

恢复时需要同时恢复 `database.db` 和 `config.yml`。使用不同 `secret_jwt_key` 恢复数据库会让全部会话退出登录；恢复数据库但缺少匹配的 `host` 目录会让分享和回收站记录指向不存在的文件。

## 扩缩容

模板固定一个 StatefulSet 副本，并把 Sealos 最小和最大副本数都设置为 `1`。SQLite 和 ReadWriteOnce `/data` 数据卷采用单写模型，多个应用 Pod 同时访问相同文件会产生重复写入，并破坏分享与回收站一致性。水平扩缩容需要外部数据库、共享文件系统和单独的应用适配评审。

实测纵向配置为 `100m` CPU 请求、`1` CPU 限制、`25Mi` 内存请求和 `256Mi` 内存限制。`500m` CPU 限制产生 12.8% CFS 节流和较慢冷启动；`1` CPU 档位为 8.2% 节流，并约 13 秒进入 Ready。`128Mi` 内存档位在 1MiB 上传过程中触发 `OOMKilled`，因此内存至少保留 `256Mi`；大量并发用户、大型目录列表或频繁归档操作可使用 `512Mi`。

`/data` 数据卷从 1Gi 起步，可通过 StatefulSet 数据卷或 Sealos 数据卷资源卡扩容。只有在数据卷具备足够剩余空间后再提高逻辑 `storage_limit`。Pod 重建后，已有文件会继续保留在扩容后的文件系统中。

## 故障排查

### 重新部署后管理员输入没有生效

初始化容器仅在 `/data/config.yml` 不存在时复制渲染配置。重新部署会复用已有数据卷并保留之前的管理员凭据。在 Pod 内编辑 `/data/config.yml`，然后执行 `kubectl rollout restart -n <namespace> statefulset/<app-name>`。在同一次编辑中修改 `secret_jwt_key` 会让全部账号退出登录。

### Pod 因 `OOMKilled` 被终止

服务端把 SQLite、目录缓存、上传缓冲和 Web 界面放在同一个容器中。`128Mi` 档位在 1MiB 上传过程中被终止；请把内存限制提高到至少 `256Mi`，高负载场景使用 `512Mi`。通过以下命令确认终止原因和重启次数：

```bash
kubectl describe pod -n <namespace> <app-name>-0
```

### 数据卷仍有空间但上传失败

请同时检查两类限制。`storage_limit` 是 `config.yml` 中的逻辑配额，`/data` PersistentVolumeClaim 提供物理容量。配额低于可用空间时，需要同步扩容数据卷并更新配置。还要确认单个请求低于 Ingress 和 Fiber 的 32Mi 请求体限制；Web 客户端对大文件使用 16Mi 分片。

### 协作编辑后 Explorer 显示旧的文件大小

目录数据会为了性能而缓存。WebSocket 写入后，当前文件列表可能在目录刷新前继续显示旧大小。点击 **Refresh**，或在 Explorer 设置中关闭目录缓存后再使用大小信息计算配额。

### 编辑器反复重连或无法同步

编辑器通过 `/ws/<path>` 并携带查询参数中的 JWT 建立连接。让专用 WebSocket Ingress 保持 `WS` 后端协议、关闭 `proxy-buffering`、使用 HTTP/1.1 上游传输和 3600 秒读写超时。自定义边缘代理必须转发 WebSocket Upgrade 请求头。令牌过期或公网域名变化后，请重新登录。

### Services 页面显示没有配置服务

FolderHost 可以通过 `services.yml` 管理由 Docker 承载的辅助服务，此模板有意在没有 Docker socket 的情况下运行应用，因此 Services 页面保持为空。文件管理、分享、用户、协作、回收站和日志均可正常使用；辅助服务应作为独立 Kubernetes 工作负载部署，并通过公网或集群地址连接。

### 范围用户收到 HTTP 403

账号范围相对于共享根目录。范围为 `/team` 的用户只能访问 `/data/host/team` 以下内容，每项操作还需要对应权限。打开 **Users**，选择该账号，并检查范围以及读取、上传、下载、修改、删除、回收站和管理权限。

### 已删除文件不在实时文件树中

回收站启用后，删除操作会把项目移动到 `/data/recovery_bin`。打开 **Recovery** 页面恢复项目，或永久移除回收站记录。超过配置窗口 `7d` 的回收站项目会自动清理。

### 获取帮助

- [FolderHost 文档](https://folderhost.org/)
- [FolderHost 配置参考](https://github.com/MertJSX/folderhost/blob/v26.11.0/README.md#configuration)
- [FolderHost GitHub Issues](https://github.com/MertJSX/folderhost/issues)
- [FolderHost 发行版本](https://github.com/MertJSX/folderhost/releases)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

FolderHost 使用 [GNU General Public License v3.0](https://github.com/MertJSX/folderhost/blob/v26.11.0/LICENSE) 发布。此 Sealos 模板使用 templates 仓库许可证。
