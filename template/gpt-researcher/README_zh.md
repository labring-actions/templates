# 在 Sealos 上部署和托管 GPT Researcher

GPT Researcher 是一款自主 AI 深度研究智能体，可检索网页与本地文档并生成带引用来源的详尽报告。本 Sealos 模板以单副本非 root StatefulSet 部署摘要固定的 `ghcr.io/assafelovic/gpt-researcher:3.8.1` 镜像，挂载两块持久化卷保存文档与报告，并配置 HTTPS 与 WebSocket `/ws` 路由及同源安全校验。

![GPT Researcher 英文官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/gpt-researcher/website-screenshot.webp)

## 关于 GPT Researcher 托管

部署会创建一个运行 `ghcr.io/assafelovic/gpt-researcher:3.8.1` 的单副本 StatefulSet，使用非 root 用户 `gpt-researcher`（`UID/GID 1000`、`fsGroup: 1000`、`OnRootMismatch`），并挂载两块 `1Gi` `openebs-backup` ReadWriteOnce 卷至 `/usr/src/app/outputs` 与 `/usr/src/app/my-docs`。ClusterIP Service 将 `80` 端口转发至容器 `8000` 端口，HTTP Ingress 暴露 Web 界面与 REST API，独立 WebSocket Ingress 以 `3600s` 超时路由 `/ws`，App 卡片提供一键访问入口。`CORS_ALLOW_ORIGINS` 与 `ALLOWED_WS_ORIGINS` 已锁定至当前 Sealos 域名，并启用 `RESTRICT_CLIENT_MCP_STDIO=true`。

Sealos 线上实测从 `1` CPU / `1024Mi`（冷启动 `125.3MiB`、`0/94` 限流）下调测试了 `500m/256Mi`（冷启动限流 `51/120 = 42.5%`，60 秒后仍为 `51/319 = 16.0%`）。最终定档 `1` CPU / `256Mi` 后，冷启动内存 `120.4MiB`（`126,251,008` 字节）、限流 `0/95`（`0.00%`），稳定运行 60 秒后内存 `120.5MiB`（`126,337,024` 字节）、限流 `0/290`（`0.00%`），`/`、`/api/reports`、`/files/` 与 `/.well-known/agent-discovery.json` 均返回 HTTP `200`，携带同源 `Origin` 的 `wss://.../ws` 正常握手，上传至 `/usr/src/app/my-docs` 的文件在 Pod 重建后完整保留。

## 常见使用场景

- **自主网页深度研究**：接入 OpenAI 兼容大模型与 Tavily 等检索引擎，自动抓取信息并生成带引用的研究报告。
- **本地文档检索分析**：通过 `/upload/` 上传参考文件至持久化目录 `/usr/src/app/my-docs`，基于私有文档开展问答与综述。
- **Agent 发现与 API 集成**：通过 `/api/reports`、`/files/` 与 `/.well-known/agent-discovery.json` 对接自动化工作流。
- **可视化研究控制台**：在统一 HTTPS 页面中查看 WebSocket 连接状态、历史报告、文风、信源和域名筛选条件。

## GPT Researcher 托管依赖

- 一个可调度单副本 StatefulSet（限额 `1` CPU / `256Mi` 内存、`1Gi` 临时存储）并提供两块 `1Gi` `openebs-backup` ReadWriteOnce 卷的 Sealos 工作空间。
- 执行真实研究任务时需要 LLM API 密钥（如 OpenAI 或兼容接口）以及检索服务密钥（如 Tavily）。

### 部署依赖

- [GPT Researcher 官方网站](https://gptr.dev) - 产品介绍、基准评测与文档入口。
- [GPT Researcher GitHub 仓库](https://github.com/assafelovic/gpt-researcher) - 源码、发行版本与镜像构建。
- [GPT Researcher Dockerfile](https://github.com/assafelovic/gpt-researcher/blob/v3.8.1/Dockerfile) - 非 root 容器镜像、Chromium/Firefox 抓取组件与启动命令。

## 实现细节

### 架构组件

- **StatefulSet（`${{ defaults.app_name }}`）**：运行 `ghcr.io/assafelovic/gpt-researcher:3.8.1`，以 Uvicorn（`--workers 1`）在 TCP `8000` 上同时提供 FastAPI API、`/ws` WebSocket 与内置静态 Web 界面。
- **持久化卷（`openebs-backup`，`ReadWriteOnce`）**：两块 `1Gi` 存储卷分别挂载至 `/usr/src/app/outputs`（`vn-usrvn-srcvn-appvn-outputs`）和 `/usr/src/app/my-docs`（`vn-usrvn-srcvn-appvn-myvn-docs`）。
- **Service（`${{ defaults.app_name }}`）**：ClusterIP 服务将 `80` 端口转发至容器 `8000` 端口（`http`）。
- **HTTP Ingress（`${{ defaults.app_name }}`）**：托管 TLS HTTPS 入口 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，配置 `32m` 上传上限与 `300s` 超时。
- **WebSocket Ingress（`${{ defaults.app_name }}-ws`）**：独立 `backend-protocol: WS` 路由覆盖 `/ws` 路径，读写超时设为 `3600s` 以支持实时研究进度推送。
- **App（`${{ defaults.app_name }}`）**：Sealos 桌面卡片，打开 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。

### 配置

- **镜像**：`ghcr.io/assafelovic/gpt-researcher:3.8.1@sha256:084b918906584d7096ee2d3f79d901f1d53d8071850ddf71221cb86a208eb787`。
- **可选输入**：`openai_api_key`（`OPENAI_API_KEY`）与 `tavily_api_key`（`TAVILY_API_KEY`）默认留空，便于部署后直接验证界面再按需补充密钥。
- **服务与日志**：`HOST=0.0.0.0`、`PORT=8000`、`WORKERS=1`、`LOG_TO_FILE=false`、`LOGGING_LEVEL=INFO`、`TZ=Asia/Shanghai`、`DOC_PATH=/usr/src/app/my-docs`。
- **WebSocket 与 CORS 加固**：`CORS_ALLOW_ORIGINS` 与 `ALLOWED_WS_ORIGINS` 锁定为 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`；`RESTRICT_CLIENT_MCP_STDIO` 设为 `'true'`。
- **运行用户与安全上下文**：以 `gpt-researcher`（`UID/GID 1000`）运行，配置 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`automountServiceAccountToken: false`、`enableServiceLinks: false` 与 `terminationGracePeriodSeconds: 30`。
- **健康探针**：启动（`5s/5s/36`）、就绪（`10s/5s/3`）和存活（`30s/5s/3`）探针均检测 `http` 端口上的 GET `/` 响应。

### 资源分配

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | --- | --- | --- | --- | --- |
| GPT Researcher（`${{ defaults.app_name }}`） | `100m` | `1` | `25Mi` | `256Mi` | `1Gi` `/usr/src/app/outputs` + `1Gi` `/usr/src/app/my-docs`（`openebs-backup`），临时存储 `256Mi/1Gi` |

Sealos 线上实测在 `1` CPU / `256Mi` 档位下冷启动内存 `120.4MiB`、CFS 限流 `0/95`（`0.00%`），稳定运行 60 秒后为 `120.5MiB`、限流 `0/290`（`0.00%`）（对比 `500m/256Mi` 冷启动限流达 `42.5%`），零 OOM、零重启。

## 为什么在 Sealos 上部署 GPT Researcher？

- **一键部署**：通过单个 [Sealos](https://sealos.io) 模板即可部署带持久化目录、HTTPS 与独立 `/ws` WebSocket 路由的 GPT Researcher。
- **Kubernetes 底座**：以非 root StatefulSet 运行，具备明确的 `fsGroup` 卷权限与同源 CORS/WebSocket 限制。
- **按需计费资源**：基础请求仅 `100m` CPU 与 `25Mi` 内存，同时保留 `1` CPU / `256Mi` 上限确保 Python 快速启动。
- **持久化存储**：上传文档与生成报告分别存储在 `/usr/src/app/my-docs` 和 `/usr/src/app/outputs`，Pod 重建后数据完整保留。

## 部署指南

1. 打开 [GPT Researcher 模板页](https://sealos.io/products/app-store/gpt-researcher) 并点击 **Deploy Now**（立即部署）。
2. 可按需填入 `openai_api_key` 与 `tavily_api_key`，也可保持为空先验证页面再在部署后补充环境变量。
3. 镜像拉取完成后，通常 2-3 分钟即可完成部署。确认 StatefulSet 变为 `1/1 Running`（`0` 次重启）且两块 `openebs-backup` PVC 均为 `Bound`。
4. 打开生成的公网 HTTPS 地址进入 GPT Researcher 控制台。
5. 点击 **Start Researching** 跳转研究表单，配置报告类型、文风、信源（`The Web` 或本地文档）和最大抓取数，或点击顶部 **Status** 与 **History** 查看状态与历史。

## 访问与安全

GPT Researcher 默认 Web 服务未内置账号登录（`/.well-known/agent-discovery.json` 返回 `"auth":"none"`）。模板已通过 `CORS_ALLOW_ORIGINS` 与 `ALLOWED_WS_ORIGINS` 将浏览器 API 和 WebSocket 限制为当前 Sealos 域名，并设置 `RESTRICT_CLIENT_MCP_STDIO=true` 禁止客户端传入本地 MCP 命令。若供团队或敏感场景使用，建议在公网域名前加挂 OAuth2 Proxy 或 Basic Auth。

## 使用 GPT Researcher

### 研究表单、文件上传与 WebSocket

- **本地文档**：通过 `/upload/` 上传文件或在表单选择本地信源，文件保存在 `/usr/src/app/my-docs` 并可通过 `/files/` 列出。
- **实时进度**：浏览器通过独立 WebSocket Ingress 访问 `wss://<app_host>.<Sealos domain>/ws` 获取实时输出。
- **报告产物**：完成的报告与 JSON 日志存放在 `/usr/src/app/outputs`，可通过 `/api/reports` 查询。

## 存储与持久化

持久化状态存储在两块 `1Gi` `openebs-backup` ReadWriteOnce 卷中：`/usr/src/app/outputs`（报告与日志）与 `/usr/src/app/my-docs`（上传文档）。实测经多次容器配置升级与 Pod 重建后，通过 `/upload/` 上传的 `sealos-gptr-qa.txt` 仍可在 `/files/` 中正常读取。

## 扩缩容

GPT Researcher 使用本地文件存储与 `WORKERS=1` 运行，依赖两块 `ReadWriteOnce` 卷，因此本模板固定为单副本（`minReplicas: 1`、`maxReplicas: 1`）。

若需执行依赖无头 Chromium/Firefox 抓取或导出大体积 PDF/DOCX 的高负载任务：

- 在 Sealos 画布中将内存限额从 `256Mi` 上调至 `512Mi` 或 `1024Mi`（高并发时可同步调升 CPU 至 `2`）。
- 留存大量文档或报告归档时，可将 `/usr/src/app/outputs` 或 `/usr/src/app/my-docs` 扩容至 `1Gi` 以上。

## 故障排查

### WebSocket 显示 `Disconnected` 或握手返回 `403`

请核对 `ALLOWED_WS_ORIGINS` 与 `CORS_ALLOW_ORIGINS` 是否与实际 `https://<app_host>.<Sealos domain>` 域名完全一致，并确认 `${{ defaults.app_name }}-ws` Ingress 配置了 `nginx.ingress.kubernetes.io/backend-protocol: WS` 路由 `/ws`。

### 执行研究报缺少 API 密钥或内存不足

请在 Sealos 应用环境变量中补充 `OPENAI_API_KEY` 与 `TAVILY_API_KEY`（或兼容提供商变量）；若无头浏览器抓取导致内存吃紧，请将内存从 `256Mi` 提升至 `512Mi` 或 `1024Mi`。

### 获取帮助

- [GPT Researcher 官方文档](https://gptr.dev)
- [GPT Researcher GitHub Issues](https://github.com/assafelovic/gpt-researcher/issues)
- [Sealos 官方文档](https://sealos.io/docs)

## 许可证

GPT Researcher 基于 [Apache-2.0 许可证](https://github.com/assafelovic/gpt-researcher/blob/main/LICENSE) 发布。
