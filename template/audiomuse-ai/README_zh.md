# 在 Sealos 上部署和托管 AudioMuse-AI

AudioMuse-AI 是一款开源、可自托管的音频分析与智能歌单平台，支持 Navidrome、Jellyfin、LMS、Lyrion、Emby 与 Plex。本 Sealos 模板部署 AudioMuse-AI `3.8.4`，包含独立的 Flask Web 服务 StatefulSet 与队列 Worker StatefulSet，并配套启用 `pg_trgm` 与 `unaccent` 扩展的 KubeBlocks PostgreSQL `16.4.0` 数据库。

![AudioMuse-AI 官方文档](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/audiomuse-ai/website-screenshot.webp)

## 关于 AudioMuse-AI 托管

AudioMuse-AI 利用内置音频与文本模型（MusiCNN、DCLAP、GTE、Whisper ONNX 及可选神经指纹模型）在本地分析曲库，帮助用户重新发现冷门歌曲、生成音乐星图，并基于情绪或歌词语义创建智能歌单，无需依赖外部元数据服务。

本模板遵循上游 `deployment/deployment.yaml` 架构：一个 Flask Web 工作负载（`SERVICE_TYPE=flask`）监听 `8000` 端口并提供 `/api/health` 探针，一个独立队列 Worker 工作负载（`SERVICE_TYPE=worker`）在 `supervisord` 下运行 `queue-worker-default`、`queue-worker-high` 和 `queue-maintenance`，外加一个 KubeBlocks PostgreSQL `16.4.0` 集群。幂等初始化 Job（`${{ defaults.app_name }}-pg-init`）会在应用启动前创建 `audiomusedb` 数据库并启用 `unaccent`、`pg_trgm` 扩展。两个 StatefulSet 各自挂载 `1Gi` `ReadWriteOnce` 卷到 `/app/plugin/installed`，同时显式配置 `ephemeral-storage`（请求 `500Mi` / 限制 `2Gi`），确保 `/app/temp_audio`、`/tmp/numba_cache` 与 `/app/ivf_cache` 在空间范围内运行并避免触发默认 `100Mi` LimitRange 驱逐。

镜像内置无默认用户名和密码。首次访问根路径 `/` 会跳转至内置安装向导 `/setup`，默认开启身份验证（`AUTH_ENABLED=True`）。保存至少一个媒体服务器与管理员账号后，配置写入 PostgreSQL，Flask 与 Worker 通过数据库通知完成重启，所有界面与接口均受 `/login` 保护。

## 常见使用场景

- **智能歌单生成**：基于 Navidrome、Jellyfin、Emby、Lyrion、LMS 或 Plex 曲库生成即时歌单、歌曲过渡路径、专辑编排与相似艺人推荐。
- **自然语言与歌词检索**：分析完成后，使用声音描述（DCLAP）、歌词语义（GTE）或录音片段搜索歌曲。
- **多媒体服务器曲库对齐**：在安装向导中接入多个媒体服务器，通过音频指纹对共享曲目去重。
- **插件与 API 自动化**：在持久化的 `/app/plugin/installed` 卷中管理社区插件，并通过向导中配置的 API Token 调用 `/apidocs/` 下的 REST 接口。

## AudioMuse-AI 托管依赖

### 部署依赖

- [AudioMuse-AI 官方文档](https://neptunehub.github.io/AudioMuse-AI/)
- [AudioMuse-AI GitHub 仓库](https://github.com/NeptuneHub/AudioMuse-AI)
- [AudioMuse-AI 部署指南](https://github.com/NeptuneHub/AudioMuse-AI/blob/v3.8.4/docs/DEPLOYMENT.md)
- [AudioMuse-AI 认证指南](https://github.com/NeptuneHub/AudioMuse-AI/blob/v3.8.4/docs/AUTH.md)
- [AudioMuse-AI Kubernetes 清单](https://github.com/NeptuneHub/AudioMuse-AI/blob/v3.8.4/deployment/deployment.yaml)

## 实现细节

**架构组件：**

- **Flask StatefulSet（`${{ defaults.app_name }}`）**：单副本 AudioMuse-AI `3.8.4` Web 服务，设置 `SERVICE_TYPE=flask`，通过 Gunicorn 监听 `8000` 端口，配备 `wait-for-pg` 初始化容器及挂载在 `/app/plugin/installed` 的 `1Gi` `ReadWriteOnce` 插件卷。
- **Worker StatefulSet（`${{ defaults.app_name }}-worker`）**：单副本 AudioMuse-AI `3.8.4` 队列 Worker，设置 `SERVICE_TYPE=worker`（运行 `queue-worker-default`、`queue-worker-high` 与 `queue-maintenance`），配备 `wait-for-pg` 初始化容器、Headless Service（`${{ defaults.app_name }}-worker`）及独立的 `1Gi` `ReadWriteOnce` 插件卷（`/app/plugin/installed`）。
- **KubeBlocks PostgreSQL 集群（`${{ defaults.app_name }}-pg`）**：托管 `postgresql-16.4.0` 单副本数据库，配套 RBAC（`ServiceAccount`、`Role`、`RoleBinding`）与 `openebs-backup` 上的 `1Gi` `ReadWriteOnce` 数据卷。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：使用 `postgres:16.4-alpine` 等待 PostgreSQL 就绪，幂等创建 `audiomusedb` 数据库并启用 `unaccent` 与 `pg_trgm` 扩展。
- **Service（`${{ defaults.app_name }}`）**：`ClusterIP` 服务，将端口 `80` 映射至容器端口 `http`（`8000`）。
- **Ingress（`${{ defaults.app_name }}`）**：公网 HTTPS Ingress，自动配置 TLS 证书，请求体上限 `32m`，代理超时 `300s`。
- **App CR（`${{ defaults.app_name }}`）**：在 Sealos 工作台注册指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 的应用卡片。

**配置：**

- **镜像**：`ghcr.io/neptunehub/audiomuse-ai:3.8.4@sha256:567ee9eef893c5fe1a3b9a56de1de117d7b50a4c767f55448d609cbfacaac2e4`（支持 `amd64` 与 `arm64`，压缩体积约 2.06 GB）与辅助镜像 `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`（`IfNotPresent`）。
- **部署输入**：无必填模板输入参数；PostgreSQL 连接凭据自动从 KubeBlocks Secret `${{ defaults.app_name }}-pg-conn-credential` 注入，媒体服务器与管理员账号在 `/setup` 中填写。
- **数据库连接**：`POSTGRES_HOST`、`POSTGRES_PORT`、`POSTGRES_USER` 与 `POSTGRES_PASSWORD` 均引用 `${{ defaults.app_name }}-pg-conn-credential`，配合 `POSTGRES_DB=audiomusedb`、`TZ=UTC` 与 `TEMP_DIR=/app/temp_audio`。
- **安全上下文**：两个工作负载均配置 `allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]`、`automountServiceAccountToken: false` 与 `enableServiceLinks: false`。
- **端口与路由**：容器端口 `8000`（`http`），Service 端口 `80`，Worker Headless 占位端口 `9999`，公网 HTTPS 地址 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **临时存储**：Flask 与 Worker 均配置 `ephemeral-storage` 请求 `500Mi` / 限制 `2Gi`，满足音频临时文件（`/app/temp_audio`）、Numba JIT 缓存（`/tmp/numba_cache`）与 IVF 磁盘缓存需求。
- **健康探针**：Flask 在 `GET /api/health`（免鉴权接口，返回 `{"status":"ok"}`）配置 HTTP `startupProbe`（`300s` 预算）、`readinessProbe` 与 `livenessProbe`。
- **持久化**：两个 `1Gi` `ReadWriteOnce` 插件卷（`/app/plugin/installed`）与 `1Gi` `ReadWriteOnce` PostgreSQL 数据卷。首次启动会在 `audiomusedb` 中创建 29 张表。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| AudioMuse-AI Flask（`${{ defaults.app_name }}`） | 200m | 2 | 51Mi | 512Mi | `1Gi` ReadWriteOnce 挂载至 `/app/plugin/installed`（`ephemeral-storage` `500Mi` / `2Gi`） |
| AudioMuse-AI Worker（`${{ defaults.app_name }}-worker`） | 200m | 2 | 102Mi | 1024Mi | `1Gi` ReadWriteOnce 挂载至 `/app/plugin/installed`（`ephemeral-storage` `500Mi` / `2Gi`） |
| 初始化容器（`wait-for-pg`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 数据库初始化 Job（`${{ defaults.app_name }}-pg-init`） | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL（`${{ defaults.app_name }}-pg`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |

Sealos 线上实测（2026-12-23）：Worker 在 `1 CPU`（`100000 100000`）下出现 `114/259`（`44.0%`、累计 `20.68s`）CFS 节流，空闲内存 `292-301MiB`。上调 Worker 至 `2 CPU / 1024Mi`（请求 `200m / 102Mi`，为 fork 子进程分析任务预留内存）后，稳态内存 `305.9-306.0MiB`，冷启动节流 `20/77`，10 秒复测新增节流 `0` 次。Flask 在 `2 CPU / 512Mi`（请求 `200m / 51Mi`）下稳态内存 `213.0-213.2MiB`，冷启动节流 `7/151`（`4.6%`），10 秒复测新增节流 `0` 次；两个工作负载均零 OOMKilled、零重启。

## 为什么在 Sealos 上部署 AudioMuse-AI？

- **一键部署多组件栈**：同时创建 Flask、Worker、KubeBlocks PostgreSQL `16.4.0`、扩展初始化 Job、PVC、HTTPS Ingress 与应用卡片。
- **Web 与 Worker 隔离**：为音频分析任务与 Web 服务分配独立的 CPU、内存与插件存储预算。
- **按需弹性计费**：从实测稳定基线起步，仅在分析大型曲库期间上调 Worker 规格。
- **持久化存储**：Pod 重建后完整保留媒体服务器配置、分析向量、用户与已安装插件。
- **Kubernetes 可观测性**：在隔离命名空间内直接查看 Pod、PVC、初始化 Job、日志与 PostgreSQL 状态。
- **Canvas 可视化运维**：在 Sealos Canvas 中管理环境变量、重启服务并调整资源配额。
- **Sealos AI 对话**：排障时直接让内置助手检查 Worker 日志、探针状态与数据库就绪情况。
- **自动 HTTPS**：为安装向导、登录页、仪表盘与 `/apidocs/` 自动签发与续期 TLS 证书。

## 部署指南

1. 打开 [AudioMuse-AI 模板页面](https://sealos.io/products/app-store/audiomuse-ai)，点击 **Deploy Now**（立即部署）。
2. 等待 2-3 分钟完成 KubeBlocks PostgreSQL `16.4.0` 启动、`audiomusedb` 与扩展（`unaccent`、`pg_trgm`）初始化及 `wait-for-pg` 检查（冷节点首次拉取约 2.06 GB 镜像通常需 4-6 分钟）。
3. 打开 Sealos Canvas，确认 `${{ defaults.app_name }}-pg` 为 `Running`、`${{ defaults.app_name }}` 与 `${{ defaults.app_name }}-worker` 均为 `1/1 Ready`，且两个插件 PVC 为 `Bound`。
4. 点击 **AudioMuse-AI** 应用卡片（或访问 `https://<app-host>.<Sealos domain>`）进入安装向导。

## 首次配置与登录

- **访问入口**：`https://<app-host>.<Sealos domain>`（全新部署访问 `/` 会以 `HTTP 302` 跳转至 `/setup`，保存配置后跳转至 `/login`）。
- **凭据来源**：镜像内置无默认用户名与密码。首次在安装向导中创建管理员账号（默认 `AUTH_ENABLED=True`，JWT 密钥自动生成并存入 PostgreSQL）。
- **首登步骤**：
  1. 打开公网地址进入 **AudioMuse-AI - Setup Wizard**（`/setup`）。
  2. 点击 **+ Add server**，添加至少一个可连通的媒体服务器（Jellyfin、Emby、Navidrome / OpenSubsonic、Lyrion 或 Plex）。AudioMuse-AI 要求先完成有效媒体服务器配置方可保存初始化。
  3. 在 **Authentication** 区块保持 **Enable authentication** 为 `True`，填写 **Admin Username**、**Admin Password** 与 **Confirm Admin Password**，按需填入供插件或脚本使用的 **API token**。
  4. 点击 **Save configuration**。Flask 会自动重启并通过 PostgreSQL 通知 Worker 重启（`worker_restart_acknowledged: true`）。
  5. 重新打开公网地址进入 `/login`，使用管理员账号登录即可访问 **Dashboard**（`/`）、**Analysis and Clustering**（`/analysis`）、**Setup Wizard**（`/setup`）与 **Users**（`/users`）。
- **预期未鉴权响应**：初始化前，`GET /` 返回 `HTTP 302` 至 `/setup`，`GET /api/health` 返回 `HTTP 200 {"status":"ok"}`，`GET /api/playlists` 返回 `HTTP 403`，缺失静态资源返回 `HTTP 404`。初始化并退出登录后，`GET /api/playlists`、`GET /api/users` 与 `POST /api/setup` 均返回 `HTTP 401`。

## 扩缩容

请将 **Flask** StatefulSet 保持在 **1 副本**，因为它在内存中缓存星图投影，并将插件目录挂载在 `ReadWriteOnce` 卷上。首次全量分析大型曲库时，可增加 **Worker** StatefulSet 副本数或上调其 CPU、内存限制；每个 Worker 副本都会自动挂载独立的 `1Gi` `ReadWriteOnce` 插件卷并从 PostgreSQL 拉取队列任务。AudioMuse-AI 会根据容器 CPU 限制自动计算 Worker 与 ONNX 线程上限。

当分析数据或插件体积超过 `1Gi` 时，可在 Sealos 存储管理中在线扩容 PostgreSQL `data` PVC 与 `/app/plugin/installed` PVC，既有数据会完整保留。

## 故障排查

### 首次部署拉取镜像耗时较长

- **现象**：PostgreSQL 就绪后，两个 StatefulSet Pod 在 `PodInitializing` 或 `ContainerCreating` 停留 3-5 分钟。
- **处理**：`ghcr.io/neptunehub/audiomuse-ai:3.8.4` 内置音频与文本分析模型，压缩体积约 2.06 GB。请等待拉取完成，避免中途删除 StatefulSet。

### 未配置媒体服务器时安装向导无法保存

- **现象**：点击 **Save configuration** 后停留在 `/setup` 或提示媒体服务器配置不完整。
- **处理**：AudioMuse-AI v3.8.4 校验媒体服务器配置（`MEDIASERVER_TYPE` 及对应地址与凭据）完整后才会完成 `/setup`。请先添加可连通的 Jellyfin、Emby、Navidrome / OpenSubsonic、Lyrion 或 Plex 服务器，再保存管理员账号。

### 首次启动 Worker 日志出现瞬时 `InFailedSqlTransaction`

- **现象**：全新空库首次冷启动时，`queue-worker-high` 曾打印一次 `psycopg2.errors.InFailedSqlTransaction` 并在 1 秒后重启。
- **处理**：两个 Worker 进程会并发执行 `ensure_schema()`；`supervisord` 会立即拉起第二个进程，待 29 张表建好后全部监听进程进入 `RUNNING` 状态。

### 官方支持

- [AudioMuse-AI 官方文档](https://neptunehub.github.io/AudioMuse-AI/)
- [AudioMuse-AI GitHub Issues](https://github.com/NeptuneHub/AudioMuse-AI/issues)

## 许可证

AudioMuse-AI 基于 [GNU Affero General Public License v3.0（AGPL-3.0）](https://github.com/NeptuneHub/AudioMuse-AI/blob/v3.8.4/LICENSE) 开源发布。
