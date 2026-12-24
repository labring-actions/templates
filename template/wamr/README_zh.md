# 在 Sealos 上部署和托管 WAMR

WAMR 是一款自托管的 WhatsApp 影视请求机器人，可将自然语言电影和剧集对话转换为发往 Radarr、Sonarr 或 Overseerr 的请求。本 Sealos 模板以摘要锁定的 `1.8.2` 镜像运行单个加固 StatefulSet，配备持久化 SQLite 存储、首次运行管理员向导、加密凭据、单次使用备份码和自动生成的公网 HTTPS 入口。

![WAMR GitHub 仓库概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/wamr/website-screenshot.webp)

## 关于 WAMR 托管

模板将 `ghcr.io/techieanant/wamr:1.8.2@sha256:3fec89573a326c6acb4c358222473d307f1f67d27e6d22c4974894b1093f718c` 部署为单副本 StatefulSet。两个 init 容器负责准备持久卷：`init-wamr-secrets` 创建目录布局并生成持久化的 64 字符十六进制 `JWT_SECRET` 与 `ENCRYPTION_KEY` 文件，`migrate-wamr-db` 最多执行三轮编译后的 SQLite 迁移器，以吸收上游 `v1.8.2` 在全新数据库上的迁移顺序缺陷。主容器导出这些密钥后通过 `exec` 运行官方 `/docker-entrypoint.sh`。一个位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷保存 `/app/data/wamr.db`、`/app/.baileys_auth` 下的 Baileys 会话文件、临时运行时文件，以及 `/opt/wamr-secrets` 下生成的密钥文件。ClusterIP Service、根路径 TLS Ingress 和 Sealos App 入口共同发布自动生成的 HTTPS 地址。

2026-12-22 的线上验证确认了首次运行管理员设置、登录、Dashboard、WhatsApp、Services、Requests、Contacts、Broadcasts 与 Settings 页面，联系人创建和配额更新，媒体服务配置，定时广播创建与取消，设置导出，备份码重新生成，通过 `/reset-password` 重置密码，使用新密码登录，以及跨三次 StatefulSet 滚动后的数据持久化。最终 `3` CPU / `128Mi` 档通过 64 项 HTTP 检查，并在就绪后稳定运行 87.91 秒，内存峰值 `92.23Mi`、节流 CFS 周期 `0/273`、零 OOM、零重启、零就绪抖动。

WAMR 通过 Baileys 向外连接 WhatsApp Web，并连接已配置的 Radarr、Sonarr 或 Overseerr 服务。Sealos 测试命名空间能够启动 WhatsApp 客户端，但出站 WhatsApp WebSocket 连接在二维码出现前返回了 HTTP `408` / `WebSocket Error ()`；随后客户端已正常断开，临时会话文件也已删除。真实 WhatsApp 伴侣设备配对与端到端媒体请求需要 Pod 具备到 WhatsApp Web 的出站连接，以及可访问媒体服务器的有效凭据。上游没有独立产品官网，因此模板截图采用英文 GitHub 仓库概览页。

## 常见使用场景

- **家庭媒体请求**：让家庭成员在 WhatsApp 中用自然语言请求电影或剧集，并将请求路由到现有媒体自动化栈。
- **私有媒体自动化**：连接用于电影的 Radarr、用于剧集的 Sonarr 或统一的 Seerr/Overseerr 实例，并以加密方式保存 API 凭据。
- **审批式共享**：查看传入请求，批准或拒绝待处理项目，重试失败的提交，并保留请求历史。
- **联系人与配额管理**：保存命名联系人、按联系人设置请求配额，并控制允许提交请求的人员。
- **定向群发通知**：向选中的联系人发送一次性或周期性通知，支持 `{name}` 个性化与可配置发送节奏。

## WAMR 托管依赖

- 具备一个 StatefulSet、一个应用容器、两个短生命周期 init 容器和一个 `1Gi` ReadWriteOnce 持久卷容量的 Sealos 命名空间。验证配置使用 `300m` CPU 与 `12Mi` 内存请求，以及 `3` CPU 与 `128Mi` 内存上限。
- 启用 JavaScript 的现代桌面或移动浏览器，用于 React 管理控制台。
- 无需必填部署输入。模板自动生成 `app_name` 与 `app_host`，两者默认均为 `wamr-${{ random(8) }}`。
- 由 `1Gi` 卷持久保存的模板托管密钥。首次启动时，`init-wamr-secrets` 创建 `/data/.secrets/jwt_secret` 与 `/data/.secrets/encryption_key`，并以 `/opt/wamr-secrets` 暴露给容器。重建部署时请将这些文件与数据库一并保留。
- 无需外部 PostgreSQL、MySQL、MongoDB、Redis、消息队列或对象存储桶。SQLite 内嵌在 `/app/data/wamr.db`。
- 真实二维码配对与消息处理需要到 WhatsApp Web 的出站 HTTPS 与 WebSocket 连接，以及到每个已配置 Radarr、Sonarr 或 Overseerr 基础 URL 的网络访问。通过已配置媒体服务获取海报和元数据也需要出站访问。

### 部署依赖

- [WAMR GitHub 仓库](https://github.com/techieanant/wamr) — 源码、发布版本、Issue 跟踪与安全策略。
- [WAMR v1.8.2 README](https://github.com/techieanant/wamr/blob/v1.8.2/README.md) — 产品范围、功能、支持的集成与开发命令。
- [WAMR 部署指南](https://github.com/techieanant/wamr/blob/v1.8.2/DEPLOYMENT.md) — Docker Compose 生产部署、环境变量与首次运行设置。
- [WAMR 环境变量参考](https://github.com/techieanant/wamr/blob/v1.8.2/ENVIRONMENT.md) — 配置变量、默认值与运行设置。
- [官方 Dockerfile](https://github.com/techieanant/wamr/blob/v1.8.2/Dockerfile) — 前后端合并的生产镜像构建。
- [生产 Docker Compose](https://github.com/techieanant/wamr/blob/v1.8.2/docker-compose.prod.yml) — 上游单服务布局、端口 `9000`，以及持久化 `/app/data` 和 `/app/.baileys_auth` 路径。
- [GHCR 容器包](https://github.com/techieanant/wamr/pkgs/container/wamr) — 已发布的 WAMR 镜像标签与摘要。
- [v1.8.2 发布页](https://github.com/techieanant/wamr/releases/tag/v1.8.2) — 锁定的上游发布说明。
- [安全策略](https://github.com/techieanant/wamr/blob/v1.8.2/SECURITY.md) — 漏洞报告与安全预期。
- [GitHub Issues](https://github.com/techieanant/wamr/issues) — Bug 报告与上游社区支持。
- [Sealos 文档](https://sealos.io/docs) — 工作空间、Canvas、应用商店与 Kubernetes 运维说明。

## 实现细节

**架构组件：**

- **Template CR（`Template/wamr`）**：声明 WAMR 标题、GitHub 仓库 URL、作者 `techieanant`、中英文描述与 README 链接、方形图标、截图、`tool` 分类，以及自动生成的 `app_name` 与 `app_host` 默认值。
- **ConfigMap（`${{ defaults.app_name }}`）**：提供三个 shell 脚本：`vn-optvn-wamrvn-initvn-secretsvn-sh` 用于目录与密钥引导，`vn-optvn-wamrvn-migratevn-dbvn-sh` 用于迁移重试，`vn-optvn-wamrvn-startvn-sh` 用于校验并导出密钥后执行 `exec /docker-entrypoint.sh`。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1` 和 `serviceName: ${{ defaults.app_name }}`。禁用 ServiceAccount Token 挂载，以 UID/GID `1000:1000`、`fsGroup: 1000` 和 `OnRootMismatch` 运行，启用 `RuntimeDefault` seccomp，并丢弃全部 Linux capabilities。
- **Init 容器 `init-wamr-secrets`**：将卷挂载到 `/data`，创建 `data`、`baileys`、`tmp` 和 `.secrets`（`0700`），使用 `/dev/urandom` 原子生成 64 字符小写十六进制密钥文件，校验长度与格式，并设置权限 `0600`。当 `/data/data/wamr.db` 已存在但 `/data/.secrets/encryption_key` 缺失时，容器会报错退出，避免生成新密钥。
- **Init 容器 `migrate-wamr-db`**：在 `/app` 中运行，设置 `NODE_ENV=production`、`DATABASE_PATH=/app/data/wamr.db`、`HOME=/tmp` 和 `TMPDIR=/tmp`。它最多执行三次 `node dist/database/migrate.js`，两次尝试之间等待一秒，使全新数据库上迁移 `0019_add_reply_jid_columns.sql` 与 `0020_add_broadcasts.sql` 的顺序问题自动收敛。
- **应用容器（`${{ defaults.app_name }}`）**：通过 `/bin/sh -c 'exec /bin/sh /opt/wamr/start.sh'` 运行摘要锁定的 WAMR 镜像，读取并校验 `JWT_SECRET` 与 `ENCRYPTION_KEY`，导出这两个变量，再替换为官方 `/docker-entrypoint.sh`。服务监听 `9000` 端口，提供 React 控制台、REST API 与 Socket.IO 实时事件。
- **持久卷声明（`vn-data`）**：位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 声明带 `path: /data` 与 `value: "1"` 注解，承载全部持久状态。其 `data` 子目录挂载到 `/app/data`，`baileys` 挂载到 `/app/.baileys_auth`，`tmp` 挂载到 `/tmp`，`.secrets` 以只读方式挂载到 `/opt/wamr-secrets`。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 TCP `80` 端口，并转发到命名容器端口 `http`（`9000`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，TLS 密钥为 `${{ SEALOS_CERT_SECRET_NAME }}`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体、64k 客户端与代理缓冲、64k 请求头缓冲与四个 128k 大请求头缓冲、300 秒代理读写超时，以及 JS、CSS、GIF、JPEG 与 PNG 资源的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `WAMR` 的 `link` App，设置 `displayType: normal`、自动生成的 HTTPS URL 与模板图标。
- **运行资源清单**：一个 StatefulSet、一个应用容器、两个 init 容器、一个 ConfigMap、一个 `1Gi` ReadWriteOnce 卷声明、一个 ClusterIP Service、一个 TLS Ingress 与一个 App 入口。模板不创建外部数据库、缓存、ObjectStorageBucket、Secret、Job、CronJob、sidecar 或 HorizontalPodAutoscaler。

**配置：**

- **镜像与来源**：两个 init 容器和主容器均使用 `ghcr.io/techieanant/wamr:1.8.2@sha256:3fec89573a326c6acb4c358222473d307f1f67d27e6d22c4974894b1093f718c`，设置 `imagePullPolicy: IfNotPresent`，构建自标签 `v1.8.2` 的提交 `e95ad4219a674e413856fd96757692112a415b4e`。
- **自动生成名称**：`app_name` 与 `app_host` 默认为 `wamr-${{ random(8) }}`。Ingress 与 App 发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。
- **运行密钥**：部署输入无需凭据。`init-wamr-secrets` 以 32 个随机字节生成 64 字符小写十六进制 `jwt_secret` 与 `encryption_key`，存放在卷的 `.secrets` 目录下，并以只读方式暴露于 `/opt/wamr-secrets`。启动包装脚本校验两个文件，导出 `JWT_SECRET` 与 `ENCRYPTION_KEY`，再通过 `exec` 运行官方入口脚本。
- **启动与迁移流程**：官方 `/docker-entrypoint.sh` 在 init 容器完成后执行幂等启动流程。`migrate-wamr-db` 预执行阶段重试编译迁移器，使全新数据库能够处理上游 `0019_add_reply_jid_columns.sql` 在 `0020_add_broadcasts.sql` 创建表之前引用 `broadcast_recipients` 的情况。重试时，迁移器识别已添加的列，并继续应用直到 `0024_add_webauthn_credentials.sql` 的其余迁移。
- **运行环境**：`NODE_ENV=production`、`PORT=9000`、`DATABASE_PATH=/app/data/wamr.db`、`WHATSAPP_SESSION_PATH=/app/.baileys_auth`、`CORS_ORIGIN=https://<app_host>.<SEALOS_CLOUD_DOMAIN>`、`HOME=/tmp`、`TMPDIR=/tmp`、`XDG_CACHE_HOME=/tmp/.cache`、`npm_config_cache=/tmp/.npm`、`LOG_LEVEL=info`、`LOG_PRETTY=false` 和 `TZ=Asia/Shanghai`。
- **持久化布局**：卷在 `/app/data/wamr.db` 保存 SQLite 数据库，在 `/app/.baileys_auth` 保存 WhatsApp Web 会话文件，在 `/tmp` 保存临时文件，并在 `/opt/wamr-secrets/{jwt_secret,encryption_key}` 保存密钥文件。联系人电话号码使用加密存储列，仅在已认证的管理控制台中解密展示。
- **首次启动行为**：全新数据库的 `GET /api/setup/status` 返回 `{"success":true,"data":{"isComplete":false}}`，根路径会重定向到 `/setup`。向导接受至少 3 个字符的用户名和至少 4 个字符的密码，创建管理员、标记设置完成，并生成五个单次使用备份码。模板未启用 `ADMIN_USERNAME`、`ADMIN_PASSWORD` 或公开注册流程。
- **备份码行为**：设置 API 与 `/reset-password` 均接受 `XXXX-XXXX-XX` 格式的备份码，并统一大小写和连字符。成功重置会消耗该备份码，剩余可用码为四个；线上验证确认数量从 `5` 变为 `4`。Settings 对话框在确认当前管理员密码后可重新生成完整五个备份码，并使旧码全部失效。
- **身份认证**：浏览器登录向 `POST /api/auth/login` 发送 `{"username":"...","password":"..."}`，并接收 HTTP-only `wamr-auth-token` Cookie，具有 `SameSite=Strict`、24 小时有效期，并在 HTTPS 下启用 `Secure`。未认证访问 `GET /api/auth/me` 返回 HTTP `401`。用户名后续无法修改，界面仅管理一个管理员账号，不提供公开用户注册或邮件密码重置流程。Settings 中修改密码要求至少 8 个字符。
- **媒体服务凭据**：服务 API Key 使用 `ENCRYPTION_KEY` 加密，`GET /api/services` 永不返回密钥，仅暴露 `hasApiKey: true`。`GET /api/settings/export` 省略 API Key、WhatsApp 会话数据和广播；`GET /api/broadcasts/export` 单独导出广播历史。
- **健康探针**：startup、readiness 和 liveness 均调用命名端口 `http` 上的 `GET /health`。startup 每 5 秒执行，超时 3 秒，失败阈值 60；readiness 每 10 秒执行，超时 3 秒，失败阈值 6；liveness 每 30 秒执行，超时 3 秒，失败阈值 3。
- **已验证公开路由**：`/`、`/setup`、`/login`、`/reset-password`、`/dashboard`、`/whatsapp`、`/services`、`/requests`、`/contacts`、`/broadcasts` 与 `/settings` 提供控制台；`/health` 返回 HTTP `200`；`/api/setup/status` 报告设置状态；`/api/auth/me` 在无会话时返回 `401`；`/api/services`、`/api/contacts`、`/api/broadcasts`、`/api/requests`、`/api/settings` 与 `/api/whatsapp/status` 需要会话 Cookie。未知 API 路由返回 HTTP `404`。
- **Ingress 行为**：根 Prefix 路由通过 HTTPS 发布控制台与 API，允许 `32m` 请求体，使用 300 秒代理超时支持长连接 WebSocket，并为静态 JS、CSS、GIF、JPEG 与 PNG 资源缓存 30 天。
- **安全上下文**：Pod 与所有容器均以非 root UID/GID `1000:1000` 运行，使用 `fsGroup: 1000` 与 `fsGroupChangePolicy: OnRootMismatch`，设置 `readOnlyRootFilesystem: true`、禁止提权、丢弃全部 Linux capabilities，并启用 `RuntimeDefault` seccomp。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| WAMR 容器（`${{ defaults.app_name }}`） | 300m | 3 | 12Mi | 128Mi | 位于 `openebs-backup` 的共享 `1Gi` ReadWriteOnce 声明，挂载于 `/app/data`、`/app/.baileys_auth`、`/tmp` 和只读 `/opt/wamr-secrets` |
| `init-wamr-secrets` init 容器 | 50m | 500m | 12Mi | 128Mi | `/data` 上的共享 `1Gi` 声明；创建 `data`、`baileys`、`tmp` 和 `.secrets` |
| `migrate-wamr-db` init 容器 | 50m | 500m | 12Mi | 128Mi | 共享 `1Gi` 声明挂载于 `/app/data`、`/tmp` 和只读 `/opt/wamr-secrets` |

2026-12-22 的资源调优使用全新 StatefulSet 滚动、真实 API 操作与容器 cgroup 采样完成。所有候选档位的内存始终低于 `93Mi`，零 OOM，因此最低档 `128Mi` 通过。在 `1` CPU / `128Mi` 下，首个启动样本平均 `1.2619` 核，采样峰值达到 `1.0454` 核，未满足 `1` CPU 限制下 70% 余量规则。在 `2` CPU / `128Mi` 下，首个启动样本平均 `1.5565` 核（`77.8%`），仍高于 70%。最终 `3` CPU / `128Mi` 档在首个启动样本中的均值为 `1.7982` 核（`59.9%`），采样稳态峰值 `1.0135` 核（`33.8%`），使用 `92.23Mi` 内存，记录 `0/273` 个节流 CFS 周期，通过 64 项 API 检查，并在就绪后稳定运行 87.91 秒，期间零 OOM、零重启、零就绪抖动。两个 init 容器在 `500m` CPU / `128Mi` 内存上限、`50m` / `12Mi` 请求下完成冷启动，零重启。大量请求历史、频繁 WhatsApp 同步或较多联系人和广播时，可将内存提高到 `256Mi` 或更高。

## 为什么在 Sealos 上部署 WAMR？

- **一键加固部署**：通过一个可审阅模板创建 StatefulSet、密钥引导 ConfigMap、持久卷、Service、TLS Ingress 与 App 入口。
- **持久会话与数据**：SQLite、WhatsApp 会话文件和生成的密钥文件共同保存在 `1Gi` 持久卷中，并在替换 Pod 后保持完整。
- **可恢复的管理员访问**：五个单次使用备份码和重置页面提供离线密码恢复路径，无需邮件基础设施。
- **加密集成凭据**：联系人电话号码以及 Radarr、Sonarr 或 Overseerr API Key 使用持久化生成的密钥加密存储。
- **自动公网 HTTPS**：获得自动生成的 TLS 主机名与应用商店卡片，并启用 HTTP 到 HTTPS 重定向与 WebSocket 友好超时。
- **实测资源基线**：从验证过的 `300m` / `12Mi` 请求与 `3` CPU / `128Mi` 上限起步，使启动与稳态 CPU 保持在 70% 以下，并实现零 CFS 节流。
- **零外部基础设施**：使用内嵌 SQLite 运行完整应用，无需额外运维数据库、缓存、队列或对象存储服务。
- **Kubernetes、Canvas 与按量增长**：在 Canvas 中检查工作负载、日志、事件和资源卡，使用 `kubectl`，纵向调整 CPU 或内存，并随历史增长扩展持久卷。
- **开源可控**：在自有基础设施上运行 MIT 许可的机器人，并仅连接自行选择的媒体服务。

## 部署指南

1. 打开 [WAMR 模板](https://sealos.io/products/app-store/wamr) 并点击 **Deploy Now**。
2. 保留或自定义自动生成的 `app_name` 与 `app_host`；模板没有必填用户输入。拉取锁定镜像、运行两个 init 容器并通过探针通常需要 2-3 分钟。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`、Pod 为 `Running` 且重启次数为 0、两个 init 容器均为 `Completed`、`vn-data-<app-name>-0` PVC 为 `Bound`，并确认 ConfigMap、Service、Ingress 与 App 入口存在。
4. 查看 init 与应用日志，确认密钥文件、迁移结果与数据库监听均正常启动：

```bash
kubectl -n <namespace> get statefulset,pod,pvc,configmap,svc,ingress | grep <app-name>
kubectl -n <namespace> logs <app-name>-0 -c init-wamr-secrets --tail=80
kubectl -n <namespace> logs <app-name>-0 -c migrate-wamr-db --tail=120
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=120
```

5. 确认公网入口、首次运行状态与认证门禁：

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -fsS "$BASE/health"
curl -fsS "$BASE/api/setup/status"
curl -o /dev/null -w '%{http_code}\n' "$BASE/api/auth/me"
```

预期结果分别为 HTTP `200`、全新数据库上的 `{"success":true,"data":{"isComplete":false}}`，以及 `/api/auth/me` 返回 HTTP `401`。

6. 打开 App 卡片或 `https://<app-host>.<Sealos domain>/setup`。选择至少 3 个字符的管理员用户名和至少 8 个字符的强密码，然后提交 **Complete Setup**。
7. 在 `/login` 登录。打开 **Settings**，找到 **Backup Codes**，输入当前密码并点击 **Generate New Codes**。妥善离线保存全部五个单次使用码；线上测试显示设置向导会直接跳转到 `/login`，因此此步骤可确保获得当前有效的一组码。
8. 打开 **Services**，点击 **Add Service**，使用可访问的基础 URL 与 API Key 配置 Radarr、Sonarr 或 Seerr/Overseerr。使用 **Test Connection** 并加载 Radarr、Sonarr 的质量配置或根目录。在 **Contacts** 添加联系人并确认其出现在列表中。
9. 打开 **WhatsApp**，点击 **Connect WhatsApp**，使用 WhatsApp 移动应用扫描显示的二维码。配对需要 Pod 到 WhatsApp Web 的出站 HTTPS/WebSocket 连接。连接成功后发送一条小型测试请求，并确认其出现在 **Requests**。
10. 为未来日期创建一条定时广播，并确认其状态显示在 **Broadcasts**。重启 Pod，确认管理员账号、联系人、服务设置和备份码数量保持不变。
11. 使用完成后删除 Instance，并在导出所需数据后确认派生出的 `vn-data-<app-name>-0` PVC 也已删除。

## 登录与访问

公网入口为 `https://<app-host>.<Sealos domain>/`。在全新数据库上，应用会重定向到 `/setup`，且 `/api/setup/status` 报告 `isComplete: false`。

1. 打开 `/setup`，输入首个管理员用户名和密码。用户名至少包含 3 个字符，设置端点接受至少 4 个字符的密码；建议选择至少 8 个字符的强密码，与 Settings 修改密码规则一致。
2. 提交 **Complete Setup**。管理员账号保存到 `/app/data/wamr.db`，设置被标记为完成，用户名永久固定，同时生成五个单次使用备份码。
3. 如果浏览器到达 `/login` 且未显示备份码，先正常登录，再打开 **Settings → Backup Codes**。确认当前密码并点击 **Generate New Codes**，显示并保存一组新的五个备份码。
4. 密码恢复使用 `/reset-password`（登录页链接为 **Forgot password? Use backup code**）。输入一个 `XXXX-XXXX-XX` 码与新密码，然后使用新密码登录。每个备份码仅可使用一次；线上验证确认剩余数量从 `5` 变为 `4`。
5. 系统没有默认凭据、环境变量注入的管理员账号、设置完成后的公开注册路由、额外管理员管理界面或邮件密码重置流程。请保护管理员密码，并离线保存未使用的备份码。
6. Settings 还允许修改账号密码（至少 8 个字符）、退出登录以及管理 passkey 注册。修改密码会保留现有备份码集；如怀疑备份码泄露，请重新生成。
7. 浏览器会话使用 HTTP-only `wamr-auth-token` Cookie，有效期为 24 小时。轮换 `/opt/wamr-secrets/jwt_secret` 会立即使现有会话失效，更改 `/opt/wamr-secrets/encryption_key` 会使已加密的联系人电话与服务 API Key 无法解密。

线上浏览器验证完成了首次运行设置、登录、全部侧边栏页面、联系人创建/更新/配额/删除、服务创建/列表/更新/删除、定时广播创建/取消/删除、设置更新与导出、备份码重新生成、通过 `/reset-password` 重置密码、使用重置后密码登录、恢复原密码，以及跨三次 StatefulSet 滚动的持久化。测试命名空间未完成外部 WhatsApp 配对与真实 Radarr、Sonarr 或 Overseerr 请求，原因是 WhatsApp WebSocket 连接超时且没有真实媒体服务器凭据。

## 使用 WAMR

### Dashboard 与请求

Dashboard 显示 WhatsApp 连接状态、已配置与活动服务数量，以及总请求、已批准、失败和待处理计数。**Requests** 页面列出请求，支持按状态、媒体类型、日期范围和自由文本搜索筛选。WhatsApp 与媒体服务连接后，后端为传入请求提供批准、拒绝、重试、状态更新和删除操作，并提供请求历史与审计数据。

### WhatsApp 连接

打开 **WhatsApp** 并点击 **Connect WhatsApp**。后端初始化 Baileys 会话，通过 Socket.IO 发出状态变更和二维码，并在二维码出现或连接尝试超时前保持 `Connecting` 状态。在 WhatsApp 的已关联设备页面扫描二维码。会话凭据存储在 `/app/.baileys_auth` 下，并在重启后复用。**Disconnect** 会退出 WhatsApp 登录并清除已保存的会话文件；**Reset WhatsApp Session** 会强制重新扫码。

线上测试期间，点击连接流程后界面进入 `Connecting`，日志先出现 `No existing session found, will need QR code scan`，随后出现状态码 `408` 的 `WebSocket Error ()`。Pod 保持健康，自动重连尝试受控；点击 **Disconnect** 后状态恢复 `Disconnected`，临时会话文件被移除。完整二维码配对需要 Pod 能够访问 WhatsApp Web 的环境。

### 媒体服务

打开 **Services** 并点击 **Add Service** 配置媒体后端：

- **Radarr**：提供名称、基础 URL、API Key、优先级 `1-5` 与最大结果数。点击 **Test Connection** 加载质量配置和根目录，选择后再保存。
- **Sonarr**：使用与 Radarr 相同的字段，并加载 Sonarr 的质量配置与根目录供选择。
- **Seerr（推荐）**：使用基础 URL 与 API Key 连接 Overseerr/Jellyseerr 兼容端点。它自行管理 Radarr 与 Sonarr 路由，因此无需质量配置和根目录。

较小优先级数字优先尝试。仅对可信的自签名端点启用 **Allow Insecure Certificates**。服务 API Key 使用 `ENCRYPTION_KEY` 加密；API 返回 `hasApiKey: true`，并在列表和导出响应中省略密钥。线上验证中，保存 Seerr 配置返回 HTTP `201`，列表显示 `hasApiKey: true`，`POST /api/services/test-connection` 对故意不可达的本地端点返回清晰的 `{"success":false,"message":"connect ECONNREFUSED 127.0.0.1:9"}` 结果，删除返回 HTTP `204`。

### 联系人、配额与群发通知

使用 **Contacts** 添加电话号码和显示名称。控制台显示掩码号码（测试中为 `******2026`），解密值仍可供已认证管理员使用，API 支持重命名、修改电话号码、删除、设置按联系人每日/每周/每月配额、移除配额覆盖以及重置配额用量。通过浏览器创建的联系人会立即出现在表格中。

使用 **Broadcasts** 为选中联系人撰写一次性或周期性消息。消息支持 `{name}` 个性化令牌、可选标签、`4096` 字符上限、计划时间、节流毫秒数、抖动毫秒数与周期模式。线上验证创建了一条计划于 `2030-01-01` 的一次性广播，确认其出现在列表中，取消并删除。实际投递依赖已连接的 WhatsApp 会话。

### 设置、恢复与导出

**Settings** 保存全局请求配额、主题偏好、海报投递选项、是否以阅后即焚消息发送海报，以及管理员通知选项。页面还提供修改密码、退出登录、passkey 注册和备份码重新生成。线上验证将全局最大请求数从 `5` 改为 `6`，确认更新后又恢复为 `5`。

`GET /api/settings/export` 返回带版本的 JSON 文档，包含 WhatsApp 连接元数据、服务定义、联系人、请求和设置，并有意排除服务 API Key 与 WhatsApp 会话凭据。`GET /api/broadcasts/export` 单独导出广播父记录、周期子记录、接收者与投递计数。请安全保存导出文件，因为它们可能包含联系人与请求元数据。

## 持久化存储与备份

- **卷**：位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 声明 `vn-data` 带 `path: /data` 注解，将其子目录分别挂载到 Pod 的 `/app/data`、`/app/.baileys_auth`、`/tmp` 和只读 `/opt/wamr-secrets`。
- **数据库**：`/app/data/wamr.db` 保存管理员账号、密码哈希、备份码哈希、WhatsApp 连接设置、加密联系人与电话号码、加密媒体服务凭据、请求历史、配额、全局设置与迁移记录。
- **WhatsApp 会话**：`/app/.baileys_auth` 保存 Baileys 凭据与连接状态。请与数据库一并备份，使恢复后的部署保持配对。
- **生成的密钥**：`/opt/wamr-secrets/jwt_secret` 用于签名浏览器会话；`/opt/wamr-secrets/encryption_key` 用于加密存储的联系人电话与 API Key。请与数据库一同保留这两个文件。数据库已存在时，init 容器会主动拒绝创建替代密钥。
- **重启与升级**：替换 Pod 与镜像更新会复用同一 PVC。init 容器重建缺失目录结构，校验现有密钥，并在官方入口脚本启动服务前重新执行幂等迁移。
- **备份流程**：暂停 WhatsApp 活动或为卷创建快照，然后将 `/app/data/wamr.db`、`/app/.baileys_auth` 与 `/opt/wamr-secrets` 一并复制。如需可移植 JSON 副本，也请保存 `/api/settings/export` 与 `/api/broadcasts/export`。
- **删除**：删除 Instance 会移除 StatefulSet、Pod、Service、Ingress、App 入口与 ConfigMap。StatefulSet 卷声明模板可能留下 `vn-data-<app-name>-0`；导出重要数据后请确认并单独删除该 PVC。

## 扩缩容

模板通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 将 StatefulSet 固定为一个副本。内嵌 SQLite 数据库、ReadWriteOnce 卷、单个管理员账号与一个 Baileys WhatsApp 会话共同将应用绑定到单个 Pod；增加副本会产生竞争写入的 SQLite 实例和重复 WhatsApp 连接。模板不包含 HorizontalPodAutoscaler。

使用 Canvas 资源卡或编辑 StatefulSet 资源进行纵向扩缩容，一次调整一个 CPU 或内存维度，并等待新 Pod 就绪。经验证的起始配置为请求 `300m` CPU 与 `12Mi` 内存，上限 `3` CPU 与 `128Mi` 内存。在 `1` CPU 下，冷启动采样峰值达到 `1.0454` 核，首个启动样本平均 `1.2619` 核；在 `2` CPU 下，首个启动样本仍平均 `1.5565` 核（`77.8%`）。冷启动与低负载生产请保持 `3` CPU。测试过的 `128Mi` 上限峰值 `92.23Mi`；大量联系人、较长请求历史、频繁同步或较大广播队列可将内存提高到 `256Mi` 或更高。

每次资源调整后，请确认 Pod 进入 Ready，完成登录与两项代表性操作，检查 init 与应用日志，并观察至少 60 秒，确保零 OOM、零重启、零就绪抖动、CPU 低于上限的 70%，且 CFS 节流低于 10%。

初始 `1Gi` 声明可轻松容纳小型个人部署。如果 SQLite 与 Baileys 会话文件接近容量上限，可通过 StorageClass 扩容，或备份数据、创建更大声明、恢复数据并更新 StatefulSet。多个独立管理员或不同 WhatsApp 账号请分别部署 WAMR 实例。

## 故障排查

### 设置完成后跳转到登录页且未显示备份码

**现象：** 提交 **Complete Setup** 后浏览器落到 `/login`，五个备份码未显示在界面上。

**原因与处理：** 上游 `v1.8.2` 在设置状态变化时导航到 `/login`，线上测试中因此中断了备份码面板。请使用刚创建的管理员凭据登录，打开 **Settings → Backup Codes**，输入当前密码并点击 **Generate New Codes**。离线保存五个新码。如果已经锁定且保存了旧码，打开 `/reset-password`，输入一个 `XXXX-XXXX-XX` 码与新密码，然后登录。每个码仅可使用一次。

### 迁移期间启动日志报 `no such table: broadcast_recipients`

**现象：** 应用迁移 `0019_add_reply_jid_columns.sql` 时，`migrate-wamr-db` 记录 `SqliteError: no such table: broadcast_recipients`，出现重试消息后迁移完成。

**原因与处理：** 上游 `v1.8.2` 在迁移 `0019` 中引用 `broadcast_recipients`，而迁移 `0020_add_broadcasts.sql` 才创建该表。模板 init 容器最多运行三次迁移器；第二轮将部分应用的 `0019` 标记完成，并应用 `0020` 至 `0024`。全新数据库上出现首轮失败以及 `Retrying WAMR database migration pass.` 日志属于预期行为。三轮后仍持续失败通常意味着卷权限、卷容量或数据库损坏；请检查 init 日志与 PVC：

```bash
kubectl -n <namespace> logs <app-name>-0 -c migrate-wamr-db --tail=200
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> get pvc vn-data-<app-name>-0
```

### Pod 退出并提示 “Restore the original WAMR encryption key”

**现象：** 应用启动前 `init-wamr-secrets` 失败，并记录 `Restore the original WAMR encryption key before starting the existing database.`。

**原因与处理：** 卷中存在 `/app/data/wamr.db`，但 `/opt/wamr-secrets/encryption_key` 缺失。生成新密钥会使已存储的服务 API Key 和加密联系人电话无法读取，因此模板会停止滚动。请将原始 `.secrets/encryption_key` 文件与数据库一并恢复，或恢复完整 PVC 快照。请将 `jwt_secret` 与 `encryption_key` 和 `wamr.db` 放在同一备份集中。

### WhatsApp 停留在 Connecting、二维码不出现或 WebSocket 超时

**现象：** WhatsApp 页面显示 `Connecting` 与 `Waiting for QR code...`；日志包含 `WebSocket Error ()`、状态码 `408` 以及已安排的自动重连尝试。

**原因与处理：** Pod 无法建立到 WhatsApp Web 的出站 HTTPS/WebSocket 连接。请确认命名空间到 WhatsApp 端点的 DNS 与出站访问，检查系统时钟，并查看日志：

```bash
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
```

使用 **Disconnect** 或 **Reset WhatsApp Session** 清除陈旧尝试，然后再次点击 **Connect WhatsApp**。在 Sealos 验证命名空间中，出站 WhatsApp 连接返回 `408`，因此该环境未完成真实二维码配对。WhatsApp 保持断开时，健康部署仍可提供控制台与 API。

### 媒体服务测试连接或元数据加载失败

**现象：** **Test Connection** 显示 `success:false`，Radarr 或 Sonarr 无法加载质量配置或根目录，或应用日志报告 `ECONNREFUSED`、超时或认证错误。

**原因与处理：** 确认基础 URL 可从 Pod 内部访问，API Key 有效且完整，服务类型与服务器匹配。Radarr 与 Sonarr 需要通过 **Test Connection** 加载质量配置与根目录值；Seerr 仅需要基础 URL 与 API Key。仅对可信自签名端点启用 **Allow Insecure Certificates**。如果之前连接正常而现在出现解密错误，请确认 `.secrets/encryption_key` 与保存服务时使用的密钥一致。检查日志并在命名空间中测试 DNS/TLS：

```bash
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200 | grep -E 'Overseerr|Radarr|Sonarr|connection'
```

上游行为请参阅 [WAMR 部署指南](https://github.com/techieanant/wamr/blob/v1.8.2/DEPLOYMENT.md) 与 [GitHub Issues](https://github.com/techieanant/wamr/issues)。

### Pod 被 OOMKilled 或出现 CPU 节流

**现象：** 重启次数增加，事件显示退出码 `137` 的 `OOMKilled`，界面在启动或登录时卡顿，或 cgroup 指标显示持续 CFS 节流。

**原因与处理：** 冷启动会运行密钥生成、Node.js 迁移、官方种子步骤与服务启动。线上测试中 `1` CPU 与 `2` CPU 未满足启动余量规则，而 `128Mi` 内存以 `92.23Mi` 峰值通过。请保持验证过的 `3` CPU / `128Mi` 档，并在数据库更大或并发更高时将内存提高到 `256Mi` 或更高：

```bash
kubectl -n <namespace> top pod <app-name>-0
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c \
  'cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.current; cat /sys/fs/cgroup/memory.events'
```

### 删除 Instance 后仍遗留 PVC

**现象：** StatefulSet、Pod、Service、Ingress、ConfigMap 与 App 已移除，但命名空间仍保留 `vn-data-<app-name>-0`。

**原因与处理：** Kubernetes 不会随工作负载删除 StatefulSet 的 `volumeClaimTemplates`。请先备份 `wamr.db`、`/app/.baileys_auth` 与 `/opt/wamr-secrets`，确认准确的声明名称，再在不再需要数据时删除遗留 PVC：

```bash
kubectl -n <namespace> get pvc | grep <app-name>
kubectl -n <namespace> delete pvc vn-data-<app-name>-0
```

更多帮助请参阅 [WAMR README](https://github.com/techieanant/wamr/blob/v1.8.2/README.md)、[WAMR 部署指南](https://github.com/techieanant/wamr/blob/v1.8.2/DEPLOYMENT.md)、[GitHub Issues](https://github.com/techieanant/wamr/issues) 与 [Sealos 文档](https://sealos.io/docs)。

## 许可证

WAMR 采用 [MIT License](https://github.com/techieanant/wamr/blob/v1.8.2/LICENSE)，Copyright (c) 2025 Anant Upadhyay。本 Sealos 模板遵循 `labring-actions/templates` 仓库许可证；第三方库与容器基础镜像保留各自许可证。
