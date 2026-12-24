# 在 Sealos 上部署和托管 Blunderbase

Blunderbase 是一个自托管的个人国际象棋数据库与分析平台，提供 React 网页应用、FastAPI 后端、SQLite 棋库、内置 Stockfish 引擎、PGN 与账号导入、后台分析队列、共享实时棋盘、笔记、收藏集、统计、开局探索器、可选的通信棋与布局库模式，以及面向 AI 助手的内置 MCP 服务。

![Blunderbase 官网展示](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/blunderbase/website-screenshot.webp)

## 关于 Blunderbase 托管

本 Sealos 模板将固定版本的 `ghcr.io/philphilphil/blunderbase:1.16.0@sha256:dc8236a4da81d38ba919d23af7f91f1d374b4cffaf06f21b29b758f5286941cb` 镜像部署为一个加固的单副本 StatefulSet。单个 Uvicorn 进程在 `8765` 端口同时提供 React 网页应用、`/api` 下的 JSON API、`/events` WebSocket、内置于 `/mcp` 的 MCP 服务、`/runner` 远程 Runner 网关、`/manual/` 离线手册和 `/health` 健康检查端点。挂载到 `/data` 的 `1Gi` ReadWriteOnce 卷以 WAL 模式保存 SQLite 数据库 `blunderbase.db`、上传的 PGN 文件、下载的引擎与权重、临时文件、会话、设置与 MCP 密钥哈希。

镜像内置 Debian Stockfish `15.1`，Blunderbase 会在首次启动时将其自动注册为默认分析引擎。浏览器端 Stockfish WebAssembly 资源同样打入镜像，应用会为页面返回 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: require-corp` 响应头，使浏览器引擎无需外部下载即可使用 `SharedArrayBuffer`。模板固定 `BLUNDERBASE_ANALYSIS_CONCURRENCY=1`，让容器内稳定运行一个分析 Worker；同步局面评估仍会在需要时临时启动第二个 Stockfish 进程。

一个 ClusterIP Service 将端口 `80` 转发到容器端口 `8765`。根路径 TLS Ingress 暴露浏览器应用、API、静态资源与 `/manual/`；第二个流式 TLS Ingress 在关闭缓冲并设置长超时的前提下转发 `/mcp`、`/events` 与 `/runner`。新部署的第一位访客负责设置唯一的所有者密码，长度至少 8 位，模板不提供预置账号或公开注册。2026-12-21 的线上验证覆盖了密码设置、登录、PGN 导入、Stockfish `15.1` 自动注册、50 万节点分析、`/analysis`、`/board` 与 `/stats` 页面、`/events` WebSocket、开启 AI 助手、创建 MCP Bearer 密钥、`/mcp` SSE 初始化、无效密钥与缺失静态资源响应、Pod 替换后的持久化，以及从 `500m / 256Mi` 到最终 `3` CPU / `512Mi` 的资源调优。

## 常见使用场景

- **个人国际象棋数据库**：在私有棋库中导入并整理 Lichess、Chess.com、FICS 对局与 PGN 文件。
- **赛后 Stockfish 分析**：对导入对局排队执行引擎分析，逐步查看评估并跟踪 `/analysis` 中的分析覆盖率。
- **开局与局面研究**：探索个人对局与参考局面，保存笔记、建立收藏集并演练开局布局库。
- **AI 辅助复盘**：连接支持 MCP 的助手，检索棋库、排队分析，并在共享 `/board` 上展示局面。
- **成长趋势跟踪**：通过 `/stats` 查看等级分、对局量、开局与胜负变化，同时把所有对局数据保存在自有基础设施中。
- **远程引擎卸载**：需要将分析负载移出 Sealos Pod 时，通过 `/runner` 注册独立引擎 Runner。

## Blunderbase 托管依赖

- 具备一个 StatefulSet、一个应用容器和一个 `1Gi` ReadWriteOnce 卷容量的 Sealos 命名空间。
- 一个自动生成的公网 HTTPS 主机名与通配符 TLS 证书。根路径 Ingress 提供应用与 API，流式 Ingress 承载 `/mcp`、`/events` 与 `/runner`。
- 支持 WebSocket 的现代浏览器。模板不需要外部数据库、Redis 缓存、消息队列、对象存储桶、SMTP 服务器或初始化容器。
- 从 Lichess、Chess.com 或 FICS 导入对局，或查询在线 Lichess 参考探索器时需要出站 HTTPS 访问；本地 PGN 导入与内置 Stockfish 分析无需外部服务。
- 使用 AI 助手时需要一个支持 MCP 的客户端，并通过网页中创建的专用 Bearer 密钥连接 `https://<app-host>.<Sealos 域名>/mcp`。
- 对 `/data` 持久卷进行运维备份。SQLite 数据库、导入对局、笔记、分析结果、设置与哈希凭据都保存在该卷中。

### 部署依赖

- [Blunderbase 官方网站](https://blunderbase.org) — 产品概览、在线演示与文档入口。
- [Blunderbase 使用手册](https://blunderbase.org/manual/) — 用户、运维、引擎、Runner 与备份文档。
- [Blunderbase GitHub 仓库](https://github.com/philphilphil/blunderbase) — 源代码、发布版本与问题跟踪。
- [Blunderbase v1.16.0 发布树](https://github.com/philphilphil/blunderbase/tree/v1.16.0) — 与提交 `8e5aa2d96f8f0d659155b9327e2af11215832b08` 对应的固定上游源码。
- [官方 Dockerfile](https://github.com/philphilphil/blunderbase/blob/v1.16.0/docker/Dockerfile) — 构建 React 前端、离线手册、Python 后端与 Debian Stockfish 运行时的多阶段文件。
- [官方 Compose 文件](https://github.com/philphilphil/blunderbase/blob/v1.16.0/docker/docker-compose.yml) — 包含 `/data` 卷与 `8765` 端口的单服务参考部署。
- [反向代理部署指南](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/deploy.md) — 针对 `/mcp` 与 `/events` 流式流量的 Caddy 和 nginx 规则。
- [配置参考](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/configuration.md) — 路径、访问、网络、分析与 Runner 相关环境变量。
- [引擎指南](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/engines.md) — Stockfish 自动发现、UCI 参数、Maia 与浏览器引擎。
- [远程 Runner 指南](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/runners.md) — 容量模型与 Runner 注册流程。
- [AI 助手与 MCP 指南](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/guide/coach.md) — 功能开关、Bearer 密钥、客户端片段与可用 MCP 工具。
- [CLI 参考](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/cli.md) — `serve`、`import`、`accounts`、`engines`、`runners`、`set-password` 与 `db` 命令。
- [备份与恢复指南](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/backup.md) — SQLite 在线备份、恢复与 PGN 导出。
- [架构文档](https://github.com/philphilphil/blunderbase/blob/v1.16.0/docs/ARCHITECTURE.md) — 后端、存储、认证、MCP 与 Worker 设计。
- [Blunderbase 容器镜像](https://github.com/philphilphil/blunderbase/pkgs/container/blunderbase) — 发布的 GHCR 镜像与版本标签。
- [Blunderbase GitHub Releases](https://github.com/philphilphil/blunderbase/releases) — 版本发布说明与桌面安装包。
- [Blunderbase GitHub Issues](https://github.com/philphilphil/blunderbase/issues) — 上游支持与问题报告。
- [Blunderbase AGPL-3.0 许可证](https://github.com/philphilphil/blunderbase/blob/v1.16.0/LICENSE) — 上游完整许可证文本。

## 实现细节

**架构组件：**

- **Template CR（`Template/blunderbase`）**：声明 `Blunderbase` 标题、官方网站 `https://blunderbase.org`、GitHub 仓库、作者 `Phil Baum`、双语描述、Logo、官网截图、双语 README 链接、`game` 分类，以及使用 `blunderbase-${{ random(8) }}` 的 `app_name` 与 `app_host` 默认值。模板未声明 `spec.inputs`，运行时行为在应用内配置并持久化到 SQLite。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，并通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1` 与 `serviceName: ${{ defaults.app_name }}` 固定形态。它将 `vn-data` 卷挂载到 `/data`，不包含初始化容器，并使用 UID/GID `10001:10001` 与 `fsGroup: 10001`。
- **应用容器（`${{ defaults.app_name }}`）**：执行 `/app/docker/entrypoint.sh`，先运行 `blunderbase db upgrade`，再启动 `blunderbase serve` 监听 `8765` 端口。同一进程提供 React 前端、`/api` JSON 接口、`/events` WebSocket、`/mcp` Streamable HTTP 传输、`/runner` Runner 网关、`/manual/` 离线手册与 `/health`。镜像内置 Debian Stockfish `15.1`，首次启动时自动注册一次，并因 `BLUNDERBASE_ANALYSIS_CONCURRENCY` 固定为 `1` 而运行单个分析 Worker。
- **持久卷声明（`vn-data-${{ defaults.app_name }}-0`）**：在 `openebs-backup` 上创建 `1Gi` ReadWriteOnce 卷并挂载到 `/data`。它保存 SQLite 数据库 `/data/blunderbase.db`、上传的 PGN 文件、下载的引擎与权重、通过 `TMPDIR=/data` 写入的临时文件、所有者凭据、会话、设置、引擎记录与 MCP 密钥哈希。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露端口 `80` 并转发到命名端口 `http`（`8765`），供两个 Ingress 共用。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：将 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 上的前缀 `/` 路由到 Service 端口 `80`，使用 `${{ SEALOS_CERT_SECRET_NAME }}`，将 HTTP 重定向到 HTTPS，接受 `32m` 请求体，设置 `64k` 请求头与代理缓冲区，关闭响应与请求缓冲，使用 300 秒代理读写超时，并缓存 JS、CSS、GIF、JPEG 与 PNG 资源 30 天。
- **流式 TLS Ingress（`${{ defaults.app_name }}-streaming`）**：在同一主机上将精确路径 `/mcp` 以及前缀 `/events`、`/runner` 路由到 Service 端口 `80`。它使用 `nginx.ingress.kubernetes.io/backend-protocol: WS`、HTTP/1.1 上游连接、关闭缓冲、3600 秒代理读写超时、`32m` 请求体、HTTP 到 HTTPS 重定向与 `${{ SEALOS_CERT_SECRET_NAME }}`。将流式路由放在独立 Ingress 上，可以避免缓冲或重定向影响长连接 SSE、WebSocket 与 Runner 会话。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Blunderbase` 的 `link` App，使用 `displayType: normal`、生成的 HTTPS 地址和模板 Logo，供 Launchpad、Desktop 与 Canvas 使用。
- **运行时清单**：一个 StatefulSet、一个应用容器、一个 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、两个共享同一主机的 TLS Ingress、一个 App 入口和一个公网 HTTPS 地址。模板本地使用 SQLite，不包含独立数据库、缓存、队列服务、对象存储桶、初始化容器、Job、CronJob、HPA 或 SMTP 服务器。

**配置：**

- **固定镜像**：容器使用 `ghcr.io/philphilphil/blunderbase:1.16.0@sha256:dc8236a4da81d38ba919d23af7f91f1d374b4cffaf06f21b29b758f5286941cb`，构建自上游标签 `v1.16.0`（提交 `8e5aa2d96f8f0d659155b9327e2af11215832b08`）。镜像包含 Python 3.15、FastAPI、SQLAlchemy、Alembic、构建后的 React 19 前端、离线手册、Debian Stockfish `15.1` 与浏览器端 Stockfish WebAssembly 资源。
- **生成名称与公网源站**：`app_name` 与 `app_host` 默认使用 `blunderbase-${{ random(8) }}`。`BLUNDERBASE_PUBLIC_URL`、Ingress 主机、TLS 主机和 App URL 都使用 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。公网地址也会写入生成的 Runner 配置。
- **HTTP 端口与公开路由**：容器监听 `8765`，Service 将 `80` 映射到 `8765`。浏览器路由包括 `/`（Dashboard）、`/games`、`/games/:id`、`/collections`、`/explorer`、`/notes`、`/stats`、`/library/import`、`/library/manage`、`/analysis`、`/board`，启用后的 `/correspondence` 与 `/repertoire`，以及 `/settings/general`、`/settings/analysis`、`/settings/engines`、开启 AI 助手后的 `/settings/ai`、启用通信棋后的 `/settings/correspondence` 与 `/manual/`。`/import`、`/engines`、`/compute`、`/live` 与 `/assistant` 等旧路径会重定向到当前路由。
- **API、健康检查与流式端点**：`/api/*` 提供 JSON 接口，`/health` 返回 `{"status":"ok"}`，`/events` 是带登录校验的实时更新 WebSocket，`/mcp` 是受 Bearer 密钥保护的 Streamable HTTP MCP 端点，`/runner` 提供远程 Runner 连接。`/health`、`/auth/*`、`/mcp` 与构建后的网页壳不受浏览器会话 Cookie 守卫拦截；`/mcp` 强制执行自身的 Bearer 密钥检查。
- **流式代理要求**：根路径 Ingress 为普通浏览器请求使用 300 秒超时。独立流式 Ingress 在关闭缓冲、使用 HTTP/1.1 上游连接和 3600 秒读写超时的配置下转发 `/mcp`、`/events` 与 `/runner`。额外反向代理必须保留 `/mcp` 的 `Authorization` 头，不得将 `/mcp` 重定向到 `/mcp/`，并需为 SSE 与 WebSocket 流量关闭缓冲。
- **持久化路径与可写存储**：`BLUNDERBASE_DATA_DIR=/data`、`BLUNDERBASE_DB_PATH=/data/blunderbase.db` 与 `TMPDIR=/data` 将所有持久文件和临时写入放到 `1Gi` 卷上，因为根文件系统保持只读。SQLite 以 WAL 模式运行，保存对局、笔记、分析结果、收藏集、所有者凭据、会话、应用设置、引擎定义与 MCP 密钥。
- **分析引擎与并发**：Stockfish `15.1` 位于 `/usr/games/stockfish`，首次启动时自动注册为默认分析引擎一次。`BLUNDERBASE_ANALYSIS_CONCURRENCY=1` 固定一个分析 Worker，避免容器按 Pod 内可见的 32 个宿主机核心放大并发。同步接口 `/api/analysis/position` 会额外启动一个短生命周期 Stockfish 进程。镜像未内置 Maia/lc0；添加 Maia 或其他引擎遵循上游引擎指南，也可通过 `/runner` 注册远程 Runner。
- **浏览器引擎与隔离响应头**：镜像在构建时固定并打包 Stockfish WebAssembly 及神经网络文件，使浏览器内引擎无需从互联网获取资源即可工作。Blunderbase 在应用壳上返回 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: require-corp`，为多线程浏览器分析启用 `SharedArrayBuffer`。
- **认证配置**：所有者密码以加盐 `scrypt` 哈希保存在 SQLite；会话令牌以 SHA-256 哈希保存在数据库，并通过 HTTP-only、`SameSite` 会话 Cookie 下发，采用 30 天滑动有效期。`BLUNDERBASE_COOKIE_SECURE=true` 在 HTTPS Ingress 后强制启用 `Secure` 标志。连续五次错误密码会触发按客户端 IP 隔离的锁定，从 5 秒开始逐次翻倍，最长 5 分钟。
- **AI 助手与 MCP 认证**：新安装默认关闭 AI 助手功能开关。MCP 密钥只有在启用助手后的 Settings > AI / MCP 中才能创建，仅展示一次、以 SHA-256 哈希保存、可单独撤销，并在修改浏览器密码后保持有效。Bearer 密钥独立于浏览器密码；`/mcp` 只接受已创建的密钥，对无效或缺失密钥返回 HTTP `401`，对功能关闭状态返回 HTTP `403`（`assistant_disabled`）。
- **健康探针**：启动探针每 5 秒调用命名端口 `http` 上的 `GET /health`，超时 3 秒、失败阈值 60，提供 300 秒启动窗口。就绪探针每 10 秒调用，超时 3 秒、阈值 6；存活探针每 30 秒调用，超时 3 秒、阈值 3。
- **运行时安全**：Pod 以非 root UID/GID `10001:10001` 与 `fsGroup: 10001` 运行，采用 `fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp、`allowPrivilegeEscalation: false`、删除全部 Linux 能力、`readOnlyRootFilesystem: true`、`automountServiceAccountToken: false` 与 `terminationGracePeriodSeconds: 30`。
- **首次启动行为**：`blunderbase db upgrade` 将 `/data/blunderbase.db` 升级到当前 Alembic head，随后服务启动一个分析 Worker、Streamable HTTP 会话管理器与监听 `0.0.0.0:8765` 的 Uvicorn。模板不会预置对局、收藏集、笔记、密码或 MCP 密钥，引擎发现每个安装只执行一次。
- **时区**：模板未设置自定义时区变量；容器使用 UTC，日志时间戳采用 UTC。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Blunderbase 容器（`${{ defaults.app_name }}`） | 300m | 3 | 51Mi | 512Mi | `openebs-backup` 上的一个 `1Gi` ReadWriteOnce 卷，挂载到 `/data` |

2026-12-21 的线上调优使用容器 cgroup 指标 `/sys/fs/cgroup/cpu.stat`、`memory.current` 与 `memory.events`。初始 `500m / 256Mi` 档位在常驻 Stockfish 分析进程与同步 Stockfish 局面评估并存时触发了一次真实 `OOMKilled`（退出码 `137`，重启次数 `1`），且 `cpu.stat` 记录了 `582/1290` 个被节流的 CFS 周期。`1` CPU / `512Mi` 候选档位在 101.56 秒的 47 个样本中峰值达到 `1.0715` 核（`107.1%`）、节流 `165/638` 周期（`25.86%`）、内存 `314.41Mi`。`2` CPU / `512Mi` 候选档位在 106.26 秒的 66 个样本中峰值达到 `1.552` 核（`77.6%`）、节流 `16/698` 周期（`2.29%`）、内存 `298.44Mi`。最终 `3` CPU / `512Mi` 档位在全新滚动更新后经过 105.57 秒记录 64 个样本：容器进程启动后 8.91 秒 Ready，冷启动 CPU 峰值 `1.0378` 核（`34.6%`），代表性动作期间 CPU 峰值 `1.5121` 核（`50.4%`），内存峰值 `300.13Mi`，CFS 节流 `0/705` 周期（`0.0%`），Pod 零 OOM、零重启，Ready 后 59 个样本保持连续就绪。全部 50 个代表性操作成功，包括登录、页面与 API 读取、40 万节点 `multipv=2` 分析、九轮并发局面评估与练习对弈、队列轮询以及 MCP 初始化。

## 为什么在 Sealos 上部署 Blunderbase？

- **一键部署**：通过一个 Sealos 模板创建 StatefulSet、持久卷、Service、两个 TLS Ingress 与 App 入口。
- **完整的个人棋库**：导入 Lichess、Chess.com、FICS 对局与 PGN 文件，标注局面、建立收藏集，并使用 Stockfish 分析。
- **内置 MCP 集成**：开启 AI 助手、创建按客户端隔离的 Bearer 密钥，让支持 MCP 的工具使用同一棋库与共享棋盘。
- **持久化私有数据**：SQLite 数据库、导入对局、笔记、分析、设置与哈希凭据保存在持久卷中，Pod 替换后仍然保留。
- **公网 HTTPS 访问**：获得自动生成的 TLS 主机名、HTTP 到 HTTPS 自动重定向、`32m` 上传请求体，以及面向 `/mcp`、`/events` 与 `/runner` 的无缓冲流式路由。
- **Kubernetes 原生运维**：在 Canvas 中查看 StatefulSet、Pod、Service、Ingress 与 PVC。
- **经过实测的资源基线**：从已验证的 `300m / 51Mi` 请求与 `3` CPU / `512Mi` 上限开始运行，并发 Stockfish 工作负载下零 OOM、零重启且零 CFS 节流。
- **按量扩缩容**：棋库、分析深度与引擎并发增长时，通过 Canvas 资源卡片调整 CPU、内存与存储。
- **Canvas、AI 对话框与资源卡片**：在同一工作区查看拓扑、日志、事件与资源健康，并直接完成针对性调整。
- **开源可控**：在自有基础设施上运行 AGPL-3.0-or-later 国际象棋平台，同时自主掌控对局数据与 MCP 密钥。

## 部署指南

1. 打开 [Blunderbase 模板](https://sealos.io/products/app-store/blunderbase) 并点击 **Deploy Now**。
2. 保留生成的 `app_name` 与 `app_host` 值，或按需自定义。模板没有必填输入。拉取固定镜像、运行 SQLite 迁移、绑定 `1Gi` 卷、注册 Stockfish 并通过全部探针通常需要 2-3 分钟。
3. 部署后打开 Canvas，确认 StatefulSet 为 `1/1 Ready`，Blunderbase Pod 为 `Running` 且零重启，`vn-data-<app-name>-0` PVC 为 `Bound`，并确认 Service、根路径 Ingress、流式 Ingress 与 App 入口已创建。
4. 检查启动日志与公网健康端点：

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=160
curl -fsS https://<app-host>.<Sealos 域名>/health
```

启动日志会报告 `database at /data/blunderbase.db is at head`、`starting 1 analysis engine worker(s) with 1 database thread(s)`、`StreamableHTTP session manager started` 与 `Uvicorn running on http://0.0.0.0:8765`。健康端点返回 `{"status":"ok"}`。

5. 在浏览器打开 `https://<app-host>.<Sealos 域名>/`。全新安装会显示 **Choose the owner's password**，在两个输入框填写至少 8 位密码并点击 **Set the password and sign in**。系统没有用户名、邮箱注册或预置凭据；先设置密码者即成为所有者，因此请在部署后立即打开地址完成设置。
6. 打开 **Settings > Engines**（`/settings/engines`），确认存在已启用的 `stockfish` 行，版本为 `Stockfish 15.1`。该引擎在首次启动时自动注册。
7. 打开 **Library > Import**（`/library/import`），拖入 PGN 文件，或输入 Lichess、Chess.com、FICS 账号并点击 **Connect**。线上验证导入了包含 `QA White` 对 `QA Black` 的 PGN（Ruy Lopez C95，20 步），对局出现在 `/games/1`。
8. 打开导入的对局，在 Analyse 对话框排队分析并确认为完成状态。对局分析运行期间可打开 `/analysis`、`/board` 与 `/stats`，顶部队列状态和 `/events` WebSocket 会自动更新。
9. 如需启用 AI 助手，打开 **Settings > General > Features** 并开启 **AI assistant**。打开 **Settings > AI / MCP**（`/settings/ai`），在 **Bearer keys** 下输入名称、点击 **Create**，并在离开前用 **Copy key** 复制密钥。随后在 MCP 客户端中配置 `https://<app-host>.<Sealos 域名>/mcp` 与 `Authorization: Bearer <key>`，或使用 curl 验证端点：

```bash
curl -sS -N https://<app-host>.<Sealos 域名>/mcp \
  -H "Authorization: Bearer <mcp-key>" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}'
```

有效密钥返回 HTTP `200`、`content-type: text/event-stream`，以及包含 `"serverInfo":{"name":"blunderbase"}` 的 JSON-RPC `initialize` 结果；未认证或无效密钥返回 HTTP `401`。

10. 删除 Instance 前，请在 **Library > Manage > Download backup** 下载备份，并保留恢复所需的环境配置。删除 Instance 会移除 StatefulSet、Pod、Service、Ingress、App 以及派生 PVC。

## 使用 Blunderbase

### 登录与首次访问

Blunderbase 使用单所有者密码账号，不需要用户名。新部署会显示一次性的初始化页面，不存在默认密码、邮箱地址或公开注册流程。

1. 打开 `https://<app-host>.<Sealos 域名>/`。全新安装会显示 **Choose the owner's password**。
2. 在 **Password** 与 **Repeat it** 中输入至少 8 位密码，然后点击 **Set the password and sign in**。所有者凭据以加盐 `scrypt` 哈希保存到 SQLite，浏览器获得 HTTP-only 会话 Cookie。
3. 初始化完成后，再次访问应用会显示 **Sign in**，只需输入该密码。30 天会话有效期会在使用过程中自动顺延。
4. 连续五次输入错误密码会锁定该客户端 IP 5 秒，后续失败按倍数延长，最长 5 分钟；其他客户端地址不受影响。
5. 登录状态下可在 **Settings > General** 的修改密码对话框中更换密码。

如果忘记密码，可在容器中直接重置，无需重启服务：

```bash
kubectl -n <namespace> exec -it statefulset/<app-name> -c <app-name> -- \
  blunderbase set-password
```

按提示输入两次新密码。该命令会立即替换所有者密码，并让所有已登录浏览器会话失效；密码仍需至少 8 位。StatefulSet 只有一个 Pod 时，也可将执行目标写为 `<app-name>-0`。重置密码不会删除对局、分析、笔记、设置或 MCP 密钥；但修改密码不会撤销已创建的 MCP Bearer 密钥，需要在 **Settings > AI / MCP** 中逐个撤销。

### 棋库、导入与分析

左侧导航提供 Dashboard（`/`）、Games（`/games`）、Collections（`/collections`）、Explorer（`/explorer`）、Notes（`/notes`）、Stats（`/stats`）、Library（`/library/import` 与 `/library/manage`）、Analysis（`/analysis`）、Board（`/board`）以及设置页面。可选的 Correspondence（`/correspondence`）、Repertoire（`/repertoire`）与 AI / MCP（`/settings/ai`）页面只有在 **Settings > General > Features** 中打开对应功能开关后才会出现。

- **导入对局**：将 PGN 文件拖到窗口任意位置，或打开 **Library > Import**。对 Lichess、Chess.com 或 FICS，输入账号后点击 **Connect**；远程同步需要出站互联网访问。新导入的对局会自动排队等待 Stockfish 分析。
- **查看对局**：打开 `/games` 并选择对局，可查看着法、引擎分析线、评估、胜率曲线、笔记与引擎推荐的失误分类。
- **分析队列**：`/analysis` 展示已分析与剩余进度。顶部状态栏实时显示队列状态（清空后为 `Idle 0/0`），有任务时提供暂停与清除按钮。线上验证以 50 万节点、`multipv=2` 完成了一次分析，运行状态记录为 `done`。
- **共享实时棋盘**：`/board` 提供持续更新的分析棋盘。MCP 工具可以把棋盘切到指定对局或局面，浏览器与助手的变更通过 `/events` 同步。
- **探索器、笔记与统计**：`/explorer` 结合个人对局与参考局面，`/notes` 搜索并编辑局面笔记，`/stats` 汇总等级分、对局量、开局、结果与趋势。线上验证确认 `/analysis`、`/board` 与 `/stats` 均正常加载。

### AI 助手与 MCP

Blunderbase 不内置托管模型，而是通过 `https://<app-host>.<Sealos 域名>/mcp` 的 Streamable HTTP MCP 端点开放自有棋库与服务。

1. 打开 **Settings > General > Features** 并启用 **AI assistant**。无需重启，Settings 下会立即出现 AI / MCP 页面。
2. 打开 **Settings > AI / MCP**，在 **Bearer keys** 中创建具名密钥，用 **Copy key** 复制并妥善保存。密钥只展示一次，数据库只保存其 SHA-256 哈希。
3. 在客户端中配置 URL `https://<app-host>.<Sealos 域名>/mcp` 与请求头 `Authorization: Bearer <key>`。页面会生成适用于 Claude Code、Codex 与通用 MCP 客户端的现成片段。
4. 使用部署指南中的 curl 命令测试连接。有效密钥返回 HTTP `200` 与 `text/event-stream`；缺失或无效密钥返回 HTTP `401`；助手功能关闭时有效密钥返回 HTTP `403` 与 `assistant_disabled`。

可用工具覆盖搜索和打开对局、查找局面、查询开局探索器与 Lichess 参考数据库、读取统计、写入和检索笔记、排队与查询分析、报告 Runner 状态、管理收藏集、在启用布局库时提供布局库工具，以及把对局或局面放到共享 `/board` 上。助手无法修改引擎、API 密钥、功能开关或设置，也无法注册或撤销 Runner。请为每个客户端分别创建密钥，并在停用客户端时于 **Settings > AI / MCP** 撤销。

线上验证开启了 AI 助手、创建了一个 Bearer 密钥、通过 SSE 完成 HTTP `200` 的 JSON-RPC `initialize`，并确认无效 Bearer 令牌返回 HTTP `401`。MCP 会话通过 `/mcp` 的流式 Ingress 成功初始化，该代理会保留 `Authorization` 头、关闭缓冲并使用 3600 秒超时。

### 持久化与备份

所有持久化状态都位于 `/data` 下的 `vn-data-${{ defaults.app_name }}-0`：

- WAL 模式 SQLite 数据库 `/data/blunderbase.db`：对局、局面、笔记、分析评估、收藏集、所有者密码哈希、会话、设置、引擎定义与 MCP 密钥哈希。
- 上传的 PGN 文件、下载的引擎与权重，以及由 `TMPDIR=/data` 路由到 `/data` 的临时文件。

线上验证确认了 StatefulSet 滚动更新后的持久化：所有者密码、导入对局、Stockfish 注册记录、AI 助手开关与已创建的 MCP 密钥在 Pod 多次因资源档位调整而重建后仍可正常使用。

备份数据库时，打开 **Library > Manage > Download backup**。Blunderbase 使用 SQLite 在线备份接口生成包含已提交 WAL 事务且经过完整性校验的快照。相同操作也可通过 CLI 完成：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  blunderbase db backup /data/blunderbase-backup.db
```

请像保存密码一样保管备份，其中包含哈希凭据、设置与私有棋库。删除 Instance 前，应将已校验的备份复制出卷。恢复会替换数据库，必须停止 Blunderbase 后按[上游备份与恢复指南](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/backup.md)操作；**Library > Manage > Export PGN** 只是可移植对局归档，不能替代完整安装备份。

## 扩缩容

模板通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 将 StatefulSet 固定为单副本，且不包含 HorizontalPodAutoscaler。WAL 模式 SQLite 与 ReadWriteOnce `/data` 卷决定了支持的扩容路径是纵向扩容。运行多个副本需要共享数据库、共享会话与 MCP 密钥存储以及共享引擎协调，单节点模板不提供这些能力。

可通过 Canvas 资源卡片或直接修改 StatefulSet 调整 CPU 与内存，每次只改一个维度并等待新的滚动更新。已验证的起始配置为：

- Blunderbase 容器：请求 `300m` CPU / `51Mi` 内存，上限 `3` CPU / `512Mi` 内存。

每次调整后，应重新验证冷启动、密码登录、对局导入与分析、使用时的 `/mcp` 访问，并至少采样 60 秒，确认 CPU 低于上限的 70%、CFS 节流低于 10%、零 OOM、零重启且就绪状态稳定。提高 `BLUNDERBASE_ANALYSIS_CONCURRENCY` 前需要先增加内存，因为每个额外 Worker 都会再持有一个 Stockfish 进程。若希望把分析负载完全移出该 Pod，可按上游 Runner 流程创建 Runner，并通过 `https://<app-host>.<Sealos 域名>/runner` 连接。

初始 `1Gi` 卷保存 SQLite 数据库、PGN 上传文件、引擎二进制与临时文件。存储类支持在线扩容时应扩展 PVC；如果 `openebs-backup` 无法原地扩展，请安排维护窗口、备份 `/data`、创建更大卷、恢复数据库，并将 StatefulSet 指向新卷。提高引擎深度或导入大型归档前，应同时关注数据库大小、PGN 占用与 `/data` 剩余空间。

## 故障排查

### Pod 反复重启、出现 OOMKilled 或并发分析失败

初始 `500m / 256Mi` 模板档位在常驻分析引擎与同步局面评估同时运行时触发过一次真实 `OOMKilled`（退出码 `137`，重启次数 `1`）。内存压力可从 Pod 状态或 cgroup `memory.events` 观察：

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.status.containerStatuses[0].lastState}'
kubectl -n <namespace> exec <app-name>-0 -- cat /sys/fs/cgroup/memory.events
kubectl -n <namespace> top pod <app-name>-0 --containers
```

确认部署使用的模板为 `3` CPU / `512Mi` 档位，且 `BLUNDERBASE_ANALYSIS_CONCURRENCY` 为 `1`。如果导入大型 PGN 或配置了更大的 Stockfish `Hash` 后内存仍接近上限，请提升到下一个内存档位（`1024Mi`）并降低引擎哈希或并发后再试。在 `readOnlyRootFilesystem: true` 时，不得移除 `/data` 挂载。

### 分析缓慢或出现 CFS CPU 节流

Stockfish 属于 CPU 密集型进程。在 `500m`、`1` CPU 与 `2` CPU 上限下，线上调优分别记录了 `582/1290`、`165/638` 与 `16/698` 个被节流的 CFS 周期，且采样峰值超过 70% 验收线。最终 `3` CPU 上限记录了 `0/705` 个节流周期与 `50.4%` 峰值。可在容器中检查节流情况：

```bash
kubectl -n <namespace> exec <app-name>-0 -- sh -c \
  'cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/cpu.max'
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.spec.containers[0].resources}{"\n"}'
```

如果分析期间 `nr_throttled` 持续增加，请按 Sealos 阶梯提高一档 CPU 上限（例如从 `3` 提升到 `4`）并重新做 60 秒采样。除非同时增加 CPU 与内存，否则保持 `BLUNDERBASE_ANALYSIS_CONCURRENCY` 为 `1`，因为提高该值会成倍增加并发 Stockfish 进程和内存占用。同时确认 `/analysis` 没有长期滞留的队列任务。

### 忘记密码或账号被锁定

连续五次错误密码会临时封锁该客户端 IP，从 5 秒开始逐次翻倍，最长 5 分钟。等待退避结束或从其他客户端地址访问即可，所有者账号不会被永久锁定。

忘记密码时，可在运行中的容器内重置：

```bash
kubectl -n <namespace> exec -it statefulset/<app-name> -c <app-name> -- \
  blunderbase set-password
```

输入两次新密码，命令会立即替换存储的哈希并让所有已登录会话失效。请保留 `/data` 卷并避免重装模板；重置密码不会删除对局或设置。如果命令提示两次输入不一致或长度不足，请改用至少 8 位且一致的密码重试。

### MCP 返回 401、403 或流中断

- **HTTP `401`** 表示 `Authorization: Bearer` 密钥缺失、拼写错误或已撤销。请在 **Settings > AI / MCP** 重新创建密钥并按文档中的 curl 请求验证。MCP 密钥与浏览器密码相互独立。
- **HTTP `403` 且返回 `assistant_disabled`** 表示 **Settings > General > Features** 中的 **AI assistant** 开关处于关闭状态。打开该开关后密钥会立即恢复可用，无需重启。
- **流式连接停滞或断开**：确认生成的域名下存在两个 Ingress，且流式 Ingress 以 `backend-protocol: WS`、关闭缓冲、3600 秒超时承载 `/mcp`、`/events` 与 `/runner`。额外代理必须透传 `Authorization`、关闭缓冲，并避免把 `/mcp` 重定向到 `/mcp/`。

```bash
kubectl -n <namespace> get ingress <app-name> <app-name>-streaming -o yaml | \
  grep -E 'name:|host:|path:|backend-protocol|proxy-buffering|proxy-read-timeout'
curl -i -sS https://<app-host>.<Sealos 域名>/mcp | head -5
```

第一次不带 Bearer 密钥的 curl 应返回 HTTP `401` 与 `content-type: application/json`；携带有效密钥的流式 `initialize` 请求应返回 HTTP `200` 与 `content-type: text/event-stream`。如果切换功能开关后 MCP 工具列表发生变化，请重新连接助手客户端。

### Pod 停留在 Pending、启动失败或网页空白

检查 PVC、Pod 事件与启动日志：

```bash
kubectl -n <namespace> get statefulset,pod,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

正常启动会先记录 `database at /data/blunderbase.db is at head`，随后报告 `Application startup complete` 与 `Uvicorn running on http://0.0.0.0:8765`。如果数据库无法打开，请确认 `vn-data-<app-name>-0` 为 `Bound`、`/data` 可由 UID/GID `10001` 配合 `fsGroup: 10001` 写入，并且存在 `TMPDIR=/data`。不存在的哈希静态资源返回 HTTP `404` 属于正常行为；应用壳应由根路径 Ingress 的 `/` 前缀提供，并返回 `Cross-Origin-Opener-Policy` 与 `Cross-Origin-Embedder-Policy` 响应头。内置手册 `/manual/` 无需登录即可访问并返回 HTTP `200`，可用来快速检查代理与路由。

如需上游支持，请查阅 [Blunderbase 手册](https://blunderbase.org/manual/) 与 [GitHub Issues](https://github.com/philphilphil/blunderbase/issues)。

## 许可证

Blunderbase 采用 [AGPL-3.0-or-later](https://github.com/philphilphil/blunderbase/blob/v1.16.0/LICENSE) 许可证，版权归 Phil Baum 所有。包括 `v0.9.0` 在内的早期版本保持 MIT 许可。容器镜像包含未修改的 Debian Stockfish 软件包（`GPL-3.0`）以及未修改的 `@lichess-org/stockfish-web` 构建及其神经网络（`AGPL-3.0-or-later`），两者均单独许可并作为独立文件分发。
