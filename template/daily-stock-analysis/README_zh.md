# 在 Sealos 上部署和托管 Daily Stock Analysis

Daily Stock Analysis 是一个自托管的多市场股票分析工作台，提供 FastAPI Web 仪表盘、技术面与基本面数据聚合、Agent 策略、回测、自选股、持仓视图以及通知渠道集成。

![Daily Stock Analysis 官网首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/daily-stock-analysis/website-screenshot.webp)

## 关于 Daily Stock Analysis 托管

此 Sealos 模板将固定版本镜像 `zhulinsen/daily_stock_analysis:v3.37.0@sha256:2b63ad2e78e60467bebf07527d683145af0838571601349af3188494f5bb0864` 部署为加固的单副本 StatefulSet。模板创建一个 ClusterIP Service、一个 TLS Ingress、一个 Sealos App 入口，以及 `openebs-backup` 上挂载到 `/app/data`、`/app/logs` 与 `/app/reports` 的三个 `1Gi` ReadWriteOnce 持久化卷。应用将 SQLite 数据库、管理员密码哈希、会话密钥与运行时环境文件保存在 `/app/data`，因此 Pod 替换后，已配置的账户、会话签名密钥、自选股与分析历史都会保留。

模板运行 `python main.py --serve-only --host 0.0.0.0 --port 8000`。名为 `seed-runtime-env` 的初始化容器会在 `/app/data/runtime.env` 不存在或为空时写入 `ADMIN_AUTH_ENABLED=true`。在浏览器中首次设置管理员密码之前，公网地址会进入 `/login?redirect=%2F`。模板不预置用户名、默认密码或 LLM 提供商密钥。Web UI、自选股、历史、持仓、数据中心与设置页面可立即使用；AI 分析、策略问股与新闻驱动报告需要外部模型提供商和可选搜索/数据源凭据。

2026-12-21 的线上验证确认了冷启动就绪、首次密码初始化表单、登录、中英文界面切换、Dashboard、Settings、Data center 与 Portfolio 页面、认证自选股写入、未认证 API 拒绝、缺失路由 `404`，以及 Pod 替换后的数据持久化。同次验证中，三个 `1Gi` 持久化卷均绑定到 `openebs-backup`，StatefulSet 零重启运行，日志只出现预期的可选提供商未配置警告。

## 常见使用场景

- **个人多市场自选股跟踪**：在一个持久化工作台中关注 A 股、港股、美股、日股、韩股、台股与澳股标的。
- **自托管 AI 决策辅助**：生成结构化股票报告与基于策略的问答，同时将自选股、历史记录与凭据保存在自有命名空间中。
- **技术面与基本面研究**：从可配置提供商聚合行情、K 线、技术指标、公告、新闻与基本面数据。
- **持仓复盘与回测**：维护持仓快照并查看历史报告，用于评估信号质量与模拟表现。
- **自动化通知工作流**：按需配置企业微信、飞书、Telegram、Discord、Slack 或邮件渠道，推送每日决策仪表盘。
- **私有金融数据工作区**：在自动生成的 HTTPS 域名后运行单用户或小团队实例，SQLite 与持久化存储均由自己控制。

## Daily Stock Analysis 托管依赖

- 一个能够调度单副本 StatefulSet、并按照[资源分配](#资源分配)绑定三个 `1Gi` ReadWriteOnce 持久化卷的 Sealos 工作区。
- 在 `openebs-backup` 上提供三个 `1Gi` ReadWriteOnce 卷：`/app/data` 用于 SQLite 与运行时文件，`/app/logs` 用于应用日志，`/app/reports` 用于生成的报告文件。
- 一个自动生成的公网 HTTPS 域名并支持 TLS 终止。模板通过一条根路径前缀 Ingress 路由 `/`、`/api`、`/docs` 与全部 Web UI 路径，支持 `32m` 请求体和 300 秒代理超时。
- 对自行配置的模型、行情、搜索与通知提供商的出站 HTTPS 访问。模板不内置任何提供商。
- 首次启动的管理员密码决策。部署方在首次访问浏览器时设置至少 6 个字符的密码，模板不提供预置凭据。
- 至少一个外部 LLM 提供商，用于 AI 股票分析、Agent 问答、大盘复盘或 LLM 辅助选股。未配置时 Web UI 与存储 API 仍可使用。
- 可选的行情、新闻搜索与通知提供商凭据，例如 Tushare、Longbridge、SerpAPI、Tavily、Bocha、Brave、MiniMax、SearXNG 或消息 Webhook。
- 由运维方管理的三个持久化卷备份。`/app/data` 上的 SQLite 数据库、管理员哈希、`.session_secret` 与 `runtime.env` 构成一个恢复集。

### 部署依赖

- [Daily Stock Analysis 官网](https://dsa.zhulinsen.tech/) — 产品概览与在线入口。
- [Daily Stock Analysis GitHub 仓库](https://github.com/ZhuLinsen/daily_stock_analysis) — 源代码、发布版本、Issue 与文档。
- [Daily Stock Analysis v3.37.0 README](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/README.md) — 上游功能概览与配置入口。
- [完整部署与配置指南](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docs/full-guide_EN.md) — Web UI、数据源、定时任务、通知与排障参考。
- [官方 Docker Compose 文件](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docker/docker-compose.yml) — 上游 `server` 与 `analyzer` 模式、卷路径和运行时环境变量。
- [官方 Dockerfile](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docker/Dockerfile) — 多阶段镜像构建与默认端口 `8000`。
- [Docker Hub 官方镜像](https://hub.docker.com/r/zhulinsen/daily_stock_analysis) — 已发布的 `zhulinsen/daily_stock_analysis` 标签。
- [环境变量模板](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/.env.example) — 支持的模型、行情、搜索、通知与 Web/API 变量列表。
- [Daily Stock Analysis 许可证](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/LICENSE) — MIT 许可证。

## 实现细节

**架构组件：**

- **Template CR（`Template/daily-stock-analysis`）**：声明 `Daily Stock Analysis` 标题、官网 `https://dsa.zhulinsen.tech/`、GitHub 仓库、作者 `ZhuLinsen`、中英文描述、Logo、官网截图、中英文 README 链接、`ai` 与 `tool` 分类，以及自动生成的 `app_name` 与 `app_host` 默认值（`daily-stock-analysis-${{ random(8) }}`）。模板不定义面向用户的输入，也不生成凭据默认值。
- **应用 StatefulSet（`${{ defaults.app_name }}`）**：运行一个加固的 `zhulinsen/daily_stock_analysis:v3.37.0@sha256:2b63ad2e78e60467bebf07527d683145af0838571601349af3188494f5bb0864` 副本，使用 UID/GID `1000:1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`automountServiceAccountToken: false`、`allowPrivilegeEscalation: false`，丢弃全部 Linux Capability，并设置 `revisionHistoryLimit: 1`。名为 `${{ defaults.app_name }}` 的主容器运行 `python main.py --serve-only --host 0.0.0.0 --port 8000`，监听命名端口 `http`（`8000`）。
- **运行时环境初始化容器（`seed-runtime-env`）**：与应用主容器使用相同的固定镜像。在 `/app/data` 的读写挂载中，仅当 `/app/data/runtime.env` 缺失或为空时写入 `ADMIN_AUTH_ENABLED=true`，后续 Pod 启动会保留运维方的修改。
- **持久化卷模板（`vn-appvn-data`、`vn-appvn-logs`、`vn-appvn-reports`）**：在 `openebs-backup` 上声明三个 `1Gi` ReadWriteOnce `volumeClaimTemplates`，并挂载到应用主容器的 `/app/data`、`/app/logs` 与 `/app/reports`。SQLite、管理员密码哈希、`.session_secret` 与 `runtime.env` 均位于 `/app/data`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 将端口 `80` 映射到 StatefulSet 的命名端口 `http`（`8000`），供 Ingress 与集群内部访问。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：在 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 上以 Prefix `/` 转发到应用 Service，强制 TLS 跳转，使用 `${{ SEALOS_CERT_SECRET_NAME }}`，允许 `32m` 请求体，设置 64k 请求头缓冲区与 300 秒代理读写超时，关闭代理缓冲，并为静态资源添加 30 天缓存响应头。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建一个 `link` 类型、名称为 `Daily Stock Analysis`、`displayType: normal` 的 App，使用生成的 HTTPS URL 与模板 Logo，使部署出现在 Launchpad、Desktop 与 Canvas。
- **运行时清单**：包含一个 Template、一个含一个初始化容器与一个应用容器的 StatefulSet、三个持久化卷、一个 Service、一个 Ingress 与一个 App 入口。模板不创建托管数据库、Redis、对象存储桶、ConfigMap、Secret、Job、CronJob 或 HorizontalPodAutoscaler。

**配置：**

- **固定镜像与服务模式**：`zhulinsen/daily_stock_analysis:v3.37.0@sha256:2b63ad2e78e60467bebf07527d683145af0838571601349af3188494f5bb0864` 通过 `python main.py --serve-only --host 0.0.0.0 --port 8000` 在端口 `8000` 运行内置 Web UI 与 FastAPI 服务。该模式启动 Web/API 服务而不立即执行启动分析；已配置的定时任务可由运行时恢复。
- **生成名称与公网 URL**：`app_name` 与 `app_host` 默认值为 `daily-stock-analysis-${{ random(8) }}`。Ingress 主机、TLS 主机、App URL 与浏览器入口均解析为 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。
- **运行时环境变量**：应用容器设置 `TZ=Asia/Shanghai`、`HOME=/home/dsa`、`WEBUI_HOST=0.0.0.0`、`API_PORT=8000`、`WEBUI_PORT=8000`、`DATABASE_PATH=/app/data/stock_analysis.db`、`LOG_DIR=/app/logs`、`ENV_FILE=/app/data/runtime.env`、`ADMIN_AUTH_ENABLED=true` 与 `TRUST_X_FORWARDED_FOR=true`。信任转发客户端 IP 与单层 Ingress 反向代理路径一致，并支持登录限流。
- **管理员认证**：模板不硬编码用户名或密码。首次访问时，`/login` 要求输入初始管理员密码并确认，最小长度为 6 个字符。PBKDF2-HMAC-SHA256 哈希保存在 `/app/data/.admin_password_hash`，HMAC 会话签名密钥保存在 `/app/data/.session_secret`，签名 Cookie 名为 `dsa_session`。同一 IP 在 300 秒窗口内失败 5 次登录会触发限流。
- **首次启动运行时文件**：`seed-runtime-env` 在 `/app/data` 持久化卷上创建 `/app/data/runtime.env` 并写入 `ADMIN_AUTH_ENABLED=true`。由于 `ENV_FILE` 指向该路径，文件可跨 Pod 替换保留，也不位于镜像内。
- **持久化路径**：`vn-appvn-data`（`1Gi`）挂载到 `/app/data`，保存 `stock_analysis.db`、`.admin_password_hash`、`.session_secret`、`runtime.env` 与应用缓存；`vn-appvn-logs`（`1Gi`）挂载到 `/app/logs`，保存普通与调试日志；`vn-appvn-reports`（`1Gi`）挂载到 `/app/reports`，保存生成的报告文件。
- **健康探针**：启动、就绪与存活探针均以 5 秒超时调用命名端口 `http` 上的 `GET /api/health`。启动探针每 5 秒执行，失败阈值 `60`；就绪探针每 10 秒执行，阈值 `6`；存活探针每 30 秒执行，阈值 `3`。
- **公网与内部路由**：`/` 提供 SPA 外壳并将匿名访问者重定向到 `/login`；`/api/health` 是无需认证的健康检查；`/docs` 提供 Swagger UI；`/api/v1/*` 提供认证 API，包括认证状态、自选股、分析历史、持仓、设置、回测、用量与选股端点。Service 仅在集群内部，由 Ingress 对外发布。
- **数据与 AI 提供商**：模板不内置 LLM、搜索、行情或通知凭据。上游支持 Gemini、OpenAI 兼容端点、DeepSeek、Anthropic、Modelflare、通义千问、Ollama 以及其他 LiteLLM 兼容路由；免费 AkShare、Baostock 与 YFinance 数据源无需密钥即可运行，Tushare、Longbridge、SerpAPI、Tavily、Bocha、Brave、MiniMax、SearXNG 与消息/邮件渠道可通过环境变量或 System settings 添加。
- **界面语言**：Web UI 支持通过顶部语言控件在 `zh` 与 `en` 之间切换。线上验证切换到 `EN` 后，`document.lang` 变为 `en`，导航显示 `Home`、`Ask`、`Screening`、`Portfolio`、`AI signals`、`Backtest`、`Alerts`、`Data center`、`Usage` 与 `Settings`。
- **运行时安全**：Pod 禁用 ServiceAccount Token 自动挂载，以非 root UID/GID `1000:1000` 运行，禁止提权，丢弃全部 Linux Capability，并使用 `RuntimeDefault` seccomp 配置。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 应用主容器（`${{ defaults.app_name }}`） | 300m | 3 | 51Mi | 512Mi | `openebs-backup` 上三个 `1Gi` ReadWriteOnce 卷，挂载到 `/app/data`、`/app/logs` 与 `/app/reports` |
| `seed-runtime-env` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 初始化期间共享 `/app/data` 持久化卷 |

资源调优阶段排除了 `256Mi` 内存上限，因为冷启动持续崩溃；也排除了 `500m` CPU 与 `2` CPU 上限，因为冷启动峰值分别为 `0.5418` 核并出现 `98/406` 个 CFS 限流周期（`24.14%`），以及 `1.6147` 核（占上限 `80.7%`）。最终 `3` CPU / `512Mi` 配置记录到 `1.7481` 核峰值（占上限 `58.3%`）、`263.81Mi` 内存峰值、`2/337` 个 CFS 限流周期（`0.59%`）、零 OOM、零重启、零就绪抖动；最后 60 秒稳定窗口 CPU 峰值为 `0.3499` 核，且 CFS 限流为零。上游建议完整分析工作负载至少配置 `1Gi` 内存，因此在启用重型股票分析、大盘复盘、多市场或定时分析任务前应提高内存上限。

## 为什么在 Sealos 上部署 Daily Stock Analysis？

Sealos 将应用、持久化存储、HTTPS 路由与 Kubernetes 运维整合到一条部署流程中：

- **一键部署**：通过一个 Sealos 模板同时创建 StatefulSet、三个持久化卷、Service、TLS Ingress 与 App 入口。
- **自托管数据与凭据**：将 SQLite 历史、自选股、密码哈希、运行时配置与报告保存在自有命名空间的持久化卷中。
- **公网 HTTPS 访问**：获得自动生成的 HTTPS 域名，支持 TLS 终止、大请求体以及适合长耗时分析操作的 300 秒代理超时。
- **托管 Kubernetes 基础**：在 Canvas 中使用 Kubernetes 原生能力查看 StatefulSet、Pod、Service、Ingress 与 PVC。
- **按量付费资源**：从实测低负载配置起步，在 Canvas 中随自选股、市场数量或分析负载增长调整资源卡片。
- **Canvas、AI 对话框与资源卡片**：在同一个工作区中操作、监控与调优部署，同时查看日志、拓扑与资源健康状况。
- **开源控制权**：在自有基础设施上运行 MIT 许可的工作台，并连接自行选择的模型、行情与通知提供商。

## 部署指南

1. 打开 [Daily Stock Analysis 模板](https://sealos.io/products/app-store/daily-stock-analysis) 并点击 **Deploy Now**。
2. 保留自动生成的 `app_name` 与 `app_host`（也可自定义），然后提交部署。拉取固定镜像、绑定三个 `1Gi` 持久化卷，并通过全部探针达到 Ready，通常需要 2-3 分钟。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Running` 且零重启、三个 PVC 均为 `Bound`、Service 与 Ingress 存在、App 入口已创建。
4. 在继续之前验证 Pod 日志、Service 与公网健康端点：

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=160
curl -fsS https://<app-host>.<Sealos 域名>/api/health
```

健康端点返回 `{"status":"ok"}`。启动日志会显示 `Database initialization completed: sqlite:////app/data/stock_analysis.db`、`Application startup complete` 与 `Uvicorn running on http://0.0.0.0:8000`。在添加可选凭据前，关于未配置 LLM、Tushare、搜索或通知提供商的警告属于预期行为。

5. 打开 `https://<app-host>.<Sealos 域名>/`。根路径会重定向到 `/login?redirect=%2F` 并显示首次密码设置表单。
6. 设置至少 6 个字符的管理员密码并确认，然后提交表单。创建密码哈希与签名会话 Cookie 后进入 Dashboard。
7. 打开 **Settings** 配置 AI 模型提供商及可选的行情、新闻搜索、通知或选股选项。打开 **Data center** 查看提供商能力与数据集优先级，打开 **Portfolio** 创建账户以跟踪持仓。
8. 添加一只或多只股票到自选股，并确认 `/api/v1/stocks/watchlist` 返回这些代码。在向其他用户公开 URL 前，请妥善保存管理员密码。
9. 为三个 PVC 配置备份。删除 Instance 会一并删除 StatefulSet 与派生 PVC。

## 登录与首次启动

Daily Stock Analysis 使用单一管理员密码，没有用户名字段。模板不包含默认账户、预置密码或凭据 Secret。

1. 打开 `https://<app-host>.<Sealos 域名>/`。未认证访问 `/` 会重定向到 `/login?redirect=%2F`。
2. 在全新的 `/app/data` 持久化卷上，页面显示 **设置初始密码**（英文界面为 **Set initial password**）以及两个密码输入框。两次输入至少 6 个字符的密码，并提交 **完成设置并登录** 以完成首次初始化。
3. 成功后，浏览器获得 `dsa_session` Cookie 并进入 Dashboard。初始化完成后，`/api/v1/auth/status` 返回 `passwordSet: true`。
4. 使用顶部语言控件在中文与英文之间切换。线上验证确认切换到 `EN` 后显示英文导航且 `document.lang=en`。
5. 后续访问打开 `/login` 并输入管理员密码。之后可在 **Settings -> Security authentication** 中使用当前密码修改密码。
6. 若忘记管理员密码，可在运行中的 Pod 内重置：

```bash
kubectl -n <namespace> exec -it statefulset/<app-name> -c <app-name> -- python -m src.auth reset_password
```

该命令会两次提示输入新密码，同样要求至少 6 个字符。由于 `.admin_password_hash` 保存在 `/app/data`，新密码在 Pod 重启后仍然生效。模板在 `/app/data/runtime.env` 中保持 `ADMIN_AUTH_ENABLED=true`；公网部署请保持启用，如需替换密码哈希可使用同一重置命令。

## 使用 Daily Stock Analysis

### Dashboard、自选股、历史与持仓

首页工作区提供 **History**、**Watchlist** 与 **Today** 视图、股票代码或名称搜索、热门代码快捷入口（`600519`、`hk00700`、`AAPL`、`2330.TW`）、市场选择器、大盘复盘按钮与 **Analyze** 按钮。按 `Cmd+K` 或 `Ctrl+K` 可打开快捷跳转面板。

- **自选股**：添加股票代码并从 `/api/v1/stocks/watchlist` 回读。线上验证添加了 `600519`，确认 HTTP `200` 返回 `{"stock_codes":["600519"]}`，并在替换 Pod 后确认同一代码仍返回 `200`。
- **历史与报告**：`/api/v1/history` 列出已保存报告并支持股票与日期筛选。线上验证确认历史、股票列表与单股历史查询均返回 HTTP `200`。
- **持仓**：`/portfolio` 支持创建持仓账户、导入 CSV、记录交易，并展示总资产、配置、敞口与风险摘要。线上验证确认 Portfolio 页面加载并显示账户创建控件。
- **数据中心**：`/data` 以只读方式展示提供商能力、数据集质量与运行时数据源优先级，不暴露原始配置值。
- **用量、回测、选股与提醒**：导航提供 Usage、Backtest、Screening、AI signals 与 Alerts 工作区。依赖 LLM 的完整功能需要配置模型凭据。

### 设置与可选提供商

打开 **Settings**（`/settings`）可管理模型、数据源、通知、安全认证与导入能力，并点击 **Save configuration** 保存。模板将 `ENV_FILE` 设置为 `/app/data/runtime.env`，使运行时配置可以保存在持久的 `/app/data` 卷上。也可以直接向 StatefulSet 容器添加受支持的上游环境变量。

常见可选环境变量包括 `GEMINI_API_KEY`、`OPENAI_API_KEY`、`OPENAI_BASE_URL`、`OPENAI_MODEL`、`DEEPSEEK_API_KEY`、`ANTHROPIC_API_KEY`、`MODELFLARE_KEY`、`LLM_CHANNELS`、`TUSHARE_TOKEN`、`LONGBRIDGE_OAUTH_CLIENT_ID`、`TAVILY_API_KEYS`、`SERPAPI_API_KEYS`、`BOCHA_API_KEYS`、`BRAVE_API_KEYS`、`MINIMAX_API_KEYS`、`SEARXNG_BASE_URLS`、`WECHAT_WEBHOOK_URL`、`FEISHU_WEBHOOK_URL`、`TELEGRAM_BOT_TOKEN`、`DISCORD_WEBHOOK_URL`、`SLACK_BOT_TOKEN` 以及 `EMAIL_SENDER` / `EMAIL_PASSWORD`。请仅添加计划使用的提供商，并将凭据保存在 Kubernetes Secret 或私有运行时配置中。

未配置任何 LLM 提供商时，日志会显示 `未配置任何可用的 AI 模型接入` 等警告，AI 分析与 Agent 问答无法完成。免费 AkShare、Baostock 与 YFinance 行情源无需密钥即可使用，新闻搜索与通知功能在配置前保持未启用状态。上游项目在[完整指南](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docs/full-guide_EN.md)与 [LLM 配置指南](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docs/LLM_CONFIG_GUIDE_EN.md)中记录了全部提供商组合。

### 健康检查、API 与访问行为

- `GET /api/health` 返回 HTTP `200` 与 `{"status":"ok"}`，并用于三类探针。
- `GET /api/v1/auth/status` 报告认证启用状态与 `passwordSet`，可用于启动诊断。
- `/docs` 提供上游 REST 端点的 Swagger UI。
- 认证端点会拒绝匿名 API 调用：线上验证确认没有有效 `dsa_session` Cookie 时，`GET /api/v1/stocks/watchlist` 返回 HTTP `401`。
- 未知 API 路径返回 `404`；线上验证确认 `/api/v1/not-found-qa-20261221` 返回 `404`。
- Web UI 是由 `/app/static/index.html` 提供的单页应用；`/settings`、`/data`、`/portfolio` 等客户端路由返回 HTML 外壳并在 JavaScript 加载后渲染。

## 存储与持久化

部署在 `openebs-backup` 上使用三个 `1Gi` ReadWriteOnce 卷，总计 `3Gi`：

- **应用数据（`vn-appvn-data-<app-name>-0`）**：挂载到 `/app/data`，保存 SQLite 数据库 `stock_analysis.db`、管理员密码哈希 `.admin_password_hash`、会话签名密钥 `.session_secret`、初始化的 `runtime.env` 以及行情/选股缓存。
- **日志（`vn-appvn-logs-<app-name>-0`）**：挂载到 `/app/logs`，保存日志配置写入的普通与调试日志。
- **报告（`vn-appvn-reports-<app-name>-0`）**：挂载到 `/app/reports`，在执行报告导出功能时保存生成的报告输出。

线上验证替换了应用 Pod 且保留全部三个持久化卷，随后确认 `/api/v1/auth/status` 仍返回 `passwordSet: true`，`/api/v1/stocks/watchlist` 仍返回 `600519`。由于密码哈希与会话密钥位于 `/app/data`，替换后已有会话保持有效。

删除 Instance 会移除 StatefulSet 并一并删除派生 PVC。删除前请备份三个持久化卷。恢复时应保持 `/app/data` 与日志、报告一致，并确认 `/app/data/stock_analysis.db`、`/app/data/.admin_password_hash` 与 `/app/data/.session_secret` 的属主可被 UID/GID `1000` 读取。

## 扩缩容

此模板将 StatefulSet 固定为一个副本，`minReplicas` 与 `maxReplicas` 也均为 `1`。应用使用嵌入式 SQLite 与三个 ReadWriteOnce 卷，并在进程内保存认证状态与任务队列，因此多个副本无法安全共享数据卷。每个 Instance 运行一个副本；需要隔离的工作负载或团队时，请部署使用独立存储的另一个模板 Instance。

可以通过 Canvas 资源卡片，或更新 StatefulSet 资源并滚动 Pod 来纵向扩容。已验证的低负载基线为：应用主容器请求 `300m` CPU / `51Mi` 内存、上限 `3` CPU / `512Mi` 内存；`seed-runtime-env` 请求 `50m` CPU / `12Mi` 内存、上限 `500m` CPU / `128Mi` 内存。每次只调整一个维度，并重复冷启动、首次密码设置或登录、自选股与历史读取、Pod 替换以及 60 秒稳定性采样，同时检查 OOM 事件、重启、就绪抖动与 CFS 限流。

`512Mi` 内存配置通过了低负载 Web/API 验证。上游指南建议完整股票分析、大盘复盘、多股批处理或定时分析任务至少使用 `1Gi` 内存，更大工作负载建议 `2Gi+`。请按阶梯逐级提高内存上限（例如 `1024Mi` 或 `2048Mi`），并在内存受限时降低 `MAX_WORKERS`。每个持久化卷均从 `1Gi` 起步；当 SQLite 历史、日志或报告文件增长时扩展存储，或在存储类不支持在线扩展时执行一致性备份并恢复到更大持久化卷。

## 故障排查

### 启动日志提示未配置 AI、搜索或通知提供商

模板有意不内置提供商凭据。全新部署会记录 `未配置任何可用的 AI 模型接入`、`未配置 Tushare Token`、`未配置搜索引擎能力` 与 `未配置通知渠道` 等警告。这些警告不会阻塞 `/api/health`、登录、自选股或历史记录，只说明 AI 分析、新闻增强或推送尚未启用。

打开 **Settings** 配置至少一个 LLM 提供商，并按需添加搜索、Tushare/Longbridge 与通知凭据。保存后检查日志并重试分析请求：

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=240 | grep -i -E 'model|llm|provider|error|warning'
curl -fsS https://<app-host>.<Sealos 域名>/api/health
curl -fsS https://<app-host>.<Sealos 域名>/api/v1/auth/status
```

### 首次密码设置、登录或密码重置失败

确认密码至少包含 6 个字符且两次输入一致。仅当 `/app/data/.admin_password_hash` 不存在时页面才显示首次初始化表单；初始化完成后，`/login` 要求输入已有密码。同一客户端 IP 在 300 秒内失败 5 次会触发限流。

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- sh -c 'cat /app/data/runtime.env; ls -l /app/data/.admin_password_hash /app/data/.session_secret'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=240 | grep -i -E 'auth|login|password|session'
```

公网访问请保持 `/app/data/runtime.env` 中的 `ADMIN_AUTH_ENABLED=true`。若忘记密码，请运行 `kubectl -n <namespace> exec -it statefulset/<app-name> -c <app-name> -- python -m src.auth reset_password` 并两次输入新密码。若密码文件损坏，可仅移除 `/app/data/.admin_password_hash` 后刷新 `/login` 重新初始化，或直接使用重置命令。

### Pod 崩溃、无法就绪或 CPU/内存占用过高

线上调优中，`256Mi` 内存上限导致持续崩溃，`500m` CPU 上限出现 `24.14%` CFS 限流，`2` CPU 也未满足 70% 余量规则。低负载 Web/API 运行请使用已测试的 `3` CPU / `512Mi` 配置，并在运行完整 AI 分析、大盘复盘或多股批处理前提高内存。

```bash
kubectl -n <namespace> get pod -l app=<app-name>
kubectl -n <namespace> describe pod -l app=<app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --previous --tail=240
kubectl -n <namespace> top pod -l app=<app-name> --containers
```

确认三个 PVC 均为 `Bound`；`/app/data` 缺失时 SQLite 无法启动。将容器资源上限提高到下一个 Sealos 阶梯，然后重复冷启动、登录、自选股/历史检查与 60 秒采样窗口。调整资源后仍持续重启通常由内存压力或 `runtime.env` 中无效的提供商配置导致。

### Pod 替换后自选股、密码或历史丢失

持久化数据依赖 `/app/data` 持久化卷。确认 StatefulSet 将 `vn-appvn-data` 挂载到 `/app/data`，并检查 Pod 与 PVC 事件：

```bash
kubectl -n <namespace> get statefulset,pod,pvc | grep <app-name>
kubectl -n <namespace> describe pvc vn-appvn-data-<app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=120 | grep -i -E 'sqlite|database|permission|read-only'
```

日志中应出现 `Database initialization completed: sqlite:////app/data/stock_analysis.db`。若持久化卷被删除或重建，请在启动 Pod 前恢复 `/app/data` 备份，包括 `stock_analysis.db`、`.admin_password_hash`、`.session_secret` 与 `runtime.env`。避免让两个副本共用同一个 ReadWriteOnce 卷。

### 行情、新闻搜索或通知失败

免费 AkShare、Baostock 与 YFinance 数据源可能被上游限流或阻断。打开 **Data center**（`/data`）查看提供商能力与优先级，并检查日志中的上游超时或 HTTP 错误。可配置 Tushare 或 Longbridge 等带 Token 的行情源，以及 SerpAPI、Tavily、Bocha、Brave、MiniMax 或 SearXNG 等新闻搜索提供商。修改应用设置前，请先验证 Pod 的出站 HTTPS 连通性。

### 获取帮助

- [Daily Stock Analysis GitHub Issues](https://github.com/ZhuLinsen/daily_stock_analysis/issues)
- [Daily Stock Analysis 完整指南](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docs/full-guide_EN.md)
- [LLM 配置指南](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docs/LLM_CONFIG_GUIDE_EN.md)
- [Daily Stock Analysis README](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/README.md)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Daily Stock Analysis 采用 [MIT 许可证](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/LICENSE)。此 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
