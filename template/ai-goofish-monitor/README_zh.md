# 在 Sealos 上部署和托管 AI Goofish Monitor

AI Goofish Monitor 是自托管的闲鱼多任务实时监控与 AI 视觉分析平台，内置 Vue 管理看板、无头 Playwright Chromium 抓取引擎、任务调度器与 WebSocket 实时日志。本 Sealos 模板以单副本 StatefulSet 运行固定摘要的 GHCR 镜像，提供持久化存储、自动生成的管理员密码以及独立的 HTTP 与 WebSocket Ingress 路由。

![AI Goofish Monitor 英文看板截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ai-goofish-monitor/website-screenshot.webp)

## 托管说明

本部署创建单个单副本 StatefulSet（运行 `ghcr.io/usagi-org/ai-goofish`）、三个 `1Gi` ReadWriteOnce 持久化卷（挂载 `/app/data` SQLite 数据库、`/app/state` 登录状态和 `/app/images` 图片缓存）、一个 ClusterIP Service、两条 TLS Ingress 规则（`/` 转发 HTTP，`/ws` 转发实时日志 WebSocket），以及一个 Sealos 应用入口。

Sealos 线上实测确认：Pod 在 69 秒内零重启完成部署，`/health` 返回 HTTP `200`（`{"status":"healthy"}`），`wss://<host>/ws` 成功建立连接，使用 `admin` 与自动生成的 `WEB_PASSWORD` 登录后进入英文 **Dashboard**，**Tasks**、**Accounts**、**Results**、**Logs** 与 **Settings** 页面均可正常切换。

## 常见使用场景

- **自动化商品监控**：使用无头 Chromium 按关键词与地区定时抓取闲鱼商品。
- **AI 视觉分析筛选**：接入任意兼容 OpenAI 格式的视觉模型 API，自动评估并汇总匹配商品。
- **实时看板与日志**：在一个网页控制台查看任务状态、价格走势、推荐结果与实时日志。
- **登录态与数据持久化**：Pod 重建后保留 SQLite 记录、账号登录态与商品图片。

## AI Goofish Monitor 部署依赖

- 可调度一个 StatefulSet（上限 `1` CPU / `512Mi`）及 `openebs-backup` 上三个 `1Gi` ReadWriteOnce 卷的 Sealos 工作区。
- 可选的 OpenAI 兼容视觉模型凭据（`openai_api_key`、`openai_base_url`、`openai_model_name`），可在部署时填写或在 **Settings** 页面后置配置。
- 如需抓取需要登录态的搜索结果，需通过浏览器扩展或账号管理导入闲鱼登录状态。

### 部署相关链接

- [AI Goofish Monitor GitHub 仓库](https://github.com/Usagi-org/ai-goofish-monitor)：源码、文档与使用说明。
- [官方 Docker Compose 文件](https://github.com/Usagi-org/ai-goofish-monitor/blob/master/docker-compose.yaml)：上游 `8000` 端口、SQLite 路径与卷挂载契约。
- [AI Goofish Monitor GitHub 问题反馈](https://github.com/Usagi-org/ai-goofish-monitor/issues)：上游缺陷报告与支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/ai-goofish-monitor`）**：定义元数据、图标、截图、README 链接、`ai` 与 `tool` 分类、自动生成的 `app_name`、`app_host` 与 `web_password`，以及可选的 AI 视觉模型输入项。
- **StatefulSet（`${{ defaults.app_name }}`）**：单副本运行 `ghcr.io/usagi-org/ai-goofish@sha256:3a22ccea70aefbd5f1a62e2595113a13ec1f6ad5c4f1b9311cca95cda4bd6f30`，由 `tini` 托管 `uvicorn` 监听 `8000/tcp`。
- **持久化卷（`vn-appvn-data`、`vn-appvn-state`、`vn-appvn-images`）**：三个 `1Gi` ReadWriteOnce 卷分别保存 SQLite 数据库（`/app/data/app.sqlite3`）、浏览器登录态（`/app/state`）与商品缩略图（`/app/images`）。
- **Service 与 Ingress**：ClusterIP Service 将 `80/tcp` 映射到容器 `8000/tcp`；根路径 Ingress（`/`）转发 HTTP，独立 WebSocket Ingress（`/ws`，`backend-protocol: WS`，读写超时 3600 秒）转发实时日志。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：从 Launchpad 与 Canvas 打开 `https://<app_host>.<Sealos 域名>`。

**配置：**

- **镜像与端口**：`ghcr.io/usagi-org/ai-goofish@sha256:3a22ccea70aefbd5f1a62e2595113a13ec1f6ad5c4f1b9311cca95cda4bd6f30`，监听 `8000/tcp`。
- **数据库与抓取参数**：`APP_DATABASE_FILE=/app/data/app.sqlite3`、`RUN_HEADLESS=true`、`LOGIN_IS_EDGE=false`、`PCURL_TO_MOBILE=true`。
- **认证**：`WEB_USERNAME=admin`，`WEB_PASSWORD` 为自动生成的 24 位随机密码（`${{ defaults.web_password }}`）。
- **可选 AI 输入**：`openai_api_key`、`openai_base_url` 与 `openai_model_name` 分别映射到 `OPENAI_API_KEY`、`OPENAI_BASE_URL` 与 `OPENAI_MODEL_NAME`。
- **健康探针**：启动探针（`5s`）、就绪探针（`10s`）与存活探针（`30s`）请求 `http` 端口的 `GET /health`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| AI Goofish Monitor StatefulSet | 100m | 1 | 51Mi | 512Mi | 3 × 1Gi RWO（`/app/data`、`/app/state`、`/app/images`） |

在 `1` CPU / `512Mi` 档位下实测 cgroup 统计：CFS 限流为 `0/206`（`0%`），空闲内存占用 `65.4MiB`（`68616192` 字节），零 OOM、零重启。`512Mi` 内存上限为无头 Playwright Chromium 任务预留运行空间。

## 为什么在 Sealos 上部署 AI Goofish Monitor？

- **一键部署**：在 [Sealos](https://sealos.io) 通过单个模板完成容器、持久化卷、HTTPS 与 WebSocket 路由配置。
- **内置无头 Chromium**：镜像预装 Playwright Chromium，无需额外配置本地浏览器。
- **自动随机管理员密码**：每次部署自动生成 `WEB_PASSWORD`，避免使用上游默认的 `admin123`。
- **状态持久化**：Pod 重建后保留 SQLite 任务、登录 Cookie 与图片缓存。
- **按量付费弹性扩容**：从 `100m / 51Mi` 请求起步，任务增多时在 Canvas 中直接调整。

## 部署指南

1. 打开 [AI Goofish Monitor 模板](https://sealos.io/products/app-store/ai-goofish-monitor) 并点击 **Deploy Now**。
2. 按需填写 `openai_api_key`、`openai_base_url` 与 `openai_model_name` 以启用 AI 分析，或部署后在 **Settings** 中配置。
3. 提交部署。镜像拉取完成后，典型部署耗时约 2-3 分钟。
4. 等待 StatefulSet 进入 `1/1 Running` 且重启次数为 `0`，并确认三个 PVC 状态均为 `Bound`。
5. 在 Canvas 的 StatefulSet 详情中读取自动生成的 `WEB_PASSWORD` 环境变量。
6. 打开公网 HTTPS 地址，在登录页按需切换 **English** 或 **中文**，使用用户名 `admin` 与 `WEB_PASSWORD` 登录。
7. 依次查看 **Dashboard**、**Tasks**、**Accounts**、**Results**、**Logs** 与 **Settings** 页面确认运行正常。

## 登录与访问

AI Goofish Monitor 默认在 `/login` 启用管理员登录（`WEB_USERNAME=admin`，自动生成 24 位随机 `WEB_PASSWORD`）。

1. 在 Sealos Canvas 打开 AI Goofish Monitor StatefulSet，复制自动生成的 `WEB_PASSWORD` 环境变量（请勿公开传播）。
2. 打开 `https://<app_host>.<Sealos 域名>/login`。
3. 可在登录卡片顶部切换 **English** 或 **中文**。
4. 输入用户名 `admin` 并粘贴 `WEB_PASSWORD`，点击 **Sign In**（或 **登录**）。
5. 如需轮换密码，在 Canvas 中修改 `WEB_PASSWORD` 并等待滚动更新即可。

## 使用 AI Goofish Monitor

### 看板、任务与账号管理

登录后，**Dashboard** 展示活跃任务数、已扫描商品数、AI 推荐结果与最近活动。通过 **Accounts** 导入闲鱼登录状态，在 **Tasks** 创建关键词与调度规则，在 **Results** 浏览命中商品，在 **Logs** 通过 `/ws` 查看实时抓取日志。

### 配置 AI 分析

若部署时留空了可选 AI 参数，可在网页 **Settings** 页面（或在 Canvas 中设置 `OPENAI_API_KEY`、`OPENAI_BASE_URL` 与 `OPENAI_MODEL_NAME`）填入支持视觉理解的模型端点与密钥。

## 存储与持久化

三个 `1Gi` ReadWriteOnce 卷分别持久化运行状态：`/app/data` 保存 `app.sqlite3` 与任务元数据，`/app/state` 保存浏览器登录状态，`/app/images` 保存商品缩略图。Pod 替换后三个卷均会保留。建议定期备份 `/app/data` 与 `/app/state`。

## 扩缩容

由于 SQLite 与内置任务调度器在单容器内运行且挂载了 `ReadWriteOnce` 卷，本模板将 AI Goofish Monitor 固定为单副本。同时运行多个 Playwright 抓取任务时，请按 Sealos 资源阶梯逐档提高 CPU 与内存。

## 故障排查

### 启动日志提示未完整设置 OpenAI 配置

留空可选 AI 参数首次启动时，日志会打印未设置 `OPENAI_BASE_URL` 与 `OPENAI_MODEL_NAME` 的警告。看板、任务调度与 WebSocket 日志仍可正常使用；在 **Settings** 或 Canvas 填写兼容 OpenAI 的视觉模型参数后即可启用 AI 商品分析。

### 未认证访问 `/api/tasks` 返回 HTML

FastAPI 对未匹配路由返回 SPA 入口 `index.html`。直接调用受保护接口需携带与 `WEB_USERNAME`、`WEB_PASSWORD` 对应的 HTTP Basic 认证头。

### 获取帮助

- [AI Goofish Monitor GitHub 仓库](https://github.com/Usagi-org/ai-goofish-monitor)
- [AI Goofish Monitor GitHub 问题反馈](https://github.com/Usagi-org/ai-goofish-monitor/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

AI Goofish Monitor 采用 MIT 许可证，详见 [AI Goofish Monitor GitHub 仓库](https://github.com/Usagi-org/ai-goofish-monitor)。本 Sealos 模板遵循 templates 仓库的许可证。
