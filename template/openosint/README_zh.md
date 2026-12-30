# 在 Sealos 上部署和托管 OpenOSINT

OpenOSINT 是开源的 OSINT 调查与安全研究 Web 工作台，内置 22 个公开情报工具、实体关系图谱、地球仪视图与可选 AI 对话能力。此 Sealos 模板以单副本 StatefulSet 部署 OpenOSINT `2.44.0`，挂载持久化 `/data` 卷，并默认启用 HTTP Basic 登录鉴权、Host 校验与托管 HTTPS Ingress。

![OpenOSINT 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openosint/website-screenshot.webp)

## 关于托管 OpenOSINT

OpenOSINT 在官方 `ghcr.io/openosint/openosint:2.44.0` 容器内运行 FastAPI Web 服务（`openosint web`），并内置可选的 `holehe`、`sherlock-project` 与 `sublist3r` 等命令行工具。通过界面保存的 API 密钥、首启自动生成的登录口令（`config.env`）、会话历史（`history/`）以及追加式 SQLite 实体关系图谱（`graph.db`）均保存在 `/data`（`OPENOSINT_HOME=/data`）对应的 `1Gi` `ReadWriteOnce` 持久卷中。

监听公网地址（`0.0.0.0:8080`）时，OpenOSINT 默认开启 HTTP Basic 登录（`OPENOSINT_REQUIRE_LOGIN=1`），并在未手动开启前禁用主动/高噪音扫描工具。首次启动且未指定 `OPENOSINT_SETUP_TOKEN` 时，程序会自动生成 64 位十六进制口令，写入 `/data/config.env`（权限 `0600`）并在 Pod 日志中仅打印一次。DNS 与 IP 情报等免密钥工具开箱即用；Anthropic、OpenAI 兼容接口、Ollama 与第三方情报密钥可随时在网页 **Settings** 中保存。

## 常见使用场景

- **域名与 IP 情报查询**：在浏览器工作台直接执行被动 DNS、SPF/DMARC、WHOIS 与 IP 归属/ASN 查询。
- **实体关系图谱调查**：将调查实体沉淀到本地 SQLite 图谱，并在 `/graph` 页面浏览、复核与导出子图。
- **自托管安全研究**：将服务商 API 密钥、调查元数据与历史记录保留在自有持久卷中，避免托管给第三方 SaaS。
- **可选 AI 辅助分析**：在 **Settings** 配置 Anthropic、OpenAI 兼容端点或 Ollama，用自然语言编排 22 个公开情报工具。

## OpenOSINT 托管依赖

本模板自动部署单副本 OpenOSINT StatefulSet、`1Gi` `openebs-backup` 持久卷（挂载至 `/data`）、`8080` 端口 ClusterIP Service、Sealos 托管 HTTPS Ingress 与 Sealos App 入口。无需外部数据库、Redis 缓存或对象存储桶。

### 部署依赖

- [OpenOSINT 官方网站](https://openosint.tech) - 产品概览、工具目录与托管 Investigator Board 说明
- [OpenOSINT GitHub 仓库](https://github.com/OpenOSINT/OpenOSINT) - 源代码、`Dockerfile`、`docker-compose.yml` 与 MIT 许可证
- [OpenOSINT 官方文档](https://openosint.tech/docs/) - 工具手册、MCP 服务接入与自托管说明
- [OpenOSINT 容器镜像包](https://github.com/OpenOSINT/OpenOSINT/pkgs/container/openosint) - 官方 `ghcr.io/openosint/openosint:2.44.0` 镜像

## 实现细节

**架构组件：**

- **OpenOSINT 服务端（`openosint`）**：单副本 StatefulSet，运行 `ghcr.io/openosint/openosint:2.44.0`（端口 `8080`），设置 `automountServiceAccountToken: false`，沿用官方入口命令（`ln -sf /data/.env /app/.env && exec openosint web --host 0.0.0.0 --port ${PORT:-8080} --no-browser --allow-remote`）。
- **持久卷（`vn-data`）**：`1Gi` `ReadWriteOnce` PVC（`openebs-backup`），挂载至 `/data`（保存 `config.env`、`graph.db` 与 `history/`）。
- **Service、Ingress 与 App**：ClusterIP Service 暴露 `8080` 端口；Sealos 托管 HTTPS Ingress 将 `/` 路由至 `8080`，设置 `proxy-body-size: 32m` 与 `300s` 读写超时，并注册 Sealos App 入口。

**配置：**

- **镜像**：`ghcr.io/openosint/openosint:2.44.0@sha256:0506387676b87c06e0b2c0c5cc7199eae9d6c5c4215b57d5fb732b41b0ba23a1`
- **端口**：`8080`（容器与 Service 端口，经 Sealos HTTPS Ingress 对外发布）
- **公网地址与 Host 白名单**：`OPENOSINT_ALLOWED_HOSTS=${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 保护已鉴权接口免受 DNS 重绑定攻击；`OPENOSINT_TRUSTED_PROXY=true` 声明前置 Sealos Ingress 反向代理
- **认证**：`OPENOSINT_REQUIRE_LOGIN=1` 对页面、静态资源、文档与 API 强制 HTTP Basic 认证（任意用户名均可；密码为首次启动打印在 Pod 日志并持久化于 `/data/config.env` 的 64 位十六进制 `OPENOSINT_SETUP_TOKEN`，文件权限 `0600`）
- **路径与时区**：`PORT=8080`、`OPENOSINT_HOME=/data`、`TZ=Asia/Shanghai`
- **运行用户**：沿用镜像默认 `root`（`uid=0`），用于启动时维护 `/app/.env -> /data/.env` 软链并在 `/data` 写入 `0600` 配置文件
- **健康探针**：启动、就绪与存活探针请求端口 `8080` 的 `GET /api/health`（由 `LoginMiddleware` 免鉴权直接返回 HTTP `200 {"status":"ok"}`）
- **首启行为与可选密钥**：无需填写部署输入项；启动后默认开启被动模式且不预置 AI 密钥，后续可在 **Settings** 中保存模型与第三方情报密钥至 `/data/config.env`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenOSINT 服务端（`openosint`） | 100m | 1 | 25Mi | 256Mi | 1Gi（`/data`） |

在 Sealos Cloud 实测确认未授权 `GET /api/health` 返回 `200 {"status":"ok"}`，未授权 `/` 与错误密码返回 `401`，缺少 `X-OpenOSINT-Request` 的 `/api/*` 请求返回 `403`，未知工具 `POST /api/run/nonexistent_tool` 与缺失实体 `GET /api/graph/entity?entity_id=nonexistent-qa-id` 返回 `404`，实测 `search_dns`（`example.com`，`0.64s`）与 `search_ip`（`8.8.8.8`，`0.35s`）查询正常，浏览器核验 `/`、`/graph` 与 `/docs/` 渲染正常，配置写入（`OPENAI_MODEL`、`OPENOSINT_ALLOW_ACTIVE` 与 `OPENOSINT_SETUP_TOKEN`）在 StatefulSet 滚动重建后从 `/data/config.env` 完整恢复且未重新生成口令，Pod 日志无报错或堆栈；调优将 CPU 从 `500m`（冷启动 CFS 限流 `58/244 = 23.77%`，调用工具后内存 `128.95Mi`）升至 `1` 核（`512Mi` 时限流降至 `1/98 = 1.02%`），并将内存降至 `256Mi`，实测冷启动内存 `118.19Mi`（限流 `1/89 = 1.12%`），`64.9s` 稳态窗口（`79` 次 HTTP `200` 请求）内存 `138.75Mi`、新增 CFS 限流 `0/314`（平均 CPU 约 `18.9m`）、`oom=0`、`restarts=0`。

## 为什么在 Sealos 上部署 OpenOSINT？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将容器部署、公网访问、持久化存储与运维统一在同一界面。在 Sealos 上部署 OpenOSINT 可获得：

- **一键部署**：免维护 Docker 宿主机与反向代理，直接拉起带登录保护、Host 校验与持久化 `/data` 的 `openosint:2.44.0`。
- **按量计费**：默认运行在实测 `1` 核 / `256Mi` 档位（稳态内存约 `139Mi`），仅在并发扫描需求增长时按需扩容。
- **自动 HTTPS**：Sealos 自动签发 TLS 证书，确保 HTTP Basic 凭据全程经由加密连接传输。
- **持久卷保存**：借助 `1Gi` `openebs-backup` PVC，确保 `/data/config.env`、`graph.db` 与 `history/` 在重启和升级后完整保留。
- **Canvas 与 AI 对话运维**：可在 Sealos Canvas 直接查看首启口令日志、监控资源水位、扩容磁盘并管理滚动升级。

## 部署指南

1. 打开 [OpenOSINT 模板](https://sealos.cn/products/app-store/openosint)，点击 **立即部署**（Deploy Now）。
2. 确认默认配置（无需填写输入项，首次启动自动生成 `OPENOSINT_SETUP_TOKEN`）并开始部署。
3. 等待 2-3 分钟，直至 Sealos Canvas 中 OpenOSINT StatefulSet 状态为就绪（`1/1`）。
4. 打开 Pod 日志复制首次启动打印的随机密码，访问生成的公网 HTTPS 地址完成登录。

## 登录与访问

OpenOSINT 对除未授权 `GET /api/health` 外的全部页面、静态资源、文档与 API 接口启用 HTTP Basic 认证：

1. 在 **Sealos Canvas** 打开 `openosint-*` StatefulSet -> **日志**，查找：
   `[*] Generated the password of this instance (any user name): <64-hex-token>`
2. 访问 `https://<app_host>.<domain>/`，**用户名填写任意值**（例如 `admin`），**密码**粘贴上述 64 位十六进制令牌。
3. 在授权使用确认弹窗中点击 **I have authorization — continue** 进入主工作台。
4. **核心页面与 API**：涵盖 **Chat**（`/`）、**Globe**、**Graph**（`/graph`）、**Docs**（`/docs/`）以及 **Settings**（将 Anthropic、OpenAI 兼容端点或第三方 OSINT 密钥保存至 `/data/config.env`，并可开关主动工具）。浏览器脚本自动携带 `X-OpenOSINT-Request: 1`；使用 `curl` 直连 API 时需附带 `-H 'X-OpenOSINT-Request: 1'` 与 HTTP Basic 凭据。
5. **预期未授权与负路径响应**：未授权 `GET /api/health` 返回 `200 {"status":"ok"}`；未授权 `/` 或错误密码返回 `401`；缺少 `X-OpenOSINT-Request` 的 `/api/*` 请求返回 `403`；`POST /api/run/nonexistent_tool` 与 `GET /api/graph/entity?entity_id=<missing>` 返回 `404`；未知前端路径按单页应用回退返回 `200` HTML。
6. **密码找回与重置**：生成的口令保存在 `/data/config.env`（`OPENOSINT_SETUP_TOKEN=...`）。可在 Sealos Canvas 进入 Pod 终端查看，或删除该行并重启 StatefulSet 以重新生成并打印到日志（也可手动配置 `openssl rand -hex 32` 生成的强 `OPENOSINT_SETUP_TOKEN` 环境变量）。

## 扩缩容

请将 OpenOSINT 保持为 `1` 副本，因为 `config.env`、`history/` 与 SQLite 实体关系图谱（`graph.db`）位于单个 `ReadWriteOnce` `/data` 持久卷（`1Gi`）上，且内存限流器运行在单个 Python 进程内。如需保存大型图谱或并发运行主动扫描工具（`sherlock`、`holehe`、`sublist3r`），请在 Sealos Canvas 纵向调升至 `2` 核 / `512Mi` 并按需扩容 `vn-data` 卷。

## 故障排查

### 忘记首启密码或需要轮换口令

OpenOSINT 仅在首次创建时于日志打印自动生成的 `OPENOSINT_SETUP_TOKEN`。如需查看或轮换，可在 Sealos Canvas 进入 `openosint-*` Pod 终端检查 `/data/config.env`，或删除 `OPENOSINT_SETUP_TOKEN` 行后重启以重新生成并打印新密码。

### 直接调用 API 返回 HTTP `403`

所有已鉴权的 `/api/*` 接口均强制校验 `X-OpenOSINT-Request: 1` 请求头以防跨站调用，且 `RequestGuardMiddleware` 按 `OPENOSINT_ALLOWED_HOSTS` 校验 `Host`。请为 `curl`/SDK 请求加上 `-H 'X-OpenOSINT-Request: 1'`，并将自定义域名以逗号分隔加入 `OPENOSINT_ALLOWED_HOSTS`。

### 容器因 `OPENOSINT_SETUP_TOKEN` 强度不足而退出

手动覆盖 `OPENOSINT_SETUP_TOKEN` 时，OpenOSINT 会拒绝长度不足 32 位、缺少字母或数字、或包含 `[A-Za-z0-9_-]` 以外字符的值。移除该覆盖项以自动生成合规口令，或使用 `openssl rand -hex 32` 的输出。

### 获取帮助

- [OpenOSINT 官方文档](https://openosint.tech/docs/)
- [OpenOSINT GitHub Issues](https://github.com/OpenOSINT/OpenOSINT/issues)

## 许可证

本 Sealos 模板遵循模板仓库许可证发布。上游 OpenOSINT 采用 MIT 许可证开源。
