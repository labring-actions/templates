# 在 Sealos 上部署和托管 Canonry

Canonry 是面向 AI 可见性、SEO 调研和 Agent Readiness 的自托管工作台，用于追踪品牌在 AI 回答中的提及、来源引用、竞品差距以及网站对 AI 爬虫的就绪度。本 Sealos 模板以加固的单副本 StatefulSet 运行固定摘要的生产镜像，将 SQLite 数据和自动生成的配置持久化到 `1Gi` ReadWriteOnce 卷，通过 TLS Ingress 发布公网 HTTPS 控制台，并初始化随机根 API Key 供首次设置使用。

![Canonry 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/canonry/website-screenshot.webp)

## 关于 Canonry 托管

Canonry 将 AI 回答监测、技术型 Agent Readiness 审计、SEO 调研以及一套共享 REST API 集成在一起，控制台、CLI、MCP 服务器和内置 Aero 分析器共用这套 API。AI Visibility 分别衡量 AI 回答是否提及品牌、引用来源是否链接到品牌域名，按回答引擎比较竞品，并保留原始回答证据供复核。Agent Readiness 抓取公开网站，检查爬虫访问、结构化数据、`llms.txt`、可提取内容和内链问题，无需任何模型提供方密钥即可使用。运维人员按需配置后，还可接入 Google Search Console、Bing Webmaster Tools、Google Analytics 4、服务器流量、广告、WordPress、DataForSEO 等外部数据源。

Canonry 是单租户部署：一个实例服务一个运维人员或团队，互不相关的团队应各自部署独立实例。上游产品官网为 `https://canonry.ai`，源码仓库为 `https://github.com/Canonry/canonry`。本模板使用镜像 `ghcr.io/yangchuansheng/canonry:7.201.2-05b5d8b@sha256:e0664d94c61ea51e02b1e7176a441682aaccd4433a69913a58e5df6316b5658b`，基于提交 `05b5d8becc9d3265376c0e1043639d1412e877b5` 和 Node 26.12.1 构建。服务监听 `4100` 端口，以非 root UID/GID `1000:1000` 运行。

默认拓扑无需外部数据库、Redis 或对象存储。init 容器执行 `canonry bootstrap`，创建 `/data/canonry/config.yaml` 与 `/data/canonry/data.db`，将生成的公网地址写入 `publicUrl`，并写入随机根 API Key。2026-12-22 在 Sealos 命名空间 `ns-pt2kqczm` 的线上验证在最终的 `3` CPU / `512Mi` 规格下完成了首次密码设置、密码登录、项目创建与更新、Agent Readiness 扫描、抓取结果回读以及全新 Pod 替换。抓取获取 `100` 个页面，记录 `3,801` 条内链，耗时 `50.53` 秒，聚合得分为 `83`；Pod 替换后项目与抓取证据仍然保留。

## 常见使用场景

- **AI 搜索可见性监测**：追踪 ChatGPT、Claude、Gemini、Perplexity、OpenRouter、搜索回答服务或本地模型是否提及品牌并引用品牌域名，按查询和引擎比较竞品。
- **Agent Readiness 与技术型 AEO 审计**：抓取公开站点，发现爬虫可达性、结构化数据、`llms.txt`、内容可提取性和内链问题，无需消耗模型提供方额度。
- **自托管 SEO 运维工作台**：将项目、查询追踪、抓取证据、网站问题与分析结果保存在自有命名空间的持久卷中，通过独立公网域名访问。
- **智能体驱动的研究与报告**：通过 REST API、CLI 或 MCP 工具接入编码智能体与自动化流程，在受控凭据下读取已保存证据、提出修复建议并重新运行检查。
- **私有单团队部署**：为单一品牌组合或代理团队运行一个实例，使用自动生成的根 API Key、控制台密码、SQLite 持久化和零外部数据库依赖。

## Canonry 托管依赖

- 一个具备 `linux/amd64` 节点的 Sealos 命名空间，可容纳一个单副本 StatefulSet、一个 ClusterIP Service、一条 TLS Ingress、一个 App 入口、一个 ConfigMap 和一个 `1Gi` ReadWriteOnce PVC。已验证规格为主容器请求 `300m` CPU / `51Mi` 内存、限制 `3` CPU / `512Mi` 内存，init 容器请求 `50m` CPU / `12Mi` 内存、限制 `500m` CPU / `128Mi` 内存。
- 命名空间中的 `openebs-backup` StorageClass 或兼容替代品。StatefulSet 的卷声明模板名为 `vn-datavn-canonry`，生成 PVC `vn-datavn-canonry-<app-name>-0`，挂载到 `/data/canonry`。
- 用于 Agent Readiness 抓取目标公开站点的出站 HTTPS 访问，以及之后接入模型提供方、搜索服务或分析集成所需的网络访问。核心控制台、项目、SQLite 和 Agent Readiness 功能无需外部 API Key。
- 支持 JavaScript 的现代浏览器。公网 HTTPS 由 Sealos Ingress 使用 `${{ SEALOS_CERT_SECRET_NAME }}` 终止 TLS。
- 面向 AI Visibility、调研、SEO 数据、广告、分析、邮件或发布集成的可选提供方凭据。模板不预置提供方密钥，可在控制台 Settings 或 Pod 内的 `node /app/bin/canonry.mjs settings provider` 命令中配置。
- 读取或更新 `1Gi` PVC、以及在 Pod 内读取随机根 API Key 或重置控制台密码所需的 Kubernetes 访问权限。

### 部署依赖

- [Canonry 官方网站](https://canonry.ai) — 产品概览、托管服务信息与文档入口。
- [Canonry GitHub 仓库](https://github.com/Canonry/canonry) — 源码、发布版本、Issue 与平台文档。
- [Canonry README](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/README.md) — 功能说明、支持的引擎、提供方配置、CLI 示例与 Agent Readiness 工作流。
- [官方 Dockerfile](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/Dockerfile) — Node 26.12.1 构建、生产打包、`/data/canonry` 默认路径、端口 `4100` 与健康检查。
- [部署指南](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/docs/deployment.md) — Docker 部署、反向代理要求、首次密码规则与 `CANONRY_CONFIG_DIR`。
- [架构指南](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/docs/architecture.md) — 控制台、调度器、作业执行器、Aero、提供方适配器与 SQLite 存储。
- [CLI 参考](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/skills/canonry/references/canonry-cli.md) — 项目、Agent Readiness、提供方、计划任务与 API Key 命令。
- [MCP 指南](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/docs/mcp.md) — 连接 Claude Code、Codex 及其他 MCP 客户端到 Canonry 实例的方式。
- [MIT 许可证](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/LICENSE) — Canonry 上游许可证。
- [Canonry Issue](https://github.com/Canonry/canonry/issues) — 上游缺陷、功能请求与支持。
- [Sealos 文档](https://sealos.io/docs) — App Store、Canvas、Kubernetes、网络、存储与资源操作。

## 实现细节

**架构组件：**

- **Template CR（`Template/canonry`）**：声明 Canonry 标题、官网、Git 仓库、作者 `Canonry`、中英文描述与 README 链接、图标、网站截图、`ai` 与 `tool` 分类、生成的 `app_name` 与 `app_host`，以及自动生成的根凭据 `canonry_api_key`。
- **引导 ConfigMap（`${{ defaults.app_name }}`）**：保存 `vn-optvn-startvn-canonry` Shell 脚本，以只读方式挂载到 init 容器的 `/opt/init-canonry/vn-optvn-startvn-canonry`。脚本在 `CANONRY_CONFIG_DIR=/data/canonry` 下运行 `node /app/bin/canonry.mjs bootstrap`，当配置中不存在 `publicUrl` 时追加 `publicUrl: https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`、30 秒优雅终止时间、`automountServiceAccountToken: false`、`runAsNonRoot: true`、UID/GID `1000:1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch` 与 `RuntimeDefault` seccomp。
- **Init 容器（`init-canonry`）**：使用同一固定镜像，运行 `/bin/sh /opt/init-canonry`。容器注入 `HOME=/data/canonry`、`CANONRY_CONFIG_DIR=/data/canonry` 与生成的 `CANONRY_API_KEY`，创建或更新 SQLite 配置，在主容器启动前成功退出，并共享持久卷。
- **应用容器（`${{ defaults.app_name }}`）**：以非 root UID/GID `1000` 运行 `node /app/bin/canonry.mjs serve --host 0.0.0.0 --port 4100`，监听命名端口 `http`（`4100`），提供控制台、REST API、调度器、作业执行器与 MCP 相关能力，并设置 `HOME=/data/canonry`、`CANONRY_CONFIG_DIR=/data/canonry`、`CANONRY_PORT=4100` 与 `CANONRY_AGENT_PROMPT_ONLY=true`。
- **持久卷声明模板（`vn-datavn-canonry`）**：在 `openebs-backup` 上请求 `1Gi` `ReadWriteOnce` 卷，挂载到 `/data/canonry`，生成 `vn-datavn-canonry-<app-name>-0`，同时保存 `/data/canonry/data.db` 与 `/data/canonry/config.yaml`。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露命名端口 `http` 的 TCP 端口 `80`，转发到容器端口 `http`（`4100`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：使用 TLS Secret `${{ SEALOS_CERT_SECRET_NAME }}` 发布 `https://<app-host>.<Sealos domain>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体上限、64k 客户端请求体与代理缓冲、64k 请求头缓冲与四个 128k 大请求头缓冲、300 秒代理读写超时，以及 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg`、`.png` 响应的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Canonry` 的 `link` App，设置 `displayType: normal`、生成的 HTTPS 地址与模板图标。
- **运行时资源清单**：一个 StatefulSet、一个 init 容器、一个主容器、一个 `volumeClaimTemplates` 条目、一个 PVC、一个 ClusterIP Service、一条 TLS Ingress、一个 ConfigMap 和一个 App 条目。模板不创建 Secret、Job、Sidecar、数据库集群、ObjectStorageBucket 或 HorizontalPodAutoscaler；生成的根 API Key 保存在 PVC 内的 `config.yaml` 中，未写入 Kubernetes Secret。

**配置：**

- **镜像与来源**：`ghcr.io/yangchuansheng/canonry:7.201.2-05b5d8b@sha256:e0664d94c61ea51e02b1e7176a441682aaccd4433a69913a58e5df6316b5658b`，`imagePullPolicy: IfNotPresent`。镜像基于 `node:26.12.1-bookworm-slim`，对应上游包版本 `7.201.2`，保留上游 `Dockerfile` 的入口、健康检查与运行时目录结构。
- **生成名称与根凭据**：`app_name` 与 `app_host` 默认均为 `canonry-${{ random(8) }}`。`canonry_api_key` 默认生成 `cnry_${{ random(32) }}`，仅作为 `CANONRY_API_KEY` 传入 init 容器，由 `bootstrap` 写入 `/data/canonry/config.yaml` 的 `apiKey`。根密钥拥有完整实例权限，应将 Template CR 与 PVC 视为敏感资源。公网地址由 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 生成，App 地址使用同一表达式。
- **运行时环境与安全**：Pod 设置 `HOME=/data/canonry`、`CANONRY_CONFIG_DIR=/data/canonry`、`CANONRY_PORT=4100` 与 `CANONRY_AGENT_PROMPT_ONLY=true`。两个容器均丢弃全部 Linux 能力并禁止提权；Pod 关闭 ServiceAccount Token 挂载，以非 root UID/GID `1000:1000` 运行，应用 `RuntimeDefault` seccomp，并为 PVC 设置 `fsGroup: 1000`。
- **首次启动行为**：PVC 为空时，`init-canonry` 运行 `node /app/bin/canonry.mjs bootstrap`，生成 `config.yaml` 与 `data.db`，创建根 API Key，然后在缺少 `publicUrl` 时追加该字段。主容器仅在 init 容器退出码为 `0` 后启动。后续 Pod 启动保持幂等并保留现有配置与数据库；实测再次启动时 init 日志为 `bootstrapped: true`、`status: unchanged` 与 `changed: false`。
- **SQLite 与配置存储**：`/data/canonry/data.db` 保存项目、Agent Readiness 抓取运行、页面、链接、发现项、设置、API Key 状态与控制台会话。`/data/canonry/config.yaml` 保存 `apiUrl`、`database`、根 `apiKey`、`publicUrl`、控制台密码哈希、提供方配置与运行时偏好。`/data/canonry` 的 `1Gi` 卷是唯一的可变应用挂载点；Node 缓存与临时请求数据位于持久数据契约之外。
- **认证与首次密码**：Canonry 绑定 `0.0.0.0` 并经 Sealos 代理访问时，首次设置表单要求输入实例根 API Key（`config.yaml` 中的 `apiKey`）以及至少 `8` 个字符的控制台密码。根密钥只用于这一次设置请求，浏览器不会保存它。之后的密码登录向 `POST /api/v1/session` 发送 `{"password":"<dashboard-password>"}`；`GET /api/v1/session` 返回当前会话认证状态。
- **密码恢复**：登录页面的 **Forgot password? Use API key** 可切换到 API Key 登录，直接打开控制台且不修改密码。若要清除已保存的控制台密码，可在 Pod 内执行 `node /app/bin/canonry.mjs dashboard reset-password`，然后重启 StatefulSet；下一次访问会显示密码创建表单，并再次要求根 API Key。共享密码浏览器会话在登录 12 小时后过期，会话本身保存在 SQLite 中并可跨 Pod 重启保留。
- **Aero 与 prompt-only 模式**：`CANONRY_AGENT_PROMPT_ONLY=true` 保留交互式 Aero 智能体入口，同时关闭 `run.completed` 后的自动唤醒，避免未配置模型提供方时在后台反复尝试 Aero。Aero、AI Visibility 与依赖提供方的调研仍需配置模型或提供方密钥；Agent Readiness 无需密钥。
- **Agent Readiness 与提供方配置**：模板刻意不提供任何提供方凭据。`init-canonry` 日志会提示 `AI Visibility needs an answer-engine provider. Agent Readiness does not.`，并显示 `providers: []`。运维人员部署后在控制台 Settings 或 Pod 内通过 `node /app/bin/canonry.mjs settings provider <name> --api-key <key>` 添加凭据；请勿将密钥写入聊天、模板文件或 Shell 历史。
- **健康探针与运行检查**：启动、就绪与存活探针均在命名端口 `http`（`4100`）上调用 `GET /health`。启动探针每 5 秒检查，超时 5 秒，失败阈值 60（最长 300 秒）；就绪探针每 10 秒检查，超时 5 秒，阈值 6；存活探针每 30 秒检查，超时 5 秒，阈值 3。线上 `/health` 返回 `{"status":"ok","service":"canonry","version":"7.201.2","mcp":{"status":"available","hosted":{"status":"unavailable","reason":"account-required"}}}`。
- **公网路由与 API**：已验证路由包括控制台与登录入口 `/`、密码登录与会话状态的 `/api/v1/session`、项目列表 `/api/v1/projects`、项目读取与更新 `/api/v1/projects/<project>`、扫描排队与历史的 `/api/v1/projects/<project>/agent-readiness/runs`，以及读取抓取证据的 `/api/v1/projects/<project>/agent-readiness/crawl`。匿名访问 `/api/v1/projects` 返回 HTTP `401`；使用根 API Key 的 Bearer 认证返回 HTTP `200`；未知路由返回 HTTP `404`。
- **Ingress 行为**：HTTP 自动重定向到 HTTPS。Ingress 允许最大 `32m` 请求体，设置 64k 客户端请求体与代理缓冲、64k 请求头缓冲与四个 128k 大请求头缓冲、300 秒代理读写超时，并对 JavaScript、CSS 与常见图片资源应用 30 天缓存。反向代理必须保留公网 `Host` 请求头；模板把生成的 `publicUrl` 写入 `config.yaml`，使 Canonry 接受该公网主机名。
- **持久化与验证**：线上验证创建了规范域名为 `canonry.ai` 的项目 `sealos-qa`，通过 `PATCH /api/v1/projects/sealos-qa` 修改显示名称，以 `maxPages: 100`、`maxDepth: 1` 执行扫描，并在 Pod 替换后确认数据保留。扫描因达到 `100` 页预算返回 `status: partial`，这是有界抓取的预期状态；Pod 替换后的回读仍显示 `pagesDiscovered: 100`、`pagesFetched: 100`、`internalLinks: 3801` 与 `aggregateScore: 83`。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Init 容器 `init-canonry` | 50m | 500m | 12Mi | 128Mi | 共享 `/data/canonry` 的 `1Gi` ReadWriteOnce 卷 |
| Canonry 主容器（`${{ defaults.app_name }}`） | 300m | 3 | 51Mi | 512Mi | `/data/canonry` 的 `1Gi` ReadWriteOnce 卷（`vn-datavn-canonry-<app-name>-0`） |

2026-12-22 的调优使用全新 Pod 滚动更新，并在一次 100 页 Agent Readiness 扫描期间采样 cgroup。`500m` CPU 档峰值 `0.5132` 核（限制的 `102.65%`），CFS 节流 `32.16%`；`1` CPU 档峰值 `0.9953` 核（`99.53%`），节流 `16.08%`；`2` CPU 档峰值 `1.2957` 核（`64.78%`），但 CFS 节流为 `85/590` 个周期（`14.41%`），超过 `10%` 上限；`3` CPU / `1024Mi` 通过，峰值 `1.4992` 核（`49.97%`）、内存峰值 `456.09Mi`、节流 `5.48%`。最终的 `3` CPU / `512Mi` 规格冷启动 `7.58` 秒，扫描耗时 `50.53` 秒，CPU 峰值 `1.6747` 核（`55.82%`），内存峰值 `418.62Mi`，CFS 节流 `49/592` 个周期（`8.28%`），零 OOM Kill、零重启、零就绪抖动、零日志错误。`3` CPU / `256Mi` 规格在扫描期间被 OOMKilled。init 容器以 `500m` / `128Mi` 限制在 `6.0` 秒内完成冷启动。按照 `70%` CPU 余量与 `10%` CFS 节流规则，以上是实测通过的最低档位。

## 为什么在 Sealos 上部署 Canonry？

- **一键部署自托管工作台**：通过一份经审核的模板创建 StatefulSet、PVC、ConfigMap、Service、TLS Ingress 与 App 卡片，自动生成 HTTPS 名称和随机根 API Key。
- **零外部数据库依赖**：将项目、抓取证据、设置与会话保存在随附的 `1Gi` PVC 内 SQLite 中，无需维护独立的 PostgreSQL、Redis 或 S3 栈。
- **无需模型凭据即可审计**：部署完成后即可审计网站爬虫可达性、结构化数据、`llms.txt`、可提取内容与内链，之后再按需添加模型提供方密钥。
- **面向智能体的接口**：通过控制台、REST API、CLI 与 MCP 工具访问同一个 SQLite 实例，让运维人员与智能体读取同一份证据。
- **加固运行时**：以非 root UID/GID `1000:1000` 运行，丢弃全部 Linux 能力，禁止提权，关闭 ServiceAccount Token，并应用 `RuntimeDefault` seccomp。
- **公网 HTTPS 与持久存储**：在 Sealos Ingress 终止 TLS，生成稳定的公网主机名，并在 Pod 替换后保留项目数据。
- **实测资源规格**：从通过真实 `100` 页抓取的 `300m` / `51Mi` 请求与 `3` CPU / `512Mi` 限制起步，附带实测 CPU、内存与 CFS 余量数据。
- **按量付费的 Kubernetes 运维**：在 Canvas 或 `kubectl` 中检查 Pod、事件、日志、PVC 用量、Ingress 与资源卡片，并随抓取和可见性历史增长调整 CPU、内存或存储。

## 部署指南

1. 打开 [Canonry 模板](https://sealos.io/products/app-store/canonry) 并点击 **Deploy Now**。
2. 保留或自定义生成的 `app_name` 与 `app_host`。模板不包含提供方、数据库或存储输入，会自动生成 `canonry_api_key`。拉取固定镜像、配置 `1Gi` 卷、执行 `bootstrap` 并通过启动探针通常需要 2-3 分钟。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`，Pod 为 `Running` 且重启次数为 0，PVC `vn-datavn-canonry-<app-name>-0` 为 `Bound`，并确认 Service、Ingress、ConfigMap 与 App 入口存在。
4. 检查生成的端点与容器日志：

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc,configmap | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=120
BASE="https://<app-host>.<Sealos domain>"
```

主容器日志会显示 `Canonry server running at`、`Server listening at` 以及 `This server is not bound to loopback, so first-run dashboard password setup requires the root API key`。确认 `/health` 返回 HTTP `200`：

```bash
curl -sS -i "$BASE/health"
```
5. 从 Pod 读取自动生成的根 API Key。请保持终端私密，避免把密钥粘贴到共享日志：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  grep '^apiKey:' /data/canonry/config.yaml
```
6. 在浏览器打开 `$BASE`。首次访问的 **Create a dashboard password** 页面要求输入至少 `8` 个字符的密码、确认密码以及 `config.yaml` 中的 **Root API key**。提交 **Create password and continue** 后即登录并进入控制台。
7. 为公开域名创建项目，然后打开项目的 **Agent Readiness** 页面并发起有界扫描。已验证的首次扫描使用 `maxPages: 100` 与 `maxDepth: 1`。达到页面预算的扫描会以 `partial` 完成，同时保留已完成的证据。
8. 如需启用 AI Visibility 或 Aero 分析，请在控制台 **Settings** 中配置模型或回答引擎提供方，或在 Pod 内使用自己的密钥执行：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node /app/bin/canonry.mjs settings provider gemini --api-key <provider-key>
```

Agent Readiness 无需此步骤。请勿将提供方密钥写入模板、聊天或仓库。

9. 使用完毕时删除 Sealos Instance，并确认关联的 StatefulSet、Pod、Service、Ingress、ConfigMap 与 App 已移除。生成的 PVC 会保留，如不再需要 SQLite 项目、抓取证据与配置，需显式删除：

```bash
kubectl -n <namespace> delete pvc vn-datavn-canonry-<app-name>-0
```

## 访问 Canonry 与首次登录

公网入口为 `https://<app-host>.<Sealos domain>/`。Canonry 为这个单租户安装使用共享控制台密码，并与安装的根 API Key 绑定；模板不提供默认密码、注册流程或邮件找回流程。根 API Key 由 `spec.defaults.canonry_api_key` 生成，并持久化在 `/data/canonry/config.yaml`。

1. 从运行中的 Pod 读取根密钥：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  grep '^apiKey:' /data/canonry/config.yaml
```
2. 打开生成的 HTTPS 地址。由于服务绑定 `0.0.0.0` 并通过代理访问，首个页面是 **Create a dashboard password**，其中包含带帮助文本 `apiKey in config.yaml` 的 **Root API key** 输入框。
3. 输入至少 `8` 个字符的控制台密码并确认，粘贴根 API Key，点击 **Create password and continue**。浏览器随即登录并显示控制台。根 API Key 只用于这一次设置，浏览器不会保存它。
4. 后续访问显示 **Sign in to Canonry**。输入控制台密码并点击 **Open dashboard**。向 `POST /api/v1/session` 发送 `{"password":"<dashboard-password>"}` 返回 HTTP `200` 并设置会话 Cookie；`GET /api/v1/session` 返回认证状态。
5. 如需直接调用 API，将根密钥作为 Bearer Token 发送。匿名访问 `/api/v1/projects` 返回 HTTP `401`，使用 Bearer 密钥返回 HTTP `200`：

```bash
curl -sS -H "Authorization: Bearer <root-api-key>" "$BASE/api/v1/projects"
curl -sS -b cookies.txt "$BASE/api/v1/projects"
```
6. 忘记密码时，在登录页选择 **Forgot password? Use API key** 并输入根 API Key，即可在不修改密码的情况下打开控制台。若要重置密码，请执行：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node /app/bin/canonry.mjs dashboard reset-password
kubectl -n <namespace> rollout restart statefulset/<app-name>
```
滚动重启完成后，打开 `$BASE` 并使用根 API Key 创建新密码。

7. 仅在需要 AI Visibility、Aero、SEO 数据、广告或其他集成时配置模型或分析提供方。Agent Readiness 与控制台无需提供方密钥即可工作。在控制台 **Settings → Provider connections** 中填写具备自托管读写范围的凭据；运维人员也可在 Pod 内执行 `node /app/bin/canonry.mjs settings provider <name> --api-key <key>`。提供方密钥保存在 PVC 的 `/data/canonry/config.yaml` 中。

## 数据、备份与恢复

全部可变应用状态都保存在 PVC `vn-datavn-canonry-<app-name>-0` 的 `/data/canonry` 目录：

- `/data/canonry/data.db` 是 SQLite 数据库，保存项目、抓取运行、已抓取页面、链接、发现项、设置、API Key 状态与控制台会话。
- `/data/canonry/config.yaml` 保存根 `apiKey`、`publicUrl`、数据库路径、提供方凭据与控制台密码哈希。
- 数据卷为 `ReadWriteOnce`，同时挂载到 init 容器与主容器的 `/data/canonry`。

可在 Pod 内检查磁盘用量与文件：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  sh -c 'df -h /data/canonry; ls -lah /data/canonry'
```

制作一致的 SQLite 备份时，应先停止 StatefulSet 或暂停应用写入，再复制 `data.db`；抓取或写入进行中请勿直接复制运行中的数据库目录。在 Sealos 上可使用存储类提供的 PVC 快照或备份流程，或将 StatefulSet 缩容到 0，复制卷内容后再恢复到 1 个副本。请同时备份 `data.db` 与 `config.yaml`，确保根 API Key、控制台密码哈希与提供方凭据保持一致。恢复文件和卷时需保留与 UID/GID `1000:1000` 兼容的所有权，并重启 Pod。

使用完毕时删除 Sealos Instance，并确认关联的 StatefulSet、Pod、Service、Ingress、ConfigMap 与 App 已移除。生成的 PVC 会保留，直到显式删除。删除 PVC 会永久移除 SQLite 项目、抓取证据、根 API Key 与提供方设置。执行任何清理前，请先通过 `kubectl -n <namespace> get pvc` 核对 PVC 名称。

## 扩缩容

模板通过 `spec.replicas: 1`、`deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 固定一个副本。Canonry 为单租户应用，状态保存在单个 `ReadWriteOnce` 卷上的 SQLite 数据库内，调度器与作业执行器也运行在服务进程内。多个副本配合各自卷会割裂项目与抓取数据，共享单个 `ReadWriteOnce` 卷则会产生写入竞争。因此该单实例设计不包含水平扩缩容与 HorizontalPodAutoscaler 扇出；需要独立团队或品牌组合时，请部署单独的 Canonry 实例。

当抓取、可见性历史或并发控制台/API 操作增长时，应进行垂直扩容。打开 Canvas，选择 Canonry StatefulSet 资源卡片，按 Sealos 阶梯提高 CPU 或内存。已验证规格为主容器请求 `300m` CPU / `51Mi` 内存、限制 `3` CPU / `512Mi` 内存；`init-canonry` 请求 `50m` / `12Mi`，限制 `500m` / `128Mi`。请让请求值与所选阶梯保持一致，然后触发全新滚动更新，重做首次设置与扫描检查，并至少观察 60 秒：CPU 应低于限制的 `70%`，CFS 节流低于 `10%`，内存低于限制且零 OOM Kill，同时零重启与零就绪抖动。已验证的 `512Mi` 内存限制在 `256Mi` 下扫描失败，只有取得新的实测证据后才应下调。

存储增长取决于项目历史、抓取页面、链接与 AI Visibility 运行记录。模板初始提供 `1Gi`。通过 `df -h` 监控 `/data/canonry`，当用量接近容量时通过存储类扩展 PVC，并为 SQLite 临时文件和扫描写入峰值预留空间。调整或迁移存储前，请先备份 `data.db` 与 `config.yaml`。

## 故障排查

### 首次设置拒绝根 API Key 或页面未显示设置表单

**症状：** 首次页面提示 `That is not the root API key for this install.`，**Root API key** 输入框为空，或提交密码后浏览器持续返回密码设置页面。

**原因与修复：** 根密钥是 `/data/canonry/config.yaml` 中的 `apiKey`，与项目级 API Key 或控制台密码不同。由于模板绑定 `0.0.0.0` 并使用公网代理主机名，即使从本机访问，设置表单也要求该根密钥。请从运行中的 Pod 读取并核对 Pod 已完成启动：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  grep '^apiKey:' /data/canonry/config.yaml
kubectl -n <namespace> get pod <app-name>-0 -o wide
```

如果 `config.yaml` 缺失或密钥已被撤销，请先检查 init 日志与 PVC 挂载，再决定是否重新运行 bootstrap；使用新凭据重新执行 bootstrap 可能替换已保存的提供方设置并更换根密钥。Pod 替换后，请等待就绪探针与 Service 端点收敛后再重试。

### Agent Readiness 扫描停在 `partial` 或提前结束

**症状：** 扫描返回 `status: partial` 而非 `completed`，抓取页面少于预期，或在页面、深度、时间预算处停止。

**原因与修复：** 抓取达到 `maxPages`、`maxDepth`、时间限制或目标站点不可达时，`partial` 是正常的有界结果。线上验证中，`maxPages: 100` 与 `maxDepth: 1` 返回 `partial`，抓取 `100` 个页面与 `3,801` 条内链，同时生成聚合得分 `83`。请在 Agent Readiness 页面或 API 中查看终止原因；需要更广覆盖时提高 `maxPages`，受时间限制时降低 `maxDepth` 后重新运行。确认项目域名可从命名空间访问，并检查 Pod 日志中的 `SiteAudit` 完成记录：

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=200 | grep -i -E 'SiteAudit|scan|crawl'
```

### AI Visibility 无结果或 Aero 提示未配置模型提供方

**症状：** 控制台的 AI Visibility 页面为空，Aero 提示未配置智能体 LLM 提供方，或依赖提供方的运行失败、以 `partial` 结束。

**原因与修复：** 模板初始化时 `providers: []`，不预置任何模型或搜索提供方密钥。Agent Readiness 只抓取网站，因此仍可正常工作。要启用 AI Visibility、Aero 或依赖提供方的调研，请在控制台 **Settings** 或 Pod 内添加受支持的提供方密钥：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node /app/bin/canonry.mjs settings provider gemini --api-key <provider-key>
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node /app/bin/canonry.mjs settings provider test gemini --format json
```

密钥无效、额度耗尽或提供方故障会导致运行失败或部分完成；重试前请检查运行状态与日志。`CANONRY_AGENT_PROMPT_ONLY=true` 只会关闭自动唤醒并保留交互式 Aero，不会自动创建模型凭据。

### Pod 在扫描期间被 OOMKilled 或重启

**症状：** StatefulSet 变为 `0/1`，Pod 显示 `CrashLoopBackOff`，`describe pod` 报告 `Last State: Terminated`、`Reason: OOMKilled`、退出码 `137`，或 `logs --previous` 在扫描开始后中止。

**原因与修复：** 线上调优中 `256Mi` 内存限制在扫描期间被 OOMKilled，低于已验证需求。请将主容器限制恢复到 `512Mi`、请求恢复到 `51Mi`，或按 Sealos 阶梯提高一档，并保持请求值与阶梯一致。确认当前资源并检查事件：

```bash
kubectl -n <namespace> describe pod <app-name>-0 | tail -30
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.spec.containers[0].resources}'
kubectl -n <namespace> logs <app-name>-0 --previous --tail=120
```

如果内存充足，请检查 init 容器是否在 `bootstrap` 阶段失败，以及 `1Gi` PVC 是否允许 UID/GID `1000` 写入。

### 公网地址返回 502、503、504 或 Canonry 拒绝主机名

**症状：** 浏览器收到网关错误、`/health` 超时，或 Pod 替换、主机名变更后 Canonry 对生成域名返回 HTTP `403`。

**原因与修复：** 检查 Pod 就绪状态、Service 端点、Ingress 主机名、TLS Secret 以及 `/data/canonry/config.yaml` 中的 `publicUrl`：

```bash
kubectl -n <namespace> get pod,endpoints,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
kubectl -n <namespace> exec statefulset/<app-name> -- \
  grep '^publicUrl:' /data/canonry/config.yaml
```

init 脚本会在缺少 `publicUrl` 时写入 `publicUrl: https://<app-host>.<Sealos domain>`。如果修改了 `app_host` 或恢复了旧配置，请将 `publicUrl` 更新为实际 HTTPS 来源并重启 StatefulSet。等待启动探针与就绪探针通过后，再测试 `$BASE/health`。

### 密码重置无效或控制台会话过期

**症状：** 已保存的控制台密码被拒绝，共享密码浏览器会话在 12 小时后过期，或重置命令看似没有生效。

**原因与修复：** 共享密码与 API Key 浏览器会话在登录 12 小时后过期。请重新输入控制台密码，或在登录页使用 **Forgot password? Use API key** 输入根 API Key。若要清除密码，请执行重置命令并重启服务；运行中的进程在重启前仍会接受旧密码：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node /app/bin/canonry.mjs dashboard reset-password
kubectl -n <namespace> rollout restart statefulset/<app-name>
kubectl -n <namespace> rollout status statefulset/<app-name> --timeout=180s
```

随后打开 `$BASE`，使用根 API Key 创建新密码。如果重置命令提示正在使用命名账号，请按 Canonry 文档中的用户命令管理这些账号，不适用共享密码重置。

### PVC 容量耗尽或升级后 SQLite 数据异常

**症状：** 抓取或写入报 `SQLITE_FULL`/`ENOSPC`，Pod 持续未就绪，或更换镜像后项目与抓取历史消失。

**原因与修复：** SQLite 数据库与配置都位于 `1Gi` PVC 的 `/data/canonry`，大型抓取或历史运行会持续占用空间。变更前先检查用量并制作一致备份：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  sh -c 'df -h /data/canonry; ls -lah /data/canonry'
kubectl -n <namespace> describe pod <app-name>-0 | tail -30
```

用量接近容量时扩展 PVC 或迁移到更大卷。复制 `data.db` 与 `config.yaml` 前应停止写入或将 StatefulSet 缩容到 0，两个文件一起复制并保留 UID/GID `1000:1000`。如果镜像升级后数据库无法打开，请先保留一份 `/data/canonry` 副本再重试或恢复，并检查 `Canonry`/`Init` 容器日志中的失败文件。

### 更新镜像后仍加载旧控制台资源

**症状：** 部署新镜像后，JavaScript 或 CSS 仍加载旧行为，而 Pod 与 API 状态正常。

**原因与修复：** Ingress 对 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg`、`.png` 响应应用 30 天 `expires` 缓存策略。新摘要镜像上线后，请强制刷新浏览器或清除站点缓存。可通过 `/health` 的 `version` 字段确认版本，并与固定镜像比较：

```bash
curl -sS "$BASE/health"
kubectl -n <namespace> get statefulset <app-name> -o jsonpath='{.spec.template.spec.containers[0].image}'
```

如需上游帮助，请查看 [Canonry Issue](https://github.com/Canonry/canonry/issues)、[Canonry 部署指南](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/docs/deployment.md) 与 [Sealos 文档](https://sealos.io/docs)。

## 许可证

Canonry 采用 [MIT 许可证](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/LICENSE)。容器镜像包含 Node.js、Better SQLite 绑定及其他开源包，分别遵循各自许可证。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
