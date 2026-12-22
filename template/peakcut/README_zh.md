# 在 Sealos 上部署和托管 PeakCut

PeakCut 是一款自托管 AI 剪辑工具，可将长视频和直播转换为带字幕的 9:16 竖屏片段。本 Sealos 模板以加固的单副本 StatefulSet 运行固定摘要的 PeakCut 镜像，使用两个 `1Gi` ReadWriteOnce 卷保存应用数据和语音模型，启用账号登录，通过 TLS Ingress 发布 HTTPS，并默认使用内嵌 SQLite，同时可选部署 KubeBlocks PostgreSQL 16.4。

![PeakCut 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/peakcut/website-screenshot.webp)

## 关于 PeakCut 托管

PeakCut 在容器内本地转写语音，将转写文本发送到你所配置的 AI 服务来挑选适合剪辑的片段并生成标题与字幕，再通过 FFmpeg 渲染竖屏切片。它还提供按创作者划分的工作区、字幕样式、活动、剪辑工作室、排期控制、在注册自有 OAuth 应用后可选的 YouTube、Instagram、TikTok、X、LinkedIn 和 Threads 发布集成，以及管理员控制台。模板不包含 AI 额度或 OAuth 应用配置，需要连接你自己的服务商密钥和开发者应用。官方托管服务位于 [peakcut.live](https://peakcut.live/)，本模板部署来自 [haziqahmedqasmi/PeakCut](https://github.com/haziqahmedqasmi/PeakCut) 的开源应用。

本模板以非 root UID/GID `1000:1000` 运行一个 StatefulSet 副本，并在 `openebs-backup` 上挂载两个 `1Gi` ReadWriteOnce 卷：`/data` 保存 SQLite 数据库、用户媒体、字体与模型临时压缩包，`/models` 保存已下载的语音模型。ClusterIP Service 将 `80` 端口转发到应用的 `8765` 端口，TLS Ingress 发布生成的公网域名，App 卡片链接到同一地址。`PEAKCUT_ACCOUNTS=1` 启用邮箱密码注册与登录。默认分支在 `/data/peakcut.db` 中使用 SQLite 保存账号和 AI 用量；`enable_postgresql=true` 会增加单节点 KubeBlocks PostgreSQL 16.4 集群、创建 `peakcut` 数据库的 Job 以及等待数据库的 init 容器。

固定摘要的镜像为 `ghcr.io/yangchuansheng/peakcut:e1813d8-1gi@sha256:bd618801f6412c4f95a178f5c2fb71ae37cb840ee93e75d5d1805f66ef46ca16`，基于上游提交 `e1813d8f3bacd238dabcbabd6851e52ec6ed4c59` 构建，并对 `studio/fetch_model.py` 做了调整，将模型压缩包暂存到 `/data/tmp`，再把解压后的模型安装到 `/models`。2026-12-22 的线上验证确认了 SQLite 注册、管理员授权、核心控制台页面、约 `631MiB` 的英文语音模型安装、`5.22` 秒英文 WAV 在 `3.94` 秒内转写出 `16` 个词，以及最终 `3` CPU / `2048Mi` 配置下零 OOM、零重启。PostgreSQL 分支已进入 `Running`，完成初始化 Job，创建八张表，并在 `peakcut` 数据库中持久化了一次浏览器注册。由于验证部署未提供第三方 AI 密钥，未实际执行真实 AI 切片生成。

## 常见使用场景

- **视频转短视频**：粘贴受支持的视频链接或上传录制文件，本地完成语音转写，通过你的 AI 服务筛选片段，并渲染带字幕的 9:16 剪辑。
- **直播高光录制**：将创作者的直播录制到滚动缓冲区，在直播进行期间按模板的单副本并发限制生成高光片段。
- **创作者与剪辑团队工作区**：为多个用户提供独立创作者、字幕样式、活动、剪辑工作室、排期控制，并通过自有 OAuth 应用按需发布到社交平台。
- **轻量自托管部署**：小团队可先用 SQLite 与两个持久化卷运行，需要将数据库与应用卷分离时再启用 KubeBlocks PostgreSQL。
- **自带 AI 密钥部署**：在自有命名空间内运行控制台和本地语音识别，并按需选择 Gemini、OpenAI、xAI、Groq、OpenRouter、Anthropic、DeepSeek、Mistral 或兼容 OpenAI 的自定义地址。

## PeakCut 托管依赖

- 一个运行在 `linux/amd64` 节点上的 Sealos 命名空间，需容纳一个单副本 StatefulSet、两个 `1Gi` ReadWriteOnce PVC、一个 ClusterIP Service、一个 TLS Ingress 和一个 App 入口。已验证的主容器请求 `300m` CPU 和 `204Mi` 内存，上限为 `3` CPU 和 `2048Mi` 内存。
- 命名空间内的 `openebs-backup` StorageClass 或兼容替代项。StatefulSet 会创建 `vn-data-<app-name>-0`（挂载到 `/data`）和 `vn-models-<app-name>-0`（挂载到 `/models`），每个请求 `1Gi`。
- 启用 `enable_postgresql=true` 时，需要额外容纳 KubeBlocks PostgreSQL 16.4 集群（`50m` CPU / `51Mi` 内存请求，`500m` CPU / `512Mi` 内存上限）、其 `1Gi` 数据库卷、`<app-name>-pg-init` Job、`wait-for-postgresql` init 容器，以及命名空间级 ServiceAccount、Role 和 RoleBinding 资源。
- 访问 `github.com` 以下载英文语音模型，添加阿拉伯语时访问 Hugging Face，访问所配置的 AI 服务地址，以及剪辑链接时访问受支持的视频站点。可选的发布、Google 登录或 SMTP 功能还需访问对应服务。
- 支持现代 JavaScript 的浏览器，用于注册、`/app` 工作区和 `/admin` 控制台。无需鉴权的健康检查 `GET /healthz` 返回 `{"ok":true}`。
- 真实切片生成与直播录制需要 AI 服务密钥和模型 ID。模板即使未配置密钥也能完成部署并提供界面，之后可在 AI 页面保存凭据。`custom` 服务还需要兼容 OpenAI 的基础地址。
- 具备 Kubernetes 访问权限，以便使用 `python -m studio.admin grant` 授予管理员角色、查看 Pod 日志、检查 PVC 用量并管理可选的 KubeBlocks 资源。

### 部署依赖

- [PeakCut 官方网站](https://peakcut.live/) — 托管产品介绍与官方 PeakCut 服务。
- [PeakCut GitHub 仓库](https://github.com/haziqahmedqasmi/PeakCut) — 源码、发布版本、Issue 和部署文档。
- [PeakCut README](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/README.md) — 功能概览、AI 服务商、环境变量、发布集成和架构说明。
- [官方 Dockerfile](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/Dockerfile) — 包含 Python 3.11、FFmpeg、Deno、字体、`8765` 端口和 `/healthz` 检查的镜像定义。
- [官方 docker-compose.yml](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/docker-compose.yml) — 上游应用、PostgreSQL 与 Caddy 拓扑。
- [单服务器部署指南](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/DEPLOY.md) — 服务器规格、数据库与卷备份、OAuth 配置、SMTP 和运维说明。
- [环境变量参考](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/.env.example) — AI、数据库、账号、SMTP、OAuth、并发与语音模型配置。
- [MIT 许可证](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/LICENSE) — 上游开源许可证。
- [PeakCut Issues](https://github.com/haziqahmedqasmi/PeakCut/issues) — 上游缺陷报告、功能请求和社区支持。
- [PeakCut 安全公告](https://github.com/haziqahmedqasmi/PeakCut/security/advisories/new) — 私有漏洞报告入口。
- [Sealos 文档](https://sealos.io/docs) — App Store、Canvas、Kubernetes、网络、存储和资源操作。

## 实现细节

**架构组件：**

- **Template CR（`Template/peakcut`）**：声明 PeakCut 标题、官方网站、Git 仓库、作者 `Haziq Qasmi`、中英文描述与 README 链接、图标、官网截图、`ai` 和 `tool` 分类、生成的 `app_name` 与 `app_host`，以及 PostgreSQL 和 AI 输入项。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`、30 秒优雅终止、`automountServiceAccountToken: false`、非 root UID/GID `1000:1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch` 和 `RuntimeDefault` seccomp。
- **应用容器（`${{ defaults.app_name }}`）**：运行固定摘要的 PeakCut 镜像，暴露名为 `http` 的 `8765` 端口，提供落地页、`/signup`、`/login`、`/app`、`/admin`、API 端点和 `/healthz`，并挂载 `/data` 与 `/models`。
- **数据卷声明模板（`vn-data`）**：在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，创建 `vn-data-<app-name>-0` 并挂载到 `/data`，用于 `/data/peakcut.db`、`/data/users` 下的用户媒体、字体和 `/data/tmp`。
- **语音模型卷声明模板（`vn-models`）**：在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，创建 `vn-models-<app-name>-0` 并挂载到 `/models`，保存 `sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8` 及其他可下载语音模型。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 TCP `80` 端口，并转发到容器端口 `http`（`8765`）。
- **TLS Ingress（`${{ defaults.app_name }}`）**：使用 `${{ SEALOS_CERT_SECRET_NAME }}` 发布 `https://<app-host>.<Sealos domain>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体限制、`64k` 客户端请求体和代理缓冲区、`64k` 请求头缓冲区与四个 `128k` 大请求头、300 秒代理读写超时，并对 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 和 `.png` 资源设置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `PeakCut` 的 `link` App，使用 `displayType: normal`、生成的 HTTPS 地址和模板图标。
- **可选 PostgreSQL RBAC（`<app-name>-pg`）**：PostgreSQL 分支会为 KubeBlocks Cluster 创建名为 `${{ defaults.app_name }}-pg` 的 ServiceAccount、命名空间级 Role 和 RoleBinding。
- **可选 KubeBlocks Cluster（`<app-name>-pg`）**：使用 `postgresql-16.4.0`，一个 PostgreSQL 副本，优先 Pod 反亲和，`terminationPolicy: Delete`，`disableExporter: true`，在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce `data` 卷，并设置 `50m` CPU / `51Mi` 内存请求和 `500m` CPU / `512Mi` 内存上限。
- **可选数据库初始化 Job（`<app-name>-pg-init`）**：以 UID/GID `70` 运行 `public.ecr.aws/docker/library/postgres:16.4-alpine`，等待 `pg_isready`，在数据库不存在时创建 `peakcut`，使用 `backoffLimit: 8`、`activeDeadlineSeconds: 900` 和 `ttlSecondsAfterFinished: 300`，资源为 `50m` CPU / `12Mi` 内存请求与 `500m` / `128Mi` 上限。
- **可选等待 init 容器（`wait-for-postgresql`）**：启用 PostgreSQL 时在 StatefulSet 中运行，等待针对 `peakcut` 数据库的 `SELECT 1` 成功，使用同一 `postgres:16.4-alpine` 镜像和 UID/GID `70`，并沿用 Job 的 `50m` / `12Mi` 到 `500m` / `128Mi` 资源规格。
- **运行资源清单**：默认分支创建一个 StatefulSet、一个主容器、两个 PVC、一个 ClusterIP Service、一个 TLS Ingress 和一个 App 入口。PostgreSQL 分支额外增加一个 ServiceAccount、Role、RoleBinding、Cluster、Job 和等待 init 容器。模板不创建 Redis、ObjectStorageBucket、ConfigMap、HorizontalPodAutoscaler 或静态 Secret；启用 PostgreSQL 时由 KubeBlocks 创建连接 Secret。

**配置：**

- **镜像与来源**：`ghcr.io/yangchuansheng/peakcut:e1813d8-1gi@sha256:bd618801f6412c4f95a178f5c2fb71ae37cb840ee93e75d5d1805f66ef46ca16`，`imagePullPolicy: IfNotPresent`。镜像遵循上游 `Dockerfile`（`python:3.11-slim`、FFmpeg、Deno、Noto 字体、`8765` 端口），并修改 `studio/fetch_model.py`，将语音模型压缩包暂存到 `TMPDIR=/data/tmp`，再解压到 `/models`。
- **生成名称与输入项**：`app_name` 和 `app_host` 均默认为 `peakcut-${{ random(8) }}`。`enable_postgresql` 默认 `'false'`，`ai_provider` 默认 `gemini`，`ai_models` 默认 `gemini-2.5-flash`，`ai_key` 和 `ai_base_url` 默认空字符串。`ai_base_url` 用于 `custom` 兼容 OpenAI 的服务地址。
- **数据库分支**：`enable_postgresql=false` 时应用使用 WAL 模式的 `sqlite:////data/peakcut.db`。`enable_postgresql=true` 时，Pod 从 `<app-name>-pg-conn-credential` 读取 `PG_HOST`、`PG_PORT`、`PG_USER` 和 `PG_PASSWORD`，并设置 `DATABASE_URL=postgresql+psycopg://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/peakcut`。模板不会将已有 SQLite 数据库自动迁移到 PostgreSQL。
- **持久化路径与容量**：`/data` 保存 `/data/peakcut.db`（以及 `-wal` 和 `-shm`）、`/data/users/<user-id>`、`/data/fonts`、`/data/tmp`，以及从控制台保存 AI 密钥时生成的 `/data/ai.json`。`/models` 保存 `sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8` 和其他下载的语音模型。由于模板固定设置 `PEAKCUT_DATA=/data`，Settings → Storage 会提示该目录由环境变量控制，并禁止在界面中移动。
- **语音模型生命周期**：`PEAKCUT_FETCH_MODEL=0` 会阻止启动时自动下载模型。运维人员需在 Settings → Speech models 中点击英文 **Download** 手动安装一次。界面显示约 `480 MB`；实测安装后 `/models` 占用 `631MiB`，安装期间 `/data/tmp` 中的临时压缩包约占 `460MiB`，安装完成后会被删除。阿拉伯语作为可选的 `107 MB` 模型显示在界面中；本次验证只下载并测试了英文。首次安装英文时，除了 `/models` 外，`/data` 还需约 `500MiB` 的临时可用空间。
- **账号与管理员引导**：`PEAKCUT_ACCOUNTS=1` 要求通过公网地址登录。`/signup` 和 `/login` 公开可访问，不提供默认账号或密码，每个新账号初始均为普通用户。管理员权限由服务器端命令授予；普通用户访问 `/admin` 会返回 HTTP `404`。
- **AI 服务配置**：`PEAKCUT_AI_PROVIDER`、`PEAKCUT_AI_MODELS`、`PEAKCUT_AI_KEY` 和 `PEAKCUT_AI_BASE_URL` 配置整个部署共享的 AI 服务。在 AI 页面保存的设置会以 `0600` 权限写入 `/data/ai.json`，并覆盖环境变量。没有可用密钥和模型时，控制台仍可使用，切片生成和直播录制保持禁用。验证部署未提供第三方密钥，因此未实际执行真实 AI 切片。
- **运行时与并发环境**：Pod 设置 `HOME=/tmp`、`XDG_CACHE_HOME=/tmp/.cache`、`MALLOC_ARENA_MAX=2`、`TMPDIR=/data/tmp`、`PEAKCUT_DATA=/data`、`PEAKCUT_MODELS=/models`、`PEAKCUT_FETCH_MODEL=0`、`PEAKCUT_MIN_FREE_DISK_GB=0.2`、`PEAKCUT_HOST=0.0.0.0`、`PEAKCUT_PORT=8765`、`PEAKCUT_TRUST_PROXY=1`、`PEAKCUT_PUBLIC_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`、`PEAKCUT_ACCOUNTS=1` 和 `PEAKCUT_UPDATE_CHECK=0`。更新检查设置会使 Settings → Updates 显示预期的 **Update checks are switched off on this copy** 状态。
- **传输与处理限制**：`PEAKCUT_UPLOAD_PART_MB=24` 让分片上传低于 Ingress 的 `32m` 请求体限制；`PEAKCUT_JOB_WORKERS=2` 限制视频任务并发；`PEAKCUT_LIVE_RENDER_WORKERS=1` 限制同时渲染的直播剪辑；`PEAKCUT_MAX_LIVE=2` 限制直播录制数量；`PEAKCUT_REQUEST_THREADS=12` 限制请求工作线程；`PEAKCUT_RENDER_PIECES=1` 让每个剪辑单次完成渲染；`PEAKCUT_ASR_THREADS=2` 和 `PEAKCUT_ASR_COPIES=1` 将本地语音识别限制为两份线程上的单个模型副本。`PEAKCUT_MIN_FREE_DISK_GB=0.2` 会在 `1Gi` 卷耗尽前暂停新任务；该值替代了上游 `3 GB` 默认值，避免在 `1Gi` 卷上阻塞所有工作。
- **端口、公网地址与健康检查**：Service 将 `80` 端口映射到名为 `http` 的 `8765` 端口，Ingress 在 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 终止 TLS。启动探针每 5 秒调用 `GET /healthz`，超时 5 秒，失败阈值 60；就绪探针每 10 秒执行，失败阈值 6；存活探针每 30 秒执行，失败阈值 3。线上 `/healthz` 返回 HTTP `200` 和 `{"ok":true}`。
- **运行时安全与时区**：Pod 禁用 ServiceAccount 令牌挂载，丢弃全部 Linux capabilities，禁止权限提升，以 UID/GID `1000:1000` 和 `fsGroup: 1000` 运行，并应用 `RuntimeDefault` seccomp。模板未设置 `TZ`，容器系统时间保持 UTC，浏览器按访问者本地时区显示日期。
- **首次启动与初始化**：PeakCut 启动时创建数据库表，在 `/data/peakcut.db` 初始化 SQLite 或连接已准备好的 PostgreSQL 数据库；由于 `PEAKCUT_FETCH_MODEL=0`，语音模型安装由用户显式触发。PostgreSQL 分支会先等待集群就绪，再执行建库 Job，之后启动应用 Pod。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| PeakCut 主容器（`${{ defaults.app_name }}`） | 300m | 3 | 204Mi | 2048Mi | `/data` 的 `1Gi` ReadWriteOnce 与 `/models` 的 `1Gi` ReadWriteOnce |
| 可选 init 容器 `wait-for-postgresql` | 50m | 500m | 12Mi | 128Mi | 无卷 |
| 可选 KubeBlocks PostgreSQL 组件 | 50m | 500m | 51Mi | 512Mi | `openebs-backup` 上的 `1Gi` ReadWriteOnce 数据库卷 |
| 可选 Job `${{ defaults.app_name }}-pg-init` | 50m | 500m | 12Mi | 128Mi | 无卷 |

2026-12-22 的线上调优显示，`2` CPU / `2048Mi` 在冷启动预热阶段峰值达到 `2.1750` 核，并记录 `45/347` 个被节流的 CFS 周期（`12.97%`），超过 `70%` CPU 余量和 `10%` 节流目标；其英文转写内存峰值为 `1728.8MiB`，在 `3.77` 秒内完成 `5.22` 秒 WAV 的 `16` 个词识别（`10/169` 个 CFS 节流周期，`5.92%`）。最终 `3` CPU / `2048Mi` 运行在 `441` 秒内采集 `439` 个样本，平均使用 `0.2832` 核，内存峰值 `1629.4MiB`，记录 `40/2917` 个 CFS 节流周期（`1.37%`，前 `180` 秒之后为 `2/2025`，即 `0.10%`），在 `3.94` 秒内完成相同英文转写，并以零 OOM、零重启结束。

## 为什么在 Sealos 上部署 PeakCut？

- **一键自托管部署**：通过一个经过审阅的模板创建 StatefulSet、两个持久化卷、Service、TLS Ingress、App 卡片以及可选的 KubeBlocks PostgreSQL 栈。
- **Kubernetes 基础能力**：通过 `kubectl` 或 Canvas 在自有命名空间中查看工作负载、Pod、PVC、Ingress、Job、事件和日志。
- **按量使用资源**：根据实际剪辑负载分配 CPU、内存和存储，并在提高上限前查看用量图表。
- **持久化存储**：在两个 `1Gi` 卷上跨 Pod 替换保留账号、创作者工作区、上传文件、已渲染切片、AI 设置和语音模型。
- **公网 HTTPS 访问**：获得生成的 Sealos 域名、托管 TLS 证书、HTTP 到 HTTPS 重定向、适合上传的请求体限制以及视频工作流所需的长代理超时。
- **Canvas 运维**：在同一可视化工作区中查看并调整 StatefulSet、Pod、PVC、Service、Ingress 和可选 KubeBlocks Cluster。
- **Sealos AI 对话**：使用内置助手检查资源状态、事件、日志和存储使用情况，辅助定位问题。
- **资源卡片**：在 Sealos 控制台中调整应用、PostgreSQL 集群或卷容量，并观察 CPU、内存和磁盘趋势。
- **可选托管 PostgreSQL**：通过一个布尔输入在轻量单实例 SQLite 分支和 KubeBlocks PostgreSQL 16.4 之间选择。

## 部署指南

1. 打开 [PeakCut 模板](https://sealos.io/products/app-store/peakcut) 并点击 **Deploy Now**。
2. 保留或自定义生成的 `app_name` 和 `app_host`。使用 SQLite 时保持 `enable_postgresql` 关闭，需要 KubeBlocks PostgreSQL 16.4 时启用它，并按需填写 `ai_provider`、`ai_models`、`ai_key` 和 `ai_base_url`。拉取固定摘要镜像并通过启动探针通常需要 2-3 分钟。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`，Pod 为 `Running` 且重启次数为 0，`vn-data-<app-name>-0` 与 `vn-models-<app-name>-0` 均为 `Bound`，且 Service、Ingress 和 App 入口均存在。启用 PostgreSQL 时，确认 `<app-name>-pg` KubeBlocks Cluster 为 `Running`，`<app-name>-pg-init` Job 为 `Completed`。
4. 检查公网域名、启动日志和健康检查端点：

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=100
BASE="https://<app-host>.<Sealos domain>"
curl -sS "$BASE/healthz"
```

健康检查端点返回 `{"ok":true}`。PostgreSQL 分支还需检查 Cluster 和 Job：

```bash
kubectl -n <namespace> get cluster <app-name>-pg
kubectl -n <namespace> get job <app-name>-pg-init
```

5. 打开 App 卡片或 `$BASE/`。首次访问时进入 `/signup` 或使用落地页上的注册入口，输入名称、邮箱地址和至少 8 位密码，点击 **Create account**。新账号会自动登录并进入 `/app`。
6. 在侧栏点击 **New streamer**，输入 YouTube、Twitch 或 Kick 频道链接和名称，点击 **Create workspace**。通过侧栏打开 Home、All videos、Streamers、Campaigns、Studio、Schedule、Styles、Settings 和 AI 页面。
7. 如需将账号提升为管理员，请在 Pod 中执行服务器端命令，然后打开 `$BASE/admin`：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -m studio.admin grant you@example.com
```

使用 `list` 查看账号，使用 `revoke` 移除管理员权限。普通用户访问 `/admin` 返回 HTTP `404`。
8. 在 Settings → Speech models → English 中点击 **Download** 下载英文语音模型。等待状态变为 **Ready**，然后检查两个卷：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  sh -lc 'df -h /data /models; du -sh /data /models'
```

安装后的英文模型在 `/models` 中约占 `631MiB`，临时压缩包清理后 `/data` 会回到几 MB。首次下载前请确保 `/data` 至少有约 `500MiB` 空闲空间。
9. 从侧栏打开 AI 页面，选择服务商，填写模型 ID 和 API 密钥并保存。使用 `ai_provider=custom` 时还需填写 `ai_base_url`。在配置可用服务商与密钥前，页面显示 **Not set up**，切片创建保持禁用。本次验证确认了 AI 配置页面，未提交真实服务商密钥。
10. 完成后删除不再需要的 Sealos Instance 和保留 PVC。PostgreSQL 分支还需删除 KubeBlocks Cluster、初始化 Job 和 RBAC 资源：

```bash
kubectl -n <namespace> delete pvc vn-data-<app-name>-0 vn-models-<app-name>-0
kubectl -n <namespace> delete cluster <app-name>-pg
kubectl -n <namespace> delete job <app-name>-pg-init
kubectl -n <namespace> delete serviceaccount,role,rolebinding <app-name>-pg
```

删除 PVC 会永久移除其中的数据。KubeBlocks Cluster 使用 `terminationPolicy: Delete`，删除集群也会移除其 PostgreSQL 存储。

## 访问 PeakCut 与首次登录

公网入口为 `https://<app-host>.<Sealos domain>/`。PeakCut 在 `/` 提供落地页，在 `/signup` 提供注册，在 `/login` 提供登录，在 `/app` 提供主工作区，在 `/admin` 提供管理员控制台，在 `/healthz` 提供健康检查。

模板不提供默认用户名、密码或预创建账号。`PEAKCUT_ACCOUNTS=1` 开启开放注册，每个新账号初始均为普通用户。首个注册邮箱不会自动成为管理员。

1. 打开 App 卡片或 `$BASE/signup`。
2. 输入显示名称、有效邮箱地址和 8 到 200 个字符的密码，点击 **Create account**。
3. 在默认模板配置下，`PEAKCUT_VERIFY_EMAIL` 未设置，账号注册后会立即登录。Settings → Profile 会显示名称、邮箱、账号类型和注册日期。
4. 如需授予管理员权限，请对运行中的 Pod 执行服务器端命令：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -m studio.admin grant you@example.com
```

5. 刷新页面并打开 `$BASE/admin`。管理员可查看 Overview、Users、Feedback 和 Activity。普通账号访问 `/admin` 会返回 HTTP `404`，Web 请求无法修改账号角色。
6. 已有账号在 `/login` 使用邮箱和密码登录。

密码重置需要 SMTP，本模板未提供 SMTP 输入项。当 `PEAKCUT_PUBLIC_URL` 使用 HTTPS 时，上游不会把重置链接写入 Pod 日志，只会记录未配置邮件服务。若需自助重置邮件，请通过 `PEAKCUT_SMTP_HOST`、`PEAKCUT_SMTP_PORT`、`PEAKCUT_SMTP_USER`、`PEAKCUT_SMTP_PASSWORD` 和 `PEAKCUT_MAIL_FROM` 自定义部署并重启 Pod。未配置 SMTP 时，可在开放注册期间创建新账号。

## 使用 PeakCut

- **Home**：粘贴受支持的视频链接或上传文件，选择创作者和字幕样式，然后点击 **Make clips**。PeakCut 需要先配置 AI 服务才能启动任务或直播录制。
- **Streamers**：点击 **New streamer**，输入频道链接和名称后创建工作区。已验证的工作区显示 Clips、Setup 和 Campaign 标签页，并为测试频道显示 **Offline** 状态。
- **Styles**：浏览内置字幕样式，包括 Bounce、Hype、Clean、Box、Fill、One word、Minimal、Full screen、Podcast split、Streamer cam、Cam on top、Breaking、Sticker、Gamer、Cinematic、Talk show、Marker、Red box、Karaoke、Documentary、Money、Neon 和 Viral，并提供 **Copy** 与 **Make default** 控件。
- **Campaigns**：浏览可用剪辑活动，并使用 **Add to my campaigns** 加入跟踪。
- **Studio**：打开剪辑编辑区。新部署在配置 AI 并创建切片或接入上传媒体前显示 **No clips yet**。
- **Settings**：提供 Profile、Security、Connected apps、Speech models、Storage 和 Updates。Settings → Storage 显示 `/data`、可用空间和目录由环境变量控制的提示，因为模板设置了 `PEAKCUT_DATA=/data`。由于 `PEAKCUT_UPDATE_CHECK=0`，Settings → Updates 显示 **Update checks are switched off on this copy**。
- **AI**：为部署中的所有账号配置服务商、模型 ID 和 API 密钥。模板默认为 Gemini 和 `gemini-2.5-flash`。页面显示 AI 调用次数、Token、每日图表和近期活动；处于 **Not set up** 状态时切片操作保持禁用。
- **管理员控制台**：授权后，`/admin` 显示账号、邮箱状态、磁盘和内存可用量、处理器使用率、AI 调用、注册统计和近期管理员操作。管理员可以查看用户账号状态，但无法查看其他用户的视频或切片。
- **发布集成**：YouTube、Instagram、TikTok、X、LinkedIn 和 Threads 需要自有开发者应用和 OAuth 凭据。模板不会预配置这些集成。

线上验证确认了控制台各主要页面、创作者创建、管理员访问、英文语音模型下载和本地转写。下载的英文模型使用 `5.22` 秒 WAV 测试，在最终 `3` CPU 配置下于 `3.94` 秒内返回 `16` 个词。模板的 AI 配置页面已在无密钥状态下验证，真实 AI 切片生成仍取决于你的服务商凭据。

## 数据、备份与恢复

默认 SQLite 部署将所有可变应用数据保存在 `vn-data-<app-name>-0` 的 `/data` 中：

- `/data/peakcut.db`、`/data/peakcut.db-wal` 和 `/data/peakcut.db-shm` 保存账号、会话、AI 用量、反馈、通知和管理员审计记录。
- `/data/users/<user-id>` 保存每个用户的视频、切片、直播录像、创作者和账号连接数据。
- `/data/fonts` 保存启动时复制的字幕字体，`/data/tmp` 保存首次语音模型压缩包等临时文件。
- `/data/ai.json` 保存从 AI 页面配置的服务商、模型 ID、基础地址和 API 密钥。
- `vn-models-<app-name>-0` 上的 `/models` 保存已安装的英文语音模型（验证中为 `631MiB`）和其他语言模型。

PostgreSQL 部署将账号、会话、用量、反馈、通知和管理员日志保存在 KubeBlocks 的 `peakcut` 数据库中，`/data` 继续保存用户媒体、字体、临时文件和 AI 设置。

如需对运行中的 SQLite 做一致性备份，请在 Pod 内使用 SQLite 在线备份 API，将快照复制出来，再删除临时副本：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -c 'import sqlite3; s=sqlite3.connect("/data/peakcut.db"); d=sqlite3.connect("/data/peakcut-backup.db"); s.backup(d); d.close(); s.close()'
kubectl -n <namespace> cp <app-name>-0:/data/peakcut-backup.db ./peakcut-backup.db
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- rm -f /data/peakcut-backup.db
```

同时为 `/data` 卷创建快照或备份以保留用户媒体；如需避免重新下载语音模型，也请备份 `/models`。对于 PostgreSQL 分支，可使用 KubeBlocks 备份，或使用 `<app-name>-pg-conn-credential` 中的连接信息对 `peakcut` 数据库执行 `pg_dump`。请将数据库和 `/data` 一起备份，确保账号记录与用户媒体保持一致。

恢复时，使用相同应用名称重新部署，或创建匹配的 PVC 与 PostgreSQL 资源，停止工作负载，恢复数据库和卷，然后重新启动 Pod。应用以 UID/GID `1000:1000` 运行，恢复后需检查文件所有权与权限。

删除 Sealos Instance 会移除 StatefulSet 和 Pod，生成的 PVC 会保留到手动删除。删除 `vn-data-<app-name>-0` 会永久移除账号、上传文件和切片；删除 `vn-models-<app-name>-0` 会移除已安装的语音模型。在 `terminationPolicy: Delete` 下，删除 KubeBlocks Cluster 会永久移除 PostgreSQL 卷。

## 扩缩容

本模板固定运行一个 StatefulSet 副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"` 和 `spec.replicas: 1`。应用将视频任务队列、直播录制和调度器保留在单个 Pod 进程内；上游明确提示不要让两个 PeakCut 进程共用同一份数据。默认 SQLite 数据库支持单写入者，两个应用卷均为 ReadWriteOnce，PostgreSQL 分支在本模板中也仍使用一个应用副本。请保持单副本并进行纵向扩容。

通过 Canvas 中的 StatefulSet 资源卡片或直接编辑 StatefulSet 资源来调整 CPU 和内存。已验证配置的起点为主容器请求 `300m` CPU / `204Mi` 内存，上限为 `3` CPU / `2048Mi` 内存。调整资源后请替换 Pod，并在安装模型或转写样例音频时至少采样 60 秒：目标为 CPU 使用率低于上限的 `70%`、CFS 节流低于 `10%`、零 OOM 和零重启。验证中 `2` CPU 上限未通过冷启动余量检查，`2048Mi` 则覆盖了实测 `1728.8MiB` 的转写峰值。上游建议多用户共享服务器使用 `8+` CPU 核、`16 GB` 内存和 `200+ GB` 磁盘；在提高 `PEAKCUT_JOB_WORKERS`、`PEAKCUT_LIVE_RENDER_WORKERS`、`PEAKCUT_MAX_LIVE`、`PEAKCUT_ASR_COPIES` 等并发变量前，请先实测扩容后的资源表现。

PostgreSQL 分支运行一个 PostgreSQL 副本，资源上限为 `500m` CPU / `512Mi` 内存。数据库负载增长时，可通过 KubeBlocks Cluster 资源卡片单独扩容。本模板未部署数据库高可用拓扑，也不支持应用横向扩容。

两个应用卷初始均为 `1Gi`。当视频、切片、录像或临时压缩包增长时，可通过 Canvas 或自定义 `volumeClaimTemplates` 中的存储请求扩展 `vn-data-<app-name>-0`。增加更多语音语言前请扩展 `vn-models-<app-name>-0`；仅英文模型实测就占用 `631MiB`。由于模板固定设置 `PEAKCUT_DATA=/data` 和 `PEAKCUT_MODELS=/models`，在 Settings 中修改存储无法迁移这些路径。扩容或替换卷前请先备份数据。

## 故障排查

### Pod 在模型安装和转写期间被 OOMKilled 或发生节流

**症状：** StatefulSet 停留在 `0/1`，重启次数增加，`kubectl describe pod` 显示 `Reason: OOMKilled` 和退出码 `137`，转写速度明显变慢，或 cgroup 采样显示持续节流。

**原因与修复：** 模型安装和语音识别是 CPU 与内存消耗最高的路径。验证中 `2` CPU 在冷启动阶段峰值达到 `2.1750` 核并出现 `12.97%` CFS 节流，英文转写内存峰值达到 `1728.8MiB`。请恢复已验证的 `3` CPU / `2048Mi` 上限和 `300m` / `204Mi` 请求，然后替换 Pod：

```bash
kubectl -n <namespace> describe pod <app-name>-0 | tail -40
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.spec.containers[0].resources}'
kubectl -n <namespace> exec <app-name>-0 -- cat /sys/fs/cgroup/memory.events
```

### 英文语音模型下载报 No Space Left on Device

**症状：** Settings → Speech models 停留在 `Downloading 99%`，出现 `ENOSPC` 或 `No space left on device` 错误，或 `/models` 与 `/data` 同时接近满载。

**原因与修复：** 首次英文安装会向 `/data/tmp` 下载约 `460MiB` 压缩包，向 `/models` 解压 `631MiB` 模型，然后删除压缩包。请确保两个 `1Gi` PVC 均已绑定，并保留模板中的 `TMPDIR=/data/tmp` 与 `PEAKCUT_MODELS=/models` 路径。检查用量后重试：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  sh -lc 'df -h /data /models; du -sh /data /models /data/tmp'
```

仅在无下载任务运行时删除残留的 `/data/tmp/speech-model-en*` 文件，再重新点击 **Download**。增加更多语音语言或保存大型视频库时，需要同时扩展两个 PVC。

### PostgreSQL 分支停留在 Init:0/1 或 pg-init Job 失败

**症状：** 应用 Pod 停留在 `PodInitializing` 或 `Init:0/1`，`wait-for-postgresql` 持续重试，KubeBlocks Cluster 未进入 `Running`，或 `<app-name>-pg-init` 报告失败重试。

**原因与修复：** 检查集群容量、Operator 状态、生成的连接 Secret 和 Job 日志。PostgreSQL 分支额外占用一个 `1Gi` 数据库卷和 `500m` / `512Mi` 集群上限：

```bash
kubectl -n <namespace> get cluster <app-name>-pg
kubectl -n <namespace> get job <app-name>-pg-init
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=100
kubectl -n <namespace> get secret <app-name>-pg-conn-credential
```

等待最多 5 分钟让 KubeBlocks 创建 PostgreSQL 主节点和 Secret。如果 Cluster 持续停留在 `Creating` 或 `Stopped`，请检查 KubeBlocks Operator 健康状态与命名空间配额，释放 `1Gi` 存储和 `0.5` CPU 后重新创建该可选分支。

### 管理员控制台返回 404 或账号无法成为管理员

**症状：** `$BASE/admin` 返回 HTTP `404`，侧栏未显示 **Admin dashboard**，或 Settings 中没有角色选择器。

**原因与修复：** 所有注册账号均为普通用户，只有服务器端命令会修改 `is_admin`。账号必须先完成注册：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -m studio.admin list
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -m studio.admin grant you@example.com
```

授权后刷新控制台。使用 `revoke you@example.com` 可移除管理员角色。

### 密码重置提示成功但未收到邮件

**症状：** **Forgot password** 接受邮箱并返回通用成功提示，但收件箱和 Pod 日志中都没有重置链接。

**原因与修复：** 模板未配置 SMTP 服务。对于 HTTPS 部署，上游只会记录 `Email not set up, so nothing was sent`，并避免将重置链接写入 Pod 日志。请在自定义部署中配置 `PEAKCUT_SMTP_HOST`、`PEAKCUT_SMTP_PORT`、`PEAKCUT_SMTP_USER`、`PEAKCUT_SMTP_PASSWORD` 和 `PEAKCUT_MAIL_FROM`，重启 Pod 后重新请求一小时有效的重置链接。SMTP 不可用时，可在开放注册期间创建新账号。

### AI 页面显示 Not set up 且切片操作不可用

**症状：** 侧栏显示 **AI Not set up**，Home 提示 **No AI key is set**，**Make clips** 不可用，或直播录制无法启动。

**原因与修复：** PeakCut 在生成切片前需要可用的服务商、模型 ID 和密钥。请在模板中填写 `ai_provider`、`ai_models` 和 `ai_key`，或在 AI 页面中保存配置。只有 `custom` 兼容 OpenAI 的服务地址需要填写 `ai_base_url`。从控制台保存的设置会通过 `/data/ai.json` 覆盖模板环境变量。确认 AI 页面退出 **Not set up** 状态后，使用小型视频进行测试。

### 数据中心 IP 导致 YouTube 链接下载失败

**症状：** YouTube 链接失败，而直接上传、Twitch 或 Kick 链接正常，日志中出现 YouTube 要求服务器确认并非机器人的提示。

**原因与修复：** YouTube 可能封锁数据中心地址。请在可用网络下载视频后上传到 PeakCut，改用其他受支持的链接来源，或在自定义部署中配置上游 `PEAKCUT_YT_PROXIES`。请确认你拥有下载、剪辑和发布该视频的权利。

### 公网 URL 返回 502/503/504 或上传因 1Gi 卷停止

**症状：** App URL 返回网关错误，Pod 停留在 Pending，PVC 未绑定，或 PeakCut 因可用磁盘低于阈值而停止接收上传。

**原因与修复：** 检查 Pod 就绪状态、PVC 绑定、Service Endpoints、Ingress TLS 与命名空间配额。`PEAKCUT_MIN_FREE_DISK_GB=0.2` 会在 `/data` 接近满载时暂停新任务，因此请检查卷用量并扩容或清理 `/data`：

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> get svc,endpoints,ingress,pvc | grep <app-name>
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- df -h /data /models
```

关于上游产品行为，请参阅 [PeakCut README](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/README.md) 和 [PeakCut Issues](https://github.com/haziqahmedqasmi/PeakCut/issues)。关于平台支持，请参阅 [Sealos 文档](https://sealos.io/docs)。

## 许可证

PeakCut 使用 [MIT 许可证](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/LICENSE)。PeakCut 名称与标志受上游 [TRADEMARKS.md](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/TRADEMARKS.md) 约束。内置字幕字体在 `studio/fonts` 中附带 SIL Open Font License 声明，emoji 资源遵循各自许可证，NVIDIA 语音模型按 CC-BY-4.0 分发。Python、FFmpeg、Deno、PostgreSQL 和其他容器组件仍受各自许可证约束。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
