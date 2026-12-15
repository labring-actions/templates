# 在 Sealos 上部署和托管 Fredy

Fredy 是一款自托管欧洲房产搜索与通知服务，持续监控多个房产平台、跨平台去重，并把每套新房源即时推送到 Slack、Telegram、邮件、Discord、ntfy 等渠道。本 Sealos 模板以单副本 StatefulSet 运行 Fredy 32.1.0，使用持久卷保存 SQLite 与文档数据，并提供公网 HTTPS 和用于实时任务状态的服务器推送事件。

![Fredy 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/fredy/website-screenshot.webp)

## 关于 Fredy 托管

Fredy 为个人或家庭提供一个私有工作区，用于监控德国、奥地利、瑞士、西班牙、意大利、葡萄牙、法国、波兰和荷兰的 37 个内置房产平台。搜索任务把平台 URL 与通知渠道组合在一起，自动对多个平台上的同一房源去重、跟踪价格变化，并保存全部房源以便筛选和复核。

本模板把摘要固定的官方 Fredy 容器部署为一个 StatefulSet、一个 ClusterIP Service、一个根路径 TLS Ingress、一个 Sealos App 入口，以及分别挂载到 `/db` 和 `/conf` 的两个 1Gi ReadWriteOnce 持久卷。Fredy 以非 root UID/GID `1000:1000` 运行，监听 HTTP 端口 `9998`，通过 Sealos Ingress 在端口 `80` 上以 `https://<app-host>.<Sealos 域名>` 提供 Web UI 与 API。镜像内置的 Clearcote Chromium 负责房产平台抓取，包括需要浏览器的平台。

全部应用配置、用户、任务、房源、通知渠道和上传文档都保存在 `/db/listings.db` 的 SQLite 数据库中。`/conf` 卷保存 `/conf/config.json`，Fredy 首次启动时创建该文件并写入数据库路径。本模板不创建外部数据库、Redis、消息队列或对象存储桶。

## 常见使用场景

- **跨平台找房**：在一个仪表盘中监控多个欧洲房产平台，并让每套匹配房源只通知一次。
- **新上架即时提醒**：把新房源推送到 Console、Slack、Telegram、Discord、SMTP 邮件、ntfy、Gotify、Pushover、Apprise 或其他已配置渠道。
- **个人搬迁关注清单**：在同一个私有工作区保存收藏房源、备注、文档、价格历史和区域筛选条件。
- **购房与通勤评估**：把房源价格与本地基准对比，评估租房或购房负担能力，并添加通勤或出行时间筛选。
- **租房诈骗筛查**：结合房源详情查看 Fredy 的诈骗信号，并在房产平台删除广告前保存相关文档。

## Fredy 托管依赖

本模板创建一个 StatefulSet（含一个应用容器）、一个 ClusterIP Service、一个带 TLS 的根路径 HTTP Ingress、一个 Sealos App 入口，以及分别挂载到 `/db` 和 `/conf` 的两个 1Gi ReadWriteOnce 存储声明。Fredy 需要出站 HTTPS 访问所监控的房产平台，以及用于地图和通勤功能地址地理编码的 `nominatim.openstreetmap.org`。部署与首次登录不需要外部数据库、缓存、对象存储桶或 SMTP 服务。

根路径 Ingress 将 `/` 和 `/api` 转发到端口 `80` 上的应用 Service，允许最大 `32m` 请求体，设置 64k 请求头与代理缓冲区，关闭代理缓冲，使用 HTTP/1.1 上游代理，配置 300 秒读写超时，并为常见静态资源配置 30 天缓存。关闭代理缓冲与长超时可确保 `/api/jobs/events` 服务器推送事件在搜索任务更新界面期间保持连接。

### 部署依赖

- [Fredy 官网](https://fredy.living/) - 官方产品网站、功能概览与安装要点
- [Fredy 演示站](https://demo.fredy.living/) - 公开演示实例
- [Fredy GitHub 仓库](https://github.com/orangecoding/fredy) - 源码、发布版本、问题跟踪与文档
- [Fredy 快速开始](https://github.com/orangecoding/fredy/blob/32.1.0/README.md#-quick-start) - 官方 Docker、Node.js、Unraid、Passkey 与密码重置指南
- [官方 Docker Compose 文件](https://github.com/orangecoding/fredy/blob/32.1.0/docker-compose.yml) - 运行卷、端口、健康检查与官方 Chromium 1G 内存建议
- [官方 Dockerfile](https://github.com/orangecoding/fredy/blob/32.1.0/Dockerfile) - 上游镜像构建、非 root 用户、内置 Chromium 与暴露端口
- [平台与抓取指南](https://github.com/orangecoding/fredy/blob/32.1.0/doc/providers.md) - 37 个内置平台、平台特殊行为与住宅代理说明
- [通勤时间指南](https://github.com/orangecoding/fredy/blob/32.1.0/doc/travel-time.md) - 地址设置、出行方式、地理编码与公共交通功能
- [Fredy GitHub Issues](https://github.com/orangecoding/fredy/issues) - 上游问题反馈与社区支持
- [Sealos 文档](https://sealos.io/docs) - Kubernetes、网络、持久化存储、Canvas 与资源管理指南

## 实现细节

**架构组件：**

- **Fredy StatefulSet（`${{ defaults.app_name }}`）**：单副本，`revisionHistoryLimit: 1`，`serviceName: ${{ defaults.app_name }}`，Launchpad 最小与最大副本注解固定为 `1`。Pod 关闭 ServiceAccount 令牌挂载，使用 `fsGroup: 1000` 与 `OnRootMismatch`，启用 `RuntimeDefault` seccomp，并将 `vn-db` 和 `vn-conf` 存储声明分别挂载到 `/db` 和 `/conf`。
- **应用容器（`${{ defaults.app_name }}`）**：以非 root UID/GID `1000:1000` 运行摘要固定的 Fredy 32.1.0 镜像，监听 `9998/tcp`，提供 SPA 与 API，执行定时和手动任务，启动内置 Chromium 抓取平台，并通过 `/api/jobs/events` 提供服务器推送任务更新。容器使用 `GET /` 完成 startup、readiness 与 liveness 检查。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service，暴露 `80/tcp` 并转发到容器的 `http` 端口（`9998/tcp`）。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，将 HTTP 重定向到 HTTPS，把 `/` 路由到应用 Service，允许最大 `32m` 请求体，设置 64k 客户端与代理缓冲区，关闭代理缓冲，使用 HTTP/1.1 上游代理，配置 300 秒读写超时，并为 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 和 `.png` 资源配置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：一个 `app.sealos.io/v1` 链接，可从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **持久卷 `vn-db`**：位于 `openebs-backup` 的 1Gi ReadWriteOnce PVC，挂载到 `/db`。它保存 `/db/listings.db`，其中包含用户、设置、任务、房源、房源文档、通知渠道与缓存的地理编码数据。
- **持久卷 `vn-conf`**：位于 `openebs-backup` 的 1Gi ReadWriteOnce PVC，挂载到 `/conf`。它保存 `/conf/config.json`，Fredy 首次启动时创建该文件并用于配置 SQLite 路径。

**配置：**

- **镜像**：`ghcr.io/orangecoding/fredy:32.1.0@sha256:1ebc905efcc4168e4cd34f79b26de3b9d0e7b162cc7e4e8821c80f05396c642e`，固定为 Fredy v32.1.0。
- **生成的默认值**：`app_name` 与 `app_host` 使用 `fredy-<random>` 模式，可在部署时修改。
- **模板输入**：无。房产平台、通知渠道、凭据、用户和应用设置均在部署后通过 Web UI 配置。
- **公开与内部 URL**：公网入口为 `https://<app_host>.<Sealos 域名>`，由 `app_host` 与 Sealos 域名生成并写入 App 入口。容器监听 `0.0.0.0:9998`；Service 在集群内部暴露端口 `80`，根路径 Ingress 终止 TLS 并转发所有 HTTP 与 SSE 流量。
- **运行时设置**：`TZ=Asia/Shanghai`、`HOME=/home/node`、`NODE_ENV=production` 与 `IS_DOCKER=true`。
- **持久化与首次启动行为**：Fredy 在全新的 `/db` 卷上执行 SQLite 迁移，在文件缺失时创建 `/conf/config.json`，初始化管理员账号并启动任务调度器。线上验证中，全新启动完成了 64 个迁移，准备好内置 Clearcote Chromium 二进制，输出默认密码警告，并记录 `Started Fredy successfully`。上传文档保存在 SQLite 数据库中，因此 `/db` 同时包含房源数据与附件。
- **健康探针**：startup、readiness 与 liveness 探针均调用端口 `9998` 上的 `GET /`。startup 每 5 秒检查一次并允许连续失败 60 次，readiness 每 10 秒检查一次并允许连续失败 6 次，liveness 每 30 秒检查一次并允许连续失败 3 次。
- **安全上下文**：Pod 以非 root UID/GID `1000:1000` 运行，设置 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`automountServiceAccountToken: false`，禁用权限提升并移除全部 Linux capabilities。
- **认证行为**：首次启动会创建管理员 `admin`，初始密码为 `admin`，并在密码修改前持续输出明确警告。修改密码后，后续启动继续使用已保存的凭据。密码重置验证码只写入容器日志。
- **实时事件与反向代理行为**：前端订阅 `/api/jobs/events`。Ingress 关闭代理缓冲，使用 HTTP/1.1，并允许 300 秒读写超时。线上验证确认，已认证的 SSE 响应返回 HTTP `200`、`text/event-stream`、`: connected` 与 `event: hello`。
- **平台与网络行为**：Fredy 内置 37 个房产平台提供方，并对需要浏览器的网站使用内置 Clearcote Chromium。线上验证创建了使用 `https://inberlinwohnen.de/wohnungsfinder/` 的 `InBerlinWohnen` 提供方并执行真实抓取。房源获取、限速抓取、地图标记与通勤时间计算需要出站 HTTPS 访问房产平台和 `nominatim.openstreetmap.org`。
- **通知适配器**：UI 支持 Console、Apprise、Browser Notifications、Discord webhooks、Gotify、通用 HTTP、MailJet、Mattermost、ntfy、Pushover、Resend、RSS、SendGrid、Slack、Slack webhooks、SMTP、SQLite 与 Telegram。线上验证创建了 Console 通知渠道，并创建绑定该渠道与提供方的任务。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fredy 应用容器 | 800m | 8 | 102Mi | 1024Mi | `/db` 使用 1Gi ReadWriteOnce，`/conf` 使用 1Gi ReadWriteOnce |

2026-12-16 的 Sealos 线上验证使用 Chromium 执行了真实 `InBerlinWohnen` 抓取。初始 `500m / 256Mi` 与 `500m / 512Mi` 档位在抓取时出现 OOMKilled 与重启。`1 / 1024Mi` 在登录和抓取过程中未出现 OOM，但用满 CPU 预算，累计 CFS 节流周期为 `1087/1314`（`82.7%`）。`2 / 1024Mi` 的节流周期为 `521/1223`（`42.6%`），`4 / 1024Mi` 搭配请求 `400m / 102Mi` 的节流周期为 `200/1487`（`13.45%`）。最终 `8 / 1024Mi` 搭配请求 `800m / 102Mi` 通过了冷启动、登录、真实平台抓取、SSE 更新与 90 秒稳定窗口，累计 CFS 节流周期为 `2/1691`（`0.12%`），CPU 峰值 `1.802` 核（限制的 `22.5%`），内存峰值 `562Mi`，重启与 OOM 均为 0。上游 Compose 文件同样建议设置 1G 内存限制以约束 Chromium 内存占用。

## 为什么在 Sealos 上部署 Fredy？

- **一键部署房产监控服务**：通过一个模板创建 StatefulSet、Service、TLS Ingress、App 入口与两个持久卷。
- **托管公网 HTTPS**：获得 Sealos 主机名与证书，并预置 SPA、API 与长连接 SSE 任务更新所需配置。
- **持久化自托管状态**：在 Kubernetes 持久卷上保留 SQLite、用户、任务、房源、通知设置与上传文档，在 Pod 替换后继续使用。
- **Kubernetes 原生运维**：在 Sealos Canvas 中检查 StatefulSet、Pod、Service、Ingress 与 PVC。
- **按需使用资源**：随着平台数量与房源量增长，通过资源卡调整 CPU、内存与持久化存储。
- **安全导向的默认配置**：使用摘要固定镜像、非 root 运行、移除 capabilities、禁用权限提升、启用 seccomp、关闭 ServiceAccount 令牌挂载，并由平台管理 TLS。
- **内置浏览器抓取**：直接使用镜像中的 Clearcote Chromium 构建及其所需字体与库，无需维护独立抓取服务。
- **Canvas 与 AI 对话**：在 Sealos 工作区中查看容器健康、日志、资源用量与存储占用。

## 部署指南

1. 打开 [Fredy 模板](https://sealos.io/products/app-store/fredy) 并点击 **Deploy Now**（立即部署）。
2. 保留自动生成的 `app_name` 与 `app_host`，或填写有效替代值。本模板无需额外输入，直接提交部署。
3. 典型部署在 2-3 分钟内完成；首次镜像拉取可能更久。部署后打开 Canvas 查看 StatefulSet、Pod、PVC、Service、Ingress 与容器日志。
4. 等待 Pod 显示 `1/1 Running`、两个 PVC 均显示 `Bound`，并确认重启次数保持为 0。打开 `https://<app-host>.<Sealos 域名>`，确认 Fredy 登录页正常加载。
5. 使用用户名 `admin` 和密码 `admin` 登录，随后立即在 **Administration → Users → admin** 修改密码。
6. 打开 **User Settings → Notification channels**，创建 Console、Slack 等通知渠道并测试配置。
7. 打开 **Jobs → New Job**，添加按日期排序的平台搜索 URL，绑定一个或多个通知渠道，保存任务并点击 **Run**。确认任务显示 `Running`，更新通过 `/api/jobs/events` 到达，日志记录任务进度。
8. 在依赖该部署执行正式搜索前，通过 Canvas 检查容器日志、资源卡与 PVC 用量。

## 登录与首次访问

公网入口为 `https://<app-host>.<Sealos 域名>`。Fredy 在全新数据库中创建内置管理员 `admin`，默认密码为 `admin`，并在密码修改前输出醒目警告。线上验证使用该凭据完成登录、关闭引导、创建 Console 通知渠道、配置 `InBerlinWohnen`、创建任务并执行任务。

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>` 并等待登录表单加载。
2. 输入用户名 `admin` 与密码 `admin`，提交表单。
3. 如出现引导流程，将其关闭。
4. 打开 **Administration → Users**，选择 `admin` 账号并立即设置强密码。
5. 退出登录并使用新密码重新登录以确认凭据有效。
6. 在创建任务前，通过 **User Settings → Notification channels** 创建通知渠道。

Fredy 对失败登录施加限流：15 分钟窗口内，每个来源 IP 最多 10 次尝试，每个账号最多 5 次尝试。成功登录会清除计数。

忘记密码或丢失 Passkey 时，在登录页打开 **Forgot password/passkey?**。Fredy 会把一次性验证码写入日志，可通过 Pod 读取：

```bash
kubectl logs -n <namespace> <app-pod> --tail=200
```

在表单中输入用户名、一次性验证码和新密码。验证码有效期为 3 分钟，仅可使用一次，连续猜错 5 次后失效；3 分钟后可重新申请验证码。重置会结束该账号的现有会话并移除 Passkey，使密码登录重新可用。任何能够读取日志的人都可以重置账号，请像保护数据库一样保护 Pod 日志。

可在 **User Settings → Sign-in** 添加 Passkey。Passkey 需要 HTTPS 主机名（Sealos Ingress 已提供），并绑定到创建时的精确浏览器来源。管理员也可以在 **Administration → Users** 中移除丢失的 Passkey。

## 使用 Fredy

- **配置通知渠道**：打开 **User Settings → Notification channels** 并选择适配器。Console 会把通知写入 Pod 日志，适合验证；也可使用 SMTP、Slack、Telegram、Discord、ntfy、Gotify、Pushover、Apprise、Mattermost、SendGrid、MailJet、Resend、通用 HTTP、webhooks、Browser Notifications、RSS 与 SQLite 适配器。
- **创建搜索任务**：打开 **Jobs → New Job**，选择平台，粘贴按日期排序的搜索 URL，选择通知渠道并保存。线上验证使用 `InBerlinWohnen` 与 `https://inberlinwohnen.de/wohnungsfinder/`。
- **运行并观察任务**：在任务卡片点击 **Run**。对于浏览器平台，Fredy 启动 Clearcote Chromium，通过 `/api/jobs/events` 更新进度，并把结果保存到 `/db/listings.db`。线上验证确认任务进入 `Running`，SSE 端点返回 `: connected` 与 `event: hello`。
- **复核房源与详情**：使用 **Listings**、**Map**、**Financing** 与 **Overview** 筛选导入房源、查看价格与市场对比、复核诈骗检测信号并附加文档。文档保存在 SQLite 数据库中，并随数据库备份一并保留。
- **通勤时间功能**：在 **Administration → Travel time** 或任务设置中配置常用地址与出行方式。地图标记与通勤时间计算依赖通过 `nominatim.openstreetmap.org` 成功完成的地理编码。
- **健康与 API 检查**：`GET /` 返回 HTTP `200` 的 SPA。匿名访问 `/api/login/user` 返回 `{}`，未认证访问 `/api/jobs` 返回 HTTP `401`。线上验证确认不存在的 API 路由返回 HTTP `404` 且不会导致服务故障。
- **备份与恢复**：使用 **Administration → Backup & restore** 进行应用内备份控制，并在集群级备份中包含 `/db` 与 `/conf`。`/db` 保存全部任务、房源、设置、用户与上传文档；`/conf` 保存小型配置文件。

## 扩缩容

请将 Fredy StatefulSet 保持在单个副本。应用使用单个 SQLite 数据库 `/db/listings.db` 与两个 ReadWriteOnce 卷（`/db` 和 `/conf`），多个副本无法安全共享同一持久状态。Launchpad 的最小与最大副本注解固定为 `1`，与该拓扑保持一致。

通过容器资源卡进行纵向扩容，并保持数值符合 Sealos 资源阶梯。经过验证的配置为请求 `800m / 102Mi`、限制 `8 / 1024Mi`。在真实 Chromium 抓取中，`256Mi` 与 `512Mi` 内存限制会出现 OOMKilled，`1` 核与 `2` 核出现较高 CFS 节流，`4` 核仍有 `13.45%` 节流。最终 `8` 核搭配 `1024Mi` 内存的配置以 `0.12%` 累计节流完成抓取，且零重启。调整资源后，请重新执行至少 60 秒的真实平台抓取，并检查 `kubectl top`、`/sys/fs/cgroup/cpu.stat`、OOM 事件与重启次数。

随着房源、图片与上传文档增长，请扩展 1Gi 的 `vn-db` 存储声明；`vn-conf` 存储声明只保存 `/conf/config.json`，1Gi 已足够。存储类需要支持卷扩容，也可以创建更大的替代存储声明。扩容或升级前请备份 `/db`。如需支持更大规模的多用户部署，请保持 SQLite 单副本，并纵向增加 CPU、内存与存储。

## 故障排查

### 抓取任务出现 OOMKilled 或 Pod 重启

对于需要浏览器的平台，Fredy 会启动内置 Clearcote Chromium，完整平台抓取明显高于空闲负载。上游 Compose 文件因此设置 1G 内存限制。在较低档位下，线上验证观察到 `256Mi` 与 `512Mi` 出现 OOMKilled，`1`、`2` 与 `4` 核出现明显 CFS 节流。请检查资源用量、终止原因、上一次日志与 CFS 计数：

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> --previous --tail=200
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

请恢复经过验证的请求 `800m / 102Mi` 与限制 `8 / 1024Mi`。在 CPU 峰值 `1.802` 核、内存峰值 `562Mi` 下允许任务完成，或缩小平台搜索范围以减少扫描页数。

### 默认 `admin` 账号仍使用 `admin`，或忘记密码

首次启动时，只要默认密码仍有效，日志就会输出警告。使用 `admin` / `admin` 登录后，打开 **Administration → Users → admin** 并设置强密码。本模板没有部署时管理员密码输入项，Fredy 会在应用内部完成首轮管理员初始化与后续同步。

忘记密码或丢失 Passkey 时，在登录页使用 **Forgot password/passkey?**，并通过以下命令读取一次性验证码：

```bash
kubectl logs -n <namespace> <app-pod> --tail=200
```

重置验证码在 3 分钟后过期，仅可使用一次，连续猜错 5 次后失效。重置会结束现有会话并移除 Passkey。请将 Pod 日志视为敏感凭据，因为能够读取日志的用户可以申请并读取重置验证码。

### 实时任务状态停止更新，或 UI 反复重连

浏览器通过 `/api/jobs/events` 服务器推送事件接收任务状态。请确认 Pod 已就绪、Ingress 存在，并检查公网端点能否在关闭代理缓冲的情况下持续输出事件：

```bash
kubectl get pod,service,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> --tail=200
curl -i -N --max-time 5 'https://<app-host>.<Sealos 域名>/api/jobs/events'
```

未认证请求返回 HTTP `401`；已认证的浏览器会话收到 HTTP `200`、`text/event-stream`、`: connected` 与 `event: hello`。如果在 Fredy 前增加自定义代理，请保持关闭响应缓冲，并保留 HTTP/1.1 与较长的读写超时。模板 Ingress 已提供 `proxy-buffering: off`、300 秒超时与静态资源缓存。

### 地理编码超时导致房源缺少地图标记或通勤时间

Fredy 通过 `https://nominatim.openstreetmap.org` 对房源地址进行地理编码。线上验证中，抓取器成功导入并处理房源，同时访问 Nominatim 的出站请求因 `ETIMEDOUT` 超时，在日志中留下地理编码错误并推迟地图坐标生成。房源数据与任务仍可正常使用。请确认集群能够出站访问各平台主机与 `nominatim.openstreetmap.org`：

```bash
kubectl logs -n <namespace> <app-pod> --tail=200 | grep -i geocod
kubectl exec -n <namespace> <app-pod> -- curl -I --max-time 10 https://nominatim.openstreetmap.org/
```

出站网络恢复后，可在 UI 中使用地理编码操作，或等待内置的每 6 小时扫描重试缺少坐标的地址。改写或遮蔽 Fredy 上游 User-Agent 的请求头转换可能导致 Nominatim 拒绝请求，请保留应用自身的出站 HTTP 请求头。

### Pod 停留在 Pending，或启动日志提示 `/db` 或 `/conf` 不可写

以非 root 用户启动时，入口脚本会检查 `/db` 和 `/conf` 的写权限，并在路径不可写时列出具体路径后退出。请检查 PVC 绑定、Pod 事件与启动日志：

```bash
kubectl get pod,pvc,statefulset -n <namespace> | grep <app-name>
kubectl describe pvc vn-db-<app-name>-0 -n <namespace>
kubectl describe pvc vn-conf-<app-name>-0 -n <namespace>
kubectl logs -n <namespace> <app-pod> --tail=200
```

处于 Pending 的 Pod 通常与存储配额或卷供应延迟有关。出现写入错误时，请保持模板中的非 root UID/GID `1000:1000`、`fsGroup: 1000` 与 `OnRootMismatch` 策略，并确认两个存储声明均为 `Bound`。替换 Pod 会保留卷上的数据。

### 获取帮助

- [Fredy 快速开始](https://github.com/orangecoding/fredy/blob/32.1.0/README.md#-quick-start)
- [平台与抓取指南](https://github.com/orangecoding/fredy/blob/32.1.0/doc/providers.md)
- [Fredy GitHub 仓库](https://github.com/orangecoding/fredy)
- [Fredy GitHub Issues](https://github.com/orangecoding/fredy/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Fredy 采用 [Apache License 2.0（附 Commons Clause 与 Attribution/Naming Clause）](https://github.com/orangecoding/fredy/blob/32.1.0/LICENSE) 许可。Commons Clause 限制销售该软件或其衍生的付费托管/管理服务，同时允许内部业务与非商业使用。衍生分发必须保留清晰的 Fredy 归属信息，未经书面许可不得以其他名称或品牌呈现该项目。再分发或商业托管前请阅读完整上游许可证。
