# 在 Sealos 上部署和托管 xMailman

xMailman 是一个自托管的单二进制邮件列表管理器，提供无密码网页控制台、SQLite 存储、SMTP 出站投递、LMTP 或管道模式入站、双重确认订阅、审核、归档、摘要与退信处理。

![xMailman 官网展示](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/xmailman/website-screenshot.webp)

## 关于 xMailman 托管

本 Sealos 模板将固定版本的 `ghcr.io/barats/xmailman:0.4.0@sha256:d20460f2c2531fc5136fb763f3863f734816350866a38132cb20ae9375a032f4` 镜像部署为一个加固的单副本 StatefulSet。镜像内置 Go 守护进程、嵌入式 SvelteKit 网页控制台、SQLite 数据层和出站邮件队列。挂载到 `/data` 的 `1Gi` ReadWriteOnce 卷保存 SQLite 数据库、管道模式 Unix Socket、临时文件、待发邮件、会话、审计事件、订阅关系和归档。

模板包含 `admin-init` 初始化容器，使用必填输入 `admin_email` 执行 `xmailman admin add`。守护进程启动前会创建管理员订阅者，因此部署者可以立即在 `/auth` 请求无密码魔法链接。认证、确认、摘要、通知与列表投递通过配置的 SMTP 中继发信；入站邮件和订阅确认回复通过集群内 LMTP Service 的 `8024` 端口或 `/data` 下的管道模式 Unix Socket 到达。

2026-12-21 的线上验证覆盖了经过 `/auth` 的完整无密码浏览器登录、在 `/server` 创建域名 `lists.example.com` 和讨论列表 `announce@lists.example.com`、在 `/l/announce@lists.example.com` 订阅成员、通过 LMTP 处理回复完成双重确认、成员归档路由，以及应用容器和初始化容器的干净日志。验证期间使用临时集群内 Mailpit 中继承载出站邮件。模板自身不包含 SMTP 服务器。

## 常见使用场景

- **社区讨论列表**：托管项目、社区或用户组讨论，支持审核发帖、成员自助管理和可搜索归档。
- **内部公告与简报列表**：发布受审核或白名单控制的公告，支持普通投递、摘要投递和免邮件投递偏好。
- **自托管 Mailman 替代方案**：用单个静态二进制和 SQLite 数据库统一管理邮件列表、归档、审核、退信跟踪与无密码登录。
- **注重隐私的团队沟通**：在自有基础设施上保存成员记录、邮件归档、角色和审计历史。
- **低资源占用邮件服务**：从实测的 `50m / 12Mi` 请求配置开始运行单副本，并随列表流量增长调整 CPU、内存和存储。

## xMailman 托管依赖

- 具备一个 StatefulSet、一个初始化容器、一个应用容器和一个 `1Gi` ReadWriteOnce 卷容量的 Sealos 命名空间。
- 一个自动生成的公网 HTTPS 主机名和 TLS 终止。Ingress 将通过端口 `80` 到达的 HTTP 请求与浏览器路由转发到 xMailman 的 `8080` HTTP 监听端口。
- 一个可访问的 SMTP 中继，用于发送魔法登录链接、确认邮件、欢迎与告别通知、摘要和列表投递。通过模板输入配置中继主机、端口、TLS 模式与可选凭据。
- 一个 MTA，将列表域收件人通过 LMTP 投递到集群内 Service `<app-name>.<namespace>.svc.cluster.local:8024`，或写入 `/data/xmailman.sock` 管道模式 Unix Socket。模板只通过 ClusterIP Service 暴露 LMTP。
- 为 `/server` 中配置的每个域名准备 DNS、MX 记录和入站邮件路由。公网网页主机名不会自动发布 MX 记录，也不会自动向互联网暴露 LMTP。
- 对 `/data` 持久卷的运维备份，包括 SQLite 数据库和用于恢复管理员访问的初始化输入值。

### 部署依赖

- [xMailman 官方网站](https://www.xmailman.com) — 产品概览与官方入口。
- [xMailman GitHub 仓库](https://github.com/barats/xmailman) — 源代码、发布版本、问题跟踪与文档。
- [xMailman v0.4.0 发布树](https://github.com/barats/xmailman/tree/v0.4.0) — 已验证镜像对应的固定上游源码。
- [官方 Dockerfile](https://github.com/barats/xmailman/blob/v0.4.0/Dockerfile) — 构建 Go 与 SvelteKit 并生成 `scratch` 运行时镜像的多阶段构建文件。
- [上游配置指南](https://github.com/barats/xmailman/blob/v0.4.0/README.md#configuration) — YAML、环境变量覆盖、SMTP、HTTP、LMTP 与存储设置。
- [默认配置文件](https://github.com/barats/xmailman/blob/v0.4.0/config.default.yaml) — 内置 HTTP `8080`、LMTP `8024`、SQLite、SMTP TLS、速率限制与出站队列默认值。
- [SMTP TLS 设计](https://github.com/barats/xmailman/blob/v0.4.0/docs/adr/0027-smtp-tls.md) — `none`、`starttls`、`starttls-required` 与 `implicit` 模式、证书校验及凭据保护。
- [Postfix LMTP 验证](https://github.com/barats/xmailman/blob/v0.4.0/docs/adr/0021-mta-integration-validated-postfix.md) — 已验证的 LMTP 入站、SMTP 出站、VERP 退信与空发件人处理。
- [Exim LMTP 验证](https://github.com/barats/xmailman/blob/v0.4.0/docs/adr/0022-mta-integration-validated-exim.md) — 在 Exim 上独立完成的 LMTP 与退信验证。
- [xMailman 容器镜像](https://github.com/barats/xmailman/pkgs/container/xmailman) — 发布的 GHCR 镜像与版本标签。
- [xMailman GitHub Releases](https://github.com/barats/xmailman/releases) — 版本发布说明与二进制文件。
- [xMailman GitHub Issues](https://github.com/barats/xmailman/issues) — 上游支持与问题报告。
- [xMailman MIT 许可证](https://github.com/barats/xmailman/blob/v0.4.0/LICENSE) — 上游许可证文本。

## 实现细节

**架构组件：**

- **Template CR（`Template/xmailman`）**：声明 `xMailman` 标题、官方网站 `https://www.xmailman.com`、GitHub 仓库、作者 `Barat Semet`、中英文描述、Logo、官网截图、双语 README 链接、`tool` 分类，以及生成的 `app_name` 与 `app_host` 默认值。它提供必填的 `admin_email` 与 `smtp_host` 输入，以及可选的 `smtp_port`、`smtp_tls`、`smtp_username` 与 `smtp_password` 输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，并通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 固定副本数。它把 `vn-data` 卷挂载到 `/data`，在主容器前运行 `admin-init`，并使用 UID/GID `65532:65532` 与 `fsGroup: 65532`。
- **管理员引导初始化容器（`admin-init`）**：使用相同的固定 xMailman 镜像，对 `/data/xmailman.db` 执行 `/xmailman admin add ${{ inputs.admin_email }}`。上游 CLI 具有幂等性，会创建新订阅者或复用已有记录，然后授予实例级 Administrator 角色。初始化完成后容器退出，主进程随后启动。
- **xMailman 应用容器（`${{ defaults.app_name }}`）**：运行 `/xmailman serve`，HTTP 监听 `:8080`，LMTP 监听 `:8024`，管道模式 Socket 位于 `/data/xmailman.sock`，SQLite 位于 `/data/xmailman.db`，SMTP 运行在 `smtp` 模式。它提供内嵌网页界面，覆盖无密码登录、公开列表页、成员自助管理、归档、列表控制台、服务器管理、健康检查与 JSON API。
- **持久卷声明（`vn-data-${{ defaults.app_name }}-0`）**：在 `openebs-backup` 上创建 `1Gi` ReadWriteOnce 卷并挂载到 `/data`。它保存 SQLite 数据、会话、魔法链接记录、出站队列、归档、审计事件、Unix Socket 与 `TMPDIR` 临时文件。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露端口 `80` 并转发到命名端口 `http`（`8080`），同时暴露端口 `8024` 到命名端口 `lmtp`（`8024`）。LMTP 端口供集群内 MTA 访问。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：将 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 上的前缀 `/` 路由到 Service 端口 `80`，将 HTTP 重定向到 HTTPS，使用 `${{ SEALOS_CERT_SECRET_NAME }}`，接受 `32m` 请求体，设置 `64k` 请求头与代理缓冲区、300 秒代理读写超时，并缓存 JS、CSS、GIF、JPEG 与 PNG 资源 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `xMailman` 的 `link` App，使用 `displayType: normal`、生成的 HTTPS 地址和模板 Logo，供 Launchpad、Desktop 与 Canvas 使用。
- **运行时清单**：一个 StatefulSet、一个 `admin-init` 初始化容器、一个应用容器、一个 `1Gi` ReadWriteOnce 卷、一个带 HTTP 与 LMTP 端口的 ClusterIP Service、一个 TLS Ingress、一个 App 入口和一个公网 HTTPS 地址。模板包含本地 SQLite 数据库，不包含独立数据库、缓存、对象存储桶或 SMTP 服务。

**配置：**

- **固定镜像**：主容器与 `admin-init` 都使用 `ghcr.io/barats/xmailman:0.4.0@sha256:d20460f2c2531fc5136fb763f3863f734816350866a38132cb20ae9375a032f4`。上游 `v0.4.0` Dockerfile 会构建 Go 守护进程与嵌入式 SvelteKit 界面，复制用于出站 TLS 校验的 CA 证书，并生成 `scratch` 运行时镜像。
- **生成名称与公网源站**：`app_name` 与 `app_host` 默认使用 `xmailman-${{ random(8) }}`。`XMAILMAN_WEB_BASE_URL`、Ingress 主机、TLS 主机和 App URL 都使用 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。该公网源站会写入魔法链接与确认邮件，请保持其与用户在浏览器中打开的地址一致。
- **管理员输入**：`admin_email` 为必填项。`admin-init` 初始化容器在首次启动时将该地址创建为 Administrator 订阅者。管理员可在 `/server` 管理域名、列表、其他管理员与服务器审计记录。
- **SMTP 中继输入**：`smtp_host` 为必填项。`smtp_port` 默认 `587`；`smtp_tls` 默认 `starttls`；`smtp_username` 与 `smtp_password` 默认为空。环境变量 `XMAILMAN_SMTP_HOST`、`XMAILMAN_SMTP_PORT`、`XMAILMAN_SMTP_TLS`、`XMAILMAN_SMTP_USERNAME` 与 `XMAILMAN_SMTP_PASSWORD` 接收这些值，`XMAILMAN_SMTP_MODE` 固定为 `smtp`。
- **SMTP TLS 行为**：可选值为 `none`、`starttls`、`starttls-required` 与 `implicit`。端口 `587` 使用 `starttls` 或 `starttls-required`，端口 `465` 使用 `implicit`，无认证本地中继使用 `none`。当 `smtp_tls=none` 时，请将 `smtp_username` 与 `smtp_password` 留空；xMailman 会在启动时拒绝这种组合，因为凭据只在加密连接建立后发送。配置用户名后，xMailman 仅在 STARTTLS 或隐式 TLS 成功后发送凭据，并使用镜像内置 CA 包保持证书校验开启。
- **HTTP 与 LMTP 监听**：`XMAILMAN_HTTP_LISTEN=:8080` 提供网页与 API，`XMAILMAN_LMTP_LISTEN=:8024` 接收 MTA 投递的 LMTP 邮件。Service 将命名空间内端口 `80` 映射到 HTTP，将端口 `8024` 映射到 LMTP。Ingress 只暴露 HTTP 路由。
- **管道模式 Socket 与临时文件**：`XMAILMAN_SOCKET_PATH=/data/xmailman.sock` 将入站 Unix Socket 放到持久卷，`TMPDIR=/data` 将临时文件放到可写卷，因为根文件系统保持只读。
- **SQLite 持久化**：`XMAILMAN_DATABASE_PATH=/data/xmailman.db` 在 `1Gi` 的 `/data` 卷中保存订阅者、订阅关系、列表设置、角色、待审核消息、归档、魔法链接、会话、审计事件与出站队列。重启或替换 Pod 后这些记录仍然保留。
- **健康探针与公开路由**：启动探针每 5 秒调用 `GET /health`，失败阈值 60；就绪探针每 10 秒调用，阈值 6；存活探针每 30 秒调用，阈值 3。公开端点返回类似 `{"queue_depth":0,"status":"ok"}` 的 JSON，并报告待发出站队列深度。
- **浏览器路由**：`/` 展示公开列表索引，`/l/<list-address>` 展示列表信息与订阅表单，`/l/<list-address>/archives` 提供成员专属归档浏览与全文搜索，`/auth` 请求一次性登录链接，`/me` 管理已登录订阅者的订阅与投递偏好，`/admin` 向 Owner 与 Moderator 展示列表控制台，`/server` 向 Administrator 提供实例级管理。
- **列表管理路由**：`/admin/l/<list-address>` 为 Owner 与 Moderator 提供 Overview 与 Moderation 标签页。Owner 还会看到 Members、Settings、Bounces 与 Audit 标签页；Newsletter 列表额外提供 Allowlist 标签页。API 路径位于 `/api/console/admin/*`。
- **运行时安全**：Pod 以非 root UID/GID `65532:65532` 和 `fsGroup: 65532` 运行，采用 `RuntimeDefault` seccomp、`allowPrivilegeEscalation: false`、删除全部 Linux 能力、`readOnlyRootFilesystem: true` 以及 `automountServiceAccountToken: false`。`/data` 卷使用 `fsGroupChangePolicy: OnRootMismatch`。
- **首次启动行为**：`admin-init` 创建配置的管理员订阅者、写入审计事件并以退出码 `0` 结束。主容器随后打开 SQLite，启动 HTTP 服务、LMTP 服务、管道 Socket 监听、队列 Worker、摘要 Worker 与过期清理器，并在 `/health` 报告健康。模板不会创建域名、列表、密码、示例数据或预置消息。
- **时区**：模板未设置自定义时区覆盖；容器使用 UTC，日志时间戳采用 UTC。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| xMailman 容器（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | `openebs-backup` 上的一个 `1Gi` ReadWriteOnce 卷，挂载到 `/data` |
| `admin-init` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 共享 `/data` 卷 |

2026-12-21 的线上调优使用 `metrics.k8s.io/v1beta1` PodMetrics 端点，因为 `scratch` 镜像不含 Shell，且测试服务账号无法读取 cAdvisor 代理指标。最终 `500m / 128Mi` 档位在 118.86 秒的 Ready 区间内记录 94 个样本，对应两个独立的 60 秒指标窗口。CPU 峰值为 `0.0019` 核（占 `500m` 上限的 `0.39%`），内存峰值为 `8.81MiB`（占 `128Mi` 上限的 `6.88%`）。Pod 记录零 OOM、零重启与零就绪波动；`admin-init` 退出码为 `0`，重启次数为零。当前镜像与 RBAC 限制下无法读取 CFS 限流计数器和容器级 cgroup 文件，因此 CPU 与内存证据来自 PodMetrics。

## 为什么在 Sealos 上部署 xMailman？

- **一键部署**：通过一个 Sealos 模板创建 StatefulSet、初始化容器、持久卷、Service、TLS Ingress 与 App 入口。
- **覆盖完整邮件列表生命周期**：在一个界面中管理域名、列表、成员、角色、审核、归档、摘要、退信处理与审计历史。
- **无密码访问**：通过部署输入创建管理员，并使用保存在 SQLite 中的一次性邮件链接登录。
- **Kubernetes 原生运维**：在 Canvas 中查看 StatefulSet、初始化容器、Pod、Service、Ingress 与 PVC。
- **持久化私有数据**：订阅者、会话、队列、归档和配置保存在持久卷中，Pod 替换后仍然保留。
- **公网 HTTPS 访问**：获得自动生成的 TLS 主机名、HTTP 到 HTTPS 自动重定向、`32m` 上传请求体和较长代理超时。
- **经过实测的低负载基线**：从已验证的请求与上限开始，最终档位在测试工作流中保持零 OOM 与零重启。
- **按量扩缩容**：列表流量与归档增长时，通过 Canvas 资源卡片调整 CPU、内存与存储。
- **Canvas、AI 对话框与资源卡片**：在同一工作区查看拓扑、日志、事件与资源健康，并直接完成针对性调整。
- **开源可控**：在自有基础设施上运行 MIT 许可的邮件列表管理器，并连接自有 SMTP 中继与 MTA。

## 部署指南

1. 打开 [xMailman 模板](https://sealos.io/products/app-store/xmailman) 并点击 **Deploy Now**。
2. 保留生成的 `app_name` 与 `app_host` 值，或按需自定义。填写可达的 `admin_email`、必填的 `smtp_host`，以及匹配的 `smtp_port`、`smtp_tls`、`smtp_username` 与 `smtp_password`。中继允许无认证发信时，将 SMTP 凭据留空。拉取固定镜像、创建卷、运行 `admin-init` 并通过全部探针通常需要 2-3 分钟。
3. 部署后打开 Canvas，确认 StatefulSet 为 `1/1 Ready`，`admin-init` 以退出码 `0` 完成，xMailman Pod 为 `Running` 且零重启，`vn-data-<app-name>-0` PVC 为 `Bound`，并确认 Service、Ingress 与 App 入口已创建。
4. 检查启动日志与公网健康端点：

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c admin-init --tail=40
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=160
curl -fsS https://<app-host>.<Sealos 域名>/health
```

出站队列清空后，健康端点返回 `{"queue_depth":0,"status":"ok"}`。启动日志会报告 `xMailman daemon started`，并带有 `http=:8080`、`lmtp=:8024`、`socket=/data/xmailman.sock` 与 `smtp_mode=smtp`。初始化容器日志会报告 `Designated <admin_email> as Administrator`。

5. 打开 `https://<app-host>.<Sealos 域名>/auth`，输入 `admin_email`，点击 **Send login link**，再打开发送到该邮箱的一次性链接。浏览器完成登录后，**Server** 打开 `/server`，**My lists** 打开 `/admin`。
6. 在 `/server/domains` 中创建列表域名，例如 `lists.example.com`。在 `/server/lists` 中创建列表，例如 `announce@lists.example.com`，选择 `discussion` 或 `newsletter`，并将创建者保留为第一个 Owner，或选择其他已知订阅者。
7. 在浏览器打开 `https://<app-host>.<Sealos 域名>/l/<list-address>`，输入成员邮箱并点击 **Subscribe**。成员会收到一封确认邮件，其 `Reply-To` 地址指向 xMailman。通过已连接到集群内 LMTP Service 的 MTA 回复该邮件，确认回复处理后订阅状态会变为 `Active`。
8. 配置 MTA，将列表域邮件投递到 Service。Postfix 示例：

```text
virtual_mailbox_domains = lists.example.com
virtual_transport = lmtp:[<app-name>.<namespace>.svc.cluster.local]:8024
```

Exim 示例：

```text
driver = smtp
protocol = lmtp
hosts = <app-name>.<namespace>.svc.cluster.local
port = 8024
```

MTA 位于同一 Kubernetes 集群时，使用 Service DNS 名称。外部 MTA 需要建立到 Service 的私有网络访问，或另行发布受控的 LMTP 端点；模板 Ingress 只承载 HTTP。

9. 在 **My lists -> `<list-address>` -> Members** 中确认成员状态为 `Active`，通过 MTA 投递一封帖子，然后以活跃订阅者身份登录并打开 `/l/<list-address>/archives`。归档界面支持线程浏览、全文搜索、HTML 安全渲染与附件下载。
10. 删除 Instance 前，请备份 `/data` PVC，并保留恢复所需的 `admin_email` 与 SMTP 设置。删除 Instance 会移除 StatefulSet、Pod、Service、Ingress、App 与派生 PVC。

## 使用 xMailman

### 登录与首次启动

xMailman 使用无密码认证，不保存用户密码，也不会生成预置密码。`admin-init` 初始化容器在服务启动前创建配置的 `admin_email` 订阅者并将其标记为 Administrator。

1. 打开 `https://<app-host>.<Sealos 域名>/auth`，或打开 `/` 后点击 **Sign in**。
2. 输入 `admin_email` 中配置的邮箱地址并点击 **Send login link**。xMailman 会通过配置的 SMTP 中继将一次性魔法链接加入队列。
3. 打开该邮箱收到的链接。链接会验证会话并在无需密码的情况下登录浏览器。
4. 使用 **Server**（`/server`）创建域名与列表、管理管理员并查看服务器审计记录。使用 **My lists**（`/admin`）管理当前账号担任 Owner 或 Moderator 的列表。

只有已知订阅者地址会收到登录链接。未知地址会得到相同的通用响应，从而避免接口泄露订阅者成员关系。如果配置的邮箱不可用，可通过上游 CLI 将另一个可达订阅者设为 Administrator，或修改 `admin_email` 并重启 StatefulSet，再次运行 `admin-init`：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  /xmailman admin add <new-admin@example.com>
```

上游镜像包含 `/xmailman` 二进制，并以 UID `65532` 运行；`kubectl exec` 直接调用该二进制，无需 Shell。系统不保存密码，因此无需执行密码找回。若 SMTP 中继无法投递邮件，请先修复中继或 SMTP 输入，确保新管理员可以接收魔法链接。

### 服务器管理与列表

`/server` 面向实例级 Administrator，包含 Overview、Domains、Lists、Administrators 与 Audit 标签页。

- **Domains**：添加与删除 xMailman 托管的虚拟域名。每个域名如需接收外部邮件，还应配置 DNS 与 MTA 路由。
- **Lists**：创建、查看、删除列表及切换列表类型。成员发帖型讨论选择 `discussion`，公告型场景选择 `newsletter`。新列表默认将创建者设为第一个 Owner，也可选择其他已知订阅者。
- **Administrators**：为已知订阅者授予或撤销实例级 Administrator 角色。该角色控制 `/server`，并与列表级 Owner、Moderator 角色相互独立。
- **Audit**：按倒序查看只追加的服务器级特权操作记录，覆盖域名、列表、管理员、设置、审核、成员、角色与白名单变更。

### 列表管理与审核

`/admin` 列出当前登录订阅者担任 Owner 或 Moderator 的全部列表。选择列表后进入 `/admin/l/<list-address>`。

- **Overview**：汇总列表、类型与当前订阅者的角色。
- **Members**：仅 Owner 可见。显示邮箱、订阅状态、投递模式、退信计数与角色标签。Owner 可以直接添加成员、移除成员、批准或拒绝待处理订阅请求，并在保留至少一个 Owner 的前提下授予或撤销 Owner 与 Moderator 角色。
- **Settings**：仅 Owner 可见。管理列表描述、订阅策略、审核、摘要频率、主题前缀、页脚、Reply-To 行为、最大消息大小、附件策略、归档保留时间，以及欢迎、告别和通知邮件行为。
- **Bounces**：仅 Owner 可见。列出存在退信活动或已禁用投递的成员，并提供 **Re-enable** 与 **Reset count** 操作。重新启用后会从零开始计算退信次数。
- **Moderation**：Owner 与 Moderator 可用。展示待审核消息，并提供 Approve、Reject 与 Discard 操作。Approve 会投递并归档消息；Reject 会通知原发件人；Discard 会静默移除消息。
- **Allowlist**：Newsletter 列表的 Owner 可见。添加或移除允许发帖的 Designated Sender。Designated Sender 拥有发帖权限，归档访问仍限制给订阅者。
- **Audit**：仅 Owner 可见。展示列表范围内的特权操作并支持按动作筛选。

### 订阅者、双重确认与归档

公开列表页 `/l/<list-address>` 展示列表描述、类型、订阅策略、审核状态、摘要频率和订阅表单，同时提供归档入口。

1. 输入邮箱并点击 **Subscribe**。xMailman 创建 Pending 订阅并加入确认邮件队列。
2. 回复该确认邮件即可完成双重确认。确认邮件的 `Reply-To` 地址位于列表域内，因此 MTA 必须通过端口 `8024` 的 LMTP 或管道 Socket 将该域邮件投递给 xMailman。
3. xMailman 处理回复后，订阅状态变为 `Active`。启用审核订阅策略的列表会将请求保留为 Held 状态，直到 Owner 在 **Members** 中批准。
4. 订阅完成后访问 `/auth`，为成员邮箱请求魔法链接。已登录的活跃订阅者可在 `/me` 切换 `regular`、`digest` 与 `nomail` 投递方式、在退信后重新启用投递、查看等待审核的帖子并退订。
5. 以订阅者身份登录后打开 `/l/<list-address>/archives`，可浏览线程、使用 SQLite FTS5 全文搜索、阅读 MIME 感知消息并下载附件。匿名访客与非成员会看到访问提示。

发帖通过邮件完成。成员向列表地址发送邮件，MTA 通过 LMTP 或管道 Socket 将其投递给 xMailman。网页控制台负责读取归档并管理订阅、列表、角色与审核。

### SMTP 中继与 LMTP 入站

xMailman 将出站与入站邮件路径分开：

- **出站 SMTP**：守护进程把魔法链接、订阅确认、欢迎与告别通知、审核通知、摘要和列表投递发送到 `smtp_host:smtp_port`，并采用配置的 TLS 模式和可选用户名/密码。中继故障期间，消息保留在 SQLite 队列中并按指数退避重试；`/health` 会暴露当前 `queue_depth`。
- **入站 LMTP**：MTA 将列表域邮件投递到 `<app-name>.<namespace>.svc.cluster.local:8024`。xMailman 通过 `listname-confirm+token@domain`、`listname-bounces+recipient@domain` 等列表地址变体处理订阅、确认、发帖、退订、退信 DSN、审核回复、Owner 转发与 `-request` 命令。
- **管道模式 Socket**：可挂载该卷的 MTA 或本地代理可使用 `/data/xmailman.sock` 进行管道模式入站。模板将该 Socket 保存在持久化的 `/data` 卷中。
- **LMTP 无公网路由**：Ingress 终止 TLS，并将 HTTP 路径转发到 Service 端口 `80`。LMTP 保留在 ClusterIP 端口 `8024`，外部 MTA 需要具备集群网络可达性，或使用独立管理的入站网络路径。

线上验证使用集群内 Mailpit SMTP 中继捕获魔法链接与确认邮件，再把确认回复投递到 LMTP 端口 `8024`。浏览器通过邮件链接完成登录，并验证了域名与列表创建、成员订阅和回复激活。公网健康端点返回 HTTP `200`，应用日志仅包含正常启动消息。

### 持久化与存储

StatefulSet 将 `vn-data-${{ defaults.app_name }}-0` 挂载到 `/data`。`1Gi` ReadWriteOnce 卷保存：

- SQLite 数据库 `/data/xmailman.db`，包括订阅者、订阅关系、域名、列表、列表设置、角色、待处理订阅、待审核消息、归档记录、魔法链接、会话、审计事件与出站队列。
- 管道模式 Socket `/data/xmailman.sock`。
- 通过 `TMPDIR=/data` 保存的临时文件，包括出站消息与归档的工作数据。

请备份 `/data` 卷用于持续恢复。如需一致的 SQLite 副本，请在停止或暂停写入后复制数据库文件，或使用支持 SQLite 的备份流程。请同时保留 `admin_email` 与 SMTP 设置，使恢复后的数据库能够继续发送登录链接。

## 扩缩容

模板通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 将 StatefulSet 固定为单副本，并且不包含 HorizontalPodAutoscaler。`1Gi` ReadWriteOnce 卷上的 SQLite 与内存中的网页速率限制决定了垂直扩缩是受支持的资源调整路径。如需更高可用性或水平扩容，需要引入共享数据库、共享会话与速率限制存储以及共享存储，并保持与 SQLite 兼容的 Schema 语义；当前模板保持单节点拓扑。

可通过 Canvas 资源卡片或修补 StatefulSet 调整资源，每次修改一个维度并滚动创建新 Pod。已验证的初始配置为：

- xMailman 容器：请求 `50m` CPU / `12Mi` 内存，上限 `500m` CPU / `128Mi` 内存。
- `admin-init`：请求 `50m` CPU / `12Mi` 内存，上限 `500m` CPU / `128Mi` 内存。

每次调整后，验证启动、`/health`、魔法链接登录、列表浏览、成员订阅、通过 LMTP 完成确认、归档访问，并执行至少 60 秒的 `kubectl top pod --containers` 采样。检查 OOM、重启、就绪波动与队列增长。归档、摘要、附件元数据或并发网页会话增长时提高内存；审核、归档搜索或批量投递活动增长时提高 CPU。

默认 `1Gi` 的 `/data` 卷适合中小规模部署。存储类支持在线扩容时，可直接扩展 PVC。如果 `openebs-backup` 无法原地扩容，请在维护窗口停止工作负载，将 `/data` 恢复到更大的新卷，并将 StatefulSet 指向新卷。选择更大档位前，请同时跟踪数据库大小、归档保留时间与队列深度。

## 故障排查

### Pod 停留在 Init 或 `admin-init` 失败

`admin-init` 会打开 `/data/xmailman.db`、创建配置的订阅者并授予 Administrator 权限。`admin_email` 为空或格式错误、卷不可写、PVC 缺失都会阻止 Pod 进入应用启动阶段。

```bash
kubectl -n <namespace> get statefulset,pod,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> -c admin-init --tail=100
```

确认 `vn-data-<app-name>-0` 为 `Bound`，Pod 使用 UID/GID `65532:65532` 与 `fsGroup: 65532`，且 `admin_email` 为有效地址。修复输入后重启或重新部署 Instance。上游 `admin add` 命令具有幂等性，再次运行初始化容器会保留已有管理员记录。

### 魔法链接邮件未送达或登录失败

部署者必须提供可访问的 SMTP 中继。常见原因包括 `smtp_host` 不可达、TLS 模式不匹配、缺少 SMTP 凭据、端口 `465` 搭配 `starttls`，或端口 `587` 搭配 `none` 却连接了要求认证的中继。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=240 \
  | grep -i -E 'smtp|auth|magic|queue|error'
curl -fsS https://<app-host>.<Sealos 域名>/health
kubectl -n <namespace> get statefulset <app-name> \
  -o jsonpath='{range .spec.template.spec.containers[0].env[?(@.name=~"XMAILMAN_(SMTP|WEB).*")]}{.name}={.value}{"\n"}{end}'
```

端口 `587` 使用 `starttls` 或 `starttls-required`，端口 `465` 使用 `implicit`，`none` 仅用于无认证中继。当 `smtp_tls=none` 时，两个 SMTP 凭据字段都保持为空；配置校验器会拒绝带用户名的 `none`。确认 `XMAILMAN_WEB_BASE_URL` 与公网 HTTPS 主机名一致，因为魔法链接地址基于该源站生成。确认收件人是已知订阅者；`admin_email` 由 `admin-init` 创建，其他地址在完成订阅或被显式加入成员后才成为已知地址。`queue_depth` 持续增长表示中继正在拒绝或超时处理投递。

### 回复确认邮件后订阅仍为 Pending

双重确认只有在回复到达 xMailman 后才会完成。回复发往列表域的确认地址，因此 MTA 必须将该域投递到集群内 LMTP Service，或写入 `/data/xmailman.sock`。

```bash
kubectl -n <namespace> get svc <app-name> -o yaml
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=240 \
  | grep -i -E 'lmtp|confirm|subscribe|pending|error'
```

确认 Service 暴露端口 `8024`，MTA 可以解析 `<app-name>.<namespace>.svc.cluster.local`，并使用 LMTP 投递。公网浏览器主机名只提供 HTTP 服务；请单独为列表域配置 DNS MX 记录和 MTA 传输。修复路由后，可再次回复原确认邮件，或由 Owner 在 **My lists -> `<list-address>` -> Members** 中批准待处理请求。

### LMTP 只能在集群内访问

Ingress 只将 HTTP 路由转发到 Service 端口 `80`。LMTP 监听 Service 端口 `8024`，模板未创建公网 TCP LoadBalancer。请在集群内工作负载中测试 LMTP：

```bash
kubectl -n <namespace> run xmailman-lmtp-check --rm -it --restart=Never \
  --image=public.ecr.aws/docker/library/postgres:16.4-alpine -- \
  sh -c 'nc -vz <app-name>.<namespace>.svc.cluster.local 8024'
```

请将 MTA 放在同一集群、通过私有集群网络接入，或另行发布带访问控制的 TCP 路由。只允许可信邮件基础设施访问端口 `8024`，因为上游 LMTP 监听器接受入站邮件时不进行 SMTP 认证。

### Pod 重启、OOM 或数据库达到容量上限

已验证的 `128Mi` 内存上限在低负载测试中峰值仅为 `8.81MiB`，并保持零重启。更大的归档、较长摘要、大附件或高并发使用会提高内存与 CPU 消耗。`scratch` 镜像不含 Shell，请从容器外部检查状态、日志、事件与指标。

```bash
kubectl -n <namespace> top pod -l app=<app-name> --containers
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> get pod <app-name>-0 \
  -o jsonpath='{range .status.containerStatuses[*]}{.name} restarts={.restartCount} last={.lastState}{"\n"}{end}'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --previous --tail=200
kubectl -n <namespace> get pvc vn-data-<app-name>-0
```

每次提升一个 CPU 或内存档位，重启 Pod 后重复登录、订阅、确认、归档搜索与 60 秒采样。`/data` 接近 `1Gi` 时，缩短归档保留时间或扩展 PVC。SQLite 写入错误、队列重试失败或数据库体积持续增长都指向存储压力；在扩展卷完成读写验证前请保留旧卷。

### 获取帮助

- [xMailman GitHub Issues](https://github.com/barats/xmailman/issues)
- [xMailman 官方网站](https://www.xmailman.com)
- [xMailman 配置参考](https://github.com/barats/xmailman/blob/v0.4.0/README.md#configuration)
- [xMailman 架构决策](https://github.com/barats/xmailman/tree/v0.4.0/docs/adr)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

xMailman 采用 [MIT 许可证](https://github.com/barats/xmailman/blob/v0.4.0/LICENSE)。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
