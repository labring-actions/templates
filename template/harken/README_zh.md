# 在 Sealos 上部署和托管 Harken

Harken 是一款自托管社交聆听仪表板，可跨公共来源追踪关键词与品牌、在本地分析情感、聚类反复出现的主题，并将每条提及保存到 SQLite。本 Sealos 模板将固定摘要的 `0.1.0` 镜像作为加固的单副本 StatefulSet 运行，通过 HTTP Basic 认证保护公网 HTTPS 仪表板，并将数据库持久化到 `1Gi` ReadWriteOnce 卷。

![Harken GitHub 仓库](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/harken/website-screenshot.webp)

## 关于 Harken 托管

Harken 为托管品牌监测服务提供了本地优先的替代方案。它把多个社交与开发者来源的结果规范化为统一提及结构，按内容哈希去重，通过透明的本地词典分析器评估情感，并按共享词项把提及聚类为主题，全程无需 API Key、模型下载或外部 AI 服务。仪表板可把相关关键词组合成项目，执行增量扫描或三页历史回填，按情感与来源筛选提及，并通过 `/health` 和 Prometheus 格式的 `/metrics` 暴露运行状态。

上游没有独立官网，项目文档位于 GitHub 仓库，因此 `spec.url` 指向 `https://github.com/VladUZH/harken`。模板镜像基于提交 `d0710a427dbbe712594ef3a6c25112e1d14cc027` 的官方 `Dockerfile` 构建，并固定为 `ghcr.io/yangchuansheng/harken:0.1.0@sha256:5d86bdba33feddeb2bd489523198b8e1e4ef913681f36a67d02ad605a74597c1`。一个 StatefulSet 以非 root UID/GID `65532` 运行 Harken，一个 ClusterIP Service 将端口 `80` 转发到容器端口 `8042`，一条 TLS Ingress 发布 `/`，一个 App 入口链接到生成的 HTTPS 地址，一个 `volumeClaimTemplates` 卷保存 `/data/harken.db`。

2026-12-22 的线上验证在 Sealos `ns-pt2kqczm` 中使用最终模板全新部署完成。公网 `/health` 返回 `200` 与 `{"status":"ok","database":"ok"}`；未认证访问 `/`、`/metrics` 和缺失静态路径均返回 `401` 与 Basic 认证挑战；携带认证访问 `/`、`/api/summary`、`/api/mentions`、`/metrics` 与 `/static/app.js` 返回 `200`；认证访问不存在的静态资源返回 `404`。在浏览器流程中，创建 `Sealos QA Harken` 项目并在 Hacker News 扫描 `kubernetes` 返回 49 条提及，再扫描 `sealos` 新增 22 条提及，测试视图中的情感筛选返回 `positive` 27 条、`negative` 7 条、`all` 49 条。替换 Pod 后，SQLite 中的 71 条提及全部保留。

测试命名空间无法访问 Bluesky API：适配器记录 `[Errno 101] Network is unreachable`，重试两次后允许 Hacker News 扫描继续完成。这验证了上游的隔离行为：单个来源失败不会取消其他来源。在这种网络环境下，Hacker News 抓取、项目创建、情感筛选、指标、日志、凭据认证以及 Pod 替换后的持久化均正常工作。如需完整的跨来源覆盖，请放通到 Bluesky 的出站 HTTPS。

## 常见使用场景

- **品牌与产品监测**：跨公共讨论追踪公司、发布版本或产品名称，审查用户称赞、质疑或批评的内容。
- **开源维护者反馈收集**：跟踪仓库或项目关键词，识别反复出现的文档与兼容性主题，并发现需要回应的负面提及。
- **竞品与发布调研**：在发布窗口内把多个相关关键词组合到一个项目，对比提及量、来源分布与净情感。
- **缺陷与问题报告发现**：使用增量扫描与历史回填捕获公开缺陷报告、迁移问题和尚未回答的支持提问。
- **本地研究与报告**：把完整 SQLite 数据集保留在自有基础设施中，导出提及供离线分析，并从自有监控栈查询 Prometheus 指标。

## Harken 托管依赖

- 位于 `linux/amd64` 节点上的 Sealos 命名空间，可容纳一个单副本 StatefulSet、一个 ClusterIP Service、一条 TLS Ingress、一个 App 入口和一个 `1Gi` ReadWriteOnce PVC。已验证规格为请求 `200m` CPU 与 `12Mi` 内存，限制为 `2` CPU 与 `128Mi` 内存。
- 命名空间默认的 `openebs-backup` StorageClass，或模板中配置的兼容替代存储类。StatefulSet 卷声明名为 `vn-data`，生成后的 PVC 为 `vn-data-<app-name>-0`。
- 两个必填部署输入：`harken_auth_username` 与 `harken_auth_password`。由于 Basic 认证保护除 `/health` 外的全部路由，请使用较长的唯一密码。模板不提供默认凭据，也不创建独立 Secret 资源。
- 到 `hn.algolia.com` 的 Hacker News 出站 HTTPS，以及到公开 Bluesky AppView 端点的出站 HTTPS。如果 Bluesky 出站被阻断，Harken 会重试该来源并继续使用 Hacker News；其他已配置来源也会独立运行。
- 针对 Reddit、Mastodon、RSS、Stack Overflow、X、YouTube、webhook 告警、SMTP 邮件、Anthropic、OpenAI 或 Ollama 等可选上游集成的出站网络。本模板保持这些可选集成为未配置状态。
- 用于访问仪表板与原生 HTTP Basic 认证弹窗的现代浏览器，或用于检查健康、API 和指标的 `curl`。
- 当 `/metrics` 需要接入集群监控栈时，可选 Prometheus 或兼容抓取器。指标端点使用相同的 Basic 凭据。

### 部署依赖

- [Harken GitHub 仓库](https://github.com/VladUZH/harken) — 官方源代码、文档、发布版本、Issue 与许可证。
- [Harken README](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/README.md) — 产品概览、来源配置、CLI、认证模式、告警、导出和备份命令。
- [官方 Dockerfile](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/Dockerfile) — Python 3.13 slim 构建、`/data` 布局、非 root 用户、健康检查与端口 `8042`。
- [官方 Docker Compose 文件](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/compose.yml) — 单服务参考配置，包含命名 `/data` 卷和仅回环端口绑定。
- [环境变量示例](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/.env.example) — 来源凭据、告警阈值、SMTP、认证、日志与可选 LLM 设置。
- [Python 项目元数据](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/pyproject.toml) — 运行时依赖、Python 版本要求、入口点和项目版本。
- [MIT 许可证](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/LICENSE) — Harken 的上游许可证。
- [Harken GitHub Issues](https://github.com/VladUZH/harken/issues) — 上游缺陷报告与支持。
- [Sealos 文档](https://sealos.io/docs) — App Store、Canvas、Kubernetes、网络、存储与资源操作。

## 实现细节

**架构组件：**

- **Template CR（`Template/harken`）**：声明 Harken 标题、`https://github.com/VladUZH/harken` 项目地址与仓库、作者 `VladUZH`、双语描述与 README 链接、PNG 图标、网站截图、`monitor` 分类、生成的 `app_name` 与 `app_host`，以及两个必填 Basic 认证输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}` 和 30 秒终止宽限期。
- **应用容器（`${{ defaults.app_name }}`）**：运行来自官方 Dockerfile 的固定摘要 Harken 镜像，执行 `harken serve --host 0.0.0.0 --port 8042`，监听命名端口 `http`（`8042`），提供 FastAPI 仪表板、JSON API、`/health` 与 `/metrics`。
- **持久卷声明模板（`vn-data`）**：在 `openebs-backup` 上请求 `1Gi` `ReadWriteOnce` 存储，挂载到 `/data`，生成 PVC `vn-data-<app-name>-0`。SQLite 把每条查询、项目、提及、来源游标、告警状态和运行计数器保存在 `/data/harken.db`。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 TCP 端口 `80`，并转发到容器端口 `http`（`8042`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：使用 TLS Secret `${{ SEALOS_CERT_SECRET_NAME }}` 发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，启用 HTTP 到 HTTPS 重定向、300 秒代理读写超时、64k 代理缓冲，以及 JavaScript、CSS、GIF、JPEG 和 PNG 资源的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Harken` 的 `link` 类型 App，使用 `displayType: normal`、生成的 HTTPS 地址和模板图标。
- **运行时清单**：一个 StatefulSet、一个应用容器、一个 `volumeClaimTemplates` 条目、一个 PVC、一个 ClusterIP Service、一条 TLS Ingress 和一个 App 入口。模板不创建 ConfigMap、Secret、Job、CronJob、边车容器、数据库集群、缓存、ObjectStorageBucket 或 HorizontalPodAutoscaler。

**配置：**

- **镜像与来源**：`ghcr.io/yangchuansheng/harken:0.1.0@sha256:5d86bdba33feddeb2bd489523198b8e1e4ef913681f36a67d02ad605a74597c1`，`imagePullPolicy: IfNotPresent`。该摘要基于 `VladUZH/harken` 提交 `d0710a427dbbe712594ef3a6c25112e1d14cc027`（`0.1.0`）的官方 Dockerfile 构建，使用 Python 3.13 slim。
- **生成名称**：`app_name` 与 `app_host` 均默认为 `harken-${{ random(8) }}`。StatefulSet、Service、Ingress、App 和 PVC 前缀均跟随 `${{ defaults.app_name }}`；公网主机为 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **部署输入**：`harken_auth_username` 与 `harken_auth_password` 是无默认值的必填字符串。它们写入 `HARKEN_AUTH_USERNAME` 与 `HARKEN_AUTH_PASSWORD`，供 HTTP Basic 中间件保护除 `/health` 外的全部路由。请把这些值视为管理员凭据，并限制命名空间读取权限。
- **认证行为**：`HARKEN_AUTH_MODE=basic` 使模板成为单凭据远程部署。未认证请求返回 HTTP `401` 与 `WWW-Authenticate: Basic realm="Harken", charset="UTF-8"`。模板未启用上游多用户账户模式或登录页，也不会创建注册入口或默认用户。Basic 凭据在浏览器与 Sealos Ingress 之间始终位于 TLS 内。
- **存储设置**：`HARKEN_DB=/data/harken.db`、`HOME=/data` 和 `TMPDIR=/data` 将所有可变状态保留在 PVC 内。容器根文件系统为只读，Pod 以非 root UID/GID `65532:65532` 运行，使用 `fsGroup: 65532` 与 `fsGroupChangePolicy: OnRootMismatch`。启动、就绪和存活探针在命名端口 `http` 上调用 `GET /health`；`/health` 会打开 SQLite 并执行读写检查。
- **启用的来源**：`HARKEN_SOURCES=hackernews,bluesky` 选择这两个无需凭据的来源。Hacker News 使用公开 Algolia API，Bluesky 使用公开 AT Protocol AppView 搜索。应用默认每次每来源限制 `50` 条，保持两次重试和 `1.0` 秒初始指数退避（`HARKEN_RETRIES` 与 `HARKEN_RETRY_BACKOFF` 默认值）。
- **情感与主题**：模板保持 `HARKEN_SENTIMENT_ANALYZER=lexicon` 与 `HARKEN_LLM_PROVIDER=none` 默认值。情感评分和基于 TF 的主题聚类均在本地运行，无需 API Key 或模型下载。README 介绍上游可选 LLM 与带凭据来源集成，而本模板未配置这些选项。
- **日志与时区**：`HARKEN_LOG_FORMAT=console`、`HARKEN_LOG_LEVEL=INFO`、`TZ=Asia/Shanghai`、`PYTHONUNBUFFERED=1` 和 `PYTHONDONTWRITEBYTECODE=1`。应用事件与来源重试警告输出到 Pod stdout；模板不为容器日志配置持久化。
- **公网路由与探针**：根路径 TLS Ingress 把所有路径转发到 Service 端口 `80`。已验证状态码包括 `GET /health` → `200`、未认证 `GET /` → `401`、认证 `GET /` → `200`、认证 `GET /api/summary` → `200`、认证 `GET /api/mentions` → `200`、认证 `GET /metrics` → `200`、认证 `GET /static/app.js` → `200`，以及认证访问缺失静态路径 → `404`。启动探针每 2 秒检查，超时 2 秒，失败阈值 30；就绪探针每 10 秒检查，超时 3 秒，阈值 3；存活探针每 30 秒检查，超时 3 秒，阈值 3。
- **Ingress 行为**：HTTP 请求重定向到 HTTPS。Ingress 允许最高 `32m` 请求体，设置 300 秒代理读写超时，配置 64k 请求头与代理缓冲及一个 64k 客户端请求体缓冲，并为 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 和 `.png` 响应缓存 30 天。Harken 添加 `Content-Security-Policy`、`Referrer-Policy: no-referrer`、`X-Content-Type-Options: nosniff` 和 `X-Frame-Options: DENY`；认证响应同时设置 `Cache-Control: no-store`。
- **持久化与首次启动**：空 PVC 启动时创建空 SQLite 数据库，首次扫描建立表结构并写入提及。此部署不包含演示数据集。重启或替换 Pod 会保留项目、关键词、提及与来源游标，凭据继续来自 StatefulSet 环境变量。
- **安全上下文**：Pod 设置 `runAsNonRoot: true`、UID/GID `65532`、`fsGroup: 65532`、`RuntimeDefault` seccomp、`automountServiceAccountToken: false`、`allowPrivilegeEscalation: false`、`readOnlyRootFilesystem: true`，并丢弃全部 Linux 能力。唯一可写挂载为 `/data`。
- **可选上游功能**：Harken 还支持 Reddit、Mastodon、Stack Overflow、RSS、X、YouTube、webhook 与 SMTP 告警、阈值告警、多用户 RBAC 账户、JSON/CSV 导出以及在线 SQLite 备份。本模板有意把运行时环境限定为 Hacker News、Bluesky、本地词典分析和 Basic 认证。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Harken StatefulSet（`${{ defaults.app_name }}`） | 200m | 2 | 12Mi | 128Mi | `1Gi` ReadWriteOnce，挂载到 `/data`（`vn-data-<app-name>-0`），保存 `/data/harken.db` |

2026-12-22 的资源调优使用全新 Pod 滚动更新、两轮代表性仪表板与 API 操作以及容器 cgroup 采样。`500m` CPU 档峰值达到 `0.5222` 核（`104.45%`），采样 CFS 节流为 `42/317`（`13.25%`），累计节流为 `57/333`（`17.12%`），因此在余量与节流两项均不合格。`1` CPU 档峰值为 `0.9070` 核（`90.70%`），超过 `70%` 余量上限。最终 `2` CPU / `128Mi` 配置搭配 `200m` / `12Mi` 请求，在 `3.11` 秒内完成冷启动，`3.22` 秒时返回 HTTP `200`，CPU 峰值为 `0.7750` 核（`38.75%`），Ready 后保持不高于 `0.0462` 核（`2.31%`），记录 `0/319` 次采样与 `0/337` 次累计 CFS 节流，内存峰值为 `57.97Mi`，在 `64.64` 秒内通过全部 16 项操作，零 OOM Kill、零重启和零就绪抖动。`12Mi` 内存请求遵循 Sealos 阶梯中 `128Mi` 最低内存档对应的值。

## 为什么在 Sealos 上部署 Harken？

- **一键受保护仪表板**：通过一份模板创建 StatefulSet、PVC、Service、TLS Ingress 和 App 卡片，要求填写 Basic 凭据并生成 HTTPS 命名。
- **本地数据持久化**：把项目、提及、来源游标和指标保存在独立 PVC 上的 SQLite 中，Pod 替换后继续保留。
- **公网 HTTPS 与认证**：由 Sealos Ingress 终止 TLS，并对除 `/health` 外的全部应用路由执行 HTTP Basic 认证。
- **零密钥分析**：无需模型下载或第三方 AI 账户，即可运行 Hacker News、Bluesky 采集、词典情感评分和主题聚类。
- **Kubernetes 运维**：通过 Canvas、`kubectl` 和 Sealos AI 对话检查 StatefulSet、Pod、PVC、Ingress、日志、事件与资源使用。
- **指标可接入**：使用相同 Basic 凭据从 `/metrics` 抓取 Prometheus 格式的提及、查询、告警、来源扫描、重试、错误、页面与延迟计数器。
- **按量付费控制**：随着提及量和扫描频率增长，在已验证的资源卡片上调整 CPU 与内存。
- **开源可控**：在自有基础设施上运行 MIT 许可应用，并按需扩展 StatefulSet 环境变量以接入更多上游来源、告警或 LLM 提供方。

## 部署指南

1. 打开 [Harken 模板](https://sealos.io/products/app-store/harken) 并点击 **Deploy Now**。
2. 保留或自定义自动生成的 `app_name` 与 `app_host`。为 `harken_auth_username` 和 `harken_auth_password` 输入用户名与较长的唯一密码。拉取固定镜像、格式化 `1Gi` 卷并通过启动探针通常需要 2-3 分钟。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`、Pod 为 `Running` 且重启次数为零、PVC `vn-data-<app-name>-0` 为 `Bound`，并确认 Service、Ingress 与 App 入口均已创建。
4. 检查已部署资源与公网入口：

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=100
BASE="https://<app-host>.<Sealos domain>"
```

启动日志显示 `HTTP Basic authentication is enabled` 和 `Harken dashboard → http://0.0.0.0:8042`。确认公网健康端点和认证门槛：

```bash
curl -sS "$BASE/health"
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/"
```

预期响应依次为 `{"status":"ok","database":"ok"}` 与 HTTP `200`，以及未认证仪表板的 HTTP `401`。
5. 在浏览器打开 App 卡片或 `$BASE/`。由于模板使用 HTTP Basic 认证，浏览器会显示原生登录对话框。本模板不渲染应用内登录表单。输入部署时设置的 `harken_auth_username` 与 `harken_auth_password`。
6. 认证后仪表板显示 **Nothing tracked yet**。在项目面板创建例如 `Sealos QA Harken` 的项目。在扫描面板输入 `sealos` 等关键词，保持 **Hacker News** 与 **Bluesky** 选中并点击 **scan latest**。需要更早历史时点击 **backfill 3 pages**。
7. 等待扫描状态结束。Hacker News 提及会出现在仪表板中，带来源徽章、作者、分数、相对时间、情感标签、主题标签和来源链接。使用 **all**、**positive**、**neutral**、**negative** 或来源筛选标签过滤信息流。
8. 使用相同凭据验证指标与 API：

```bash
curl -sS -u "$HARKEN_USER:$HARKEN_PASS" "$BASE/metrics" | head -40
curl -sS -u "$HARKEN_USER:$HARKEN_PASS" "$BASE/api/summary" | head -c 400
printf '\n'
curl -sS -u "$HARKEN_USER:$HARKEN_PASS" -o /dev/null -w '%{http_code}\n' \
  "$BASE/static/unique-missing-harken-asset.css"
```

指标端点返回 Prometheus 文本，汇总端点返回 JSON，缺失资源检查在认证后返回 HTTP `404`。
9. 通过替换 Pod 验证持久化，并确认项目与提及仍然存在：

```bash
kubectl -n <namespace> delete pod <app-name>-0
kubectl -n <namespace> rollout status statefulset/<app-name> --timeout=120s
```

替换后的 Pod 达到 Ready 后，重新加载仪表板，确认同一项目、关键词和提及数仍保存在绑定 PVC 的 `/data/harken.db` 中。
10. 使用结束后删除 Sealos Instance，并显式删除保留的 PVC：

```bash
kubectl -n <namespace> delete pvc vn-data-<app-name>-0
```

StatefulSet、Pod、Service、Ingress 与 App 入口会随 Instance 一并删除。当不再需要已保存的 SQLite 数据时，需显式删除卷声明。

## 访问 Harken 与首次登录

公网入口为 `https://<app-host>.<Sealos domain>/`。Harken 对除 `/health` 外的全部路由要求 HTTP Basic 认证。用户名和密码直接来自两个必填部署输入 `harken_auth_username` 与 `harken_auth_password`。模板不创建默认账户、注册页或自动生成的密码。

1. 通过 HTTPS 打开 App 卡片或公网 URL。浏览器会在渲染仪表板前要求输入用户名和密码。
2. 输入部署时设置的准确用户名与密码。认证请求返回 HTTP `200`；错误或缺失凭据返回 HTTP `401` 与 `Basic realm="Harken"` 挑战。
3. 在 **projects** 面板创建项目，然后输入关键词并选择已启用的来源复选框。点击 **scan latest** 执行增量追赶，或点击 **backfill 3 pages** 将更早页面写入同一 SQLite 数据库。
4. 查看顶部指标中的总提及数、净情感、正面/中性/负面分段、来源计数、活跃天数和提及量历史。在 **what people keep raising** 下方检查主题条。
5. 使用 **mentions** 信息流上方的主题与来源标签缩小结果范围，再点击 **view source ↗** 查看原始帖子。
6. 脚本检查时用 `curl -u` 传入相同凭据；监控抓取时以 Basic 认证访问 `/metrics` 并解析 `harken_*` 指标序列。

Basic 模式下 Harken 不提供应用内密码找回流程。轮换凭据时，使用新输入重新部署模板，或更新 StatefulSet 上的 `HARKEN_AUTH_USERNAME` 与 `HARKEN_AUTH_PASSWORD`，再滚动更新 Pod 并验证新凭据。由于替换后的凭据保存在 StatefulSet 中，限制对 StatefulSet 对象和 Pod 环境的访问十分重要。

线上验证确认了 Basic 认证、浏览器仪表板、项目创建、关键词扫描、情感筛选、API 分页、指标以及 Pod 替换后的持久化。在测试命名空间中，Bluesky 返回 `[Errno 101] Network is unreachable`；Harken 重试两次、记录警告后继续完成 Hacker News 抓取。如果没有出现 Bluesky 提及，请先检查 Pod 日志中的 `api.bsky.app` 及相关 Bluesky 端点出站网络限制，再决定是否修改模板。

## 数据、备份与恢复

Harken 将所有可变状态保存在 PVC `vn-data-<app-name>-0` 的 `/data/harken.db` 中。数据库包含已追踪关键词、项目、规范化提及、防重复哈希、每来源游标、告警投递状态和持久化运行计数器。容器日志属于临时数据，其保留时间取决于集群日志栈。

上游 CLI 提供在线 SQLite 备份与可移植导出。在运行中的 Pod 内执行命令，此时 `/data` 已挂载：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -c \
  'harken backup /data/harken-backup-$(date +%Y%m%d%H%M%S).db'
kubectl -n <namespace> exec statefulset/<app-name> -- \
  harken export --format csv --output /data/all-mentions.csv
```

如需文件级复制，先把 StatefulSet 缩容到零或暂停应用写入，再从卷复制并校验 SQLite 文件，最后把文件恢复到替换 Pod 中所有者为 UID/GID `65532` 的 `/data/harken.db`。不要在 Harken 正在提供请求时覆盖活动数据库。

删除 Instance 会移除 StatefulSet 与 Pod，但生成的 PVC 会保留到手动删除为止。请把删除 PVC 视为永久数据删除。升级镜像前先执行在线备份；滚动更新后确认 `/health` 报告 `database: ok`，检查 Pod 日志中的迁移错误，并确认已有项目与提及数仍可见。

## 扩缩容

本模板固定运行一个 StatefulSet 副本。`deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 注解反映其数据模型：SQLite 是位于 `ReadWriteOnce` 卷上的本地单写入数据库，让多个 Harken Pod 使用独立卷会产生数据分叉。水平 Pod 自动扩缩容和多副本扇出不属于本模板模型。请使用一个稳定实例，并按所需节奏安排扫描。

资源调优采用垂直方式。打开 Canvas，选择 Harken StatefulSet 资源卡片，当更大的提及历史、频繁扫描或更多上游来源增加负载时提高 CPU 或内存。保持请求值符合 Sealos 资源阶梯。已验证下限为 `2` CPU / `128Mi` 限制与 `200m` / `12Mi` 请求；`500m` 与 `1` CPU 档在实测冷启动余量上不合格。只有在重新执行全新滚动 cgroup 测试并确认 CPU 低于 `70%`、CFS 节流低于 `10%`、零 OOM Kill 且稳定至少 60 秒后，才降低限制。

存储增长时监控 `1Gi` PVC 上的 SQLite 文件大小与剩余空间。如果数据集需要更大容量，请准备更大的卷，将 Harken 放到新卷上，恢复最新已验证备份，并在删除旧声明前确认行数。由于卷为 `ReadWriteOnce`，应把 Pod 调度到命名空间存储拓扑内可挂载该卷的节点。更改镜像标签、资源限制或存储类前，先备份数据库。

## 故障排查

### 浏览器持续要求用户名密码或返回 401

**症状：** 浏览器反复弹出原生 Basic 认证对话框，`curl` 返回 `401` 与 `WWW-Authenticate: Basic realm="Harken"`，或仪表板始终无法加载。

**原因与修复：** 请求缺少凭据，或输入值与 `harken_auth_username`、`harken_auth_password` 不一致。确认用户名大小写与密码准确，用 `curl` 时传入 `-u`，并始终使用 HTTPS URL。如果在 StatefulSet 中修改了凭据，请等待替换 Pod 达到 Ready。Basic 模式没有应用内重置入口；通过新输入重新部署，或更新 StatefulSet 环境变量并滚动 Pod 来轮换凭据。

### Pod 持续 Pending 或 PVC 无法绑定

**症状：** Pod 保持 `Pending`，事件提示 PersistentVolumeClaim 未绑定，或 `vn-data-<app-name>-0` 始终为 `Pending`。

**原因与修复：** 检查命名空间存储配额、节点容量和模板指定的 `StorageClass`。运行 `kubectl -n <namespace> describe pvc vn-data-<app-name>-0` 与 `kubectl -n <namespace> get events --sort-by=.lastTimestamp`。每个实例都需要一个 `1Gi` 已绑定卷才能启动 StatefulSet。仅在确认旧 PVC 属于已废弃部署后删除，然后重新部署。

### 公网 URL 返回 502、503 或 504

**症状：** Ingress 主机可解析，但浏览器或 `curl` 返回网关错误或超时。

**原因与修复：** 确认 Pod 为 `1/1 Running`，Service 有 Endpoints，Ingress 指向 Service 端口 `80`。运行 `kubectl -n <namespace> get pod,endpoints,service,ingress | grep <app-name>` 与 `kubectl -n <namespace> logs statefulset/<app-name> --tail=200`。检查容器是否监听 `8042` 且探针通过。如果内存被降到已验证配置以下，请恢复 `128Mi`，并在 `kubectl describe pod` 中查找 `OOMKilled`。

### Bluesky 提及缺失或日志显示网络不可达

**症状：** Hacker News 返回结果，而 Bluesky 结果为零，Pod 日志包含 `[Errno 101] Network is unreachable` 或 Bluesky 重试警告。

**原因与修复：** 集群命名空间无法访问 Bluesky API 端点。Harken 默认对网络失败重试两次，记录失败后继续采集其他来源。请从命名空间放通到公开 Bluesky AppView API 的出站 HTTPS，然后重新扫描。如果网络策略禁止该出站，请仅使用 Hacker News，并把 Bluesky 缺失视为环境限制。

### 扫描缓慢、CPU 节流升高或内存接近上限

**症状：** 扫描请求耗时增加，`kubectl top pod` 接近 `128Mi`，容器 `cpu.stat` 显示反复节流，或 Pod 因 `OOMKilled` 重启。

**原因与修复：** 已验证的 `2` CPU / `128Mi` 配置覆盖了实测提及量下的两轮扫描与 HTTP 操作。更大的 SQLite 数据集或频繁并发扫描可能需要更多内存或 CPU。通过 Canvas 资源卡片按 Sealos 阶梯提高限制，然后用全新 Pod 重新测试。限制变化时同步调整 `200m` / `12Mi` 请求，使调度与配额估算保持一致。

### 删除部署后提及或项目消失

**症状：** 删除旧实例后公网 URL 改变或重置，或新部署显示 **Nothing tracked yet**。

**原因与修复：** 删除 Instance 会移除 StatefulSet 与 Pod；SQLite 文件仅在该实例 PVC 存在期间保留。新生成的 `app_name` 使用新 PVC 与空数据库。若要恢复访问，用兼容 StatefulSet 重新挂载原始 `vn-data-<old-app-name>-0` 声明，或把最新 `harken backup` 文件恢复到 `/data/harken.db`。不要假设删除并重建 Instance 会复用旧存储。

### 指标或日志没有显示预期活动

**症状：** `/metrics` 返回 `401`，或扫描后 Pod 日志只包含启动行。

**原因与修复：** `/metrics` 要求与仪表板相同的 Basic 凭据。使用 `curl -u` 或为 Prometheus 配置 Basic 认证。Harken 默认控制台日志记录启动与警告事件；HTTP 访问行可能不出现，因此请通过仪表板、`/api/summary`、`/api/mentions` 和持久化的 `harken_source_scans_total` 指标验证扫描。仅在临时诊断时把 `HARKEN_LOG_LEVEL` 调到 `DEBUG`，排查后恢复。

更多上游支持请查看 [Harken README](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/README.md)、[Harken Issues](https://github.com/VladUZH/harken/issues) 和 [Sealos 文档](https://sealos.io/docs)。

## 许可证

Harken 采用 [MIT 许可证](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/LICENSE)。容器镜像包含 Python 3.13、FastAPI、Uvicorn、HTTPX、Feedparser、Jinja2、Typer、Rich、Pydantic 及其他 Python 包，它们分别遵循各自许可证。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
