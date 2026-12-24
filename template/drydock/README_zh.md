# 在 Sealos 上部署和托管 Drydock

Drydock 是一个面向 Docker 主机的自托管容器更新监控与编排控制器。它跨镜像仓库监控容器镜像，将可用更新归类为 major、minor、patch 或 digest 变更，并为运维人员提供审批、通知、备份与回滚控制。本 Sealos 模板将摘要固定的官方 Drydock v1.8.1 镜像部署为单副本 StatefulSet，提供持久化 SQLite 存储、自动生成的 Basic 认证凭据以及公网 HTTPS 入口。

![Drydock 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/drydock/website-screenshot.webp)

## 关于 Drydock 托管

Drydock 为跨 Docker 主机跟踪容器镜像漂移提供统一的私有控制平面。它支持镜像仓库更新检查、`dd.*` 更新策略、通过 Trivy 或 Grype 进行漏洞扫描、cosign 签名检查、SBOM 生成、镜像备份记录、手动与自动回滚、审批队列、通知触发器、生命周期钩子、审计历史以及 REST API。Vue 仪表盘提供容器清单、主机与 watcher 状态、镜像仓库、审批、系统日志、资源用量、配置和 API Key 管理。

本 Sealos 模板以 `DD_LOCAL_WATCHER=false` 将 Drydock 作为控制器运行。Sealos Pod 不挂载其 Kubernetes 节点的 Docker socket，因此控制器启动时容器清单为空，并通过 drydock agent 或 Portwing edge agent 发现远端 Docker 主机。全新部署在界面中显示 `0` 个容器和 `15` 个内置公共镜像仓库配置。在依赖更新自动化之前，请先连接远端 Docker 主机并配置镜像仓库、通知和操作触发器。

所有控制器状态保存在 1Gi 的 `/store` 卷中，包括 SQLite 数据库 `/store/dd.sqlite`、位于 `/store/.drydock-admin.hash` 的 argon2id 管理员哈希、设置、API Key、审计条目、审批记录和通知历史。你的 Docker 主机、镜像仓库凭据、通知目标与 Webhook 保持为独立基础设施。控制器需要出站 HTTPS 访问镜像仓库和通知提供方，远端 agent 需要 HTTPS 或 WebSocket 访问 Drydock 公网 URL。

## 常见使用场景

- **自托管更新可视化**：在私有仪表盘中跟踪一台或多台 Docker 主机的镜像版本与 digest 变更。
- **受控的家庭实验室与小型团队补丁流程**：审核 major、minor 与 patch 更新，使用审批或维护窗口，并按选定计划应用变更。
- **多主机集群聚合**：通过标准 Drydock agent 或适配 NAT 的 Portwing edge agent 连接远端 Docker 主机，并从单个 Sealos 端点集中管理。
- **安全门控更新**：在批准更新前结合 Trivy 或 Grype 漏洞检查、cosign 验证、SBOM 生成与更新前镜像备份记录。
- **集中通知与审计**：把更新事件发送到 Slack、Discord、Telegram、Teams、SMTP、MQTT、ntfy、Webhook 或其他支持的触发器，同时保留审计与通知历史。

## Drydock 托管依赖

本模板包含全部控制器组件：一个含 `init-auth` init 容器与主 Drydock 容器的 StatefulSet、一个保存凭据引导脚本的 ConfigMap、一个 ClusterIP Service、一个根路径 TLS Ingress、一个 Sealos App 入口，以及一个挂载到 `/store` 的 1Gi ReadWriteOnce 卷。控制器在该卷上使用内嵌 SQLite，无需外部数据库、Redis、消息代理或对象存储桶。

你需要提供至少一台待监控的 Docker 主机。Sealos 上的推荐路径是在远端主机 Docker socket 旁运行 [Portwing](https://github.com/CodesWhat/portwing) edge agent，并由其主动拨号到 `wss://<app-host>.<Sealos 域名>/api/v1/portwing/ws`。当控制器可以访问 agent 或 Docker 端点时，也支持上游的标准 Drydock agent 与远端 Docker API watcher。请通过已认证 API 注册 Portwing 公钥，然后配置镜像仓库、通知渠道以及需要管理的 Docker 或 Compose 操作触发器。

远端主机与集成需要网络可达。Drydock Pod 需要出站 HTTPS 访问公共或私有容器镜像仓库、漏洞扫描器以及任何已启用的通知端点。Portwing 与标准 Drydock agent 需要出站连接 Drydock 控制器公网入口，且请求认证必须与双方配置的密钥或共享密钥一致。

### 部署依赖

- [Drydock 官方网站](https://getdrydock.com/) - 产品概览、功能与在线演示
- [Drydock 文档](https://getdrydock.com/docs) - 快速开始、配置、agent、认证、存储与运维指南
- [Drydock GitHub 仓库](https://github.com/CodesWhat/drydock) - 源码、发布版本、Issue、安全策略与项目文档
- [Drydock v1.8.1 README](https://github.com/CodesWhat/drydock/blob/v1.8.1/README.md) - 支持的镜像仓库、触发器、agent 模式与配置参考
- [官方快速开始指南](https://getdrydock.com/docs/quickstart) - Docker socket proxy、直接挂载 socket、反向代理与发布渠道指南
- [Basic 认证指南](https://getdrydock.com/docs/configuration/authentications/basic) - Argon2id 密码哈希格式、限制与示例
- [Agent 模式指南](https://getdrydock.com/docs/configuration/agents) - 标准 agent、Portwing edge 拨号、心跳与安全配置
- [存储指南](https://getdrydock.com/docs/configuration/storage) - `/store` 持久化、SQLite 数据库、备份、迁移与降级说明
- [备份与回滚指南](https://getdrydock.com/docs/configuration/rollback) - 镜像备份保留、健康门控与手动回滚
- [服务器配置参考](https://getdrydock.com/docs/configuration/server) - 端口、trust proxy、会话密钥、限流与健康检查
- [GHCR 容器包](https://github.com/orgs/CodesWhat/packages/container/package/drydock) - 摘要固定的 `ghcr.io/codeswhat/drydock` 镜像
- [Portwing agent 仓库](https://github.com/CodesWhat/portwing) - 用于远端 Docker 主机拨号 WebSocket 连接的 edge agent
- [Drydock GitHub Issues](https://github.com/CodesWhat/drydock/issues) - 上游缺陷报告与支持
- [Sealos 文档](https://sealos.io/docs) - Kubernetes、持久存储、网络、Canvas 与资源管理指南

## 实现细节

**架构组件：**

- **Drydock StatefulSet（`${{ defaults.app_name }}`）**：单副本，设置 `revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`，Launchpad 最小与最大副本注解固定为 `1`。Pod 关闭 ServiceAccount 令牌挂载，使用非 root UID/GID `1000:1000`、`fsGroup: 1000` 与 `fsGroupChangePolicy: OnRootMismatch`，启用 `RuntimeDefault` seccomp，移除全部 Linux capabilities，并挂载持久化 store 卷。
- **Drydock 主容器（`${{ defaults.app_name }}`）**：使用摘要固定的官方 v1.8.1 镜像运行在端口 `3000`，提供 Vue 仪表盘、REST API、`/health`、`/metrics` 与实时事件流，并作为远端 Docker 主机的控制器运行。它通过 `DD_AUTH_BASIC_ADMIN_HASH__FILE` 读取 `/store/.drydock-admin.hash` 中的管理员哈希。
- **`init-auth` init 容器**：使用同一 Drydock 镜像运行来自 ConfigMap 的 shell 包装脚本和 Node.js 脚本 `/opt/init-auth.sh` 与 `/opt/init-auth.mjs`。它校验必填部署输入，生成随机 32 字节盐，以 65,536 KiB 内存、3 轮、并行度 4 和 64 字节标签计算 argon2id 哈希，并以 `0600` 模式原子写入 `/store/.drydock-admin.hash`。
- **配置 ConfigMap（`${{ defaults.app_name }}`）**：保存 `init-auth.sh` 包装脚本与 `init-auth.mjs` 引导脚本。Pod 通过 `${{ defaults.app_name }}-cm` 卷以只读方式把两个键挂载到 `/opt/init-auth.sh` 与 `/opt/init-auth.mjs`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露端口 `80/tcp`，并转发到主容器命名为 `http` 的端口（`3000/tcp`）。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app_host>.<Sealos 域名>` 并启用 TLS，将 HTTP 重定向到 HTTPS，把 `/` 路由到 Service，允许最大 `32m` 的请求体，设置 64k 客户端与代理缓冲区以及扩大的请求头缓冲区，使用 HTTP 后端代理，为长连接流配置 300 秒读写超时，并缓存常见脚本、样式与图片资源 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：一个 `app.sealos.io/v1` 链接，用于从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **持久化 store 卷（`vn-store`）**：一个使用 `openebs-backup` 的 1Gi ReadWriteOnce PVC，挂载到 `/store`。它保存 SQLite 数据库 `dd.sqlite`、生成的管理员哈希、SBOM 文件、设置、API Key、审计记录、审批队列、通知历史与镜像备份元数据。

**配置：**

- **镜像**：`ghcr.io/codeswhat/drydock:1.8.1@sha256:a4f85f4aebc8c5bca92e03b2bad9317c8e5e88bead944b11d9c6920e8b97d552`，固定为官方 Drydock v1.8.1 发布版本。上游原样提升了 release candidate 镜像，因此界面报告版本 `1.8.1`、构建标识 `1.8.1-rc.1`。
- **生成的默认值**：`app_name` 与 `app_host` 遵循 `drydock-<random>` 模式；`session_secret` 使用 `${{ random(64) }}` 并传入 `DD_SESSION_SECRET`，用于一致地签名会话 Cookie。
- **必填模板输入**：`admin_username` 必须非空，且不能包含冒号、首尾空格或换行符。`admin_password` 必须非空且不能包含冒号字符，因为 Drydock 的 HTTP Basic 解析器只读取前两个冒号分隔字段。两个输入均无默认值。
- **管理员引导**：`init-auth` 容器在每次 Pod 启动时运行，并使用 `0600` 模式根据部署输入重写 `/store/.drydock-admin.hash`。Drydock 保存 argon2id 哈希，并通过 `DD_AUTH_BASIC_ADMIN_HASH__FILE` 读取。系统没有首个用户注册流程，也没有预置默认密码。
- **运行时环境**：`DD_AUTH_BASIC_ADMIN_USER` 提供管理员用户名，`DD_AUTH_BASIC_ADMIN_HASH__FILE=/store/.drydock-admin.hash` 提供哈希，`DD_SESSION_SECRET` 签名会话，`DD_LOCAL_WATCHER=false` 禁用隐式本地 Docker watcher，`DD_SERVER_TRUSTPROXY=1` 信任一跳 Sealos Ingress，用于转发协议、客户端 IP、CSRF 源校验与流式升级。
- **公开与内部 URL**：公网入口为 `https://<app_host>.<Sealos 域名>`，由 `app_host` 与 Sealos 域名生成并写入 App 入口。容器监听 `3000/tcp`，Service 在内部暴露端口 `80`，根路径 Ingress 终止 TLS 并转发 HTTP 流量。
- **持久化与重启行为**：`/store` 保存 `dd.sqlite`、`/store/.drydock-admin.hash` 以及 `/store/sbom` 下的 SBOM 文档。在全新卷上，Drydock 启动时创建并迁移 SQLite schema。线上验证替换了 Pod，观察到启动过程重新打开已有 store 且未重新执行 schema 迁移，并确认使用部署凭据再次登录成功。
- **健康探针**：startup、readiness 与 liveness 探针均调用端口 `3000` 上的 `GET /health`。startup 每 5 秒检查一次并允许失败 60 次，readiness 每 10 秒检查一次并允许失败 6 次，liveness 每 30 秒检查一次并允许失败 3 次。线上验证确认 `/health` 返回 HTTP `200`。
- **安全上下文**：Pod 使用非 root UID/GID `1000:1000` 与 `fsGroup: 1000` 运行，设置 `fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`automountServiceAccountToken: false`，禁用权限提升，并移除全部 Linux capabilities。init 容器与主容器均使用受限安全上下文。
- **认证与 API 保护**：受保护界面与 API 路由需要已登录的 Basic 管理员会话或限定范围的 API Key。线上验证确认 Auth 页面把 `admin` 列为 `BASIC` 与 `ACTIVE`，已认证的 `/api/v1/containers`、`/api/v1/watchers` 与 `/api/v1/config` 返回 HTTP `200`，匿名 `/api/v1/containers` 返回 HTTP `401`。
- **反向代理与流式响应**：`DD_SERVER_TRUSTPROXY=1` 使 POST/PUT/DELETE 的 CSRF 源校验与公网 HTTPS URL 保持一致，并保留真实客户端 IP 处理。Ingress 提供 300 秒读写超时，Drydock 的 SSE 实现会发送 `X-Accel-Buffering: no` 并刷新响应头以支持实时更新。在 Sealos Ingress 前放置额外代理时，请保留 `Host` 与 `X-Forwarded-Proto`。
- **远端主机集成**：`DD_LOCAL_WATCHER=false` 让控制器准备好承接远端 Docker 主机。Portwing edge agent 拨号到 `wss://<app-host>.<Sealos 域名>/api/v1/portwing/ws`，兼容别名是 `/api/portwing/ws`；可通过 `POST /api/v1/portwing/keys` 注册其 Ed25519 公钥，或通过 `DD_PORTWING_AUTHORIZED_KEYS` 预加载。标准 Drydock agent 与远端 Docker watcher 也可通过上游 `DD_AGENT_*` 与 `DD_WATCHER_*` 设置添加。
- **Store 维护与升级**：Drydock v1.8 在向已有数据库应用 schema 迁移前，会写入一致的 `dd.sqlite.pre-migration-v<version>-<timestamp>` 快照，并拒绝打开由更新版本迁移过的数据库。请在停止工作负载后备份 `/store`，或使用 `sqlite3 /store/dd.sqlite ".backup /path/out.sqlite"` 获取一致的在线数据库副本。
- **启动权限消息**：在 Sealos 块存储上，主容器会记录一条非致命 warning，说明它以 UID `1000` 运行，无法收紧 `/store` 的目录权限。Drydock 未启用强制目录权限，仍继续运行；`init-auth` 容器成功写入哈希，SQLite 读写保持正常。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Drydock 主容器 | 100m | 1 | 25Mi | 256Mi | `/store` 使用 1Gi |
| `init-auth` init 容器 | 50m | 500m | 12Mi | 128Mi | 共享 `/store` 卷 |

2026-12-16 的 Sealos 线上验证覆盖了冷启动、浏览器登录、Dashboard、Containers、Hosts、Watchers、General、Auth、Agents、退出登录、重新登录、Pod 替换与 API 检查。`500m / 256Mi` 档位完成了冷启动和已认证页面，但在 60 秒内记录 `42/348`（`12.1%`）个 CFS 节流周期，超过 10% 验收线。最终 `1` 核 CPU 与 `256Mi` 内存限制搭配 `100m / 25Mi` 请求，在约 3 秒后进入 Ready，冷启动期间记录 `1/12`（`8.3%`）个节流周期，冷启动、三轮登录与 API 操作以及 60 秒稳定窗口累计记录 `7/453`（`1.55%`），最终稳定窗口内记录 `0` 个节流周期。CPU 峰值为 `0.405` 核，cgroup 内存在 argon2id 登录校验期间达到 `140.9Mi`，重启与 OOM 均为 `0`。`128Mi` 内存限制在 Basic 认证期间被 OOMKilled 并返回 HTTP `503`，确认 `256Mi` 是经过验证的最低内存档位。`init-auth` init 容器在其最低档位 `50m / 12Mi` 请求与 `500m / 128Mi` 限制下，每次冷启动约一秒内成功完成。

## 为什么在 Sealos 上部署 Drydock？

- **一键部署完整控制器栈**：通过一个模板创建 StatefulSet、凭据引导 init 容器、ConfigMap、Service、TLS Ingress、App 入口与持久卷。
- **托管公网 HTTPS**：获得用于仪表盘、API、Portwing WebSocket 端点与远端 agent 的 Sealos 主机名和证书。
- **持久化自托管状态**：在 Kubernetes 持久存储上保留 SQLite 数据库、管理员哈希、API Key、设置、审计历史、审批与通知历史。
- **Kubernetes 原生基础**：在 Sealos Canvas 中检查 StatefulSet、Pod、PVC、Service、Ingress 与 ConfigMap，并使用 Kubernetes 原语管理工作负载。
- **按需使用资源**：从经过验证的 `100m / 25Mi` 请求与 `1 / 256Mi` 限制开始，并随着集群规模增长通过资源卡调整 CPU、内存与存储。
- **Canvas 与 AI 对话**：在 Sealos 工作区中查看负载健康、日志、资源消耗与存储用量，并使用 AI 对话获取运维指导。
- **安全导向的默认配置**：以非 root 运行，移除 capabilities，启用 seccomp，关闭 ServiceAccount 令牌挂载，要求 Argon2id 管理员凭据，终止 TLS，并把代理信任限制为一跳。
- **远端 Docker 运维**：使用 Portwing edge agent 为处于 NAT 或防火墙后的 Docker 主机提供拨号连接，并在一处聚合其清单、故障与更新工作流。

## 部署指南

1. 打开 [Drydock 模板](https://sealos.io/products/app-store/drydock) 并点击 **Deploy Now**（立即部署）。
2. 保留自动生成的 `app_name` 与 `app_host`，或填写有效替代值。输入一个非空、不含冒号、首尾无空格或换行的 `admin_username`，并输入一个不含冒号的 `admin_password`。提交部署。
3. 典型部署在 2-3 分钟内完成。首次镜像拉取可能更久；部署后打开 Canvas 监控 StatefulSet、Pod、PVC、Service、Ingress 与容器日志。
4. 等待 Pod 显示 `1/1 Running`、`vn-store` PVC 显示 `Bound`、`init-auth` init 容器完成，并确认重启次数保持为 0。
5. 打开 `https://<app-host>.<Sealos 域名>`，使用部署时提供的 `admin_username` 与 `admin_password` 登录。
6. 确认 Dashboard 加载后显示 `0` 个容器与内置公共镜像仓库，然后打开 **General**，确认版本 `1.8.1`、构建 `1.8.1-rc.1`、端口 `3000`、`TRUST PROXY` 已启用，以及 store 路径 `/store/dd.sqlite`。
7. 打开 **Auth**，确认管理员显示为 `BASIC` 与 `ACTIVE`。需要自动化时，可打开 **Settings → API Keys** 创建限定范围的令牌。
8. 由于 Sealos 模板以控制器模式运行，在期待更新之前请先连接至少一台远端 Docker 主机：部署指向 `wss://<app-host>.<Sealos 域名>/api/v1/portwing/ws` 的 Portwing edge agent，注册其 Ed25519 公钥，并确认它出现在 **Agents** 与 **Hosts** 中。也可以配置上游 `DD_AGENT_*` 或 `DD_WATCHER_*` 设置以使用标准 agent 或远端 Docker API。
9. 在 **Registries** 配置镜像仓库，在 **Notifications** 配置通知渠道，在 **Triggers** 配置 Docker 或 Compose 更新操作。探索性测试可使用上游 **Try the live demo** 或非生产 Docker 主机。
10. 退出登录并重新登录以确认已保存凭据，然后检查 **System Logs**、**Audit**、容器日志、资源卡与 Canvas 中的 PVC 用量，再将部署用于生产更新。

## 登录与首次访问

公网入口为 `https://<app-host>.<Sealos 域名>`。全新部署需要认证。管理员用户名与密码来自必填的 `admin_username` 与 `admin_password` 部署输入，模板会在主容器启动前设置它们。系统不会预置默认管理员密码，Drydock 也没有首个用户注册流程。

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>`。未认证请求会重定向到 `/login`。
2. 输入 Sealos 部署表单中的精确 `admin_username` 与 `admin_password`。两个值都必须非空；两者都不能包含冒号，且用户名首尾不能有空格或换行符。
3. 点击 **Sign in**，等待 argon2id 校验完成。浏览器会进入 **Dashboard**。
4. 打开 **General**，确认版本 `1.8.1`、构建 `1.8.1-rc.1`、端口 `3000`、`TRUST PROXY` 已启用，以及 store 路径 `/store/dd.sqlite`。
5. 打开 **Auth**，确认主体 `admin` 列为 `BASIC` 与 `ACTIVE`。登录时可按需保持 **Remember me** 启用，获得 30 天浏览器会话。
6. 配置远端 Docker 主机、镜像仓库、通知渠道、更新触发器与 API Key。默认未认证容器数为 `0`，反映连接主机前的空控制器清单。
7. 使用用户菜单执行 **Sign out**，然后再次登录。线上验证确认登出会返回 `/login`，已保存凭据可以再次成功登录。

Drydock 默认启用登录锁定控制：15 分钟窗口内单个账号失败 5 次或单个 IP 失败 25 次，会触发 15 分钟锁定。请为集成使用限定范围的 API Key，避免过期密码锁定交互式管理员账号。要修改或恢复凭据，请使用新的 `admin_username` 与 `admin_password` 更新部署；`init-auth` init 容器会在下一次 Pod 启动时重新生成 `/store/.drydock-admin.hash`，同时保留现有 `/store` 数据。需要对锁定实例执行完整恢复时，可使用选定输入重新创建 Drydock 部署，并在需要保留原有状态时恢复现有 `/store` 卷。

## 使用 Drydock

- **Dashboard**：查看容器总数、可用更新、安全问题、镜像仓库数量、资源用量、主机状态、更新分类、审批与近期运行状态。
- **Containers 与 Security**：检查已发现的容器、更新类型、标签、更新策略标签、漏洞发现、SBOM、备份与可用操作。在控制器模式且尚未连接主机时，列表会保持为空，直到 agent 上报清单。
- **Hosts 与 Agents**：查看本地 watcher、已连接 agent、agent 状态、容器数量、操作系统、版本与最近心跳时间。Portwing edge agent 通过已认证 WebSocket 连接，并需要已注册的 Ed25519 公钥。
- **Watchers 与 Registries**：检查 watcher 计划与状态，并配置公共、私有、云或自托管镜像仓库。支持的镜像仓库集成包括 Docker Hub、GHCR、ECR、ACR、GCR、GAR、GitLab、Quay、Harbor、Artifactory、Nexus、Gitea、Forgejo、Codeberg 以及更多云提供方。
- **Notifications 与 Triggers**：配置 Slack、Discord、Telegram、Teams、SMTP、MQTT、ntfy、Apprise、HTTP、Gotify、Matrix、Mattermost、Pushover、Rocket.Chat、Google Chat、IFTTT 与 Kafka 等通知提供方，并定义带有更新策略与审批门控的 Docker、Docker Compose、Portainer 或 Command 操作。
- **General 与 API Key**：检查应用构建详情、更新模式、store 状态、Webhook API 设置、网络行为，并为 CI/CD 或自动化创建限定范围的 API Key。
- **Auth 与系统日志**：从界面确认 Basic 管理员生命周期，并检查应用事件、审计记录与通知发件箱条目。
- **Portwing edge 连接**：在远端 Docker 主机上以 `DRYDOCK_URL=https://<app-host>.<Sealos 域名>`、持久化 Ed25519 私钥和 agent 名称运行 Portwing。登录 Drydock 后通过 `POST /api/v1/portwing/keys` 注册匹配的公钥，或通过 `DD_PORTWING_AUTHORIZED_KEYS` 预加载已授权密钥。
- **API 与健康诊断**：`GET /health` 返回 HTTP `200`；匿名 `GET /api/v1/containers` 返回 HTTP `401`；不存在的静态资源返回 HTTP `404`；已认证调用 `/api/v1/containers`、`/api/v1/watchers`、`/api/v1/config` 与 `/api/v1/auth/status` 返回 HTTP `200`。外部自动化请使用限定范围的 API Key。
- **备份与回滚**：Drydock 记录更新前镜像元数据，并支持从容器详情页或 `/api/v1/containers/:id/rollback` 手动回滚，也可在健康检查失败后自动回滚。控制器状态备份可停止工作负载后复制 `/store`，或使用 SQLite `.backup` 命令获得一致的在线数据库副本。

## 扩缩容

请将 Drydock StatefulSet 保持为单个副本。模板把 Launchpad 最小与最大副本注解固定为 `1`，挂载一个 ReadWriteOnce `/store` 卷，并把控制器状态保存在一个 SQLite 数据库中。多个副本会争用同一卷并造成控制器状态不一致。横向扩展请通过 agent 为同一 Drydock 控制器连接更多远端 Docker 主机。

通过 StatefulSet 资源卡进行纵向扩容。经过验证的起始配置为请求 `100m / 25Mi`、限制 `1 / 256Mi`。`500m` CPU 限制记录了 `12.1%` 个 CFS 节流周期，`128Mi` 内存限制在登录期间使容器 OOMKilled，因此请为该基线保留至少 `1` 核 CPU 与 `256Mi` 内存。添加大规模容器集群、频繁镜像仓库扫描或更重 API 流量时，提高 CPU 与内存，并让请求值匹配下一个 Sealos 资源档位。每次修改后执行全新滚动发布，并验证冷启动、登录、代表性 API 调用、日志、OOM 事件以及至少 60 秒的 CFS 节流情况。

随着 SQLite 历史、API Key、审计条目、审批记录、SBOM 文档与图标缓存增长，请扩展 1Gi 的 `vn-store` 声明。使用支持卷扩容的存储类，或把 StatefulSet 缩容、创建更大的替代声明、恢复 `/store`，再扩容回单副本。调整容量或 schema 前请保留备份。

## 故障排查

### 登录返回 `401`、凭据被拒绝，或账号被锁定

确认浏览器表单或 API 请求使用部署时输入的精确 `admin_username` 与 `admin_password`。Drydock Basic 认证会拒绝包含冒号的用户名或密码，模板的 `init-auth` 容器会在写入哈希前拒绝这些值。检查 init 容器与主容器日志：

```bash
kubectl logs -n <namespace> <app-pod> -c init-auth
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
kubectl get pod -n <namespace> <app-pod> -o jsonpath='{.status.initContainerStatuses[0].state}'
```

如果凭据有效但仍无法登录，请检查重复尝试是否触发默认锁定（`15` 分钟窗口内单账号 `5` 次或单 IP `25` 次，持续 `15` 分钟）。等待锁定窗口结束，或修改部署输入并重启 Pod，使 `init-auth` 写入新哈希。同时确认主容器读取 `DD_AUTH_BASIC_ADMIN_HASH__FILE=/store/.drydock-admin.hash`，并确认 `/store` 已挂载且可写。

### 页面返回 `403 CSRF validation failed`，或实时更新与日志断开

Drydock 通过 HTTPS 运行在 Sealos Ingress 后方，模板设置 `DD_SERVER_TRUSTPROXY=1`，使转发协议与 Host 请求头匹配浏览器源。请确认 StatefulSet 仍包含 `DD_SERVER_TRUSTPROXY=1`、Ingress 路由到正确 Service，并确认任何额外代理保留 `Host` 与 `X-Forwarded-Proto`：

```bash
kubectl get pod,svc,ingress -n <namespace> | grep <app-name>
kubectl get statefulset <app-name> -n <namespace> -o jsonpath='{.spec.template.spec.containers[0].env}'
curl -i 'https://<app-host>.<Sealos 域名>/health'
```

Ingress 使用 300 秒读写超时，Drydock 的 SSE 响应包含 `X-Accel-Buffering: no`。升级 Drydock 后，如果仪表盘显示空白页，请强制刷新浏览器或清理过期的站点数据。请避免在 Drydock 前方缓存 HTML 响应。

### Dashboard 显示 `0` 个容器，或 Pod 处于 Running 且路由返回 `502` 或 `503`

本模板以 `DD_LOCAL_WATCHER=false` 运行在纯控制器模式，因为 Pod 没有 Docker socket。在 Portwing edge agent 或标准 agent 上报清单前，Containers 页面为空属于预期行为。请检查 `/health`、Pod 就绪状态、Service 端点与日志：

```bash
kubectl get pod,svc,ingress,pvc -n <namespace> | grep <app-name>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
curl -s -o /dev/null -w '%{http_code}\n' 'https://<app-host>.<Sealos 域名>/health'
```

`/health` 返回 `200` 说明控制器存活。`502` 或 `503` 通常表示 Pod 仍在启动、探针失败或 Service selector 不匹配。如果界面可以加载且主机数为零，请连接或排查 agent；本控制器配置保持本地 Docker 发现关闭。不存在的静态资源返回 `404` 属于设计行为。

### 出现 OOMKilled、CPU 节流，或冷启动缓慢

线上验证发现 `128Mi` 内存在 argon2id 登录校验期间被 OOMKilled，`500m` CPU 超过 10% CFS 节流线。请保留经过验证的 `100m / 25Mi` 请求与 `1 / 256Mi` 限制作为起始配置。检查当前消耗、终止原因与 CFS 计数：

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

提高 CPU 或内存后，请执行全新滚动发布，并重复登录、代表性 API 操作与 60 秒稳定性检查。主容器以非 root UID `1000` 运行，启动时会记录一条无法收紧 `/store` 权限的 warning；`/store` 写入与 SQLite 操作保持正常。遇到重复的权限错误或磁盘满错误时，请检查 PVC。

### 持久化数据、SQLite 备份或升级失败

确认 `vn-store` PVC 为 `Bound`，且 `/store/dd.sqlite` 存在：

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /store
```

需要包含 SBOM 文档的完整 `/store` 备份时，请先停止 StatefulSet 再复制目录。需要一致的在线 SQLite 备份时，可在容器内执行 `sqlite3 /store/dd.sqlite ".backup /store/backup.sqlite"`，或在 Pod 停止期间复制；请避免在活跃写入时直接做普通文件复制。在已有数据库执行迁移前，Drydock 会写入 `dd.sqlite.pre-migration-v<version>-<timestamp>` 快照并保留最新三份。降级需要恢复升级前快照或完整 `/store` 备份；较旧构建会拒绝打开由更新 schema 迁移过的数据库。

### 远端 agent 或 Portwing 连接未出现在 Hosts 或 Agents 中

确认远端 agent 可以出站访问 `https://<app-host>.<Sealos 域名>`，并确认 WebSocket 路径 `wss://<app-host>.<Sealos 域名>/api/v1/portwing/ws` 能到达 Ingress。使用 Portwing 时，请确认 agent 私钥与通过 `POST /api/v1/portwing/keys` 注册的 Ed25519 公钥匹配，且双方使用相同的 agent 名称与 URL scheme。使用标准 Drydock agent 时，请确认 `DD_AGENT_<NAME>_HOST` 与 `DD_AGENT_<NAME>_SECRET` 匹配 agent 的 `DD_AGENT_SECRET`；明文 HTTP agent secret 需要 `DD_AGENT_ALLOW_INSECURE_SECRET=true`，并应仅用于可信私有网络。

检查控制器与 agent 日志中的握手错误：

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'agent|portwing|handshake|websocket|error'
```

agent 流量请使用 HTTPS 或 TLS，通过已认证会话或限定范围的 API Key 注册 Portwing 密钥，并在连接后确认 Agents 页面显示最近的 last-seen 时间戳。

### 获取帮助

- [Drydock 快速开始](https://getdrydock.com/docs/quickstart)
- [Drydock agent 指南](https://getdrydock.com/docs/configuration/agents)
- [Drydock 认证配置](https://getdrydock.com/docs/configuration/authentications/basic)
- [Drydock 存储指南](https://getdrydock.com/docs/configuration/storage)
- [Drydock GitHub Issues](https://github.com/CodesWhat/drydock/issues)
- [Portwing 仓库](https://github.com/CodesWhat/portwing)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Drydock 采用 [MIT 许可证](https://github.com/CodesWhat/drydock/blob/v1.8.1/LICENSE) 发布。复制、修改或再分发应用前，请阅读上游许可证与第三方声明。
