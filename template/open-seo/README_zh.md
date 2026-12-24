# 在 Sealos 上部署和托管 OpenSEO

OpenSEO 是一个开源 SEO 工作台，支持关键词研究、域名与外链分析、排名跟踪、站点审计和 AI 可见性研究。本 Sealos 模板在单个 StatefulSet 中运行 OpenSEO v0.1.35，包含 Nginx、celld 运行时、爬虫网关、初始化引导容器和内置 RustFS 对象存储，并使用四个 1Gi 持久卷。

![OpenSEO 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/open-seo/website-screenshot.webp)

## 关于 OpenSEO 托管

OpenSEO 为个人或团队提供私有的自然搜索工作空间。用户可以在同一界面中创建项目、研究关键词与竞争对手、检查外链、审计网站、跟踪排名以及查看 AI 可见性数据。独立版使用邮箱与密码账号：首位访客创建管理员账号，其他成员通过邀请链接加入。

本模板部署 OpenSEO v0.1.35 官方多组件独立版运行时包。单个 StatefulSet 运行浏览器入口与代理（`web`）、celld 应用运行时、对外爬虫网关（`crawl-gateway`）、一次性初始化容器（`bootstrap`）以及运行 RustFS 的 `storage` 边车容器。`prepare` init 容器负责生成运行配置与 Nginx 站点文件。四个 1Gi ReadWriteOnce 卷在 Pod 的存储生命周期内保存应用数据、生成的密钥、Nginx 配置和 RustFS 对象。

可选的 `dataforseo_api_key` 输入用于启用关键词、域名、外链、排名和站点审计数据工作流。可选的 `openrouter_api_key` 输入用于启用 SAM 助手和 AI 可见性功能。两个输入留空时，OpenSEO 仍可启动、完成用户认证、创建项目并展示工作空间；对应的 SEO 与 AI 数据功能会在提供凭据后可用。

## 常见使用场景

- **私有 SEO 工作空间**：在自托管部署中保存项目、已保存关键词、审计、报告和账号数据。
- **关键词与竞争对手研究**：基于 DataForSEO 获取关键词建议，在同一项目中查看域名可见性、外链和搜索结果。
- **站点健康监测**：抓取网站并检查断链、缺失标题、规范链接问题、可索引性与薄弱内容。
- **AI 可见性跟踪**：使用 OpenRouter 驱动的工作流研究提示词、跟踪提及并比较模型回答。
- **团队协作**：邀请团队成员加入工作空间，无需外部邮件投递即可共享项目。
- **自托管运行数据**：将运行时状态、配置密钥和对象保存在由你控制的 Kubernetes 持久卷中。

## OpenSEO 托管依赖

本模板提供一个 StatefulSet，其中包含 `prepare` init 容器与五个服务容器，并创建 ClusterIP Service、挂载在 `/` 的 TLS Ingress、Sealos App 入口、运行时 ConfigMap 以及四个 1Gi ReadWriteOnce 存储声明。官方独立版运行时包使用摘要固定的 OpenSEO、Nginx 与 RustFS 镜像。部署不需要外部数据库、Redis 或对象存储桶。

公网 HTTPS 由 Sealos Ingress 在 `https://<app-host>.<Sealos 域名>` 提供。内部通信均通过 Pod 本地主机别名完成：Nginx 将请求转发到 `runtime:8080`，运行时访问 `crawl-gateway:8090`，celld 将状态存储在 `http://storage:9000`。运行时需要使用 4 KiB 内存页的 Linux 内核。DataForSEO 与 OpenRouter 访问属于可选配置，通过集群出站 HTTPS 连接。

### 部署依赖

- [OpenSEO 官网](https://openseo.so/) - 官方产品网站与功能概览
- [OpenSEO GitHub 仓库](https://github.com/every-app/open-seo) - 源代码、版本发布和问题跟踪
- [OpenSEO Docker 自托管指南](https://github.com/every-app/open-seo/blob/v0.1.35/docs/SELF_HOSTING_DOCKER.md) - 独立版的账号、服务提供方、存储、备份、HTTPS 与故障排查说明
- [官方独立版 Docker Compose 文件](https://github.com/every-app/open-seo/blob/v0.1.35/deploy/standalone/compose.yaml) - 本模板采用的运行时组件拓扑、镜像、卷与环境契约
- [DataForSEO API Key 指南](https://github.com/every-app/open-seo/blob/v0.1.35/docs/DATAFORSEO_API_KEY.md) - 如何准备 base64 编码的 `login:password` 凭据
- [OpenSEO GitHub Issues](https://github.com/every-app/open-seo/issues) - 上游问题报告与社区支持
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、持久化存储、Canvas 与 Kubernetes 指南

## 实现细节

**架构组件：**

- **OpenSEO StatefulSet（`${{ defaults.app_name }}`）**：单副本，设置 `revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`，Launchpad 副本上下限固定为 `1`。Pod 关闭 ServiceAccount 令牌挂载，使用 `fsGroup: 1000`，启用 `RuntimeDefault` seccomp，并通过 `hostAliases` 将 `runtime`、`crawl-gateway` 和 `storage` 映射到 `127.0.0.1`，使内置服务通过本地通信。
- **`prepare` init 容器**：运行 `node /opt/standalone/configure.mjs`，并将生成的 Nginx 配置安装到 `/web-config/default.conf`。首次启动时在 `/config/secrets.json` 创建随机的认证、运维与爬虫网关密钥，将应用包复制到 `/config/app`，把服务提供方设置写入 `wrangler.json`，并准备公网 `BETTER_AUTH_URL`。
- **`web` 容器**：在端口 `80` 运行 Nginx，通过 Service 提供浏览器入口，并使用生成的 Nginx 配置将请求转发到 `runtime:8080` 与 `crawl-gateway:8090`。它以只读方式挂载生成的 Nginx 配置卷，并使用 `GET /api/health` 完成 startup、readiness 和 liveness 检查。
- **OpenSEO 运行时容器（`${{ defaults.app_name }}`）**：使用摘要固定的 OpenSEO 镜像运行 celld，`0.0.0.0:8080` 为应用监听端口，`127.0.0.1:8081` 为内部监听端口。启动脚本检查 4 KiB 页内核，在 RustFS 中创建配置的 `openseo` 存储桶，然后执行 celld。容器以读写方式挂载 `/data`，以只读方式挂载 `/config`。
- **`crawl-gateway` 容器**：在端口 `8090` 运行 `node /opt/standalone/crawl-gateway.mjs`，将对外站点抓取与私有网络地址隔离。容器只读挂载 `/config`，并使用端口 `8090` 的 TCP 探针。
- **`bootstrap` 容器**：运行 `/opt/standalone/bootstrap-start.sh`，清理 `/config/initialized`，执行 `/opt/standalone/init.sh`，创建 `/config/initialized` 并保持容器运行。初始化脚本等待 RustFS 就绪，通过 celld 部署 `/config/app`，重载运行时并应用数据库迁移。startup、readiness 和 liveness 探针均检查 `/config/initialized`。
- **`storage` RustFS 容器**：使用摘要固定的 RustFS 镜像运行在端口 `9000`，将 celld 状态存储在 `/storage`，并通过 `GET /health` 提供探针。RustFS 提供 celld 所需的条件写入对象存储能力，并使用生成的 S3 兼容凭据。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，转发到 `web` 容器的 `http` 端口。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，将 HTTP 重定向到 HTTPS，把 `/` 转发到应用 Service，接受最大 `32m` 的请求体，设置 64k 客户端与代理缓冲区，关闭代理缓冲，配置 300 秒读写超时，并为 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 与 `.png` 资源配置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：`app.sealos.io/v1` 链接，可从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **持久卷**：`vn-data`（1Gi，挂载到 `/data`）、`vn-config`（1Gi，挂载到 `/config`）、`vn-webvn-config`（1Gi，挂载到 `/web-config`）以及 `vn-storage`（1Gi，挂载到 `/storage`），均为 ReadWriteOnce。`vn-config` 保存生成的密钥与应用配置，`vn-webvn-config` 保存生成的 Nginx 配置，`vn-data` 提供运行时数据挂载，`vn-storage` 保存 RustFS 对象与 celld 数据库状态。

**配置：**

- **镜像**：OpenSEO 独立版 `ghcr.io/every-app/open-seo-standalone:v0.1.35@sha256:eba428cc96229b00108b6350076e9a4758052d67571d6dd103dff143e12278af`；Nginx `nginx:1.30-alpine@sha256:caf4e1e032a20f9c3c5e28fc7f25ffd768ad8677b4975c54193075997b3a97e3`；RustFS `rustfs/rustfs:1.0.3@sha256:9ca9559533b537d10482fe923288b676ad08f92a7069d9a17327fbae3cab688b`。
- **生成的默认值**：`app_name` 与 `app_host` 使用 `open-seo-<random>` 形式。`openseo_storage_access_key` 默认为 `openseo`，`openseo_storage_secret_key` 生成随机 64 位值，由 celld 运行时和 RustFS 共享。
- **模板输入**：

  | 输入 | 必需 | 默认值 | 用途 |
  | --- | --- | --- | --- |
  | `dataforseo_api_key` | 否 | 空 | base64 编码的 `login:password` 凭据，用于关键词、排名、外链、域名与站点审计数据 |
  | `openrouter_api_key` | 否 | 空 | OpenRouter API Key，用于 SAM 助手与 AI 可见性功能 |

- **公开与内部 URL**：`BETTER_AUTH_URL` 获取 `https://<app_host>.<Sealos 域名>`。在 Pod 内部，Nginx 将请求转发到 `http://runtime:8080`，celld 访问 `http://crawl-gateway:8090`，对象存储端点为 `http://storage:9000`，存储桶为 `openseo`，区域为 `us-east-1`。
- **运行时设置**：`AUTH_MODE=password`、`OPENSEO_TELEMETRY_DISABLED=true`、`DO_NOT_TRACK=1`、`CELLD_MAX_RSS_MB=1536`、`CELLD_MAX_RESIDENT_CELLS=64`、`CELLD_V8_HEAP_LIMIT_MB=256`、`CELLD_MAX_REQUEST_BODY_BYTES=33554432` 与 `RUST_LOG=warn,cell_console=info`。模板继承镜像默认时区，不单独设置 `TZ`。
- **上传限制**：Ingress 允许最大 `32m` 请求体，运行时允许 `33554432` 字节，内置 Nginx 站点配置设置 `client_max_body_size 20m`，因此通过公网入口的浏览器上传使用 20 MB 应用限制。
- **持久化与首次启动行为**：`vn-config` 保存 `/config/secrets.json`、部署后的 `/config/app` 和 `/config/initialized`；`vn-webvn-config` 保存 `/web-config/default.conf`；`vn-data` 支撑 `/data`；`vn-storage` 支撑位于 `/storage` 的 RustFS 存储。每个存储声明均为 1Gi ReadWriteOnce。每次启动时，`prepare` 刷新配置，`bootstrap` 重载应用并应用迁移，运行时等待 RustFS 就绪后启动 celld。
- **健康探针**：`web` 与 OpenSEO 运行时使用 `GET /api/health`；`storage` 使用 `GET /health`；`crawl-gateway` 使用 TCP 端口 `8090`；`bootstrap` 检查 `/config/initialized`。startup 探针每 5 秒运行一次，允许 40 至 120 次失败；readiness 探针每 10 秒运行一次，允许 6 次失败；liveness 探针每 30 秒运行一次，允许 3 次失败。
- **安全上下文**：Pod 使用 `fsGroup: 1000` 与 `RuntimeDefault` seccomp。`prepare`、OpenSEO 运行时、`crawl-gateway` 与 `bootstrap` 以 UID/GID `1000:1000` 运行；RustFS 以 UID/GID `10001:1000` 运行。这些容器禁用权限提升并移除全部 Linux capabilities。Nginx 容器禁用权限提升。
- **账号与服务提供方行为**：在 `/sign-up` 创建的首个账号成为管理员，后续账号通过邀请链接加入。独立版内置流程使用邀请链接和容器命令完成邀请及密码恢复，无需邮件投递提供方。DataForSEO 与 OpenRouter 值在 `prepare` 与 `bootstrap` 阶段注入，随后写入 `/config` 中的运行时配置。
- **内核要求**：`init.sh` 与运行时启动脚本读取 `getconf PAGESIZE`，当内核页大小超过 4096 字节时以明确提示退出。请使用运行 4 KiB 页内核的节点。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| `prepare` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `web` 容器 | 100m | 1 | 12Mi | 128Mi | 无 |
| OpenSEO 运行时容器 | 200m | 2 | 204Mi | 2048Mi | `/data` 使用 1Gi ReadWriteOnce |
| `crawl-gateway` 容器 | 100m | 1 | 12Mi | 128Mi | 无 |
| `bootstrap` 容器 | 100m | 1 | 12Mi | 128Mi | 无 |
| `storage` RustFS 容器 | 200m | 2 | 51Mi | 512Mi | `/storage` 使用 1Gi ReadWriteOnce |

另外两个 1Gi ReadWriteOnce 卷用于共享配置：挂载到 `/config` 的 `vn-config` 和挂载到 `/web-config` 的 `vn-webvn-config`。Sealos 线上验证使用最终资源档位执行了 74 秒稳定窗口采样，OOM 次数与重启次数均为零。OpenSEO 运行时的内存峰值约为 478.5Mi，CFS 节流周期为 `6/544`（`1.1%`）；RustFS 的内存峰值约为 395.5Mi，节流周期为 `0/410`；其余容器的节流均低于 10%。调优过程中 RustFS 在 `128Mi` 与 `256Mi` 均被 OOMKilled，因此最终内存限制为 `512Mi`。最终 `2` CPU 配置的冷启动采样中，运行时记录 `14/166`（`8.4%`）节流，RustFS 记录 `7/179`（`3.9%`）节流。

## 为什么在 Sealos 上部署 OpenSEO？

- **一键部署完整应用栈**：通过单个模板创建 web 代理、celld 运行时、爬虫网关、bootstrap 容器、RustFS 存储、Service、TLS Ingress 与存储声明。
- **托管公网 HTTPS**：获得 Sealos 域名与证书，并预置适合 OpenSEO 的 32m 入口请求体限制、长上游超时、关闭缓冲与静态资源缓存。
- **持久化自托管状态**：在 Kubernetes 持久卷上保留生成的密钥、配置、运行时数据和 RustFS 对象，在 Pod 替换后继续使用。
- **Kubernetes 原生运维**：通过 Sealos Canvas 查看 StatefulSet、Pod、PVC、Service、Ingress 与日志。
- **按需使用资源**：随着项目与抓取负载增长，通过资源卡调整 CPU、内存与持久化存储。
- **安全导向的默认配置**：使用摘要固定镜像、生成密钥、非 root 应用容器、移除 capabilities、禁用权限提升并关闭 ServiceAccount 令牌挂载。
- **Canvas 与 AI 对话**：在 Sealos 工作区中查看资源用量、容器健康、日志与存储占用。
- **快速可重复部署**：使用相同拓扑与经过验证的资源档位，快速重新创建完整的私有 OpenSEO 工作空间。

## 部署指南

1. 打开 [OpenSEO 模板](https://sealos.io/products/app-store/open-seo) 并点击 **Deploy Now**。
2. 可选填写 `dataforseo_api_key`，内容为 `DataForSEO login:password` 的 base64 编码；可选填写 `openrouter_api_key`。保留自动生成的 `app_name` 与 `app_host`，或填写有效替代值，然后提交部署。
3. 典型部署在 2-3 分钟内完成；首次镜像拉取可能更久。部署后打开 Canvas 查看 StatefulSet、Pod、四个 PVC、Service、Ingress 与容器日志。
4. 等待 Pod 显示 `5/5 Running`、`prepare` init 容器完成、四个 PVC 均显示 `Bound`，并确认所有容器重启次数为零。确认 `GET https://<app-host>.<Sealos 域名>/api/health` 返回 HTTP `200` 且包含 `"status":"ok"`。
5. 打开 `https://<app-host>.<Sealos 域名>/sign-up` 并创建首个账号。该账号成为管理员并打开默认项目。
6. 在 **Project settings** 中重命名项目，然后验证 **Keyword Research**、**Domain Overview**、**Backlinks**、**Site Audit** 与 **Settings**。
7. 在 **Team settings** 中复制邀请链接并邀请团队成员。现有账号需要新密码时，使用管理员重置命令。
8. 在面向生产流量开放前，通过 Canvas 检查容器日志、资源卡片与 PVC 用量。

## 注册与首次登录

公网入口为 `https://<app-host>.<Sealos 域名>`。本模板不预设默认用户名或密码。在 `/sign-up` 注册的首个账号成为管理员，该账号创建完成后注册入口关闭。

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>/sign-up`。全新安装会显示 **Create the admin account**，并说明首个账号将成为管理员。
2. 输入邮箱地址、8 至 128 个字符的密码以及匹配的确认密码，然后点击 **Create account**。
3. OpenSEO 自动登录新管理员，并打开位于 `/p/<project-id>` 的默认项目。
4. 使用 **Project settings** 重命名项目、设置网站，或选择国家与语言。
5. 从账号菜单退出登录以验证凭据。登录页面使用 `/sign-in`，成功登录后返回之前请求的项目页面。

邀请团队成员时，打开 **Team settings**，创建邀请并复制链接发送给成员。邀请接收者通过该链接创建账号并加入工作空间。独立版部署内置流程不使用邮件投递服务，管理员直接分享邀请链接。

重置现有账号密码时，在 OpenSEO 运行时容器执行内置管理命令。命令从标准输入读取新密码，注销该用户的所有会话并应用新密码：

```bash
read -r -s -p 'New password: ' NEW_PASSWORD; echo
printf '%s\n' "$NEW_PASSWORD" | kubectl exec -i -n <namespace> <app-pod> -c <app-name> -- \
  node /opt/standalone/admin.mjs reset-password you@example.com
unset NEW_PASSWORD
```

使用 `node /opt/standalone/admin.mjs create-user you@example.com 'Your name'` 配合相同的标准输入密码模式，可在邀请流程之外创建账号。注册或邀请链接所需的账号恢复操作均通过这些管理员命令完成。

## 使用 OpenSEO

- **创建与整理项目**：使用项目切换器在多个网站间切换。**Project settings** 保存项目名称、网站、国家与语言；线上验证完成了项目重命名，并确认退出后重新登录时变更仍然保留。
- **运行 SEO 研究**：打开 **Keyword Research**、**Domain Overview** 或 **Backlinks** 并提交关键词或域名。这些工作流需要有效的 `dataforseo_api_key`；未配置时界面显示设置指引。
- **审计网站**：打开 **Site Audit**，输入域名、选择页数上限并开始审计。爬虫网关将请求限制在公网 HTTP 与 HTTPS 端口，并阻止私有地址访问。
- **AI 可见性与 SAM**：打开 **AI Visibility**、**Prompt Research**、**Prompt Explorer** 或 **Agent setup** 使用 AI 可见性工作流。使用 SAM 或 OpenRouter 功能前配置 `openrouter_api_key`。
- **管理项目与团队访问**：通过 **Project settings** 与 **Team settings** 配置工作空间、创建邀请链接并管理成员。
- **检查健康与日志**：`GET /api/health` 报告认证模式、DataForSEO 状态、OpenRouter 状态、渲染状态与数据库状态。可选密钥为空时，整体响应仍为 `status: ok`，DataForSEO 显示为 `warn`，AI 状态提示 OpenRouter 未设置。
- **验证路由与错误**：线上验证确认了注册页、管理员登录、项目重命名、Keyword Research、Domain Overview、Backlinks、Site Audit、Settings、退出重登，以及缺失静态资源返回预期 HTTP `404`。启动日志在 bootstrap 应用迁移期间会出现短暂的数据库健康检查错误；出现 `OpenSEO initialized and ready.` 后，`/api/health` 持续返回 HTTP `200`，且未出现持续错误。

## 扩缩容

请将 OpenSEO StatefulSet 保持在单个副本。该部署使用四个 ReadWriteOnce 本地卷、一个内置 RustFS 实例，并将 celld 状态保存在该 Pod 内部，多个应用副本无法安全共享同一持久状态。Launchpad 的最小/最大副本注解固定为 `1`，与这一拓扑保持一致。

通过容器资源卡进行纵向扩容。经过验证的资源档位为：`prepare` `50m/12Mi` 至 `500m/128Mi`；`web` `100m/12Mi` 至 `1/128Mi`；OpenSEO 运行时 `200m/204Mi` 至 `2/2048Mi`；`crawl-gateway` 与 `bootstrap` `100m/12Mi` 至 `1/128Mi`；RustFS `200m/51Mi` 至 `2/512Mi`。保持 CPU 与内存请求符合 Sealos 资源阶梯，并在变更档位后观察 `kubectl top`、CFS 节流、OOM 事件与重启次数。

随着项目、已保存关键词、审计、报告与 AI 对话增长，扩展支撑 RustFS 的 `vn-storage` 存储声明。运行时数据增长时扩展 `vn-data`，`vn-config` 与 `vn-webvn-config` 仅在文件增长需要时扩展。存储类需要支持卷扩容，也可以创建更大的替代存储声明。扩容、升级、迁移或删除部署前，请将 `/storage` 与 `/config` 一并备份。

## 故障排查

### Pod 因页大小错误退出

OpenSEO 的 celld 运行时需要 4 KiB 内存页。节点使用更大页大小时，`init` 与运行时会退出，并在提示中引用 `getconf PAGESIZE` 与 4 KiB 要求。

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=100
kubectl logs -n <namespace> <app-pod> -c bootstrap --tail=100
kubectl exec -n <namespace> <app-pod> -c <app-name> -- getconf PAGESIZE
```

`getconf PAGESIZE` 必须返回 `4096`。请将 Pod 调度到使用 4 KiB 页内核的节点。在 Raspberry Pi 5 上，上游文档说明可在 `/boot/firmware/config.txt` 中切换到 `kernel=kernel8.img` 后重启。

### 运行时或 RustFS 出现 OOMKilled 或高节流

验证期间 RustFS 在 `128Mi` 与 `256Mi` 均被 OOMKilled，OpenSEO 运行时在冷启动与应用操作期间也需要较多内存。检查容器用量、终止原因与内存事件：

```bash
kubectl top pod -n <namespace> <app-pod> --containers
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
kubectl logs -n <namespace> <app-pod> -c storage --tail=200
```

恢复经过验证的限制值：OpenSEO 运行时使用 `2` CPU 与 `2048Mi`，RustFS 使用 `2` CPU 与 `512Mi`。调整内存时同时保持 `CELLD_MAX_RSS_MB=1536`、`CELLD_V8_HEAP_LIMIT_MB=256` 与 `CELLD_MAX_REQUEST_BODY_BYTES=33554432`。

### bootstrap 一直未就绪或 `/api/health` 失败

`bootstrap` 容器等待 RustFS、部署应用包、重载运行时并应用迁移，完成后写入 `/config/initialized`。检查所有容器状态、四个 PVC 与 bootstrap 日志：

```bash
kubectl get pod,pvc,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c prepare --tail=100
kubectl logs -n <namespace> <app-pod> -c bootstrap --tail=200
kubectl logs -n <namespace> <app-pod> -c storage --tail=100
curl -fsS https://<app-host>.<Sealos 域名>/api/health
```

bootstrap 日志应出现 `OpenSEO initialized and ready.`，且 `/config/initialized` 文件存在。迁移运行期间，运行日志可能出现短暂的数据库健康检查错误；bootstrap 完成后，确认 `/api/health` 返回 HTTP `200` 且包含 `"status":"ok"`。同时确认四个 PVC 均为 `Bound`，RustFS 处于 Ready 状态。

### SEO 数据功能一直不可用

`dataforseo_api_key` 为空时，健康响应中的 `dataforseo` 显示为 `warn`，数据页面显示设置指引。在部署输入中配置 base64 编码的 `DataForSEO login:password`，然后重新部署或重启 StatefulSet，使 `prepare` 与 `bootstrap` 刷新 `/config/app`。控制台 API Key 与所需的 `login:password` 值属于不同凭据。

SAM 或 AI 可见性功能不可用时，配置 `openrouter_api_key` 并重新部署或重启 StatefulSet。检查健康响应与运行日志：

```bash
curl -fsS https://<app-host>.<Sealos 域名>/api/health
kubectl logs -n <namespace> <app-pod> -c prepare --tail=100
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'dataforseo|openrouter|ai|error'
```

### 注册入口关闭或需要重置用户密码

首个管理员账号创建完成后，注册入口关闭。在 **Team settings** 中创建邀请并直接分享复制出的链接，因为独立版内置流程不使用邮件提供方。现有账号需要重置密码时，在 OpenSEO 运行时容器执行 `node /opt/standalone/admin.mjs reset-password you@example.com`，并通过标准输入提供新密码。该操作会注销该账号的全部会话。

### 重新部署后状态消失

确认四个应用 PVC 保持 `Bound` 并正确挂载到 Pod：

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /data /config
kubectl exec -n <namespace> <app-pod> -c storage -- ls -la /storage
```

`vn-storage` 保存 RustFS 状态，`vn-config` 保存生成的密钥与配置，`vn-data` 支撑 `/data`，`vn-webvn-config` 保存生成的 Nginx 站点配置。删除 Instance 会同时删除这四个存储声明。升级、重新部署或迁移命名空间前请备份这些卷，并在恢复时一并还原存储卷与配置卷，保持凭据与数据一致。

### 获取帮助

- [OpenSEO Docker 自托管指南](https://github.com/every-app/open-seo/blob/v0.1.35/docs/SELF_HOSTING_DOCKER.md)
- [OpenSEO GitHub 仓库](https://github.com/every-app/open-seo)
- [OpenSEO GitHub Issues](https://github.com/every-app/open-seo/issues)
- [DataForSEO API Key 指南](https://github.com/every-app/open-seo/blob/v0.1.35/docs/DATAFORSEO_API_KEY.md)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

OpenSEO 采用 [MIT 许可证](https://github.com/every-app/open-seo/blob/v0.1.35/LICENSE)。修改或再分发应用前，请阅读上游许可证与声明。
