# 在 Sealos 上部署和托管 JobTrace

JobTrace 是一款自托管求职追踪应用，可定时抓取公司招聘页面，使用 SQLite 与 FTS5 全文搜索保存职位，结合简历通过离线匹配器或 LLM 为每条职位评分，并可选发送 Telegram 提醒。本 Sealos 模板将官方固定版本 `1.1.0` 镜像运行为单副本 StatefulSet，包含两个容器、共享的 `1Gi` ReadWriteOnce `/data` 卷和公网 HTTPS 仪表盘。

![JobTrace 仓库页面与仪表盘预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/jobtrace/website-screenshot.webp)

## 关于托管 JobTrace

模板创建一个单副本 StatefulSet，其中 `web` 容器与 `scheduler` 容器共享挂在 `/data` 的 `1Gi` ReadWriteOnce 卷，并创建 ClusterIP Service、TLS Ingress 与 Sealos App 入口。`web` 容器在端口 `8000` 上提供 React 仪表盘、FastAPI 路由、简历上传、全文搜索、扫描进度与设置；`scheduler` 容器运行 `python -m jobtrace.main daemon`，等待首次引导完成后执行定时任务。

所有持久状态都集中在一个卷中：`jobtrace.db` 及其 SQLite WAL 文件保存职位、匹配评分、历史与预算；`config.yaml`、`.env` 与上传的 `resume.*` 保存设置、密钥与简历；`.onboarding.json` 与 `.resume_details.json` 保存首次引导状态；`logs/` 保存连续日志与每日日志。镜像内置 Python、编译后的前端与全部运行依赖，模板无需外部数据库、Redis、消息队列或 ObjectStorageBucket。

在 Sealos 上的线上验证完成了首次引导、简历上传、离线评分、首次扫描（新增 `494` 个职位、完成 `492` 个评分）、仪表盘复核（`492` 个活跃职位、`131` 个 Prime Fit 职位）、FTS5 搜索（`Network Engineer` 返回 `71` 条结果）、职位详情中的 `80%` 匹配雷达与申请链接、短名单保存、候选人资料与设置更新，以及 Pod 重建后的持久化。最终固定镜像部署已达到 Ready，两个容器重启次数均为零，`/health` 返回 HTTP `200`，日志无持续错误。扫描外部招聘站点时保持了正常的生产环境行为：Adobe、NVIDIA 与 Fidelity 返回 HTTP `429`，Arbeitnow 返回 HTTP `403`，其余已配置来源正常完成。

## 常见使用场景

- **个人求职指挥中心**：在一个私有仪表盘中追踪目标公司招聘页面，按匹配度审阅所有开放职位。
- **结合简历的优先级排序**：上传 PDF、DOCX、TXT 或 MD 简历，用免费离线匹配器或已配置的 LLM 提供方为职位排序。
- **低成本每日监控**：以单个轻量 Pod 和一个内置调度器完成每日提醒与周一摘要。
- **自托管隐私控制**：将 SQLite 数据库、简历、配置与评分历史保存在自己的 Sealos 持久卷上。
- **Telegram 优先通知**：通过 Telegram 机器人接收高分职位与摘要，无需配置 SMTP 或邮箱应用密码。

## JobTrace 托管依赖

- 一个 Sealos 工作区，能够调度一个 StatefulSet Pod，并为两个容器分别提供 `2` CPU 与 `512Mi` 内存上限。
- 一个位于 `openebs-backup` StorageClass 的 `1Gi` ReadWriteOnce 卷，挂载到 `/data` 并由 `web` 与 `scheduler` 容器共享。
- Sealos 提供的公网 HTTPS 主机名与通配证书，用于 TLS 终止。
- 支持 JavaScript 的现代浏览器，用于首次引导、仪表盘与 FastAPI 文档页面。
- Pod 出站 HTTPS 访问已配置的 ATS 与职位源，包括 Greenhouse、Lever、Ashby、Workable、Workday、Oracle Recruiting Cloud、Atlassian、Remotive 与 Arbeitnow。
- 启用云端评分或通知时，Pod 可选访问 Telegram Bot API 以及所选 OpenAI 兼容 LLM 提供方或 Ollama 服务器。
- 可选 Kubernetes 访问权限，用于配置认证代理或网络限制，因为 JobTrace 没有内置用户认证。

### 部署依赖

- [JobTrace GitHub 仓库](https://github.com/mr-anjaneyam/JobTrace) - 官方项目入口，包含功能概览、截图、快速开始与源代码。
- [JobTrace v1.1.0 README](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/README.md) - 固定版本的功能指南、配置参考、Telegram 设置与运维说明。
- [官方 Docker Compose 文件](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/docker-compose.yml) - 官方 `web` 与 `scheduler` 拓扑、共享 `/data` 卷、端口 `8000` 及默认 UTC 时区。
- [官方 Dockerfile](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/Dockerfile) - Python 3.12 运行时、编译前端、UID/GID `1000`、端口 `8000` 与 `/health` 探针命令。
- [官方配置示例](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/config.example.yaml) - `config.yaml` 的公司、筛选、评分、提醒、摘要、保留期与日志配置说明。
- [官方环境变量示例](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/.env.example) - Telegram 与 LLM 提供方的密钥名称。
- [JobTrace 架构概览](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/OVERVIEW.md) - 管道、SQLite/FTS5 数据模型、Telegram 投递、Token 预算与调度设计。
- [JobTrace v1.1.0 发布页](https://github.com/mr-anjaneyam/JobTrace/releases/tag/v1.1.0) - 发布说明与版本历史。
- [JobTrace GitHub Issues](https://github.com/mr-anjaneyam/JobTrace/issues) - 上游问题反馈与支持请求。
- [MIT 许可证](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/LICENSE) - 上游许可证条款。

## 实现细节

**架构组件：**

- **Template CR（`Template/jobtrace`）**：定义中英文元数据、GitHub 地址、图标、截图、分类 `tool`、自动生成的 `app_name` 与 `app_host` 以及 README 链接。模板不暴露部署输入字段。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行单副本，配置 `revisionHistoryLimit: 1`、Launchpad 最小与最大副本注解均为 `1`、稳定 StatefulSet 身份、实测资源注解，并包含两个容器：`${{ defaults.app_name }}` 与 `${{ defaults.app_name }}-scheduler`。
- **`web` 容器**：从固定镜像运行 `python -m jobtrace.main web --port 8000`，提供仪表盘与 FastAPI 接口，并挂载共享的 `/data` 声明。
- **`scheduler` 容器**：从同一固定镜像运行 `python -m jobtrace.main daemon`，共享 `/data`，等待首次引导完成后执行 UTC 09:30 的每日提醒与周一 UTC 09:00 的每周摘要。
- **持久卷声明（`vn-data`）**：`volumeClaimTemplates` 申请一个位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷，并在两个容器中挂载到 `/data`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，将流量转发到容器端口 `8000` 上名为 `http` 的端口。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过受管 TLS Secret 发布 `https://<app-host>.<Sealos 域名>`，启用 HTTPS 重定向、`32m` 请求体上限、`64k` 头部与代理缓冲、300 秒读写超时，以及脚本、样式、GIF、JPEG 和 PNG 的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：将生成的 HTTPS 仪表盘地址与 GitHub 托管的 `logo.svg` 链接到 Launchpad、Sealos Desktop 和 Canvas 应用卡片。
- **运行时资源清单**：一个 StatefulSet、一个 Pod 与两个容器、一个 `1Gi` PVC、一个 Service、一个 Ingress 和一个 App 入口。模板不创建初始化容器、Job、Secret、ConfigMap、KubeBlocks 集群、Redis、数据库工作负载或 ObjectStorageBucket。

**配置：**

- **镜像与运行环境**：固定 `ghcr.io/mr-anjaneyam/jobtrace:1.1.0@sha256:cbdaa0b2b33216ce547dc32f8f73d1ed0a93281c238dd13bc44df63ceba7e423`，设置 `imagePullPolicy: IfNotPresent`。两个容器都设置 `JOBTRACE_HOME=/data` 与 `TZ=UTC`；`web` 容器额外设置 `JOBTRACE_HOST=0.0.0.0`。
- **生成地址与副本**：`app_name` 和 `app_host` 默认为 `jobtrace-${{ random(8) }}`。App URL 与 Ingress 主机基于 `app_host` 和 `SEALOS_CLOUD_DOMAIN` 生成；StatefulSet 最小与最大副本均固定为 `1`。
- **公网路由与端口**：Service 将端口 `80` 映射到容器端口 `8000`，根 Ingress 将 `/` 路由到仪表盘与 API。首次引导可从 `/` 或 `/welcome` 打开；FastAPI 文档位于 `/docs`；健康检查位于 `/health`、`/healthz` 与 `/api/health`；版本信息位于 `/api/version`；状态、搜索、扫描、设置、个人资料与引导状态分别使用 `/api/state`、`/api/search`、`/api/scan`、`/api/settings`、`/api/profile` 与 `/api/onboarding/status`。
- **首次启动行为**：当 `/data/config.yaml` 不存在时，应用会复制内置示例并清空 Telegram 占位凭据。没有已完成引导标记时，浏览器打开引导流程。引导默认匹配器为无需 API Key 的离线 `local`；也可选择 OpenAI、OpenRouter、Xkiro、Ollama 或仅收集职位而不评分的 `none`。
- **简历与候选人资料**：简历上传接受不超过 `5MB` 的 PDF、DOCX、TXT 与 MD 文件，保存到 `/data` 并将解析资料写入 `.resume_details.json`。未上传简历时，首次扫描仍会收集与筛选职位，评分会在上传简历或配置提供方后启用。
- **持久化布局**：`/data` 保存 SQLite WAL 状态、FTS5 索引、职位历史、预算与匹配结果的 `jobtrace.db`、`jobtrace.db-wal` 与 `jobtrace.db-shm`；设置与密钥文件 `config.yaml` 和 `.env`；上传简历 `resume.*`；引导与解析资料 `.onboarding.json` 与 `.resume_details.json`；以及日志 `logs/jobtrace.log`、`logs/jobtrace.log.1` 与 `logs/daily/jobtrace-YYYY-MM-DD.log`。
- **认证边界**：JobTrace 没有登录页、用户账号、默认凭据、角色、API Token 或密码找回流程。官方 Compose 因此将 Web 端口绑定到 `127.0.0.1`。本模板通过 TLS Ingress 直接发布仪表盘且不附加凭据，因此任何拿到 URL 的人都能访问所有页面与 API 路由，除非外部代理或网络策略限制访问。
- **评分与筛选**：管道从已配置的公司招聘页面与发现源抓取职位，规范化稳定职位 ID，应用标题、资历、地点与国家门控，并同时保存匹配和被筛除的职位。`local` 提供方在本地评分，不会将简历发送给第三方；云端提供方会发送评分所需的候选人资料与职位文本。
- **Telegram 提醒**：Telegram 配置可选，来源为 BotFather Token 以及首次引导或设置中填入的一个或多个 Chat ID。`scheduler` 在 UTC 09:30 执行每日提醒、在周一 UTC 09:00 执行每周摘要；修改容器 `TZ` 可改变对应本地时间。
- **健康探针**：启动、就绪与存活探针都调用命名 `http` 端口上的 `GET /health`。启动探针每 5 秒执行、失败阈值 `60`；就绪探针每 10 秒执行、阈值 `6`；存活探针每 30 秒执行、阈值 `3`。`scheduler` 容器与官方 Compose 一致，不配置探针。
- **安全上下文**：Pod 以非 root UID/GID/fsGroup `1000` 运行，配置 `fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`allowPrivilegeEscalation: false`，丢弃全部 Linux Capabilities，并设置 `automountServiceAccountToken: false`。
- **日志控制**：内置配置将结构化请求元数据写入 `/data/logs`，会移除 API Key 与机器人 Token，但请求体可能包含简历或职位描述文本。请将卷及其备份视为私密数据。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| JobTrace `web` 容器 | 200m | 2 | 51Mi | 512Mi | 共享 `/data` 的 1Gi ReadWriteOnce |
| JobTrace `scheduler` 容器 | 200m | 2 | 51Mi | 512Mi | 共享 `/data` 的 1Gi ReadWriteOnce |

2026-12-18 在 Sealos 上的线上调优中，`web` 的 `500m / 256Mi` 档位记录到 `0.5276` 核采样峰值与 `35.62%` CFS 节流，因而被淘汰；`1 / 256Mi` 记录到 `0.993` 核峰值（达上限的 `99.3%`）与 `247.5Mi` 内存，同样未通过。最终选择 `200m / 51Mi` 请求与 `2 / 512Mi` 上限，完成冷启动、`492` 个职位的完整离线评分、仪表盘与搜索操作、设置与个人资料读取、缺失路由检查以及 65 秒稳定窗，记录到 `1.1209` 核采样峰值（上限的 `56.0%`）、`0%` CFS 节流、`241.43Mi` 内存峰值、零 OOM Kill 和零重启。`scheduler` 以 `200m / 51Mi` 请求与 `2 / 512Mi` 上限完成独立扫描，用时 `61.72` 秒，并在 65 秒稳定窗中记录到 `1.0874` 核峰值（上限的 `54.4%`）、`0%` CFS 节流、`175.76Mi` 内存峰值、零 OOM Kill 和零重启。

## 为什么在 Sealos 上部署 JobTrace？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为有状态个人求职追踪应用提供计算、存储、HTTPS 和运维层：

- **一键部署**：通过 [Sealos](https://sealos.io) 上的单个模板创建双容器 StatefulSet、`1Gi` 持久卷声明、Service、TLS Ingress 和 App 入口。
- **托管 Kubernetes 基础能力**：使用 Sealos 管理 StatefulSet 滚动更新、PVC 绑定、Service 端点、Ingress TLS 和 Pod 恢复。
- **公网 HTTPS 访问**：获得带证书的主机名，用于首次引导、仪表盘与 API，无需自行维护独立 Ingress 控制器。
- **持久化存储**：保持应用名不变时，SQLite 历史、简历、设置、日志与首次引导状态可保存在受管卷上并在 Pod 替换后保留。
- **按量使用资源**：从实测的 `200m / 51Mi` 请求和 `2 / 512Mi` 上限起步，随着关注公司与职位历史增长提升 CPU、内存或存储。
- **Canvas 与 AI 对话**：在同一个工作区和资源卡片中查看 StatefulSet 状态、Pod、事件、日志、PVC、Service 端点与 Ingress 健康状态。

## 部署指南

1. 打开 [JobTrace 模板](https://sealos.io/products/app-store/jobtrace) 并点击 **Deploy Now**。
2. 保留自动生成的应用名与公网主机名，或自行填写。本模板没有必填部署字段或预置凭据。
3. 提交部署。典型部署耗时 2-3 分钟。
4. 部署完成后打开 Canvas，在镜像拉取和卷绑定期间跟踪 StatefulSet、带有 `web` 与 `scheduler` 容器的 Pod、`1Gi` PVC、Service、Ingress 和 App 资源。
5. 等待 Pod 显示 `1/1 Running` 且重启次数为零，`vn-data` PVC 显示 `Bound`。
6. 打开应用卡片或自动生成的 `https://<app-host>.<Sealos 域名>/` 地址。
7. 完成引导流程：输入姓名，可选上传简历，选择目标职位、资历、地点与国家筛选，选择离线匹配器或其他评分提供方，并可选配置 Telegram 提醒。JobTrace 随后启动首次后台扫描。
8. 上传真实简历或保存 API Key 前，请用认证代理或私有网络策略保护 HTTPS 端点，因为应用没有内置访问控制。
9. 确认仪表盘加载正常、搜索返回结果、Pod 日志无持续错误，并为 `/data` 建立备份流程。

## 访问与安全

公网入口为 `https://<app-host>.<Sealos 域名>/`。JobTrace 没有账号系统或登录步骤。新部署会在 `/` 打开首次引导；即使已完成首次设置，访问 `/welcome` 仍会重新进入引导流程。应用没有默认用户名和密码，也没有应用内密码重置路径。

1. 打开 `https://<app-host>.<Sealos 域名>/` 并完成引导，以生成 `/data/config.yaml`、`/data/.onboarding.json` 和首个 SQLite 数据库。
2. 将该 URL 视为管理员密钥。任何能够访问它的人都可以查看仪表盘、读取职位、上传简历、修改设置、触发扫描，并调用 `/docs` 和 `/api/*` 路由。
3. 保存真实简历、API Key 或 Telegram Token 时，请在 Ingress 前部署认证反向代理或访问网关，或将主机名限制为 VPN 或私有网络访问。上游项目基于同样的原因推荐该边界，因为 API 没有认证。
4. 如果主机名曾对外公开，请轮换 `/data/.env` 与 `config.yaml` 中的 LLM 和 Telegram 凭据，并检查上传的简历与扫描历史。
5. 如需主动重跑引导，打开 `/welcome` 并再次完成步骤。这会通过 API 修改设置并启动另一次扫描，不会删除已有职位或已保存凭据。

## 使用 JobTrace

### 首次引导与扫描

在新部署上，浏览器会在 `/welcome` 加载引导流程。输入姓名，如有简历则上传，选择职位与地点规则，选择评分提供方，并可选配置 Telegram。点击 **Start scanning** 会调用 `/api/onboarding/complete`、写入引导标记并启动后台扫描，扫描进度通过 `/api/scan` 持续输出。

线上验证上传了简历、完成离线匹配器流程，并观察到首次扫描完成 `494` 个新增职位与 `492` 个评分职位。仪表盘报告 `492` 个活跃职位和 `131` 个 Prime Fit 职位。部分外部招聘站点对集群返回 HTTP `429` 或 `403`，扫描仍完成并在少量来源中显示简洁错误面板，其余来源正常工作。

`scheduler` 容器会等待引导完成。启用后，它在容器时区每天 09:30 执行每日提醒、在周一 09:00 执行每周摘要；容器时区默认为 `UTC`。

### 仪表盘、搜索与短名单

完成引导后，仪表盘打开机会地图与匹配矩阵。顶部工具栏提供全文搜索、资历与地点筛选、分数阈值、仅看短名单、候选人资料和设置。SQLite 数据库通过 FTS5 索引标题、公司、地点与描述，因此随着历史增长仍能保持快速搜索。

线上验证搜索了 `Network Engineer`，获得 `71` 条匹配职位，打开了一条职位详情，看到 `80%` 匹配分、六维雷达和原始申请链接，并将该职位保存到短名单。短名单与候选人资料改动在 Pod 替换后保留。仪表盘在浏览器响应中最多加载 4,000 个高分活跃职位，并按需通过 `/api/jobs/<id>` 获取完整描述。

### 简历、评分提供方与 Telegram

可在候选人资料页上传 PDF、DOCX、TXT 或 MD 简历。文件以 `/data/resume.<ext>` 保存并解析到 `.resume_details.json`，解析出的姓名、头衔、技能、资历与地点用于匹配。即使没有简历，首次扫描也会收集和筛选职位；在简历或个人资料可用之前，评分保持为空。

如需隐私优先且无需密钥的评分，请在引导中保持 **Offline matcher**（`local`）。如需使用云端评分，请在设置中配置 OpenAI、OpenRouter 或 Xkiro 并填入对应 API Key；密钥写入 `/data/.env`。如需使用本地模型服务器，请配置 Ollama 并将 `OLLAMA_BASE_URL` 指向可访问的地址。设置中还提供 **No scoring yet**（`none`），仅收集职位而不评分。

Telegram 提醒为可选功能。使用 [@BotFather](https://t.me/BotFather) 创建机器人，在引导或设置中填入 Token，然后检测或手动提供一个或多个 Chat ID。机器人 Token 保存在 `/data/.env`，保存后 API 会以掩码形式返回。无需配置 SMTP。

### 健康与运行检查

```bash
curl -fsS https://<app-host>.<Sealos 域名>/health
curl -fsS https://<app-host>.<Sealos 域名>/api/version
curl -fsS https://<app-host>.<Sealos 域名>/api/onboarding/status
curl -fsS https://<app-host>.<Sealos 域名>/api/state | jq '.stats'
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name>-scheduler --tail=200
```

健康部署中的 `/health` 返回 HTTP `200` 与 `{"status":"ok",...}`，`/api/version` 返回版本信息。`/api/state` 响应包含 `jobs`、`companies`、`stats` 与 `scanning`；未知 API 路径返回结构化错误，已构建前端仍会提供 `/`、`/welcome`、`/settings` 与 `/userprofile`。

## 数据持久化与备份

挂载到 `/data` 的 `1Gi` ReadWriteOnce 声明包含全部持久产物：

- `jobtrace.db`、`jobtrace.db-wal` 与 `jobtrace.db-shm` 保存职位、FTS5 搜索索引、评分、分项、关键历史、通知标记和 Token 预算。SQLite 运行在 WAL 模式，日志大小上限为 64Mi，因此冷备份应包含全部三个文件。
- `config.yaml` 保存关注公司、筛选规则、候选人偏好、评分提供方、提醒规则、保留期与日志设置。
- `.env` 保存通过引导或设置写入的 Telegram 与 LLM 凭据。设置 API 只返回掩码尾部，而文件本身包含明文密钥。
- `resume.*` 与 `.resume_details.json` 保存已上传简历和解析出的个人资料。
- `.onboarding.json` 记录首次引导是否完成以及显示名称。
- `logs/jobtrace.log`、轮转后的 `logs/jobtrace.log.1` 与 `logs/daily/jobtrace-YYYY-MM-DD.log` 保存应用日志与请求日志。每日日志默认保留 14 天，请求体可能包含私密简历或职位文本。

可从运行中的 Pod 创建简单归档：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  tar czf - -C /data . > jobtrace-data.tgz
```

如需一致的 SQLite 冷备份，请先暂停写入或将 StatefulSet 缩容到零，再归档 `/data`，随后将归档恢复到匹配的新 PVC 并扩容回一个副本。请妥善保护备份，因为它包含简历、配置、日志以及存储的 API 或 Telegram 凭据。复用相同 `app_name` 会让新 Pod 重新连接现有 StatefulSet 卷；使用新 `app_name` 部署会创建空卷。

职位历史会随关注公司数量、发现源与保留期增长。默认 `storage.retention_days` 为 `90`；`prune` 命令会删除长期关闭的职位并压缩数据库。仪表盘最多加载 4,000 个高分活跃职位，全文搜索仍覆盖历史数据。

## 扩缩容

本模板有意将 StatefulSet 固定为单副本，设置 `spec.replicas: 1` 且 Launchpad 最小与最大副本注解均为 `1`。`web` 与 `scheduler` 容器共享一个 ReadWriteOnce SQLite 卷，应用使用 SQLite WAL 与进程内扫描状态。运行多个副本会造成同一卷和数据库竞争。请保持一个副本并采用纵向扩容。

使用 Sealos 资源卡片或 `kubectl set resources statefulset/<app-name>` 沿 Sealos 资源阶梯调整 CPU 或内存。实测基线为两个容器均使用 `requests: cpu 200m, memory 51Mi` 与 `limits: cpu 2, memory 512Mi`。在 Web 扫描期间，`500m` CPU 上限产生 `35.62%` 的节流周期，`1` CPU 上限达到 `99.3%` 利用率且 Web 内存峰值为 `247.5Mi`。面对更大公司列表、LLM 评分或并发浏览时，请先将内存提升到 `1Gi`，重新执行完整扫描，并确认零 OOM Kill、零重启且在 60 秒窗口内保持低 CFS 节流。

`1Gi` 卷保存数据库、简历、配置与日志。扩容前先导出备份；如果 `openebs-backup` StorageClass 支持卷扩容，可扩展 PVC，或恢复到更大的卷。监控 `/data` 使用量与 SQLite WAL 大小，当旧历史累积时，在 `web` 容器内运行 `python -m jobtrace.main prune`：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -m jobtrace.main prune --days 90
```

可在设置或 `/data/config.yaml` 中调整 `storage.retention_days`、`logging.retention_days` 与请求体日志开关，平衡历史深度与存储占用。

## 故障排查

### 设置显示 Xkiro 或离线评分停止工作

上游引导提供 **Offline matcher**（`provider: local`），而设置对话框的提供方下拉框省略了 `local`。因此完成引导后打开设置可能显示 **Xkiro**，即使 `/api/settings` 仍报告 `local`。此时直接点击保存会把提供方改为 `xkiro`；选择 **Offline Heuristics** 会保存 `provider: none`，只收集职位而不评分。

检查已保存的值：

```bash
curl -fsS https://<app-host>.<Sealos 域名>/api/settings | jq '.llm.provider'
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  grep -A2 '^llm:' /data/config.yaml
```

要恢复免费的离线评分，请通过 `POST /api/settings` 提交 `{"llm":{"provider":"local"}}`，或将 `/data/config.yaml` 中 `llm.provider` 改为 `local` 并重启 Pod。确认响应显示 `local`，且下次扫描报告已完成评分。

### 扫描显示部分来源返回 HTTP 429 或 403

线上验证观察到 Adobe、NVIDIA 与 Fidelity 的 Workday 端点返回 HTTP `429 Too Many Requests`，Arbeitnow 返回 HTTP `403 Forbidden`。这些响应来自外部招聘站点，表示集群出站地址受到限流、地域策略或访问限制。扫描会继续处理其余站点。

检查 Pod 连通性与日志：

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -c "import urllib.request; print(urllib.request.urlopen('https://boards-api.greenhouse.io/v1/boards/anthropic/jobs', timeout=15).status)"
```

等待一段时间后重试受限严重的来源，缩减关注公司列表，或通过批准的出站代理扫描。反复出现 `403` 或 `429` 会保留此前已存储的职位，且不能证明职位已关闭。

### 公网地址打开后没有登录提示

JobTrace 没有内置认证，因此这是预期行为。任何访问 `https://<app-host>.<Sealos 域名>/` 的访客都能上传文件、修改设置、触发扫描并读取全部 API 路由。请用 Authelia、Authentik、Keycloak 或 Caddy Basic Auth 等认证代理保护 Ingress，或将访问限制到 VPN 或私有网络。由于应用没有账号，凭据轮换与密码找回均由该外部访问层负责。

### Pod 被 OOMKilled、反复重启或出现 CPU 节流

检查 Pod、事件及两个容器：

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o 'jsonpath={range .status.containerStatuses[*]}{.name}{" restarts="}{.restartCount}{" last="}{.lastState}{"\n"}{end}'
```

模板以两个容器均使用 `200m / 51Mi` 请求和 `2 / 512Mi` 上限的实测基线启动。线上调优中，较低的 `500m` 与 `1` CPU 上限未满足扫描余量目标。面对更大公司列表、更多并发用户或更大历史，请将内存提升到 `1Gi`、CPU 提升到 `3` 或 `4`，重启 StatefulSet，运行一次扫描，并确认至少 60 秒内零 OOM Kill 且节流保持低位。

### PVC 一直处于 Pending 或 `/data` 无法写入

检查声明与 StorageClass：

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc vn-data-<app-name>-0
```

模板向 `openebs-backup` 请求 `1Gi` ReadWriteOnce。请确认 StorageClass 存在且声明达到 `Bound`。两个容器均以 UID/GID/fsGroup `1000` 与 `fsGroupChangePolicy: OnRootMismatch` 运行；如果修改安全上下文，请保留这些权限。删除 PVC 会销毁数据库、简历、配置、日志和已保存状态。

### 重新部署后仪表盘历史缺失或卷空间已满

StatefulSet PVC 名称由 `app_name` 生成。复用相同应用名与现有声明会重新连接原数据；使用新名称部署会创建空声明。删除任何资源前，请检查 StatefulSet 与 PVC：

```bash
kubectl -n <namespace> get statefulset,pod,pvc
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- df -h /data
```

如果 `/data` 已满或数据库过大，请先归档备份，降低 `storage.retention_days` 或 `logging.retention_days`，再运行 `python -m jobtrace.main prune`。扩展声明需要支持卷扩容的 StorageClass，并需要事先备份。

### 定时 Telegram 提醒未收到

检查引导是否完成、Telegram Token 与 Chat ID 是否保存，以及 `scheduler` 容器是否运行：

```bash
curl -fsS https://<app-host>.<Sealos 域名>/api/onboarding/status
curl -fsS https://<app-host>.<Sealos 域名>/api/settings | jq '.telegram'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name>-scheduler --tail=200
```

测试前先给机器人发送一条消息，并确认 Pod 可以访问 `api.telegram.org`。调度器按容器时区在 09:30 与周一 09:00 执行，本模板中为 `UTC`。如需其他本地时间，请更新两个容器上的 `TZ` 并重启 StatefulSet。

### 获取帮助

请查看 [JobTrace README](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/README.md)、[架构概览](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/OVERVIEW.md) 和 [GitHub Issues](https://github.com/mr-anjaneyam/JobTrace/issues)。报告部署问题时，请提供模板名称、固定镜像摘要、Pod 状态、各容器近期已脱敏日志、扫描错误、PVC 状态以及准确的 API 或仪表盘响应。

## 许可证

JobTrace 基于 [MIT 许可证](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/LICENSE) 发布。重新分发或生产运行本模板前，请审阅上游许可证、所访问招聘站点的条款，以及所连接的 LLM、Telegram、代理或备份服务的政策。
