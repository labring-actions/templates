# 在 Sealos 上部署和托管 Haven

Haven 是一个开源的自托管私密聊天服务器，支持频道、私信、角色权限、内容管理、文件上传和语音通话。本 Sealos 模板使用单副本 StatefulSet 运行 Haven 4.32.0，将 SQLite 数据保存在持久卷上，并可选择使用私有 Sealos 对象存储桶保存上传的媒体文件。

![Haven 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/haven/website-screenshot.webp)

## 关于 Haven 托管

Haven 为小型社区、朋友群组或团队提供完全由自己掌控的私密通信服务器。成员无需邮箱服务即可注册账号，通过八位频道代码创建或加入频道，发送消息与文件、使用私信，并在统一浏览器界面中管理角色与内容。

本模板将官方摘要固定的 Haven 容器部署为一个 StatefulSet、一个 ClusterIP Service、两个 TLS Ingress、一个 Sealos App 入口，以及挂载到 `/data` 的 1Gi ReadWriteOnce 持久卷。应用通过 Sealos Ingress 运行，并设置 `FORCE_HTTP=true` 与 `TRUST_PROXY=1`，因此 Haven 在内部监听 HTTP 端口 3000，由 Sealos 终止公网 HTTPS。独立的 `/socket.io` Ingress 为实时 WebSocket 流量提供升级路由和长超时配置。

可选输入 `enable_s3_storage` 用于选择媒体存储后端。默认值 `false` 下，Haven 将附件、头像、表情、贴纸、徽章、身份图标、音效和服务器图片保存在 `/data/uploads`。设置为 `true` 时，模板创建私有 Sealos `ObjectStorageBucket`，Haven 将这些媒体对象保存在桶中，同时继续通过自身的 `/uploads/...` 路由提供下载。SQLite 数据库、`.env`、证书和已安装的 S3 扩展始终保存在 `/data`。

## 常见使用场景

- **私密社区聊天**：为朋友或小型团队托管频道、话题、私信、表情回应、搜索和文件共享。
- **自托管 Discord 风格服务器**：创建公开或私密频道、分配角色、配置内容管理，并通过频道代码邀请成员。
- **私密媒体共享**：将附件和服务器图片保存在持久卷本地，或保存在私有 Sealos 对象存储桶中。
- **基于角色的协作**：使用服务器角色、频道权限、公告、论坛、日历、置顶和慢速频道组织讨论。
- **内部团队通信**：在 Kubernetes 中运行隔离的聊天工作空间，具备公网 HTTPS、持久化数据和可控资源。

## Haven 托管依赖

本模板配置一个 StatefulSet、一个 ClusterIP Service、一个根 HTTP Ingress、一个用于 `/socket.io` 的 WebSocket Ingress、一个 Sealos App 链接、位于 `/data` 的 1Gi ReadWriteOnce 存储声明，以及由 `enable_s3_storage` 选择的条件存储资源。Haven 使用位于 `/data/haven.db` 的 SQLite，因此无需外部数据库、Redis 或消息代理。

公网 HTTPS 由 Sealos Ingress 在 `https://<app-host>.<Sealos 域名>` 提供。根 Ingress 允许最大 `32m` 的请求体，设置 300 秒代理超时，关闭代理缓冲，并缓存静态图片与脚本资源。`/socket.io` Ingress 使用 `backend-protocol: WS` 与 3600 秒读写超时，保证实时消息和实时功能保持连接。

当 `enable_s3_storage=true` 时，Haven 首次启动会将上游 S3 扩展安装到 `/data/addons/s3`。这次一次性安装需要从 `registry.npmjs.org` 下载约 16 MB 内容，因此 Pod 在首次启用 S3 的启动阶段需要能够通过 HTTPS 出站访问 `registry.npmjs.org`。后续启动会直接复用持久卷中已保存的扩展。

### 部署依赖

- [Haven 官网](https://haven-app.com/) - 官方产品网站、功能概览、客户端下载与教程
- [Haven GitHub 仓库](https://github.com/ancsemi/Haven) - 源代码、发布版本、问题反馈与文档
- [Haven v4.32.0 设置指南](https://github.com/ancsemi/Haven/blob/v4.32.0/GUIDE.md) - 反向代理、频道、管理员账号、备份、S3 媒体存储、语音与故障排查
- [官方 Docker Compose 文件](https://github.com/ancsemi/Haven/blob/v4.32.0/docker-compose.yml) - 容器环境变量约定与持久化数据目录
- [官方 Dockerfile](https://github.com/ancsemi/Haven/blob/v4.32.0/Dockerfile) - 运行时镜像构建、Node.js 版本、UID 与暴露端口
- [Haven 教程](https://haven-app.com/tutorials.html) - 首次登录、安装与桌面客户端操作演示
- [Haven GitHub Issues](https://github.com/ancsemi/Haven/issues) - 上游问题反馈与社区支持
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储、Canvas 与 Kubernetes 指南

## 实现细节

**架构组件：**

- **Haven StatefulSet（`${{ defaults.app_name }}`）**：单副本，`revisionHistoryLimit: 1`，`serviceName: ${{ defaults.app_name }}`，Launchpad 最小与最大副本注解固定为 `1`。Pod 关闭 ServiceAccount 令牌挂载，使用 `fsGroup: 1000`，启用 `RuntimeDefault` seccomp，并将 `vn-data` PVC 挂载到 `/data`。
- **应用容器（`${{ defaults.app_name }}`）**：使用摘要固定的 Haven 镜像运行 `node server.js`，监听 `0.0.0.0:3000`。它负责初始化 `/data/.env`、JWT 与 VAPID 密钥、SQLite 表结构、上传目录以及可选的 S3 扩展。容器使用 `GET /api/health` 完成 startup、readiness 与 liveness 检查。
- **本地存储分支（`enable_s3_storage=false`）**：创建 ConfigMap `${{ defaults.app_name }}-local-storage` 并注入 `HAVEN_EXTERNAL_STORAGE=false`。Haven 通过 `/data/uploads` 提供媒体文件，包括初始内置贴纸与用户上传的附件。
- **私有对象存储分支（`enable_s3_storage=true`）**：创建名为 `${{ defaults.app_name }}`、`policy: private` 的 `objectstorage.sealos.io/v1` `ObjectStorageBucket`。Haven 从 Sealos 对象存储 Secret 接收存储桶名称、S3 兼容端点、Access Key 与 Secret Key，并启用 `HAVEN_EXTERNAL_STORAGE=true`、`HAVEN_S3_FORCE_PATH_STYLE=true` 和区域 `us-east-1`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，转发到容器的 `http` 端口（`3000/tcp`）。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，将 HTTP 重定向到 HTTPS，把 `/` 转发到应用 Service，允许最大 `32m` 请求体，设置 64k 请求头与代理缓冲区，关闭代理缓冲，使用 HTTP/1.1 上游代理，配置 300 秒读写超时，并为 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 与 `.png` 资源配置 30 天缓存。
- **WebSocket Ingress（`${{ defaults.app_name }}-ws`）**：发布相同 TLS 主机名，将 `/socket.io` 转发到应用 Service，使用 `nginx.ingress.kubernetes.io/backend-protocol: WS`，关闭缓冲，并将代理读写超时设置为 3600 秒。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：`app.sealos.io/v1` 链接，可从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **持久卷（`vn-data`）**：位于 `openebs-backup` 上的 1Gi ReadWriteOnce PVC，挂载到 `/data`。它保存 `haven.db`、`.env`、`certs/`、本地模式下的 `uploads/`、启用对象存储时的 `addons/s3`、备份以及其他 Haven 运行状态。

**配置：**

- **镜像**：`ghcr.io/ancsemi/haven:4.32.0@sha256:8426dd411cd5cac1757fc9c1308ca4ee4ff1915edc67a459ab16f86505c3c084`，固定为 Haven v4.32.0。
- **生成的默认值**：`app_name` 与 `app_host` 使用 `haven-<random>` 模式，可在部署时修改。
- **模板输入**：

  | 输入 | 必填 | 默认值 | 用途 |
  | --- | --- | --- | --- |
  | `enable_s3_storage` | 否 | `false` | 创建私有 Sealos `ObjectStorageBucket` 保存上传媒体；false 时将媒体保存在 `/data/uploads` |

- **公开与内部 URL**：`PUBLIC_URL` 设置为 `https://<app_host>.<Sealos 域名>`，确保链接、回调和 OAuth 重定向使用公网 HTTPS 地址。容器监听 `0.0.0.0:3000`；Service 在集群内部暴露端口 `80`，两个公网主机名均由 Sealos Ingress 终止 TLS。
- **运行时设置**：`TZ=Asia/Shanghai`、`NODE_ENV=production`、`PORT=3000`、`HOST=0.0.0.0`、`HAVEN_IN_CONTAINER=1`、`HAVEN_DATA_DIR=/data`、`FORCE_HTTP=true`、`TRUST_PROXY=1`、`ADMIN_USERNAME=admin` 与 `SERVER_NAME=Haven`。
- **本地存储接线**：false 分支不挂载存储桶，并从 `${{ defaults.app_name }}-local-storage` ConfigMap 读取 `HAVEN_EXTERNAL_STORAGE=false`。媒体写入由持久卷支撑的 `/data/uploads`。
- **S3 存储接线**：true 分支设置 `HAVEN_EXTERNAL_STORAGE=true`、`HAVEN_S3_ENDPOINT=https://<外部对象存储端点>`、`HAVEN_S3_BUCKET=<存储桶>`、`HAVEN_S3_REGION=us-east-1`、`HAVEN_S3_ACCESS_KEY`、`HAVEN_S3_SECRET_KEY` 与 `HAVEN_S3_FORCE_PATH_STYLE=true`。端点、Access Key 与 Secret Key 来自 `object-storage-key`；存储桶名称来自 `object-storage-key-<命名空间>-<app_name>`。
- **首次启动行为**：如果 `/data/.env` 不存在，Haven 会在首次启动时创建该文件，生成强 `JWT_SECRET` 与 VAPID 密钥，初始化 SQLite 数据库，写入八个初始贴纸，并准备证书与上传目录。启用 S3 时，首次启动还会将 `@aws-sdk` 安装到 `/data/addons/s3`；已安装的扩展在 Pod 重启后继续保留。
- **账号引导**：模板固定 `ADMIN_USERNAME=admin`。首个使用用户名 `admin` 注册的账号成为服务器管理员，拥有 `Admin` 角色与通配权限。其他用户正常注册并获得成员权限。
- **持久化布局**：`/data` 是唯一持久化挂载点，保存 `haven.db`、`.env`、`certs/`、本地模式下的 `uploads/`、S3 模式下的 `addons/s3`、`media-cache/` 与备份状态。S3 模式下媒体对象保存在私有存储桶中，数据库、密钥和扩展仍保存在 `/data`。
- **健康探针**：startup、readiness 与 liveness 探针均调用 `GET /api/health`，健康响应为 `{"status":"online",...}`。startup 每 5 秒执行一次，允许连续失败 60 次；readiness 每 10 秒执行一次，允许连续失败 6 次；liveness 每 30 秒执行一次，允许连续失败 3 次。
- **安全上下文**：Pod 以非 root UID/GID `1000:1000` 运行，使用 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault` 与 `automountServiceAccountToken: false`。应用容器禁用权限提升并移除全部 Linux capabilities。
- **代理与 WebSocket 行为**：Haven 在 Sealos TLS 终止之后运行纯 HTTP。根 Ingress 处理 Web 应用和 API 路由，`/socket.io` Ingress 使用 WebSocket 后端与 3600 秒超时。两条路径通过同一公网主机名和 Service 提供访问。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Haven 应用容器 | 50m | 500m | 12Mi | 128Mi | `/data` 使用 1Gi ReadWriteOnce |

2026-12-16 的 Sealos 线上验证覆盖了全新的 `500m / 256Mi` 与 `500m / 128Mi` 两次部署，每次都完成管理员注册或登录、频道创建、消息发送、文件上传，并稳定运行至少 60 秒。在最终 `500m / 128Mi` 档位下，内存峰值约为 `60Mi`，采样区间最高平均 CPU 约为 `0.134` 核（500m 限制的 `26.8%`），CFS 节流周期为 `12/194`（`6.19%`），OOM 次数与重启次数均为 0。此前 `256Mi` 窗口同样满足 70% CPU 余量要求（CPU 峰值 `0.342` 核，节流周期 `9/171`，即 `5.26%`）。`128Mi` 是 Sealos 内存阶梯的最低档，`500m` 是应用 CPU 下限，因此该配置保留最低通过档位。S3 分支使用相同资源限制，并通过了注册、频道消息、上传下载 SHA-256 校验、匿名原始桶访问返回 HTTP `403` 以及 Pod 替换后的文件持久化验证。

## 为什么在 Sealos 上部署 Haven？

- **一键部署完整聊天服务器**：通过一个模板创建 StatefulSet、Service、根 Ingress、WebSocket Ingress、App 入口、持久卷与可选私有存储桶。
- **托管公网 HTTPS**：获得 Sealos 域名与证书，并预置 WebSocket 支持、32m 请求体、长实时连接超时与静态资源缓存。
- **持久化自托管状态**：在 Kubernetes 持久卷上保留 SQLite 数据库、生成的密钥、扩展安装结果与本地媒体文件，在 Pod 替换后继续使用。
- **可选私有对象存储**：启用私有 Sealos 存储桶保存媒体，同时保持匿名直接访问受限，并由 Haven 代理文件下载。
- **Kubernetes 原生运维**：在 Sealos Canvas 中检查 StatefulSet、Pod、Service、Ingress、PVC、ConfigMap、Secret 与可选 `ObjectStorageBucket`。
- **按需付费资源**：随着社区活跃度和媒体量增长，通过资源卡调整 CPU、内存与持久化存储。
- **安全导向的默认配置**：使用摘要固定镜像、非 root 运行、移除 capabilities、禁用权限提升、关闭 ServiceAccount 令牌挂载，并采用私有存储桶策略。
- **Canvas 与 AI 对话**：在 Sealos 工作区中查看资源用量、容器健康、日志与存储占用。

## 部署指南

1. 打开 [Haven 模板](https://sealos.io/products/app-store/haven) 并点击 **Deploy Now**（立即部署）。
2. 选择 `enable_s3_storage`。保留 `false` 可将媒体保存在持久卷的 `/data/uploads`；设置为 `true` 可创建私有 Sealos 存储桶。保留自动生成的 `app_name` 与 `app_host`，或填写有效替代值，然后提交部署。
3. 典型部署在 2-3 分钟内完成；首次镜像拉取与 S3 扩展下载可能多耗时几分钟。部署后打开 Canvas 查看 StatefulSet、Pod、PVC、Ingress、Service 与可选 `ObjectStorageBucket`。
4. 等待 Pod 显示 `1/1 Running`、PVC 显示 `Bound`，并确认容器重启次数保持为 0。确认 `GET https://<app-host>.<Sealos 域名>/api/health` 返回 HTTP `200` 且包含 `"status":"online"`。
5. 打开 `https://<app-host>.<Sealos 域名>`，切换到 **Register**，使用用户名 `admin` 和强密码创建管理员账号。提交前确认年龄与条款复选框。
6. 在应用中创建频道、发送消息并上传一个小文件。确认消息立即出现、附件下载内容一致，并确认媒体保存在所选存储后端。
7. 复制频道的八位邀请代码并分享给其他成员。其他成员注册普通账号后输入代码加入频道。
8. 在向生产流量开放前，通过 Canvas 检查容器日志、资源卡片与 PVC 使用情况。

## 注册与首次登录

公网入口为 `https://<app-host>.<Sealos 域名>`。本模板不预置默认密码，并固定 `ADMIN_USERNAME=admin`，因此首个使用用户名 `admin` 注册的账号成为服务器管理员。注册要求用户名为 3 至 20 个字符、密码至少 8 个字符并完成确认，同时勾选年满 18 周岁与服务条款复选框。

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>` 并点击 **Register**。
2. 输入用户名 `admin`，设置至少 8 个字符的强密码并确认密码。
3. 勾选年龄与服务条款确认项，然后点击 **Create account**。
4. Haven 自动登录该账号并跳转到 `/app`，在账号和成员面板显示 `ADMIN` 标识。
5. 关闭可选的桌面应用、Android 应用、设置向导和恢复代码提示。管理员此时可以在侧边栏创建频道。
6. 后续登录在公网登录页使用相同用户名与密码。退出并重新登录可验证凭据有效。

其他成员使用普通用户名注册，并通过输入八位频道代码加入频道。本模板未配置邮件投递或验证服务，因此账号恢复无需依赖邮箱。

已登录时，可在 **Settings → Recovery** 生成一次性恢复代码并妥善保存。如果忘记密码，可在登录页使用 **Forgot password?**，输入用户名、一个恢复代码和新密码。使用恢复代码会同时清除其他设备上的端到端加密密钥。登录页的 **Locked out? Admin recovery** 需要管理员账号当前密码，启用双因素认证时还需要 TOTP 验证码；它用于恢复管理员角色，无法重置已忘记的密码。若密码和恢复代码均不可用，请恢复经过验证的数据库备份，或使用全新持久卷重新部署。

## 使用 Haven

- **创建频道**：使用侧边栏的 **Create Channel**，按需选择聊天、公告或论坛等模板，输入频道名称并点击添加按钮。Haven 会创建频道并显示八位邀请代码。
- **通过代码加入**：在 **Join Channel** 输入频道代码并点击 **Join**，频道会出现在成员的侧边栏中。
- **发送消息与上传文件**：选择频道，在消息输入框中输入内容并点击发送。使用上传按钮附加文件，文件会出现在消息中并提供下载链接。线上验证确认了文本消息、文件上传与下载。
- **验证存储模式**：`enable_s3_storage=false` 时，上传文件出现在 Pod 的 `/data/uploads` 中。`enable_s3_storage=true` 时，`/data/uploads` 不保留已上传附件，Haven 从私有存储桶读取并通过 `/uploads/...` 提供下载。
- **验证 S3 媒体链路**：线上验证通过已登录应用上传了一个已知文本文件，通过 `/uploads/...` 下载并匹配 SHA-256 摘要（`372bd84c6555e00884541591ffbd076c0faaa373c722f37e35e8c7c0e7c7102b`）。匿名直接访问原始存储桶对象返回 HTTP `403`，Pod 替换后文件仍可下载。
- **管理资料与角色**：使用账号、成员与设置面板更新显示名称、头像、状态、角色、频道权限、自动管理和语音连接。相关设置保存在 `/data` 的 `haven.db` 中。
- **使用实时功能**：Haven 通过 `/socket.io` 建立实时连接。线上验证确认 Socket.IO 握手返回 HTTP `200` 并声明支持 WebSocket 升级。
- **检查健康状态与日志**：`GET /api/health` 返回 HTTP `200` 与 `{"status":"online","name":"Haven",...}`。启动日志会记录 `.env` 创建、JWT 与 VAPID 密钥生成、SQLite 分词器状态、上传索引以及所选本地或 S3 存储后端。不存在的静态资源返回 HTTP `404`，服务器没有持续错误。
- **备份**：Haven 在 **Settings → Admin** 中提供备份控制。由于 `/data` 保存 `haven.db`、`.env`、证书与本地媒体或已安装的 S3 扩展，集群级备份应包含 `/data`；启用 S3 时还应同时备份私有存储桶。

## 扩缩容

请将 Haven StatefulSet 保持为单副本。该部署使用单个 SQLite 数据库（`haven.db`）与挂载到 `/data` 的 ReadWriteOnce 持久卷，多个应用副本无法安全共享同一持久状态。Launchpad 的最小与最大副本注解固定为 `1`，与该拓扑保持一致。

通过容器资源卡进行纵向扩容。经过验证的低负载配置为请求 `50m / 12Mi`、限制 `500m / 128Mi`。`500m / 256Mi` 与 `500m / 128Mi` 均通过了线上注册或登录、消息、上传和 60 秒稳定性验证。`128Mi` 是 Sealos 内存阶梯的最低档，`500m` 是应用 CPU 下限。调整资源后，在重复频道与上传操作时通过 `kubectl top`、CFS 节流计数、Pod 重启次数与 OOM 事件确认稳定性。

当 SQLite 数据库、备份、证书或本地媒体增长时，扩展 1Gi 的 `vn-data` 存储声明。存储类需要支持卷扩容，或创建更大的替代存储声明。启用 `enable_s3_storage=true` 后，媒体增长由 Sealos 对象存储承担，小型 PVC 仍保存数据库、`.env` 和 `/data/addons/s3`。经过验证的配置足以支持小型社区；如需横向扩展应用，请先规划外部数据库与共享存储架构。

## 故障排查

### 实时消息或 WebSocket 更新未到达

Haven 使用 `/socket.io` 传输实时流量。如果消息只能在手动刷新后出现，请确认两个 Ingress 均存在，并确认 `/socket.io` Ingress 使用 `backend-protocol: WS` 与 3600 秒读写超时。

```bash
kubectl get ingress -n <namespace> | grep <app-name>
kubectl describe ingress <app-name>-ws -n <namespace>
curl -sS 'https://<app-host>.<Sealos 域名>/socket.io/?EIO=4&transport=polling'
```

轮询请求应返回 HTTP `200` 与包含 `"upgrades":["websocket"]` 的 Socket.IO 握手。若根 Ingress 正常而 Socket.IO 失败，请检查 WebSocket Ingress 注解并确认 Pod 已就绪。请勿移除独立的 `/socket.io` 路由。

### 首次启用 S3 时在扩展安装阶段失败

首次以 `enable_s3_storage=true` 启动时，Haven 会将 `@aws-sdk` 安装到 `/data/addons/s3`，该过程需要通过 HTTPS 出站访问 `registry.npmjs.org`。检查启动日志与私有存储桶资源：

```bash
kubectl logs -n <namespace> <app-pod> --tail=200
kubectl get objectstoragebucket -n <namespace> | grep <app-name>
kubectl get secret -n <namespace> | grep -E 'object-storage-key(<app-name>|-.+-<app-name>)'
```

成功启动日志会包含 `External storage is on`、`S3 add-on installed` 与 `Media is kept in the S3 bucket`。如果存储桶不可达或凭据被拒绝，Haven 会在启动时停止，并说明端点、存储桶与原因；它不会静默回退到本地磁盘。首次启动请确认集群可以出站访问 `registry.npmjs.org`，并确认存储桶与对象存储 Secret 存在。匿名直接请求私有存储桶预期返回 HTTP `403`；用户应通过 Haven 的 `/uploads/...` 路由下载文件。

### Pod 出现 OOMKilled、重启或 CPU 节流

检查资源用量、重启状态、内存事件与日志：

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> --previous --tail=200
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/cpu.stat
```

恢复或提高模板经过验证的限制值（`500m` CPU 与至少 `128Mi` 内存）。`128Mi` 内存限制与 `500m` CPU 限制通过了低负载实测，内存峰值约 `60Mi`，累计 CFS 节流为 `6.19%`。如果社区规模增长导致用量上升，请通过资源卡提高内存或 CPU，并重新执行 60 秒稳定性验证。保持 `/data` 完整，以确保数据库与上传文件在 Pod 替换后保留。

### 无法找回管理员账号或密码

管理员引导用户名为 `admin`，请确认登录时使用该精确用户名。首个管理员存在后，普通用户无法通过注册其他名称获得管理员权限。如果管理员仍记得密码但缺失管理员角色，可在登录页使用 **Locked out? Admin recovery**，并提供当前密码；启用双因素认证时还需提供 TOTP 验证码。

如果忘记密码，可先在 **Settings → Recovery** 生成一次性恢复代码，再在登录页使用 **Forgot password?** 配合用户名、恢复代码和新密码重置。本模板未配置邮件重置服务。若密码和恢复代码均不可用，请恢复经过验证的 `/data` 备份（包含 `haven.db` 与 `.env`），或使用全新持久卷重新部署。恢复备份时应同时保留 `/data/.env` 与数据库，因为其中包含生成的 JWT 密钥。

### Pod 一直处于 Pending 或健康检查失败

检查 PVC、StatefulSet、Pod 事件与应用日志：

```bash
kubectl get pod,pvc,statefulset -n <namespace> | grep <app-name>
kubectl describe pvc vn-data-<app-name>-0 -n <namespace>
kubectl logs -n <namespace> <app-pod> --tail=200
curl -fsS https://<app-host>.<Sealos 域名>/api/health
```

PVC 应处于 `Bound`，Pod 应达到 `1/1 Running`。Pod 处于 Pending 通常与存储配额或卷供应延迟有关。健康探针失败可能源于 `/data` 挂载缺失或不可写、S3 端点无效，或 S3 依赖检查失败。启动日志会指出具体失败路径或存储端点。

### 获取帮助

- [Haven 设置指南](https://github.com/ancsemi/Haven/blob/v4.32.0/GUIDE.md)
- [Haven GitHub 仓库](https://github.com/ancsemi/Haven)
- [Haven GitHub Issues](https://github.com/ancsemi/Haven/issues)
- [Haven 教程](https://haven-app.com/tutorials.html)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Haven 采用 [GNU Affero General Public License v3.0](https://github.com/ancsemi/Haven/blob/v4.32.0/LICENSE) 许可。修改或再分发应用前，请阅读上游许可证与网络使用义务。
