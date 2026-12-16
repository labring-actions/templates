# 在 Sealos 上部署和托管 ScreenTinker

ScreenTinker 是开源、可自托管的数字标牌平台，可通过统一的 Web 仪表盘管理屏幕、媒体、播放列表、排期、小组件和远程播放器。此 Sealos 模板运行一个 ScreenTinker 3.4.0 StatefulSet 副本，将 SQLite 和上传媒体保存在 1Gi 持久卷中，提供自动生成的 HTTPS 域名和首个用户管理员设置流程。

![ScreenTinker 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/screentinker/website-screenshot.webp)

## 关于托管 ScreenTinker

模板创建一个 StatefulSet、一个 Service、一个 TLS Ingress、一个 Sealos App 入口和一个持久卷声明。ScreenTinker 监听 `3001` 端口，在同一个容器中提供仪表盘、REST 与 WebSocket API、浏览器播放器、内置播放器下载文件以及 `/api/status`。官方镜像包含 Node.js、SQLite 支持和用于生成视频缩略图的 ffmpeg。

所有持久化应用状态都存放在 `/data` 下：SQLite 数据库位于 `/data/db`，上传媒体位于 `/data/uploads`，自动生成的签名和加密材料位于 `/data/certs`，可选插件位于 `/data/plugins`。数据库迁移会在启动过程中自动执行。

镜像默认以 `SELF_HOSTED=true` 启动。空数据库中，首个使用一次性设置码完成注册的账号会成为平台管理员。在首个账号创建前，ScreenTinker 会在每次启动时向 Pod 日志打印新的设置码。公网 Ingress 接受最大 `32Mi` 的请求体，而应用自身的默认 `MAX_FILE_SIZE` 为 `500MB`；此模板中的上传大小由 Ingress 限制决定。

## 常见使用场景

- **零售和餐饮标牌**：通过一个仪表盘发布菜单、促销、排队屏幕、营业时间和定时公告。
- **办公与园区信息发布**：管理大厅屏幕、会议室标牌、内部通知、紧急消息以及多个屏幕分组。
- **餐厅和诊所排队**：将浏览器或原生播放器与“正在叫号”屏幕及公开二维码流程配合使用。
- **小型数字标牌屏幕组**：将媒体和播放列表分配给单块屏幕、分组或视频墙，无需按屏幕数量购买 SaaS 账号。
- **自托管内容运营**：将数据库、上传媒体、账号数据和播放配置保存在可控的持久化部署中。

## 托管 ScreenTinker 的依赖

- 一个能够调度单个副本的 Sealos 工作区，使用 `500m` CPU 上限、`256Mi` 内存上限和一个 `1Gi` 持久卷声明。
- 名为 `openebs-backup` 的 StorageClass，模板使用它创建 ReadWriteOnce 数据卷。
- 用于仪表盘和 WebSocket 连接的公共 HTTPS 域名。Sealos 会自动生成 Ingress 域名和证书。
- 用于仪表盘和 Web 播放器的现代浏览器。屏幕也可以使用 ScreenTinker 内置的 Android、Tizen、webOS 和 Raspberry Pi 播放器软件包。
- 部署后配置外部媒体 URL、日历、数据源、Webhook、AI 服务或其他集成时所需的出站 HTTPS 访问。仪表盘、本地媒体、播放列表和播放器的核心功能可只依赖本地存储运行。
- 模板包含 SQLite、ffmpeg 和 Web 应用。它无需外部数据库、Redis 缓存、消息代理、对象存储桶或边车容器。

### 部署依赖

- [ScreenTinker 官方网站](https://screentinker.com) - 产品概览、指南、API 文档和托管服务信息。
- [ScreenTinker GitHub 仓库](https://github.com/screentinker/screentinker) - 源代码、版本、Issue 和路线图。
- [ScreenTinker Docker 指南](https://github.com/screentinker/screentinker/blob/v3.4.0/docs/docker.md) - 首次启动、设置码、持久数据、代理行为、备份和升级。
- [ScreenTinker Dockerfile](https://github.com/screentinker/screentinker/blob/v3.4.0/Dockerfile) - 官方容器镜像构建与运行基线。
- [ScreenTinker Compose 示例](https://github.com/screentinker/screentinker/blob/v3.4.0/docker-compose.example.yml) - 官方单服务拓扑、存储卷、环境变量和健康检查。
- [ScreenTinker Issues](https://github.com/screentinker/screentinker/issues) - 上游缺陷报告与支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/screentinker`）**：定义本地化标题、官方网站与仓库、中英文描述、中英文 README 链接、图标、截图、生成的 `app_name` 和生成的 `app_host`。
- **ScreenTinker StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，使用 `revisionHistoryLimit: 1` 和稳定的 `serviceName`，Launchpad 最小及最大副本数均固定为 `1`。Pod 禁止挂载 ServiceAccount 令牌，以 UID/GID `1001` 运行，启用 `RuntimeDefault` seccomp，禁止提权，并移除全部 Linux capabilities。
- **ScreenTinker 容器（`${{ defaults.app_name }}`）**：运行固定版本的 ScreenTinker 3.4.0 镜像，在 `3001/tcp` 上监听名为 `http` 的端口，提供仪表盘、API、健康端点、Web 播放器、内置播放器下载和静态资源。
- **持久化数据卷（`vn-data`）**：位于 `openebs-backup` 上的 1Gi ReadWriteOnce 声明，带有 `path: /data` 注解并挂载至 `/data`。它保存 SQLite、上传文件、生成的密钥和插件。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 将 `80/tcp` 公开为 `http`，流量转发至容器的 `3001/tcp`。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过受管 TLS 发布生成的域名，启用 HTTP 到 HTTPS 跳转、`32Mi` 请求体上限、64k 请求及代理缓冲区、300 秒读写超时、HTTP/1.1 代理，并为常见脚本、样式和图片资源配置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：从 Launchpad 和 Sealos Desktop 打开生成的 HTTPS URL。
- **运行时资源清单**：渲染后的模板包含一个 StatefulSet、一个数据卷声明、一个 Service、一个 Ingress 和一个 App 入口。它不会创建 init 容器、Job、边车容器、外部数据库、Redis 实例、对象存储桶或应用 ConfigMap。

**配置：**

- **镜像和端口**：`ghcr.io/screentinker/screentinker:3.4.0@sha256:81dbf919d89cbb61d73218c60568eb5c4b0388e5d9baaddc6b70f7e04a7edc46`，版本 `3.4.0`，使用 `imagePullPolicy: IfNotPresent`。服务器监听 `3001/tcp`。
- **运行时**：`NODE_ENV=production`、`SELF_HOSTED=true`、`DATA_DIR=/data`、`PORT=3001`、`TZ=Asia/Shanghai`。
- **公网源地址**：`APP_URL` 根据 Ingress 域名生成为 `https://<app-host>.<Sealos domain>`，用于邮件链接和生成的集成。
- **首次运行身份**：模板不包含预置管理员或密码。数据库中尚无账号时，服务器会在 Pod 日志打印最新的 `FIRST-RUN SETUP CODE`。首个输入该设置码完成注册的用户将成为平台管理员。
- **持久化布局**：SQLite 将应用状态保存在 `/data/db/remote_display.db` 及其 WAL 伴随文件中。上传文件使用 `/data/uploads`，生成的签名材料使用 `/data/certs`，可选插件使用 `/data/plugins`。
- **数据库生命周期**：SQLite 内嵌在应用中，迁移会在启动时自动执行。无需独立的数据库服务或手动迁移命令。
- **上传行为**：Ingress 接受最大 `32Mi` 的请求体。更大的文件会在到达 ScreenTinker 前被 NGINX 拒绝。应用文档中的默认 `MAX_FILE_SIZE` 为 `500MB`，仅修改应用设置不会改变代理上限。
- **健康探针**：启动探针每 5 秒调用 `GET /api/status`，超时 3 秒，失败阈值 `60`。就绪探针每 10 秒调用，阈值 `3`；存活探针每 20 秒调用，阈值 `3`。
- **运行身份与安全**：Pod 以非 root UID/GID `1001` 运行，使用 `fsGroup: 1001` 和 `OnRootMismatch`，启用 `RuntimeDefault` seccomp，禁止提权，移除全部 capabilities，并禁用自动挂载的 ServiceAccount 令牌。
- **播放器与 WebSocket 服务**：容器在 TLS Ingress 后监听明文 HTTP。HTTP/1.1 代理和 300 秒超时可支持仪表盘的长连接 Socket.IO，实际行为仍受上游 ping 间隔影响。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| ScreenTinker 应用 | 50m | 500m | 25Mi | 256Mi | 1Gi ReadWriteOnce |

2026-12-17 的 Sealos 线上验证覆盖了首个用户设置、管理员登录与退出、两张 PNG 上传、内容库、播放列表编辑与发布、健康端点、日志以及 Pod 替换后的持久化。`500m / 256Mi` 基线记录的 CPU 峰值为 `0.1172` 核、内存峰值为 `152.6MiB`、CFS 限流为 `3/586`（`0.51%`），重启和 OOM 次数均为 0。`128Mi` 候选方案在第二次上传时被 OOMKilled，因此模板保留 `256Mi`。最终配置执行操作后的 60 秒采样记录 CPU 峰值 `0.0534` 核、内存峰值 `130.9MiB`、限流 `1/341`（`0.29%`）、持续 Ready、重启 0 次、内存事件 OOM 0 次。

## 为什么在 Sealos 上部署 ScreenTinker？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管 ScreenTinker 实例提供计算、存储、HTTPS 和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久卷声明、Service、TLS Ingress 和 App 入口。
- **受管公网 HTTPS**：使用自动生成的证书和域名访问仪表盘、WebSocket 流量和 Web 播放器。
- **持久化应用存储**：将 SQLite、上传文件和生成的密钥保存到 Pod 替换后仍可复用的 Kubernetes 卷声明中。
- **Kubernetes 运维**：在 Canvas 中检查 Pod 状态、日志、事件、资源使用、滚动发布状态和 PVC。
- **按量使用资源**：从已验证的 `500m / 256Mi` 配置起步，在内容处理或访问需求增长时提高 CPU 或内存。
- **Canvas 与 AI 对话**：在同一个 Sealos 工作区中查看部署健康状态并获取运维建议。

## 部署指南

1. 打开 [ScreenTinker 模板](https://sealos.io/products/app-store/screentinker)，点击 **Deploy Now**。
2. 保留生成的应用程序名称和公网域名，然后提交部署。模板会自动配置持久卷、Service、TLS Ingress 和 App 入口。
3. 典型部署耗时为 2-3 分钟。首次拉取镜像可能更久；可在 Canvas 中查看 StatefulSet、Pod、PVC、Service、Ingress 和 App 入口。
4. 等待 ScreenTinker Pod 显示 `1/1 Running` 且重启次数为 0，并确认 `1Gi` 卷声明处于 `Bound` 状态。
5. 打开 Pod 日志并查找最新的 `FIRST-RUN SETUP CODE` 行。数据库尚无账号时，服务器才会打印该行。
6. 打开 App 卡片或生成的 HTTPS URL，注册第一个账号并输入设置码。首个账号将成为平台管理员。
7. 创建一项内容，将其加入播放列表并发布，确认仪表盘显示已发布状态。
8. 打开 `/player` 使用 Web 播放器，或查看 `/download` 中的内置原生播放器软件包。确认 `/api/status` 返回 HTTP 200，并检查 Pod 日志是否存在持续错误。
9. 删除闲置部署前检查 PVC 和测试媒体。移除 App 或 Instance 后，StatefulSet 的 PVC 可能仍然保留。

## 登录与首次设置

仪表盘入口为 `https://<app-host>.<Sealos domain>/`。全新的自托管部署会将公网 URL 重定向到首个用户设置流程。模板不包含预置管理员账号或固定密码。

ScreenTinker 要求首个账号提供一次性设置码，以避免仅凭最先访问网络的人就取得服务器。请从运行中的 Pod 获取最新设置码：

1. 打开 **Canvas → Workloads**，选择 ScreenTinker Pod，然后打开 **Logs**。
2. 在启动横幅附近找到 `FIRST-RUN SETUP CODE:` 行。相同设置码也会显示在其下方紧接着的两行中。
3. 在可访问工作区的终端中，对应命令如下：

```bash
kubectl -n <namespace> logs statefulset/<generated-app-name> | grep -A1 "FIRST-RUN SETUP CODE"
```

4. 返回生成的 HTTPS URL，选择注册或设置操作，输入设置码并创建首个账号。
5. 首个账号会成为平台管理员并获得完整工作区权限。后续登录使用同一公网 URL 和 `/app` 仪表盘。
6. 退出并重新登录一次以确认凭据。替换 Pod 后，账号会通过 `/data` 保留。

在首个账号创建前，服务器每次启动都会生成新的设置码，因此请始终使用当前 Pod 展示的最新值。同一地址连续输入 10 次错误设置码后会锁定 15 分钟。首个账号创建完成后，设置码不再出现。

设置完成后若忘记管理员密码，请在 Pod 中或挂载同一 `/data` 卷的容器终端运行：

```bash
node /app/scripts/reset-admin.js
```

上游恢复工具会打印一次性管理员令牌，以及使用该令牌的 URL 或操作说明。请将令牌视为密码，避免写入共享日志。

## 使用 ScreenTinker

### 内容与播放列表

打开 **发布 → 内容** 可上传图片、视频、音频、PDF、HTML 包或媒体 URL。已验证流程上传了两张 PNG，确认二者都出现在内容库中，将第二张图片加入现有播放列表并发布。UI 显示 `Playlist published, devices updated`。

播放列表编辑支持排序、时长、排期、转场设置、布局选择、启用或停用控制以及发布。草稿修改会与最近一次发布的版本分开保存，直到选择 **发布** 后才更新。

### 屏幕与 Web 播放器

在现代浏览器中打开 `/player` 可使用 Web 播放器。发布镜像还通过 `/download` 和专用下载路由提供内置 Android APK、Tizen 软件包、webOS 软件包和 Raspberry Pi 软件包。打开播放器后，在仪表盘输入屏幕显示的配对码，再分配已发布的播放列表或排期即可配对设备。

原生播放器软件包随应用镜像版本发布。Android 播放器可使用镜像提供的更新端点；零售 Tizen 安装需要经过相应签名的软件包。替换内置软件包前请阅读官方 Docker 指南。

### 健康与运行检查

`GET /api/status` 为公开端点，返回应用版本、运行时间、WebSocket 循环延迟、功能能力和维护状态。线上验证中，版本 `3.4.0` 返回 HTTP 200。不存在的 API 路由返回 HTTP 404，未认证的账号请求返回 HTTP 401，缺失的静态资源返回 HTTP 404。应用客户端路由会为未知浏览器路径返回 SPA 页面外壳。

启动日志会报告 SQLite 迁移活动、公开 `APP_URL`、ffmpeg 可用性、后台服务以及迁移或存储错误。升级或意外重启后，请检查当前及上一个容器实例的日志。

## 数据持久化与备份

StatefulSet 将 1Gi 的 `vn-data` 卷声明挂载到 `/data`。数据库文件为 `/data/db/remote_display.db`，旁边还有 SQLite WAL 和共享内存文件。上传媒体位于 `/data/uploads`，生成的签名材料位于 `/data/certs`，可选插件位于 `/data/plugins`。

备份时应将数据库、生成的密钥材料和上传文件一起保存。仪表盘数据库导出覆盖 SQLite 数据，`/data/certs` 则用于解密已保存的密钥并读取存储的凭据。官方 Docker 指南提供了 SQLite 一致性快照命令、完整卷归档、恢复流程和升级顺序。

保持相同应用身份的替换 Pod 会复用该卷声明，并保留管理员账号、上传媒体、播放列表和会话。删除 Instance 或 App 后，StatefulSet 的 PVC 可能仍然保留。明确弃用部署时，请在 Canvas 中检查并删除闲置卷声明。

## 扩缩容

模板通过 `spec.replicas` 以及 Launchpad 的最小和最大副本注解将一个 StatefulSet 固定为单副本。SQLite 和 ReadWriteOnce `/data` 卷声明要求只有一个写入者，因此在此卷上运行多个副本超出了当前支持的拓扑。

可通过 StatefulSet 资源卡片进行纵向扩容。已验证的低负载配置使用 `50m` CPU、`25Mi` 内存请求和 `500m` CPU、`256Mi` 内存上限。每次调整一档资源，创建新的滚动发布，并重复管理员登录、媒体上传、内容浏览、播放列表发布、`/api/status`、OOM 检查、CFS 限流检查和 60 秒稳定性采样。处理更大图片或视频时可先提高内存；并发仪表盘用户或媒体任务增加时可提高 CPU。`128Mi` 测试在媒体上传期间被 OOMKilled，低于已验证的最低配置。

如需多个写入者或水平 Web 副本，请遵循 ScreenTinker 官方扩容文档，配置主服务器和副本角色。该拓扑需要定制的多实例部署和数据流设计，超出此单副本模板的范围。

`/data` 卷声明初始容量为 `1Gi`。请在 Canvas 中监控 PVC 使用量，并在数据库和上传内容占满空间前通过 StorageClass 扩容。迁移到更大的卷时应保留完整的 `/data` 目录。

## 故障排查

### 找不到首次设置码或设置码被拒绝

服务器仅在尚无账号时打印 `FIRST-RUN SETUP CODE`。请检查当前 Pod 的日志；每次重启都会生成新的设置码哈希，因此应使用最新值。同一地址连续输入 10 次错误设置码后会锁定 15 分钟。等待锁定结束后，再从同一地址或其他允许访问的地址重试。

数据库已有管理员后，设置码不再出现。管理员密码丢失时，可在容器中运行 `node /app/scripts/reset-admin.js`，并按工具打印的一次性令牌说明恢复访问。

### 上传返回 HTTP 413

Ingress 将 `proxy-body-size` 设置为 `32Mi`。请压缩、缩小或拆分超过上限的文件，或在 Ingress 上提高 `nginx.ingress.kubernetes.io/proxy-body-size`，并保持任意外部代理使用相同或更高的上限。应用默认的 `MAX_FILE_SIZE` 是独立设置，不会提高 NGINX 的请求上限。

### 上传返回 HTTP 503 或 Pod 重启

媒体处理期间的内存压力可能导致容器终止。已验证模板使用 `256Mi`；`128Mi` 候选配置在第二次图片上传期间被 OOMKilled。请检查 Pod 与 cgroup 状态：

```bash
kubectl describe pod -n <namespace> <screentinker-pod>
kubectl logs -n <namespace> <screentinker-pod> --previous --tail=300
kubectl exec -n <namespace> <screentinker-pod> -- cat /sys/fs/cgroup/memory.events
```

处理更大媒体或并发任务时，请保持 `256Mi` 内存上限或按 Sealos 资源档位提高一档。确认 PVC 处于 `Bound` 状态、`/data` 可由 UID/GID `1001` 写入，并检查容器退出原因是否为 `OOMKilled`。

### 屏幕断开连接或显示旧内容

仪表盘和播放器会话使用长连接 WebSocket。请确认 Ingress 和其他代理支持 HTTP/1.1 Upgrade 头，并允许超过 ScreenTinker ping 间隔的空闲时间。此模板使用 HTTP/1.1 代理和 300 秒读写超时。

确认生成域名与 `APP_URL` 一致、播放器能够访问公网 HTTPS 端点，并且播放列表已经发布。草稿播放列表修改会保持暂存状态，直到 **发布** 完成。

### 数据库锁定或重建后状态消失

请让一个 ScreenTinker 副本使用一个 ReadWriteOnce `/data` 卷声明。新的应用名称会创建新卷声明和空数据库。检查 StatefulSet 是否继续使用原卷声明：

```bash
kubectl get statefulset,pod,pvc -n <namespace> | grep <app-name>
```

恢复时请将数据库文件、`/data/uploads` 和 `/data/certs` 一起放入新的卷声明，并保持原部署身份。更改生成的 JWT 密钥或丢失 `/data/certs` 会导致用户退出登录，也可能使之前保存的密钥无法读取。

### Pod 运行缓慢或出现 CFS 限流

请检查实时用量和重启原因，然后逐档提高 CPU 或内存上限：

```bash
kubectl top pod -n <namespace> <screentinker-pod>
kubectl exec -n <namespace> <screentinker-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <screentinker-pod> -- cat /sys/fs/cgroup/memory.events
```

每次滚动发布后，重复上传、播放列表、登录、就绪检查和 60 秒稳定性验证。已验证工作流中的 `500m / 256Mi` 基线配置记录到较低限流；更高并发或视频转码场景可考虑下一档 CPU。

### 获取帮助

- [ScreenTinker Docker 与运维指南](https://github.com/screentinker/screentinker/blob/v3.4.0/docs/docker.md)
- [ScreenTinker 文档](https://screentinker.com/docs)
- [ScreenTinker GitHub Issues](https://github.com/screentinker/screentinker/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

ScreenTinker 使用 [MIT License](https://github.com/screentinker/screentinker/blob/v3.4.0/LICENSE)。此 Sealos 模板遵循 templates 仓库许可证。
