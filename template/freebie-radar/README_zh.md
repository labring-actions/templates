# 在 Sealos 上部署和托管 Freebie Radar

Freebie Radar 是一款自托管的福利与优惠聚合服务，内置 116 个信息源，支持规则分类、可选 AI 审核、公开资源流、RSS 输出和 Telegram 日报。本 Sealos 模板以单副本 StatefulSet 运行 Freebie Radar `v1.11.0`，使用持久化 SQLite 存储、管理员令牌保护和自动生成的 HTTPS 访问地址。

![Freebie Radar 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/freebie-radar/website-screenshot.webp)

## 关于 Freebie Radar 托管

模板创建一个 Freebie Radar StatefulSet、一个挂载到 `/data` 的 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos 应用入口。Node.js 进程在端口 `8788` 提供 Web 界面和 API，把 SQLite 数据保存在 `/data/radar.db`，并在同一容器中运行内置信息源调度器和可选的日报任务。

模板默认使用 `SITE_MODE=selfhost`，提供单人自托管站点、全局共享偏好和公开只读资源流。管理区由必填输入 `admin_token` 保护，该值会以 `ADMIN_TOKEN` 注入容器；模板不创建默认管理员密码或成员账号。公网基础地址会自动设置为生成的 HTTPS 来源，时区为 `Asia/Shanghai`。

Freebie Radar 会采集已启用的信息源、对条目分类打分，并通过资源流、搜索、开源项目与好价等频道、RSS 以及可选 Telegram 推送呈现结果。官方 Compose 文件还提供了用于 Cloudflare 防护站点的可选 FlareSolverr 配置；本模板默认不部署该配套服务。

## 常见使用场景

- **个人福利与优惠追踪**：把免费游戏、开源资源、折扣和社区线报聚合到一个可搜索的信息流中。
- **自托管社区雷达**：运行私有或团队使用的站点，把持久化 SQLite 数据和管理凭据保留在自有工作区内。
- **主题监控与内容筛选**：按频道、时间或分类查看新条目，并通过可选 AI 审核降低噪声。
- **RSS 与日报分发**：通过 RSS 端点分享精选资源，并可配置 Telegram 每日推送。
- **低成本常驻聚合**：从经过实测的 `100m / 12Mi` 请求和 `1 / 128Mi` 限制起步，同时保留一个持久化 `1Gi` 数据卷。

## Freebie Radar 托管依赖

- 一个可调度单个 Freebie Radar 副本（`1` 核 CPU、`128Mi` 内存）的 Sealos 工作区。
- 一个位于 `openebs-backup` StorageClass 上的 `1Gi` ReadWriteOnce 卷，挂载到 `/data`。
- 一个用于生成 TLS Ingress 和 `PUBLIC_BASE_URL` 的公网 HTTPS 主机名。主机名和通配符证书由 Sealos 提供。
- 一个现代浏览器，用于访问资源流、搜索和管理工作台。
- Pod 对已启用信息源、可选 AI、Telegram 或 FlareSolverr 端点的出站网络访问能力，例如 GitHub、RSS 源和外部 API。部分信息源会因区域出站或反爬挑战而需要代理或 FlareSolverr。
- 一个至少 24 位的高强度随机 `admin_token`。该值是部署实例唯一的管理密码。

### 部署依赖

- [Freebie Radar 官方网站](https://radar.zichuanlan.top/) - 在线产品界面、资源流和功能概览。
- [Freebie Radar GitHub 仓库](https://github.com/ZiChuanLan/freebie-radar) - 源代码、发布版本、配置和问题跟踪。
- [Freebie Radar v1.11.0 英文 README](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/README.en.md) - 功能概览、环境变量和 `SITE_MODE` 说明。
- [Freebie Radar 部署指南](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/deploy.md) - Docker 命令、环境变量参考、反向代理说明和 `SITE_MODE` 对比。
- [Freebie Radar 账号与认证指南](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/accounts.md) - `ADMIN_TOKEN`、公开多用户 OAuth 和权限边界。
- [Freebie Radar 安全指南](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/security.md) - 管理端点隔离、代理部署和密钥处理。
- [官方 Docker Compose 文件](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docker-compose.yml) - 应用服务与可选 FlareSolverr 服务。
- [官方 Dockerfile](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/Dockerfile) - Node.js 24 Alpine 运行时、`/data` 卷和健康检查。
- [Freebie Radar GitHub Issues](https://github.com/ZiChuanLan/freebie-radar/issues) - 上游缺陷、特定信息源问题和获取支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/freebie-radar`）**：定义标题、官网、仓库、中英文描述、README 链接、图标、截图、自动生成的 `app_name`、自动生成的 `app_host`，以及带简体中文描述的必填输入 `admin_token`。
- **Freebie Radar StatefulSet（`${{ defaults.app_name }}`）**：以单副本运行，设置 `revisionHistoryLimit: 1`、固定的单副本 Launchpad 注解，并包含一个应用容器。使用 StatefulSet 身份可以让单个 SQLite 数据库始终挂接到稳定的工作负载。
- **应用容器（`${{ defaults.app_name }}`）**：运行 `zichuanlan/freebie-radar:v1.11.0`，监听 `0.0.0.0:8788`，提供 API 和构建后的界面，执行信息源间隔调度器，并把全部应用数据持久化到 `/data/radar.db`。
- **持久化卷（`vn-data-${{ defaults.app_name }}-0`）**：名为 `vn-data` 的 `volumeClaimTemplates` 声明从 `openebs-backup` 申请 `1Gi` ReadWriteOnce 存储，挂载到 `/data`，并在应用名不变时跨 Pod 替换保留数据。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 发布 `80/tcp`，把流量转发到容器名为 `http` 的 `8788` 端口。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：把 `https://<app-host>.<Sealos domain>` 发布到应用 Service，配置托管 TLS、HTTPS 跳转、`32m` 请求体上限、64k 请求和代理缓冲区、300 秒读写超时，以及常见脚本、样式和图片资源的 30 天缓存。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：在 Launchpad 和 Sealos Desktop 中打开自动生成的 HTTPS 地址。
- **运行时清单**：一个 StatefulSet 及其 Pod、一个 `1Gi` PVC、一个 Service、一个 Ingress、一个应用入口和一个用户输入。模板不创建 KubeBlocks 数据库、Redis、消息队列、对象存储桶或额外初始化容器。

**配置：**

- **镜像与端口**：使用 `zichuanlan/freebie-radar:v1.11.0@sha256:d6dd3a5d6f54b55a015edf517d85bc3b6a52ff8111fa3179e5aa81bb7cf14a9c`，`imagePullPolicy: IfNotPresent`。容器监听 `0.0.0.0:8788`。
- **公网路由**：公网 HTTPS 来源访问 Service 的 `80` 端口，再转发到容器名为 `http` 的 `8788` 端口。
- **运行时变量**：`SITE_MODE=selfhost`、`HOST=0.0.0.0`、`PORT=8788`、`DATABASE_PATH=/data/radar.db`、`PUBLIC_BASE_URL=https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 和 `TZ=Asia/Shanghai`。
- **管理员输入**：必填输入 `admin_token` 注入为 `ADMIN_TOKEN`。请使用至少 24 位的高强度随机值。服务端使用定长摘要比较来校验令牌；缺少或错误的凭据访问管理 API 时返回 HTTP `401`。
- **认证边界**：`SITE_MODE=selfhost` 无需成员登录即可浏览公开内容，管理区和个人状态写入由 `ADMIN_TOKEN` 保护。界面只在当前浏览器标签页保存该令牌。`/api/auth/check` 在未提供令牌时公开返回 `protected: true` 和 `isAdmin: false`。
- **持久化布局**：全部持久状态都保存在 `1Gi` 的 `/data` 卷中，包括信息源、采集条目、运行记录、日报、设置、邀请码和生成的内部令牌，数据库文件为 `/data/radar.db`。SQLite 使用 WAL 模式。容器没有其他持久化挂载。
- **调度器行为**：镜像默认启用调度器（`ENABLE_SCHEDULER=true`），启动后立即运行信息源间隔调度器，并按 `last_run_at` 判断哪些已启用信息源到期。因此首次启动会串行执行出站采集；缓慢或被阻断的上游会让调度器运行数秒到数十秒，同时 Web 界面仍保持响应。Cron 默认值为 `COLLECT_CRON="0 */2 * * *"` 和 `DAILY_CRON="30 8 * * *"`。
- **健康探针**：启动、就绪和存活探针都调用命名 `http` 端口上的 `GET /health`。启动探针每 5 秒运行、失败阈值 `60`（300 秒窗口）；就绪探针每 10 秒运行、阈值 `6`；存活探针每 30 秒运行、阈值 `3`。该端点返回 `{"ok":true,"version":"1.11.0",...}`。
- **运行身份**：Pod 以非 root UID/GID/fsGroup `1000` 运行，设置 `fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`allowPrivilegeEscalation: false`，移除全部 Linux capabilities，并设置 `automountServiceAccountToken: false`。
- **可选集成**：模板未设置 AI 审核、Telegram 推送、外部代理、FlareSolverr 和公开多用户 OAuth 变量。官方文档说明了对应的 `AI_*`、`TELEGRAM_*`、`HTTP_PROXY` / `HTTPS_PROXY`、`FLARESOLVERR_URL`、`LINUXDO_*` 和 `GITHUB_*` 设置；需要这些功能的部署可以把它们添加到 StatefulSet。
- **HTTP 回退行为**：`GET /health` 返回 HTTP `200`；未认证的 `GET /api/admin/overview` 返回 HTTP `401`；向不存在的 `/api/*` 路径发送 `POST` 请求返回 HTTP `404`。由于 SPA 回退会把未匹配的 GET 路径返回 `index.html`，缺失的静态资源地址可能返回 HTTP `200` 和 `text/html` 内容。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Freebie Radar StatefulSet | 100m | 1 | 12Mi | 128Mi | 1Gi ReadWriteOnce |

2026-12-18 的 Sealos 线上验证先测试了 `50m / 25Mi` 请求与 `500m / 256Mi` 上限。该 CPU 档位未通过余量要求：冷启动平均使用 `0.6902` 核，启动期 CFS 限流为 `67.65%`，全程累计限流达到 `11.79%`。把上限提升到 `1` 核（请求 `100m`）、内存仍为 `256Mi` 后通过验收：采样 CPU 峰值为 `0.4236` 核，累计限流 `3.59%`，内存峰值 `62.21Mi`，零 OOM Kill、零重启。再把内存降到 `128Mi`（请求 `12Mi`）后，新的冷启动与 65 次采样稳定窗通过：冷启动平均 CPU 为 `0.4573` 核，窗口内采样 CPU 峰值为 `0.1303` 核，累计 CFS 限流为 `3.77%`（窗口内 `0.55%`），内存峰值为 `59.52Mi`，全部功能与 `401` 检查通过，零 OOM Kill、零重启。Pod 替换后 SQLite 数据同样得到保留。

## 为什么在 Sealos 上部署 Freebie Radar？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管 Freebie Radar 实例提供计算、持久存储、公网 HTTPS 和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久卷声明、Service、TLS Ingress、应用入口和管理员令牌输入。
- **托管 Kubernetes 基础**：由 Sealos 处理 StatefulSet 滚动更新、PVC 绑定、Service 端点、Ingress TLS 和 Pod 恢复。
- **默认公网 HTTPS**：使用自动生成的主机名和证书访问公开资源流、搜索和管理工作台。
- **持久化存储**：把 SQLite 数据和管理设置保存在跨 Pod 替换保留的 `1Gi` 声明中。
- **按量使用资源**：从经过验证的 `100m / 12Mi` 请求和 `1 / 128Mi` 上限配置起步，在信息源和历史数据增长时提高 CPU、内存或存储。
- **Canvas 与 AI 对话**：在同一 Sealos 工作区与资源卡片中查看 StatefulSet 状态、Pod、日志、事件、PVC、Service 端点和 Ingress 就绪状态。

## 部署指南

1. 打开 [Freebie Radar 模板](https://sealos.io/products/app-store/freebie-radar) 并点击 **Deploy Now**。
2. 保留自动生成的应用名和公网主机，输入至少 24 位的高强度随机 `admin_token`，然后提交部署。
3. 典型部署会在 2-3 分钟内完成。在 Canvas 中查看 StatefulSet、Pod、PVC、Service、Ingress 和 App 资源。
4. 等待 StatefulSet Pod 显示 `1/1 Running` 且重启次数为零，并且 `1Gi` 声明显示 `Bound`。
5. 打开应用卡片或自动生成的 HTTPS 地址。资源流无需成员登录即可访问。
6. 在左侧导航打开 **管理区**，输入部署时提供的 `admin_token`，点击 **进入管理区**。确认工作台显示 **已登录管理区**。
7. 打开 **数据源运维**，对一个可访问的信息源（例如 `GitHub · free-for-dev`）点击 **立即采集**，确认该行状态为 `ok` 并写入条目。打开 **资源流** 和 **全部收录** 查看采集结果。
8. 执行下方的健康与权限检查，然后检查 Pod 日志是否存在持续 traceback 或崩溃循环。集群出站受限时，部分上游超时或返回 HTML 挑战页属于预期情况。
9. 使用同一应用名替换 Pod 后，`/data/radar.db`、邀请码、设置和已采集条目都会保留。在保存生产数据前，确认 PVC 健康并建立备份流程。

## 登录与访问

公网入口为 `https://<app-host>.<Sealos domain>/`。默认的 `SITE_MODE=selfhost` 部署公开提供资源浏览，不提供成员注册或用户名/密码登录。管理工作区使用通过模板 `admin_token` 输入提供的 `ADMIN_TOKEN` 解锁。

该凭据没有默认值，也不会保存在模板中。长度至少为 24 位；请把它作为实例的管理员密码妥善保管。

1. 打开自动生成的 HTTPS 地址，如果出现首次功能导览，点击 **跳过**。
2. 在左侧导航点击 **管理区**，或在同一主机地址后添加 `#admin`。
3. 在 **管理密码** 输入框中填写准确的 `ADMIN_TOKEN` 值，然后点击 **进入管理区**。
4. 确认页面显示 **已登录管理区**。令牌只在当前浏览器标签页保存；关闭该标签页后会清除凭据。
5. 点击 **退出登录** 可重新锁定管理工作区。如需轮换令牌，请更新 StatefulSet 中的 `ADMIN_TOKEN` 环境变量或使用新的 `admin_token` 重新部署，然后重启 Pod 让进程读取新值。

模板在 selfhost 模式下不创建成员账号，因此没有内置邮件或密码找回流程。如果管理员令牌丢失，请更新 StatefulSet 的 `ADMIN_TOKEN` 并重启 Pod，或使用新的 `admin_token` 部署新实例。请把令牌保存在密码管理器中，避免粘贴到共享日志。

## 使用 Freebie Radar

### 资源流与搜索

打开 **资源流** 浏览公开内容。使用 **全部收录** 清除频道限制，使用资源搜索框搜索标题和描述，并通过时间、分类、排序和已读筛选缩小结果范围。**开源项目**、**真福利**、**黑五/好价** 等频道按钮会应用上游分类规则。模板按浏览器偏好显示界面语言，页头可在中文和英文之间切换。

### 数据源运维

解锁管理区后，打开 **数据源运维** 查看已启用和已禁用信息源、采集间隔、最近运行时间、状态、错误信息与条目数量。**立即采集** 会立即运行单个信息源，并在线程中显示执行结果。**采集记录** 保存成功与失败的运行记录。

首次启动时，间隔调度器会自动开始采集到期的已启用信息源。由于信息源串行处理，且部分上游可能超时或返回反爬挑战，日志中的启动期错误通常表示上游可达性问题，应用自身仍保持响应。请查看状态列，并在当前网络中禁用无用的信息源。

### 站点设置、邀请码与分类

**站点设置** 工作台用于管理内容频道、访问控制、邀请码、本地用户、公告和版本信息。在 selfhost 模式下，站点为单人全局使用；邀请码和本地账号主要在实例切换为多用户配置后才发挥作用。

**全站订阅与屏蔽** 页面管理关键词订阅和屏蔽规则。**全站推送规则** 配置支持频道的推送时机、阈值和免打扰时段。**AI 引擎** 控制可选的规则初筛、模型提示词和补审，只有在运维人员配置对应 `AI_*` 变量后才会启用。

### 可选调度、AI 与推送配置

模板保留上游社区默认配置，不预置外部 AI、Telegram、代理或 OAuth 服务。如需启用这些功能，请把官方环境变量添加到 StatefulSet 容器并重启 Pod：

- **调度器**：默认 `ENABLE_SCHEDULER=true`。`COLLECT_CRON="0 */2 * * *"` 运行 Cron 采集，`DAILY_CRON="30 8 * * *"` 运行每日精选任务。每个信息源在数据库中还有各自的采集间隔。
- **AI 审核**：设置 `AI_BASE_URL`、`AI_MODEL`，如果提供方要求密钥再设置 `AI_API_KEY`。配置完成后，界面和提示词功能才会生效。
- **Telegram**：设置 `PUSH_CHANNEL=telegram`、`TELEGRAM_BOT_TOKEN` 和 `TELEGRAM_CHAT_ID` 以启用日报推送。
- **被阻断的信息源**：把 `FLARESOLVERR_URL` 设置为可访问的 FlareSolverr 实例，或通过 `HTTP_PROXY` / `HTTPS_PROXY` 配置出站代理。官方 Compose 文件把 FlareSolverr 作为可选配套服务；本模板不部署该服务。
- **公开多用户模式**：设置 `SITE_MODE=public`，并配置官方 Linux DO 和/或 GitHub OAuth 变量。管理员权限始终绑定 `ADMIN_TOKEN`；OAuth 登录不会获得管理员权限。

### 健康与运维检查

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/admin/overview
```

`GET /health` 返回 HTTP `200` 和 `{"ok":true,"version":"1.11.0",...}`。未认证的 `GET /api/admin/overview` 返回 HTTP `401` 并带有 `needAuth` 标记；加上 `Authorization: Bearer <ADMIN_TOKEN>` 后同一请求返回 HTTP `200`。向不存在的 `/api/*` 路径发送 `POST` 请求返回 HTTP `404`；未匹配的 `GET` 路径返回 HTTP `200` 的 SPA HTML 外壳。

可使用以下命令检查 Pod 状态和日志：

```bash
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

日志会记录启动迁移、调度器 tick、信息源采集结果和 HTTP 访问行。正常部署会显示监听消息、调度器启动和 `/health` 探针记录，且没有持续的 `TypeError` 或未处理异常 traceback。

## 数据持久化与备份

全部持久状态都保存在 `1Gi` ReadWriteOnce PVC 内的 `/data/radar.db`。数据库中包含信息源、采集条目、运行记录、日报、设置、邀请码和生成的内部令牌。使用相同 `app_name` 替换 StatefulSet、重启 Pod 或升级镜像时会复用该声明，因此现有数据和当前 `ADMIN_TOKEN` 会继续生效。使用新的应用名部署会创建新的 PVC 和空数据库。

请使用 `.backup`、`VACUUM INTO` 或数据库静默期间的卷快照等感知 SQLite 的方式备份数据库。重大升级前，先停止 Pod 或缩容到零，给 `1Gi` 声明做快照，然后在恢复快照后重新创建 Pod。请在备份元数据中保留管理员令牌和准确的镜像摘要。`1Gi` 声明适合个人低负载部署；启用大量长时间保留的信息源、较大的日报或公开多用户模式时，在 Canvas 中监控 `/data` 增长，并在填满前通过 StorageClass 扩容。

## 扩缩容

本模板通过 `spec.replicas: 1` 和匹配的 Launchpad 最小与最大副本注解，把 Freebie Radar 固定为单副本。应用在 ReadWriteOnce 卷上使用单个 SQLite 数据库，并在进程内运行信息源调度器；运行多个副本会产生竞争的 SQLite 写入者和重复的后台采集。除非重新设计数据库与调度器，生产部署应保持单副本拓扑。

可通过 StatefulSet 资源卡片纵向调整。经过验证的个人低负载配置为 `cpu: 100m`、`memory: 12Mi` 请求以及 `cpu: 1`、`memory: 128Mi` 上限。每次只把一个维度提高一个 Sealos 阶梯档位，重启滚动更新，并重新验证管理登录、信息源采集、资源流搜索、`/health`、OOM 事件、CFS 限流和 60 秒稳定窗口。镜像设置了 `NODE_OPTIONS="--max-old-space-size=192"`；如果在公开多用户实例上启用 AI 审核、较大日报或较多信息源，请提高到 `256Mi` 或更高内存并重新验证。当 SQLite 文件和 WAL 增长时，通过 StorageClass 扩容 `1Gi` PVC。

## 故障排查

### 管理区返回 HTTP 401 或拒绝令牌

确认浏览器中输入的数值与部署时提供的 `admin_token` 完全一致，区分大小写，并去除 shell 引号或前后空白。检查公开状态接口：

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/auth/check
```

该接口应返回 `"protected":true`。未携带 Bearer 令牌访问 `/api/admin/overview` 返回 HTTP `401`；携带 `Authorization: Bearer <ADMIN_TOKEN>` 时返回 HTTP `200`。如果在 StatefulSet 环境中修改了令牌，请重启 Pod 让 Node 进程重新加载配置。令牌只在当前浏览器标签页保存，因此切换标签页或浏览器后需要重新进入管理区。

### 信息源持续报错或返回 HTML 页面

Freebie Radar 会把上游失败显示在信息源行和日志中。线上验证期间，部分在集群网络之外的信息源超时（`curl exit 28`），另一个外部 API 返回了 HTML 反爬页面并产生 `invalid JSON` 错误。这表示上游出站或反爬挑战行为，Pod 自身仍保持健康。请检查 Pod 的 DNS 和出站 HTTPS 连通性，禁用无法访问的信息源，或提供 `HTTP_PROXY` / `HTTPS_PROXY` 或可访问的 `FLARESOLVERR_URL`，然后再次点击 **立即采集**。对于 Cloudflare 防护信息源，官方 Compose 文件说明了可选的 FlareSolverr 配套服务。

### Pod 在采集期间 OOMKilled、重启或未就绪

检查 Pod 事件和最终容器状态：

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

经过验证，`500m` 在冷启动期间出现过高 CFS 限流，因此模板使用 `1` 核和 `128Mi` 内存上限。如果 AI 审核、较大的 RSS 内容或公开多用户负载使内存使用增加，请把内存上限提高到 `256Mi` 或 `512Mi`，需要时把 CPU 上限提高到 `2`。重启 StatefulSet，并重新检查 `/health`、登录、一次采集和 60 秒稳定窗口。镜像的 V8 堆上限为 192Mi，当进程接近该上限时可能需要提高容器限制。

### PVC 持续 Pending 或应用无法写入 `/data/radar.db`

确认命名空间存在可用的 `openebs-backup` StorageClass，并且 `vn-data` 声明已经绑定。容器以 UID/GID `1000`、`fsGroup: 1000` 和 `fsGroupChangePolicy: OnRootMismatch` 运行；如果覆盖安全上下文，请保持 `/data` 对 UID `1000` 可写，或选择兼容的用户组。在 Canvas 中检查 PVC 事件和 `openebs` provisioner 日志。排查时避免删除 PVC，因为其中保存 SQLite 数据库和邀请设置。

### 重新部署后数据消失或 `1Gi` 卷被填满

复用相同应用名会保留现有 PVC，使用新应用名会创建全新声明和空的 SQLite 数据库。如果卷已满，数据库可能写入失败或 Pod 无法就绪；请在 Canvas 检查 `kubectl -n <namespace> get pvc` 和 `/data` 用量。备份数据库后可通过 StorageClass 扩大声明，也可以在扩容前减少信息源保留范围并禁用噪声较大的信息源。未经确认备份前，请勿删除该声明。

### 获取帮助

请查阅 [Freebie Radar 部署指南](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/deploy.md)、[账号指南](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/accounts.md) 和 [安全指南](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/security.md)。如遇到特定信息源失败或产品缺陷，请在 [Freebie Radar GitHub 仓库](https://github.com/ZiChuanLan/freebie-radar/issues) 提交 issue，并附上信息源 ID、时间戳、日志行以及是否配置了代理或 FlareSolverr。

## 许可证

Freebie Radar 使用 [MIT 许可证](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/LICENSE) 发布。在再分发或生产使用前，请查看上游许可证以及所连接可选 AI、Telegram 或 FlareSolverr 服务的许可证。
