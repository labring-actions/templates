# 在 Sealos 上部署和托管 Overload

Overload 是一款自托管的训练计划构建、实时训练记录、身体与营养追踪和训练分析应用，内置 881 个动作目录，并提供按用户隔离的 MCP 服务。本 Sealos 模板以摘要锁定的 `0.7.0` 镜像运行单个加固 StatefulSet，配备持久化 SQLite 存储、自动生成的 HTTPS 地址和首个用户成为管理员的开箱流程。

![Overload GitHub 仓库概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/overload/website-screenshot.webp)

## 关于 Overload 托管

模板将 `docker.io/exbarboss/overload:0.7.0@sha256:8daf919fe962276c4f367fcb4343da96919b786f3cc841f360a09529c2e05b81` 部署为单副本 StatefulSet。ConfigMap 提供启动脚本，依次执行 Prisma 迁移和幂等动作目录初始化，再通过 `exec` 启动 Node.js 服务。一个位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷挂载到 `/data`，保存 `/data/overload.db`、会话、训练、计划、身体测量、营养记录、API 密钥和运行时缓存。ClusterIP Service、根路径 TLS Ingress 与 Sealos App 入口共同发布自动生成的 HTTPS 地址。

2026-12-22 的线上验证确认了首个用户管理员注册、公共注册自动关闭、Dashboard 与 Analytics 展示、训练创建和记录数据、动作目录查询、API Key Bearer 鉴权与 MCP 初始化。替换 Pod 后，管理员账号、训练历史、分析汇总与 API 密钥均保持完整。最终验证的资源档完成冷启动、49 项 HTTP 检查、登录、训练创建、分析查询、MCP 初始化、缺失 API 的 `404` 以及 85 秒稳定运行，期间零 OOM、零重启、零就绪抖动。

上游没有独立的产品官网，因此模板截图采用英文 GitHub 仓库概览页。Overload 在服务端使用确定性训练规则，并将全部用户数据保存在本地 SQLite 数据库中。只有在配置外部 AI/MCP 客户端时才需要可选出站网络连接。

## 常见使用场景

- **个人训练日志**：规划训练周期、生成单次训练、在健身房记录每组数据，并查看估算极限重量和每周训练量趋势。
- **力量与增肌计划**：使用内置递进、停滞检测、减量周、热身递增和 RPE 调整后的负重建议。
- **身体与营养追踪**：将体重、腰围或臂围、热量和宏量营养素与训练历史一起记录。
- **AI 辅助教练**：创建按用户隔离的 API 密钥，让 Claude 或其他 streamable-HTTP MCP 客户端读取训练历史，并写入计划或训练。
- **家庭或教练共享实例**：在同一实例下创建多个用户、重置密码、查看各用户训练数量，并保持每个账号的数据隔离。

## Overload 托管依赖

- 具备一个 StatefulSet、一个应用容器和一个 `1Gi` ReadWriteOnce 持久卷容量的 Sealos 命名空间。验证配置使用 `300m` CPU 与 `12Mi` 内存请求，以及 `3` CPU 与 `128Mi` 内存上限。
- 现代桌面或移动浏览器。Vue 客户端支持适合健身房场景的响应式记录界面。
- 无需外部 PostgreSQL、MySQL、MongoDB、Redis、消息队列或对象存储桶。SQLite 内嵌在 `/data/overload.db`。
- 无需用户必填输入。模板自动生成 `app_name`、`app_host` 以及用于签名会话的 32 字节 Base64 `session_secret`。
- 远端 AI/MCP 客户端或 Webhook 消费者连接公共 API 时需要可选出站 HTTPS 访问；入站访问通过 Sealos Ingress 发布。

### 部署依赖

- [Overload GitHub 仓库](https://github.com/eng1n88r/overload) — 源码、发布版本、Issue 跟踪与产品文档。
- [Overload v0.7.0 README](https://github.com/eng1n88r/overload/blob/v0.7.0/README.md) — 安装方式、训练规则、MCP 工具与变更日志。
- [官方 Dockerfile](https://github.com/eng1n88r/overload/blob/v0.7.0/Dockerfile) — 多阶段 Node.js 22 Alpine 构建及迁移、初始化、启动命令。
- [Docker Compose 参考](https://github.com/eng1n88r/overload/blob/v0.7.0/docker-compose.yml) — 上游单服务部署与 `/data` SQLite 存储布局。
- [Docker Hub 镜像](https://hub.docker.com/r/exbarboss/overload) — 已发布的 `amd64` 与 `arm64` 镜像及版本标签。
- [v0.7.0 发布页](https://github.com/eng1n88r/overload/releases/tag/v0.7.0) — 版本说明、资产与容器摘要。
- [Overload Coach Skill](https://github.com/eng1n88r/overload/blob/v0.7.0/.claude/skills/overload-coach/SKILL.md) — 上游 MCP 教练手册，覆盖计划、训练与恢复。
- [GitHub Issues](https://github.com/eng1n88r/overload/issues) — 上游问题反馈与支持。
- [Sealos 文档](https://sealos.io/docs) — 工作空间、Canvas、应用商店与 Kubernetes 运维说明。

## 实现细节

**架构组件：**

- **Template CR（`Template/overload`）**：声明 Overload 标题、GitHub 仓库 URL、作者 `eng1n88r`、中英文描述与 README 链接、图标、截图、`tool` 分类，以及自动生成的 `app_name`、`app_host` 和 `session_secret` 默认值。
- **ConfigMap（`${{ defaults.app_name }}`）**：提供 `/opt/overload/entrypoint.sh`，挂载键为 `vn-optvn-overloadvn-entrypointvn-sh`。脚本设置 `DATABASE_URL=file:/data/overload.db`，切换至 `/app/apps/server`，执行 `npx prisma migrate deploy`、`node dist/seed.js`，再通过 `exec node dist/index.js` 启动服务。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1` 与 `serviceName: ${{ defaults.app_name }}`。禁用 ServiceAccount Token 挂载，使用 UID/GID `1000:1000` 与 `fsGroup: 1000`，并启用 `RuntimeDefault` seccomp。
- **应用容器（`${{ defaults.app_name }}`）**：通过 `/bin/sh -c 'exec /bin/sh /opt/overload/entrypoint.sh'` 运行摘要锁定的 Overload `0.7.0` 镜像，监听 `3001` 端口，提供编译后的 Vue 前端、REST API 与 `/mcp`，并使用只读根文件系统且丢弃全部 Linux capabilities。
- **持久卷声明（`vn-data`）**：位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 声明带 `path: /data` 注解并挂载到 `/data`。卷内保存 `/data/overload.db` 以及 `/data/.npm`、`/data/.cache`、`TMPDIR=/data` 等可写运行时路径。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 TCP `80` 端口，并转发到命名容器端口 `http`（`3001`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，将 HTTP 重定向到 HTTPS，允许 `32m` 请求体，配置 64k 客户端与代理缓冲、64k 请求头缓冲及四个 128k 大请求头缓冲、300 秒代理读写超时，并为 JS、CSS、GIF、JPEG 与 PNG 设置 30 天静态缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Overload` 的 `link` App，设置 `displayType: normal` 与自动生成的 HTTPS URL。
- **运行资源清单**：一个 StatefulSet、一个应用容器、一个 ConfigMap、一个 `1Gi` ReadWriteOnce 卷声明、一个 ClusterIP Service、一个 TLS Ingress 与一个 App 入口。模板不创建外部数据库、缓存、ObjectStorageBucket、Secret、Job、CronJob、sidecar 或 HorizontalPodAutoscaler。

**配置：**

- **镜像与来源**：`docker.io/exbarboss/overload:0.7.0@sha256:8daf919fe962276c4f367fcb4343da96919b786f3cc841f360a09529c2e05b81`，设置 `imagePullPolicy: IfNotPresent`，构建自上游标签 `v0.7.0`。
- **自动生成值**：`app_name` 与 `app_host` 默认为 `overload-${{ random(8) }}`。`session_secret` 默认为 `${{ base64(random(32)) }}` 并映射到 `SESSION_SECRET`；重建部署时保留该值可保持活动会话一致。
- **启动命令**：ConfigMap 启动脚本幂等执行 Prisma 迁移，在已有正确目录时跳过动作初始化，再通过 `exec` 启动 Node.js 服务，使 Kubernetes 信号能够传递到应用进程。
- **运行环境**：`DATABASE_URL=file:/data/overload.db`、`SESSION_SECRET=${{ defaults.session_secret }}`、`PORT=3001`、`HOST=0.0.0.0`、`NODE_ENV=production`、`HOME=/data`、`npm_config_cache=/data/.npm`、`XDG_CACHE_HOME=/data/.cache`、`TMPDIR=/data` 和 `TZ=Asia/Shanghai`。
- **持久化**：`/data` 下的 `1Gi` 卷保存 SQLite 数据库 `/data/overload.db`，其中包含用户、会话、API 密钥、动作与别名、计划、训练、组数记录、身体指标、营养记录和应用设置。
- **首次启动行为**：首个通过注册流程提交的账号获得 `admin` 角色，随后应用写入 `registrationOpen=false`；线上验证确认首次注册后 `/api/v1/auth/registration-open` 返回 `{"open":false,"firstUser":false}`。管理员可在 Settings 中添加用户或临时重新开启注册。
- **身份认证**：浏览器会话使用由 `SESSION_SECRET` 签名的 `ovl_session` Cookie。API 客户端与 MCP 使用在 Settings 创建的按用户隔离的 `ovl_...` Bearer Token。未认证访问 `/api/v1/auth/me` 与 `/mcp` 返回 HTTP `401`。
- **健康探针**：startup、readiness 和 liveness 均调用命名端口 `http` 上的 `GET /api/v1/health`。startup 每 5 秒执行一次，超时 3 秒，失败阈值 60；readiness 每 10 秒执行一次，超时 3 秒，失败阈值 6；liveness 每 30 秒执行一次，超时 3 秒，失败阈值 3。
- **已验证公开路由**：`/` 返回单页应用；`/api/v1/health` 返回 `{"status":"ok","version":"0.7.0"}`；`/api/v1/auth/register`、`/api/v1/auth/login`、`/api/v1/auth/me`、`/api/v1/exercises`、`/api/v1/workouts`、`/api/v1/analytics/dashboard`、`/api/v1/api-keys` 与 `/mcp` 提供对应功能；缺失 API 路径返回 HTTP `404`。
- **Ingress 行为**：模板允许 `32m` 请求体，设置 300 秒读写超时，并为 JS、CSS 与图片静态资源设置 30 天缓存；API 响应保留应用设置的响应头。
- **安全上下文**：Pod 与容器以非 root UID/GID `1000:1000` 运行，使用 `fsGroup: 1000` 与 `fsGroupChangePolicy: OnRootMismatch`，设置 `readOnlyRootFilesystem: true`、禁止提权、丢弃全部 capabilities，并启用 `RuntimeDefault` seccomp。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Overload 容器（`${{ defaults.app_name }}`） | 300m | 3 | 12Mi | 128Mi | 位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 声明，挂载到 `/data` |

2026-12-22 的资源调优通过全新 StatefulSet 滚动、真实 API 操作与容器 cgroup 采样完成。`500m` CPU 冷启动峰值达到 `0.539` 核（限制的 `107.8%`），并出现 `38/307` 个节流 CFS 周期（`12.38%`）。`1` CPU 冷启动峰值达到 `0.949` 核（`94.9%`），高于 70% 验收上限。`2` CPU 的一次运行峰值为 `1.330` 核（`66.5%`），但全新重复运行的单次采样为 `0.972` 核且首秒平均达到 `1.537` 核（`76.9%`），因此重复运行未满足冷启动余量要求。最终 `3` CPU / `128Mi` 档记录到 `1.1387` 核峰值（限制的 `37.96%`）、首个启动均值 `1.284` 核（`42.8%`）、`0/230` 个节流 CFS 周期和 `51.67Mi` 内存峰值。该档通过 49 项 HTTP 检查，包括登录、训练创建、分析、动作目录和 MCP 初始化，记录零 OOM、零重启、零就绪抖动，并稳定运行 85 秒。大量导入或高并发浏览器会话时可把内存提高到 `256Mi` 或更高。

## 为什么在 Sealos 上部署 Overload？

- **一键部署**：通过单一可审阅模板创建 StatefulSet、启动脚本 ConfigMap、持久卷、Service、TLS Ingress 与 App 入口。
- **持久训练历史**：SQLite 数据、API 密钥与运行时缓存保存在 `1Gi` 卷中，并在替换 Pod 后保持完整。
- **零外部基础设施**：应用使用内嵌 SQLite 数据库和自带动作目录即可运行。
- **自动公网 HTTPS**：获得自动生成的 TLS 主机名与应用商店卡片，并启用 HTTP 到 HTTPS 重定向。
- **实测资源基线**：从验证过的 `300m / 12Mi` 请求与 `3` CPU / `128Mi` 上限起步，满足冷启动余量和持续低负载验证。
- **Kubernetes 与 Canvas 运维**：通过 Canvas、`kubectl` 与 Sealos AI 对话查看 StatefulSet、Pod、PVC、Service、Ingress 和日志。
- **按量增长**：随着训练历史、导入数据或并发用户增长，通过 Canvas 资源卡调整 CPU、内存与存储。
- **开源可控**：在自有基础设施上运行 MIT 许可的应用，并接入自己的 MCP 兼容 AI 客户端。

## 部署指南

1. 打开 [Overload 模板](https://sealos.io/products/app-store/overload) 并点击 **Deploy Now**。
2. 保留自动生成的 `app_name`、`app_host` 和 `session_secret`，或自定义名称。模板没有必填用户输入。镜像可用时，典型部署在 2-3 分钟内完成。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`、Pod 为 `Running` 且重启次数为 0、`vn-data-<app-name>-0` PVC 为 `Bound`，并确认 Service、Ingress 与 App 入口存在。
4. 查看启动日志，确认迁移、动作目录初始化与 HTTP 监听正常启动：

```bash
kubectl -n <namespace> get statefulset,pod,pvc,svc,ingress | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=150
```

5. 检查公网入口与未认证 API 门禁：

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -fsS "$BASE/api/v1/health"
curl -fsS "$BASE/api/v1/auth/registration-open"
curl -o /dev/null -w '%{http_code}\n' "$BASE/api/v1/auth/me"
```

全新数据库的预期结果为 HTTP `200`、`{"open":true,"firstUser":true}`，受保护的个人资料路由返回 HTTP `401`。

6. 打开 App 卡片或 `https://<app-host>.<Sealos domain>/` 并选择 **Sign up**。注册的首个账号自动成为管理员，公共注册随即关闭。
7. 在 Settings 中设置偏好的单位、训练模式和可用器械。创建一条小型训练、记录组数，并确认 Dashboard 与 Analytics 展示相应的训练量和估算极限重量。
8. 在 **Settings → API Keys** 创建 `ovl_...` 密钥，使用 `Authorization: Bearer <key>` 测试 `/api/v1/auth/me`，并向 `/mcp` 发送 JSON-RPC `initialize` 请求。
9. 删除 Pod，确认账号、训练、分析和 API 密钥在替换 Pod 就绪后仍然保留。
10. 使用完成后删除 Instance，并确认派生出的 `vn-data` PVC 也已删除。

## 登录与访问

公网入口为 `https://<app-host>.<Sealos domain>/`。空数据库首次访问时，在登录页选择 **Sign up**（或打开 `/register`）。

1. 输入首个账号的邮箱、显示名称和密码。首个注册用户自动成为 `admin`，公共注册随后立即关闭。系统没有默认凭据、环境变量注入账号或首个用户创建前的公开邀请。
2. 注册完成后在 `/login` 使用同一邮箱和密码登录，浏览器保存已签名的 `ovl_session` Cookie。
3. 打开 **Settings → Users (Admin)** 添加家庭成员、重置用户密码、删除用户及其数据，或临时重新开启注册。
4. 管理员修改密码后，对应用户的现有会话立即失效。Overload 不提供邮件重置密码流程，请妥善保存管理员密码。普通用户失去访问权限时，可由管理员在 Settings 中设置新密码。
5. 打开 **Settings → API Keys** 创建按用户隔离的 `ovl_...` Token。该 Token 通过 `Authorization: Bearer ovl_...` 用于 `/api/v1/*` 与 `/mcp`。请将其视作密码，泄露后立即撤销或替换。
6. streamable-HTTP MCP 客户端使用 `https://<app-host>.<Sealos domain>/mcp` 并携带该 Bearer 请求头。MCP 端点接受 API Key 认证；浏览器 Cookie 认证会返回 HTTP `401`。

线上验证完成首个管理员注册、确认公共注册关闭、通过浏览器登录、创建训练并记录组数、确认 Analytics 汇总、创建受限 API Key、通过 `/api/v1/auth/me` 鉴权、初始化 HTTP MCP，并确认删除 Pod 后数据保持完整。

## 使用 Overload

### Dashboard 与 Analytics

Dashboard 汇总本周训练量、工作组数、训练次数、肌肉恢复状态、近期训练与即将进行的训练。Analytics 以图表展示计划目标与实际训练、每周训练量、估算极限重量趋势、各肌群组数与个人纪录。力量估算采用 Epley 公式，并考虑次数上限与可选 RPE 调整；恢复模型按肌群随时间衰减疲劳。

### 计划与训练记录

在 **Plan** 中创建包含训练日、目标肌群、动作模板、次数范围、备注与减量周的计划，也可从生成的计划开始。生成单次训练后点击 **Start** 开始计时；每组通过 **Log set** 记录并启动休息计时，组后填写 RPE 可帮助调整下次负重。完成训练后，训练量、肌群组数、恢复状态与个人纪录随之更新。热身组不计入训练量和个人纪录。

### 动作目录

内置目录包含 881 个动作，提供图片、说明、主要与次要肌群、器械和分类。可在 **Exercises** 中搜索与筛选，也可使用会话 Cookie 或 Bearer Key 查询 `/api/v1/exercises?search=bench&limit=60`。目录初始化在每次启动时幂等执行，已有数据时自动跳过。

### 身体与营养

在 **Body** 中记录每日体重、腰围、臂围或自定义测量并查看趋势；在 **Nutrition** 中记录每日热量、蛋白质、碳水化合物与脂肪。两类数据都会进入 Dashboard，并在重启后保留在 SQLite 中。

### API 与 MCP

在 **Settings → API Keys** 创建密钥后调用 REST API：

```bash
BASE="https://<app-host>.<Sealos domain>"
KEY="ovl_your_generated_key"

curl -fsS "$BASE/api/v1/auth/me" \
  -H "Authorization: Bearer $KEY"

curl -fsS -X POST "$BASE/mcp" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"sealos","version":"1.0"}}}'
```

在 Claude Code 中配置：

```bash
claude mcp add --transport http overload \
  "https://<app-host>.<Sealos domain>/mcp" \
  --header "Authorization: Bearer $KEY"
```

MCP 服务提供按用户隔离的工具，可读取训练、计划、动作统计、个人纪录、每周训练量、肌肉恢复、身体指标与营养，也可创建和更新训练、记录组数与指标、记录营养及管理计划。将上游 `overload-coach` Skill 复制到客户端即可使用现成的教练工作流。

## 持久化存储与备份

- **卷**：一个位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 声明 `vn-data` 挂载到 `/data`。
- **数据库**：`/data/overload.db` 保存所有用户记录、训练、组数、计划、身体指标、营养记录、API 密钥和设置。
- **运行时缓存**：`HOME`、npm 缓存、XDG 缓存和 `TMPDIR` 均指向 `/data` 下路径，使只读根文件系统仍能支持 Node.js 与 Prisma 的运行时写入。
- **重启与升级**：替换 Pod 或更换锁定镜像时保留原 PVC。Prisma `migrate deploy` 只执行待应用的迁移而不会重置数据库，`seed.js` 会跳过已有目录。
- **备份**：短暂停止写入或对 PVC 创建快照，同时备份 `/data/overload.db` 与 `openebs-backup` 依赖的卷元数据。重建部署时保留 `session_secret`。
- **删除**：删除 Instance 会移除 StatefulSet、Pod、Service、Ingress、App 入口与 ConfigMap。StatefulSet 的卷声明模板可能留下 `vn-data-<app-name>-0`，导出重要数据后请确认并单独删除该 PVC。

## 扩缩容

模板固定运行一个副本，因为 Overload 使用单个内嵌 SQLite 数据库和一个 ReadWriteOnce `/data` 卷。`deploy.cloud.sealos.io/minReplicas` 与 `maxReplicas` 均固定为 `1`；增加副本会形成多份独立卷上的多个写入者并拆分用户数据。

通过 Canvas 资源卡或 StatefulSet 资源字段进行纵向扩缩容。验证起点为 `300m` CPU 与 `12Mi` 内存请求，以及 `3` CPU 与 `128Mi` 内存上限。冷启动会执行 Prisma 迁移和动作目录初始化，较低 CPU 档位余量不足：`500m` 峰值 `0.539` 核并发生节流，`1` CPU 峰值 `0.949` 核，`2` CPU 在一次重复运行的首个启动均值达到 `1.537` 核。冷启动与日常个人使用请保持 `3` CPU；大量历史导入、多用户或长时间浏览器会话可将内存提高至 `256Mi` 或更高。

调整资源后，等待替换 Pod 就绪、登录、创建并完成一条测试训练、验证 Analytics、检查日志错误，并观察 60 秒稳定窗口，确认 CPU 低于上限的 70%、CFS 节流低于 10%、无 OOM 与重启。

`1Gi` 卷通常足以容纳个人训练历史。SQLite 接近容量上限时，可通过 StorageClass 扩容；无法原地扩容时，先停止工作负载，创建更大声明，复制 `/data`，再将其挂载到 StatefulSet。多个独立团队或隔离环境建议分别部署 Overload 实例。

## 故障排查

### Pod 停留在 Pending、CrashLoopBackOff 或报告 `/data` 权限错误

**现象：** Pod 无法进入 Ready、反复重启、无法打开 `/data/overload.db`，或日志出现 `SQLITE_CANTOPEN` 或 `EACCES`。

**原因与处理：** 容器以 UID/GID `1000` 和只读根文件系统运行，并在 `/data` 下写入 SQLite 与缓存。确认 `vn-data` PVC 为 `Bound`、StatefulSet 使用 `fsGroup: 1000` 与 `OnRootMismatch`，且挂载到 `/opt/overload/entrypoint.sh` 的 ConfigMap 存在：

```bash
kubectl -n <namespace> get pvc,configmap,pod | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
```

卷属主异常时删除 Pod，让 Kubernetes 重新应用 `fsGroup`，或恢复为干净声明。`DATABASE_URL` 应保持模板的 `/data/overload.db` 绝对路径。

### 首次用户注册已关闭或管理员无法登录

**现象：** `/register` 返回 HTTP `403 Registration is closed`，`/api/v1/auth/registration-open` 显示 `open:false`，或唯一管理员遗失密码。

**原因与处理：** Overload 将首个注册账号设为管理员，并立即关闭公共注册。请使用该账号登录，再进入 **Settings → Users (Admin)** 创建用户或临时重新开启注册。系统没有默认凭据、环境变量注入管理员密码或邮件重置路由。管理员可以重置其他用户密码，修改后该用户现有会话立即失效。请保护管理员密码并保留数据库备份。唯一管理员被锁定时，可从备份恢复数据库，或在副本上重新部署后再重置账号。

### Pod 被 OOMKilled 或启动与操作出现 CPU 节流

**现象：** 重启次数增加、事件显示 `OOMKilled` 或退出码 `137`、API 操作超时，或 cgroup 指标显示大量 CFS 节流。

**原因与处理：** 冷启动会执行 Prisma 迁移并初始化 881 个动作，API 使用 Argon2 进行密码哈希。`500m` 与 `1` CPU 未满足冷启动 CPU 余量规则；`2` CPU 在一次重复运行中的首个启动均值达到 `1.537` 核。请使用经验证的 `3` CPU / `128Mi` 档，并在大量导入或高并发会话时把内存提高到 `256Mi` 或 `512Mi`：

```bash
kubectl -n <namespace> top pod <app-name>-0
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c \
  'cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.current; cat /sys/fs/cgroup/memory.events'
```

### API 或 MCP 返回 HTTP 401

**现象：** `/api/v1/auth/me` 或 `/mcp` 返回 HTTP `401`，或 Claude 提示 MCP 服务未授权。

**原因与处理：** API 与 MCP 需要 **Settings → API Keys** 创建的按用户隔离密钥，并通过 `Authorization: Bearer ovl_...` 发送。浏览器 Cookie 用于网页界面，`/mcp` 要求 API Key 认证。确认请求头、密钥值和客户端配置。MCP 端点还需要 `Accept: application/json, text/event-stream`，缺少 Accept 头会返回 HTTP `406`。管理员修改用户密码或轮换 `SESSION_SECRET` 后，现有会话会失效。

### 滚动更新后公网 URL 短暂返回 HTTP 503

**现象：** StatefulSet 重启后的首次请求返回 HTTP `503`，随后请求恢复 `200`。

**原因与处理：** 替换 Pod 后，Kubernetes Service 端点与 Ingress 上游需要短暂时间收敛。确认 Pod 已 Ready 且 Service 存在端点，然后重试：

```bash
kubectl -n <namespace> get pod,svc,endpoints | grep <app-name>
curl -i "https://<app-host>.<Sealos domain>/api/v1/health"
```

持续返回 `503` 通常意味着 Pod 启动失败、Service 选择器不匹配或 Ingress 后端异常，需要进一步检查。

### 删除 Instance 后仍遗留 PVC

**现象：** StatefulSet、Pod、Service、Ingress 与 App 已删除，但命名空间仍保留 `vn-data-<app-name>-0`。

**原因与处理：** StatefulSet 的 `volumeClaimTemplates` 不会随工作负载自动删除。先备份 `/data/overload.db`，确认准确的 PVC 名称和应用归属，再在不再需要数据时显式删除该声明。

### 日志中出现预期启动告警

**现象：** 日志包含 Prisma 关于 `package.json#prisma` 配置字段的提示，或其他常规迁移与初始化提示。

**原因与处理：** 镜像在 `migrate deploy` 阶段会打印 Prisma 配置弃用告警，同时迁移与初始化均正常完成。重复未捕获异常、`SQLITE_CANTOPEN`、`EACCES`、`OOMKilled`、探针失败和 HTTP `5xx` 响应才需要处理。

更多帮助请参阅 [Overload README](https://github.com/eng1n88r/overload/blob/v0.7.0/README.md)、[GitHub Issues](https://github.com/eng1n88r/overload/issues) 与 [Sealos 文档](https://sealos.io/docs)。

## 许可证

Overload 采用 [MIT License](https://github.com/eng1n88r/overload/blob/v0.7.0/LICENSE)。Copyright (c) 2026 Viktar Hushchynski。本 Sealos 模板遵循 `labring-actions/templates` 仓库许可证；第三方库与容器基础镜像保留各自许可证。
