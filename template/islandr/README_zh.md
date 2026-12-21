# 在 Sealos 上部署和托管 Islandr

Islandr 是一个可自托管的 WireGuard 访问管理平台，用于管理对等端、用户、角色、资源 ACL、防火墙策略、审计历史以及设备自助门户。本 Sealos 模板以固定摘要的 `1.7.0` 原生 Quarkus 镜像运行一个加固后的 StatefulSet，并提供持久化 SQLite 存储、自动生成的公网 HTTPS 入口与管理控制台。

![Islandr 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/islandr/website-screenshot.webp)

## 关于 Islandr 托管

本模板将 `ghcr.io/chriscohnen/islandr:1.7.0@sha256:2edd8f390bd4e442a05262f8cfe8b132418346c8be016d5f859dcedd8f5093d6` 部署为单副本 StatefulSet。`openebs-backup` 上的一块 `1Gi` ReadWriteOnce 卷挂载到 `/var/lib/islandr`，其 `tmp` 子目录挂载到 `/tmp`，让只读根文件系统仍具备可写的临时存储空间来存放 Vert.x 缓存。`/var/lib/islandr/islandr.db` 中的 SQLite 数据与 `/var/lib/islandr/ruleset.nft` 中的暂存防火墙规则集在 Pod 替换后保持不变。ClusterIP Service、根路径 TLS Ingress 与 Sealos App 入口共同发布生成的 HTTPS 地址。

2026-12-21 的线上验证确认了首次启动的完整流程：执行 113 次 Flyway 迁移、本地管理员登录、访问 Dashboard、Peers、Networks、Users 与 Settings 页面、创建站点并读取/删除，以及在 Pod 重启后保留会话和配置数据。最终 `2` CPU / `256Mi` 配置通过 65 项 HTTP 检查，零 OOM、零重启、零就绪抖动。唯二反复出现的启动告警是下文说明的 Agroal SQLite 能力提示和 socket 代理执行提示。

容器保持非特权运行，模板不挂载宿主 socket，也不授予任何 Linux 能力。模板设置 `ISLANDR_WG_MODE=socket` 与 `ISLANDR_NFT_MODE=socket`，当宿主侧 `/run/islandr/proxy.sock` 缺失时，这是官方文档定义的降级模式：用户、对等端、站点、角色、ACL、设置、审计历史、导出与备份均可正常使用并持久化，规则集暂存于 `/var/lib/islandr/ruleset.nft`，变更不会应用到宿主 WireGuard 接口或 nftables 表。控制台会显示 **Enforcement unavailable** 提示横幅，`/api/v1/enforcement/status` 返回 `unavailable`。如需真实内核执行，请在 WireGuard 集线器主机上部署上游的宿主侧 `islandr-proxy`，该组件包含在原生 systemd 或 Docker Compose 部署中。

## 常见使用场景

- **WireGuard 管理与变更规划**：在一个控制台中规划对等端、站点、资源、角色、ACL 与防火墙规则，再应用到集线器。
- **多站点访问资产盘点**：跟踪家庭、办公室与实验室网络中的客户端设备、站点网关、CIDR、资源、端口与授权关系。
- **自助设备流程**：准备用户门户、设备注册链接、二维码与 WireGuard `.conf` 导出，避免通过邮件手动发送配置文件。
- **身份与审计审查**：配置 Microsoft 365 / Entra ID 或 Google OIDC，审查审计轨迹，测试角色成员关系并校验访问策略。
- **配置备份与迁移**：从 Backup 页面导出 JSON 快照或配置加密的 S3 兼容备份，并可在全新安装上恢复。

## Islandr 托管依赖

- 一个具备容量的 Sealos 命名空间，需容纳一个 StatefulSet、一个应用容器、一个短时 init 容器与一块 `1Gi` ReadWriteOnce 卷。已验证配置使用 `200m` CPU 与 `25Mi` 内存请求，以及 `2` CPU 与 `256Mi` 内存上限。
- 现代浏览器，用于访问单页控制台。界面使用 `/#/login` 与 `/#/dashboard` 等 hash 路由。
- 必填部署输入 `admin_username` 与 `admin_password`，均无自动生成的默认值。它们分别注入为 `ISLANDR_ADMIN_USER` 与 `ISLANDR_ADMIN_PASSWORD`，在每次启动时启用本地恢复管理员。
- 模板生成的 `encryption_key`，默认值为 32 字节随机数的 Base64 编码。它启用 AES-256-GCM，用于加密私有密钥保存与备份配置；重建部署时请保留相同的值。
- 管理平面部署不需要外部 PostgreSQL、MySQL、MongoDB、Redis、消息队列或对象存储桶。SQLite 内嵌于 `/var/lib/islandr/islandr.db`。
- 配置 OIDC 或 Backup 时，需要可选出站 HTTPS 访问 Microsoft 365 身份端点、Google 身份端点或自托管 S3 兼容备份端点。Islandr 不发送遥测，仅在用户主动触发时执行更新检查。
- 如需内核执行，可选访问运行上游 `islandr-proxy` 的 WireGuard 集线器主机。本模板提供管理平面，不创建该宿主服务、不挂载其 socket，也不暴露 DNS 端口 `53`。

### 部署依赖

- [Islandr 官网](https://islandr-gateway.net/) — 产品概览、架构概述、截图与功能摘要。
- [Islandr 安装指南](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/install.md) — 原生 systemd、Docker Compose、socket 代理执行与宿主要求。
- [Docker Compose 参考](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/install/docker-compose.yml) — 上游评估与 socket 代理部署示例。
- [官方 Dockerfile](https://github.com/chriscohnen/islandr/blob/v1.7.0/Dockerfile) — 原生 Quarkus 镜像定义与 SQLite 卷布局。
- [GitHub 仓库](https://github.com/chriscohnen/islandr) — 源代码、版本发布、容器包与问题追踪。
- [Islandr v1.7.0 源码树](https://github.com/chriscohnen/islandr/tree/v1.7.0) — 对应提交 `c988b5d96fbcee94ee0b3ddcf647cea257d11801` 的固定上游版本。
- [上游 README](https://github.com/chriscohnen/islandr/blob/v1.7.0/README.md) — 产品范围、架构决策与支持边界。
- [功能清单](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/features.md) — 对等端、ACL、身份、防火墙、备份、DNS 与外部 API 能力。
- [S3 备份指南](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/install/backup-s3.md) — 桶权限、备份密钥、保留策略与恢复流程。
- [Socket 代理架构](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/adr/0012-docker-socket-proxy.md) — 容器保持非特权以及宿主执行分离的设计原因。
- [登录限流与 fail2ban 指南](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/install/fail2ban.md) — 暴力破解延迟行为与日志匹配规则。
- [容器镜像](https://github.com/chriscohnen/islandr/pkgs/container/islandr) — 已发布的 `amd64` 与 `arm64` GHCR 标签及摘要。
- [GitHub 版本发布](https://github.com/chriscohnen/islandr/releases) — 版本历史、二进制文件与发布说明。
- [GitHub Issues](https://github.com/chriscohnen/islandr/issues) — 缺陷报告与上游支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/islandr`）**：声明 `Islandr` 标题、官网、GitHub 仓库、作者 `Christian Cohnen`、中英文描述与 README 链接、图标、截图、`tool` 与 `dev-ops` 分类、自动生成的 `app_name` 与 `app_host` 默认值、必填的 `admin_username` 与 `admin_password` 输入，以及自动生成的 `encryption_key` 默认值。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1` 与 `serviceName: ${{ defaults.app_name }}`。它禁用 ServiceAccount token 挂载，设置 `terminationGracePeriodSeconds: 30`，以 UID/GID `1001:1001` 运行所有容器，使用 `fsGroup: 1001` 与 `OnRootMismatch`，并启用 `RuntimeDefault` seccomp。
- **Init 容器 `prepare-data-layout`**：使用相同的固定摘要 Islandr 镜像，在应用启动前创建 `/var/lib/islandr/tmp`。它使用只读根文件系统，禁止提权，并移除全部 Linux 能力。
- **应用容器（`${{ defaults.app_name }}`）**：从固定镜像运行原生 Quarkus 二进制，监听 `0.0.0.0:8080`，提供 Vue 控制台与 API，并把共享卷挂载到 `/var/lib/islandr`，把其 `tmp` 子目录挂载到 `/tmp`。它使用只读根文件系统，禁止提权，并移除全部 Linux 能力。
- **持久卷声明（`vn-varvn-libvn-islandr-${{ defaults.app_name }}-0`）**：`openebs-backup` 上的一块 `1Gi` ReadWriteOnce 卷声明，标注 `path: /var/lib/islandr`。它保存 `/var/lib/islandr/islandr.db`、`/var/lib/islandr/ruleset.nft` 与 `/var/lib/islandr/tmp`。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露 TCP 端口 `80`，并转发到命名容器端口 `http`（`8080`）。
- **TLS Ingress（`${{ defaults.app_name }}`）**：将 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 的 Prefix `/` 路由到 Service 端口 `80`，使用 `${{ SEALOS_CERT_SECRET_NAME }}`，把 HTTP 重定向到 HTTPS，允许 `32m` 请求体，设置 64k 客户端与代理缓冲、一个 64k 头缓冲加四个 128k 大头缓冲，以及 300 秒代理读写超时。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建一个名为 `Islandr`、`displayType: normal` 的 `link` App，使用生成的 HTTPS 地址与模板图标，供启动台、桌面与 Canvas 使用。
- **运行时清单**：一个 StatefulSet、一个应用容器、一个 init 容器、一个 `1Gi` ReadWriteOnce 卷声明、一个 ClusterIP Service、一个 TLS Ingress 与一个 App 入口。模板不创建外部数据库、缓存、ObjectStorageBucket、ConfigMap、Secret、Job、CronJob、边车容器或 HorizontalPodAutoscaler。

**配置：**

- **镜像与源码**：两个容器都使用 `ghcr.io/chriscohnen/islandr:1.7.0@sha256:2edd8f390bd4e442a05262f8cfe8b132418346c8be016d5f859dcedd8f5093d6` 与 `imagePullPolicy: IfNotPresent`，构建自标签 `v1.7.0` 与提交 `c988b5d96fbcee94ee0b3ddcf647cea257d11801`。
- **生成名称与公网来源**：`app_name` 与 `app_host` 默认值为 `islandr-${{ random(8) }}`。App 入口与 Ingress 发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`；未登录浏览器访问根路径 `/` 时会重定向到 `/#/login`。
- **管理员输入**：`admin_username` 与 `admin_password` 是无默认值的必填字符串输入，直接渲染为 `ISLANDR_ADMIN_USER` 与 `ISLANDR_ADMIN_PASSWORD`。启动时它们启用内存中的本地恢复管理员，并在数据库用户 `admin@local` 不存在时创建该用户并赋予 Admin 角色。模板不提供公开注册流程。
- **加密密钥**：`encryption_key` 默认值为 `${{ base64(random(32)) }}`，传入 `ISLANDR_ENCRYPTION_KEY`。密钥必须是 32 字节的合法 Base64；它启用加密私有密钥保存，以及用 AES-256-GCM 保护已保存的 S3 凭据与备份密钥。若未重新加密数据就轮换该密钥，之前加密的值将无法读取。
- **运行时环境**：`ISLANDR_WG_MODE=socket`、`ISLANDR_NFT_MODE=socket`、`QUARKUS_HTTP_HOST=0.0.0.0`、`QUARKUS_HTTP_PORT=8080` 与 `TZ=Asia/Shanghai`。上游镜像还设置 `QUARKUS_DATASOURCE_JDBC_URL=jdbc:sqlite:/var/lib/islandr/islandr.db`，模板复用该镜像默认值。镜像可选的 `8443` HTTPS 监听器未通过 Service 或 Ingress 发布。
- **持久化布局**：`1Gi` 卷挂载到 `/var/lib/islandr`，其 `tmp` 子目录挂载到 `/tmp`。`/var/lib/islandr/islandr.db` 保存用户、对等端、站点、资源、角色、授权、设置、备份、API 密钥、Webhook 与审计事件。`/var/lib/islandr/ruleset.nft` 保存暂存的 nftables 规则集。
- **健康探针**：启动、就绪与存活探针均对命名端口 `http` 发起 HTTP `GET /api/v1/auth/providers`，该公开端点返回 JSON 列表。启动探针每 5 秒执行一次，超时 3 秒，失败阈值 60；就绪探针每 10 秒执行一次，超时 3 秒，阈值 3；存活探针每 30 秒执行一次，超时 3 秒，阈值 3。
- **已验证的公开路由**：`/` 返回单页控制台，`/api/v1/auth/providers` 返回 HTTP `200`，未携带会话的 `/api/v1/auth/me` 返回 HTTP `401`，`/api/v1/auth/login` 接受 `{"username":"...","password":"..."}` 并设置会话 Cookie，而 `/api/v1/dashboard`、`/api/v1/settings`、`/api/v1/enforcement/status`、`/api/v1/peers`、`/api/v1/sites` 与 `/api/v1/roles` 需要该会话。
- **首次启动行为**：空卷会执行 113 次 Flyway 迁移，创建用户 `admin@local`，创建 `Everyone` 角色，加载环境变量中的加密密钥，并启动监听 `8080` 端口的原生服务器。在镜像已缓存的节点上，新 Pod 在容器进入 Running 后 2.93 秒内达到 Ready；应用日志报告 Quarkus 启动耗时 0.668 秒。
- **执行状态**：启用 socket 模式且未挂载 `/run/islandr/proxy.sock` 时，启动日志输出 `enforcement unavailable during validate — config persisted, not enforced: Proxy socket I/O failed: /run/islandr/proxy.sock`。配置写入仍会持久化，控制台通过横幅与 `/api/v1/enforcement/status` 展示降级状态。
- **Ingress 行为**：模板设置 `nginx.ingress.kubernetes.io/proxy-body-size: 32m`、64k 客户端与代理缓冲、一个 64k 头缓冲加四个 128k 大头缓冲、300 秒代理读写超时，以及仓库标准的 JS、CSS、GIF、JPEG 与 PNG 静态缓存注解。应用实际响应保留 `Cache-Control: no-cache`。
- **可选 S3 备份**：S3 兼容备份设置在控制台 **Backup** 页面运行时配置，包含端点、区域、桶、前缀、访问密钥与一次性备份密钥。模板不创建 ObjectStorageBucket。备份使用备份密钥加密；桶访问密钥应仅具备读取、写入与列举权限，不授予删除权限。
- **运行时安全**：所有容器以 UID/GID `1001` 运行，设置 `readOnlyRootFilesystem: true`、`allowPrivilegeEscalation: false`，移除全部 Linux 能力，并使用 `RuntimeDefault` seccomp。Pod 禁用 ServiceAccount token 挂载。管理员凭据以环境变量形式渲染在 Pod 规约中，请限制命名空间读取权限并保护模板输入值。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Islandr 容器（`${{ defaults.app_name }}`） | 200m | 2 | 25Mi | 256Mi | `openebs-backup` 上共享的 `1Gi` ReadWriteOnce 卷，挂载到 `/var/lib/islandr` 与 `/tmp`（`tmp` subPath） |
| `prepare-data-layout` init 容器 | 50m | 500m | 12Mi | 128Mi | 共享 `1Gi` 卷，挂载到 `/var/lib/islandr`；创建 `tmp` 目录 |

2026-12-21 的线上调优使用全新 StatefulSet 滚动更新与容器 cgroup 采样。在 `500m` CPU 下，冷启动期间前 21 个 CFS 周期中有 20 个被限流。在 `1` CPU 下，首个启动样本平均使用 `0.7268` 核（限额的 `72.7%`），超过 `70%` 验收线。最终 `2` CPU / `256Mi` 配置在首个启动样本平均使用 `1.0005` 核（`50.0%`），稳态峰值 `0.1223` 核（`6.1%`），内存峰值 `198.17Mi`，记录 `0/340` 个被限流的 CFS 周期，Ready 后完成 110.34 秒观察，全程零 OOM 终止、零重启、零就绪抖动。上游文档将 `256Mi` 作为最低要求、将 `512Mi` 作为舒适配置，并记录发现扫描峰值达到 `252.8Mi`；如需执行发现扫描、管理大量对等端或进行较重并发管理，请将内存提高到 `512Mi`。

## 为什么在 Sealos 上部署 Islandr？

- **一键加固部署**：从一份可审查模板创建 StatefulSet、init 容器、持久卷、Service、TLS Ingress 与 App 入口。
- **持久化配置**：SQLite 数据、暂存规则与本地临时文件在 Pod 替换后保留在 `1Gi` 卷上。
- **零外部基础设施**：管理平面运行时不依赖 PostgreSQL、MySQL、MongoDB、Redis 或消息代理。
- **公网 HTTPS 访问**：获得自动生成的 TLS 主机名与 App Store 入口，支持 HTTP 到 HTTPS 重定向以及 `32m` 请求体上限。
- **经实测的资源基线**：从已验证的 `200m / 25Mi` 请求与 `2` CPU / `256Mi` 上限起步，冷启动 CPU 低于 `70%`，零 CFS 限流且零 OOM 终止。
- **Kubernetes 与 Canvas 基础**：通过 Canvas 与标准 Kubernetes 控制查看 StatefulSet、Pod、Service、Ingress 与 PVC，并随用量增长调整资源卡片。
- **Sealos AI 对话框**：在同一工作区审查拓扑、日志、事件与资源健康，并直接处理问题。
- **按量付费资源**：随着对等端清单、审计历史或备份活动增长，通过 Canvas 调整 CPU、内存与持久存储。
- **可选的宿主执行**：将 Sealos 部署作为配置与暂存控制台，再把同一份数据应用到运行上游 socket 代理的 WireGuard 集线器。
- **开源可控**：在自有基础设施上运行采用 EUPL-1.2 许可的平台。

## 部署指南

1. 打开 [Islandr 模板](https://sealos.io/products/app-store/islandr) 并点击 **Deploy Now**。
2. 输入强壮的 `admin_username` 与 `admin_password`；两者均无自动生成默认值。保留或自定义 `app_name` 与 `app_host`，并为本次部署保留自动生成的 `encryption_key`。拉取固定镜像并通过全部探针通常需要 2-3 分钟。
3. 部署后打开 Canvas，确认 StatefulSet 为 `1/1 Ready`，Islandr Pod 为 `Running` 且零重启，`vn-varvn-libvn-islandr-<app-name>-0` PVC 为 `Bound`，并确认 Service、Ingress 与 App 入口均已创建。
4. 检查启动日志，确认 Flyway 迁移、本地管理员消息与服务器监听日志：

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=120
```

5. 确认公网端点与认证门返回预期状态码：

```bash
BASE="https://<app-host>.<Sealos 域名>"
curl -o /dev/null -w '%{http_code}\n' "$BASE/"
curl -fsS "$BASE/api/v1/auth/providers"
curl -o /dev/null -w '%{http_code}\n' "$BASE/api/v1/auth/me"
```

预期结果依次为 `200`、JSON 提供方数组与 `401`。

6. 打开 App 卡片或 `https://<app-host>.<Sealos 域名>/`。浏览器会重定向到 `/#/login`；使用部署时填写的 `admin_username` 与 `admin_password` 登录。
7. 打开 **Peers**、**Networks**、**Users**、**Roles** 与 **Settings**，创建一个测试站点或用户。删除 Pod，确认替换 Pod 就绪后配置仍然保留。
8. 可选地在 **Identity** 配置 Microsoft 365 / Entra ID 或 Google OIDC，在 **Backup** 配置 S3 兼容目标。请将生成的备份密钥保存在集群之外，并在重建部署前与数据库一起保留 `encryption_key`。
9. 使用完毕后，删除 Instance 并确认派生 PVC 已被移除。StatefulSet 卷声明可能在删除工作负载后保留，如仍存在请单独删除该 PVC。

## 登录与访问

公网入口为 `https://<app-host>.<Sealos 域名>/`。未登录访客会被重定向到 hash 路由 `/#/login`；登录后控制台打开 `/#/dashboard`。

1. 在浏览器中打开 App 卡片或根路径 URL。
2. 输入部署输入中提供的 `admin_username` 与 `admin_password`。模板不提供默认凭据、公开注册或邮件重置密码流程。
3. 首次启动时，Islandr 创建 `admin@local` 并赋予 Admin 角色，同时将环境变量提供的恢复管理员绑定到该身份。创建的用户行在重启间保持幂等。
4. 登录后可在 **Users** 创建更多用户，在 **Roles** 分配角色。管理员可通过用户列表中的 **Password** 操作设置或重置本地用户密码。
5. 可在 **Identity** 配置 Microsoft 365 / Entra ID 与 Google；上游同时只允许一个活跃的 OIDC 提供方。

如需恢复访问，请更新部署输入中的 `admin_password`（必要时也更新 `admin_username`）或 StatefulSet 环境变量，然后重启 Pod 并使用新值登录。如需清除恢复管理员已注册的 WebAuthn 安全密钥，上游文档建议设置 `ISLANDR_WEBAUTHN_RESET=true` 重启一次后再取消该变量。由于凭据存放在 Pod 环境变量中，任何能读取 StatefulSet 或 Pod 规约的人都能看到它们；请限制命名空间读取权限并使用强密码。

线上测试中，未认证访问 `/api/v1/auth/me` 返回 `401`，`/api/v1/auth/providers` 返回 `200`。浏览器验证使用必填输入成功登录，打开 Dashboard、Peers、Networks、Users 与 Settings，创建站点，并确认站点与活跃会话在多次 StatefulSet 滚动更新后仍然保留。

## 使用 Islandr

### Dashboard、Peers 与 Networks

Dashboard 汇总对等端、用户、角色、站点、资源、防火墙状态、主机负载与最近活动，并在服务器公钥仍为占位值或执行不可用时显示设置警告。**Peers** 管理设备与站点对等端、WireGuard 密钥对、IP 分配、密钥轮换、计划、`.conf` 下载、二维码以及与 `wg0` 的导入导出。**Networks** 创建带 CIDR、可选网关对等端、描述与 DNS 标签的站点；**Resources** 在这些站点内添加设备与端口。

### Users、Roles 与 ACL

在 **Users** 创建本地用户、分配管理员状态、设置或重置密码、禁用访问并吊销会话。**Roles** 与 **Roles & ACL** 定义资源、端口范围、基于类型的授权以及整网授权，包括自动创建的 `Everyone` 角色。**Atlas** 视图可视化谁可以访问哪些资源，并在宿主工具可用的环境中提供诊断。

### Identity、Backup 与外部访问

在 **Identity** 配置 Microsoft 365 / Entra ID 或 Google。在 **Backup** 填写 S3 兼容端点、区域、桶、可选前缀与访问密钥，然后生成备份密钥并执行备份或恢复。Backup 页面还会列出可用备份文件，并支持恢复到全新安装。可在控制台启用上游外部 API 与 Webhook 并签发 API 密钥；在已启用该接口的部署中，查看 `/api/openapi.yml` 获取 API 描述。

### 持久化与备份边界

`1Gi` 卷保存 SQLite 数据库与规则集暂存文件。删除 Instance 前请从 **Settings** 下载重要配置或使用 **Backup**。Islandr 从不保存集线器自身的 WireGuard 私钥；请单独保留 `/etc/wireguard/wg0.key`（或你所用接口的密钥）。S3 备份密钥只显示一次并用于加密每份备份；丢失后备份将无法恢复。

### Sealos 中的执行边界

Sealos Pod 没有宿主 `wg` 接口、没有宿主 `nftables` 访问权限、未挂载 `/run/islandr/proxy.sock`，也没有 Linux 能力。因此控制台按官方文档处于降级状态：配置会保存、规则会暂存，WireGuard 握手与 nftables 规则不会生效。请使用 **Peers > Export to wg0.conf** 或配置导出用于集线器部署，或在需要内核执行时，将同一数据库/配置运行在装有 `islandr-proxy` 的上游主机上。

## 扩缩容

模板通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 将 StatefulSet 固定为单副本。SQLite 与 ReadWriteOnce `/var/lib/islandr` 卷把配置绑定到单个 Pod；增加副本无法形成安全的共享 SQLite 集群。模板不包含 HorizontalPodAutoscaler。

可通过 Canvas 资源卡片或编辑 StatefulSet 资源进行纵向调整，每次只改变一个维度并等待替换 Pod 就绪。已验证的起始配置为请求 `200m` CPU 与 `25Mi` 内存，上限 `2` CPU 与 `256Mi` 内存。冷启动请至少保留 `2` CPU：`500m` 让前 21 个 CFS 周期中的 20 个被限流，`1` CPU 的首个启动样本平均达到 `72.7%`。`256Mi` 是上游最低要求，在本次低负载验证中以 `198.17Mi` 峰值通过，而上游建议 `512Mi` 以获得更好余量，并记录发现扫描峰值达到 `252.8Mi`；负载较重时请将内存提高到 `512Mi` 或更高。每次资源变更后，请确认 Pod 达到 Ready、登录与核心页面可用、控制台显示零重启，并至少观察 60 秒，确保 CPU 低于上限的 `70%`、CFS 限流低于 `10%`。

初始 `1Gi` 卷保存 SQLite 数据库、暂存规则集与临时文件。可通过 StorageClass 扩容，或备份数据库后创建更大卷、恢复数据并更新 StatefulSet。此 SQLite 设计不支持增加副本；如需独立隔离环境，请运行多个 Islandr 实例。内置资源 DNS 解析器为可选功能并使用端口 `53`；本模板未暴露 UDP/TCP `53`，也未授予 `CAP_NET_BIND_SERVICE`，启用时请在兼容部署中添加独立的 Service 与所需权限/配置。

## 故障排查

### Pod 停留在 Pending、CrashLoopBackOff 或报告 `/tmp/vertx-cache` 错误

**现象：** Pod 无法进入 Ready、反复重启，或在 `/tmp` 下记录 Vert.x 缓存/权限错误。

**原因与处理：** 镜像需要写入临时文件，而加固后的 Pod 使用只读根文件系统。模板在 `prepare-data-layout` 中创建 `/var/lib/islandr/tmp`，并将该子目录挂载到 `/tmp`。请确认 init 容器已完成、PVC 为 `Bound`，且 UID/GID `1001` 可写入卷：

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c prepare-data-layout
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c 'ls -ld /tmp /var/lib/islandr; touch /tmp/.islandr-write-test'
```

若卷所有权异常，请重新创建 Pod 以再次应用 `fsGroup: 1001`，或重建 PVC。

### 控制台显示“Enforcement unavailable”或状态不可用

**现象：** 持续的提示横幅表明无法连接 socket 代理，且 `/api/v1/enforcement/status` 返回 `status: unavailable`，错误为 `Proxy socket I/O failed: /run/islandr/proxy.sock`。

**原因与处理：** 这是 Sealos 模板的预期状态，因为 `/run/islandr` 未从 WireGuard 主机挂载。配置与暂存的 `/var/lib/islandr/ruleset.nft` 会保存，但内核对等端与 nftables 规则不会改变。要应用规则，请在集线器主机上部署上游 `islandr-proxy`，并在兼容环境中挂载其 socket。请勿为了消除提示而授予 `privileged`、`NET_ADMIN` 或宿主网络权限。

### 管理员登录被拒绝或不可用

**现象：** `POST /api/v1/auth/login` 返回 `401`、控制台停留在 `/#/login`，或启动日志提示本地管理员登录已禁用。

**原因与处理：** 模板同时要求 `admin_username` 与 `admin_password`，不提供默认用户或公开注册。请确认 StatefulSet 环境变量包含 `ISLANDR_ADMIN_USER` 与 `ISLANDR_ADMIN_PASSWORD`，并在修改后重启了 Pod。在 `/#/login` 输入完全一致的用户名与密码。密码缺失或为空会禁用本地管理员登录。若忘记密码，请更新部署输入/环境变量并重启；普通本地用户可由管理员在 Users 页面重置密码。若安全密钥阻塞恢复，请按上游流程设置 `ISLANDR_WEBAUTHN_RESET=true` 重启一次。

### Pod 被 OOMKilled 或启动/重复操作变慢

**现象：** 重启次数增加、事件显示退出码 `137` 的 `OOMKilled`，或操作变慢且 CPU 指标出现限流。

**原因与处理：** 上游建议至少 `256MB` 内存，并将 `512MB` 称为舒适配置；容器没有宿主交换空间。本次测试的 `256Mi` 低负载峰值达到 `198.17Mi`，因此请保留 `2` CPU，并在执行发现扫描、保留大量审计历史或添加大量对等端时将内存提高到 `512Mi`。检查事件与 cgroup 计数器：

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c \
  'cat /sys/fs/cgroup/memory.current; cat /sys/fs/cgroup/memory.events; cat /sys/fs/cgroup/cpu.stat'
```

### 启动时 Flyway 或 SQLite 失败（`SQLITE_CANTOPEN`）

**现象：** 日志报告 `SQLITE_CANTOPEN`、Flyway 无法打开 `/var/lib/islandr/islandr.db`，或 Pod 在 HTTP 服务器启动前退出。

**原因与处理：** 可写卷缺失、已满，或 UID/GID `1001` 无写权限。请确认 `/var/lib/islandr` 上的 PVC 为 `Bound`、init 容器成功、卷有剩余空间。请勿把 JDBC URL 指向不存在的子目录；镜像默认路径为 `/var/lib/islandr/islandr.db`。

### 日志中出现预期告警

**现象：** 启动日志包含 `Agroal does not support detecting if a connection is still usable after an exception for database kind: other` 或 socket 代理告警。

**原因与处理：** Agroal 行是已知的 SQLite 驱动能力提示，socket 代理告警是官方文档定义的降级执行状态。这两条告警不代表配置平面失败。请将 Flyway 错误、`SQLITE_CANTOPEN`、`OOMKilled`、反复出现的未捕获异常或 HTTP `5xx` 响应视为真实故障，并检查 `kubectl logs` 与 `kubectl describe pod`。

### S3 备份或 OIDC 集成失败

**现象：** 备份测试/保存失败、OIDC 登录返回错误，或恢复时提示无法打开备份。

**原因与处理：** 请确认 Pod 可访问 S3 端点、区域、桶、访问密钥与私有密钥，并保留创建备份时使用的相同备份密钥。错误密钥会在应用变更前被拒绝。OIDC 重定向 URI 必须与生成的公网 HTTPS 主机名一致。检查命名空间的出站 HTTPS/DNS 访问并查看容器日志。桶访问密钥应仅允许读取、写入与列举；由于 Islandr 从不删除备份，请使用对象生命周期规则管理保留周期。

### 删除 Instance 后仍遗留 PVC

**现象：** StatefulSet、Pod、Service、Ingress 与 App 已消失，但命名空间中仍有 `vn-varvn-libvn-islandr-...` PVC。

**原因与处理：** StatefulSet 卷声明模板不会随工作负载自动删除。请导出重要配置，确认 PVC 名称，并在不再需要时显式删除保留的声明。

如需进一步帮助，请查看 [Islandr 安装指南](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/install.md)、[上游文档](https://github.com/chriscohnen/islandr/tree/v1.7.0/docs)、[GitHub Issues](https://github.com/chriscohnen/islandr/issues) 与 [Sealos 文档](https://sealos.io/docs)。

## 许可证

Islandr 采用 [European Union Public Licence v1.2（EUPL-1.2）](https://github.com/chriscohnen/islandr/blob/v1.7.0/LICENSE) 许可。Copyright (c) 2026 Christian Cohnen。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可；第三方库与容器基础镜像保留各自的许可。
