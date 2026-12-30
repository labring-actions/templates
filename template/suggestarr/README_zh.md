# 在 Sealos 上部署和托管 SuggestArr

SuggestArr 是一个自托管媒体推荐自动化服务，读取 Jellyfin、Plex 或 Emby 的观看记录，通过 TMDb 或 OpenAI 兼容大模型寻找相似影视内容，并通过 Seer 或直接向 Radarr 与 Sonarr 发送请求。本 Sealos 模板将摘要固定的官方 SuggestArr v3.7.0 容器部署为单副本 StatefulSet，提供持久化配置、公网 HTTPS、认证访问，以及可选的 KubeBlocks PostgreSQL 16.4 数据库。

![SuggestArr 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/suggestarr/website-screenshot.webp)

## 关于 SuggestArr 托管

SuggestArr 为个人、家庭与小型媒体服务器社区提供私有的推荐与请求控制中心。它把 Jellyfin、Plex 或 Emby 的最近观看记录与 TMDb 发现、可选 AI 推荐、AI Search、公开列表导入、审批队列、计划任务，以及向 Seer、Radarr 与 Sonarr 的请求投递组合在一起。它同时支持 Trakt 与 Simkl 历史、内容筛选、清理自动化、下一季跟进，以及位于 `/docs` 的 Swagger UI 和稳定 REST API。

本模板运行一个 StatefulSet、一个 ClusterIP Service、一个根路径 TLS Ingress、一个 Sealos App 入口、一个包含数据库同步脚本的 ConfigMap，以及一个挂载到 `/app/config/config_files` 的 1Gi ReadWriteOnce 持久卷。默认模式在该卷上使用 SQLite。启用 `enable_postgresql` 输入后会增加 KubeBlocks PostgreSQL 16.4 集群、用于创建 `suggestarr` 数据库的 `pg-init` Job 与 `wait-for-postgresql` init 容器，并由 ConfigMap 脚本把 PostgreSQL 连接设置写入 `config.yaml`。

你自己的媒体服务器、TMDb API Key 与请求后端仍属于外部依赖，通过设置向导完成配置。Plex、Jellyfin 或 Emby 提供观看历史；TMDb 或兼容大模型提供内容发现；Seer，或 Radarr v5+ 与 Sonarr v4+，负责接收已批准的请求。Pod 需要出站 HTTPS 访问 TMDb、可选 AI 与元数据服务，以及任何无法通过集群内 Kubernetes DNS 访问的外部服务。

## 常见使用场景

- **个人媒体推荐**：把近期 Jellyfin、Plex 或 Emby 观看记录转化为按计划执行的电影与剧集推荐。
- **家庭或小型社区请求中心**：通过本地账号、审批队列、用户媒体绑定与请求反馈控制自动化范围。
- **AI 辅助发现**：配置 OpenAI 兼容端点，为一位或多位观看者提供带解释的推荐与自然语言 AI Search。
- **自动投递到 Seer、Radarr 与 Sonarr**：把请求排入 Seer，或直接发送给 Radarr 与 Sonarr，并结合标签、质量配置、根目录与任务筛选。
- **更大媒体库与集中备份**：在用户、任务或数据库管理需求增长时启用托管 PostgreSQL 分支。

## SuggestArr 托管依赖

本模板包含完整的 SuggestArr 运行时组件：一个含主容器与 `sync-database-config` init 容器的 StatefulSet、一个条件启用的 `wait-for-postgresql` init 容器、一个 ConfigMap、一个 ClusterIP Service、一个 TLS Ingress、一个 Sealos App 入口，以及一个 1Gi ReadWriteOnce 持久卷。启用 `enable_postgresql` 后，模板还会创建一个带 1Gi 持久卷的 KubeBlocks PostgreSQL 16.4 Cluster 和一个 `pg-init` Job。模板不包含 Redis、消息队列或对象存储桶。

在完成设置向导前，请准备 [TMDb API Key](https://www.themoviedb.org/settings/api)、一个媒体服务器（Plex、Jellyfin 或 Emby）的 URL 与访问令牌，以及一个请求后端。可以使用 Jellyseerr 或 Overseerr 等 Seer 兼容服务，也可以准备带 API Key、质量配置与根目录的 Radarr v5+ 与 Sonarr v4+。可选集成包括 OMDb、MDBList、OpenAI 兼容大模型、Trakt 与 Simkl。

SuggestArr Pod 需要通过网络访问这些服务。在 Pod 内部，`localhost` 指向 SuggestArr 容器自身，因此请配置集群内 Kubernetes Service FQDN 或外部 HTTPS 地址。请允许出站 HTTPS 访问 TMDb，以及任何已配置的 AI、元数据或列表提供方。

### 部署依赖

- [SuggestArr 官方网站](https://giuseppe99barchetta.github.io/SuggestArr/) - 功能总览、工作流程与项目链接
- [SuggestArr GitHub 仓库](https://github.com/giuseppe99barchetta/SuggestArr) - 源码、发布版本、Issue 与项目文档
- [SuggestArr v3.7.0 安装指南](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docs/INSTALLATION.md) - Docker、TrueNAS、Unraid、首次设置、认证、外部数据库、备份与故障排查指南
- [官方 Docker Compose 文件](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docker/docker-compose.yml) - 官方单容器服务、端口、卷与环境变量基线
- [SuggestArr 功能指南](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docs/FEATURES.md) - AI 推荐、列表导入、清理自动化、下一季跟进与请求控制
- [SuggestArr 公共 API 指南](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docs/API.md) - `/api/v1` 端点、API Key、Webhook、指标与 Swagger UI
- [Docker Hub 镜像](https://hub.docker.com/r/ciuse99/suggestarr) - 已发布的 `ciuse99/suggestarr` 镜像与版本标签
- [SuggestArr GitHub Issues](https://github.com/giuseppe99barchetta/SuggestArr/issues) - 上游缺陷报告与支持
- [SuggestArr Discord](https://discord.gg/JXwFd3PnXY) - 社区讨论与配置帮助
- [Sealos 文档](https://sealos.io/docs) - Kubernetes、持久存储、网络、Canvas 与资源管理指南

## 实现细节

**架构组件：**

- **SuggestArr StatefulSet（`${{ defaults.app_name }}`）**：单副本，设置 `revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`，Launchpad 最小与最大副本注解固定为 `1`。Pod 关闭 ServiceAccount 令牌挂载，使用非 root UID/GID `1000:1000`、`fsGroup: 1000` 与 `fsGroupChangePolicy: OnRootMismatch`，启用 `RuntimeDefault` seccomp，移除全部 capabilities，并挂载应用持久卷。
- **应用容器（`${{ defaults.app_name }}`）**：使用摘要固定的官方 SuggestArr v3.7.0 镜像及其标准镜像入口，监听 HTTP 端口 `5000`，提供 Vue 前端、Python API、调度器、设置向导、`/docs` 中的 Swagger UI 与 `/api/v1` 端点，并通过 `GET /api/health/live` 完成 startup、readiness 与 liveness 探针。
- **`sync-database-config` init 容器**：每次应用 Pod 启动前使用同一 SuggestArr 镜像运行，执行 ConfigMap 中的脚本。启用 PostgreSQL 时写入 `DB_TYPE: postgres` 以及来自 Secret 的 `DB_HOST`、`DB_PORT`、`DB_USER`、`DB_PASSWORD`、`DB_NAME`；选择 SQLite 时写入 `DB_TYPE: sqlite` 并移除旧的 `DB_*` 键。脚本以 `0600` 权限原子写入 `config.yaml`。
- **`wait-for-postgresql` init 容器**：仅在 `enable_postgresql` 为 `true` 时创建。它使用 `public.ecr.aws/docker/library/postgres:16.4-alpine`，最多等待 240 秒，直到 `psql` 可以连接到 `suggestarr` 数据库后才启动主容器。
- **配置脚本 ConfigMap（`${{ defaults.app_name }}`）**：保存 `sync-database-config` 的 shell 包装与 Python 脚本，通过 `${{ defaults.app_name }}-cm` 卷挂载到 init 容器的 `/scripts/sync-database-config.sh` 与 `/scripts/sync-database-config.py`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service，暴露端口 `80/tcp` 并转发到容器的 `http` 端口（`5000/tcp`）。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，将 HTTP 重定向到 HTTPS，把 `/` 路由到应用 Service，允许最大 `32m` 请求体，设置 64k 客户端与代理缓冲区及扩大的请求头缓冲区，使用 HTTP 后端代理，配置 300 秒读写超时，并为常见脚本、样式与图片资源配置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：一个 `app.sealos.io/v1` 链接，可从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **应用持久卷（`vn-appvn-configvn-configvn-files`）**：位于 `openebs-backup` 的 1Gi ReadWriteOnce PVC，挂载到 `/app/config/config_files`。它保存 `config.yaml`、SQLite 模式下的 `requests.db`、`secret.key`、`app.log` 与其他持久化应用状态。
- **可选 PostgreSQL Cluster（`${{ defaults.app_name }}-pg`）**：在 `enable_postgresql` 为 `true` 时创建，包含一个 KubeBlocks PostgreSQL `16.4.0` 组件、位于 `openebs-backup` 的 1Gi ReadWriteOnce 持久卷，启用 `running` 日志，关闭 exporter，并设置 `switchPolicy: Noop`。KubeBlocks 会自动管理最小权限的数据库 Pod RBAC（绑定 `kubeblocks-cluster-pod-role` 的 `kb-<cluster>`）并在删除集群时自动清理，同时创建数据库 Service 与 `${{ defaults.app_name }}-pg-conn-credential` Secret，供 Job 与应用 Pod 使用。
- **可选数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：在 `enable_postgresql` 为 `true` 时创建。它最多等待 PostgreSQL 180 秒，并以幂等方式在缺少 `suggestarr` 数据库时创建该库。Job 设置 600 秒 active deadline、最多重试 5 次，以及 300 秒完成后对象 TTL。

**配置：**

- **镜像**：`docker.io/ciuse99/suggestarr:v3.7.0@sha256:c9acd7720c0a5259f08c302875cc4a5b2d4150b8a6d393d9351cbc2a9999ed69`，固定为 SuggestArr v3.7.0。数据库辅助容器使用 `public.ecr.aws/docker/library/postgres:16.4-alpine`。
- **生成的默认值**：`app_name` 与 `app_host` 使用 `suggestarr-<random>` 模式，可在部署时修改。
- **模板输入**：`enable_postgresql` 为布尔值，默认 `false`。为 `false` 时，SuggestArr 在 `/app/config/config_files/requests.db` 使用 SQLite，同步脚本会从 `config.yaml` 移除数据库连接键。为 `true` 时，模板创建 KubeBlocks PostgreSQL 16.4、创建 `suggestarr` 数据库，并把来自 KubeBlocks Secret 的 `DB_TYPE: postgres` 连接设置写入 `config.yaml`。
- **公开与内部 URL**：公网入口为 `https://<app_host>.<Sealos 域名>`，由 `app_host` 与 Sealos 域名生成并写入 App 入口。容器监听 `5000/tcp`，Service 在集群内部暴露端口 `80`，根路径 Ingress 终止 TLS 并转发 HTTP 流量。`SUGGESTARR_ALLOWED_ORIGINS` 设置为生成的 HTTPS 源，用于浏览器与 API 请求。
- **运行时设置**：`SUGGESTARR_PORT=5000`、`LOG_LEVEL=INFO`、`TZ=Asia/Shanghai`、`AUTH_MODE=enabled`、`ALLOW_REGISTRATION=false` 与 `SUGGESTARR_ALLOWED_ORIGINS=https://<app_host>.<Sealos 域名>`。
- **持久化与首次启动行为**：`/app/config/config_files` 保存 `config.yaml`、`secret.key`、`app.log`，以及 SQLite 模式下的 `requests.db`。把 `secret.key` 保存在持久卷上可保持 Pod 替换后的 JWT 签名连续性。在全新数据库上，Web UI 通过 `/api/auth/setup` 提供首个管理员创建入口；该端点成功使用一次后返回 HTTP `403`。模板设置 `ALLOW_REGISTRATION=false`，因此 `/api/auth/register` 返回 HTTP `403`，后续账号由管理员在 **Users** 中创建。
- **认证**：本地认证通过 `AUTH_MODE=enabled` 使用用户名与密码，密码至少八位，并以 bcrypt 哈希保存。已登录用户可在个人资料区域修改自己的密码。上游版本没有自助邮件密码重置；管理员可以为其他人创建账号，若唯一管理员被锁定，需要通过恢复备份或在拥有数据库访问权限时更新 `auth_users` 记录完成恢复。
- **健康探针**：startup、readiness 与 liveness 探针均调用端口 `5000` 上的 `GET /api/health/live`。startup 每 5 秒检查一次并允许连续失败 60 次，readiness 每 10 秒检查一次并允许连续失败 6 次，liveness 每 30 秒检查一次并允许连续失败 3 次。
- **安全上下文**：主 Pod 以非 root UID/GID `1000:1000` 运行，设置 `fsGroup: 1000`、`seccompProfile: RuntimeDefault`、`automountServiceAccountToken: false`，禁用权限提升并移除全部 Linux capabilities。PostgreSQL 工具容器以 UID/GID `70:70` 和受限安全上下文运行。
- **API 与初始化入口**：Swagger UI 位于 `/docs`，稳定公共 API 位于 `/api/v1`，登录后可创建 API Key。线上验证确认 `/api/health/live` 返回 HTTP `200`，`/docs` 与 `/api/v1/status` 可加载，已认证 API Key 可查询 `/api/v1/jobs`，匿名 `/api/config/fetch` 返回 HTTP `401`，缺失静态资源返回 HTTP `404`。
- **数据库同步**：`sync-database-config` 在每次 Pod 启动时协调 `config.yaml`，使所选输入保持权威状态。在已有部署上切换 SQLite 与 PostgreSQL 只会更改连接配置，不会在两个数据库之间迁移已有行；切换前请导出数据或执行数据库迁移。
- **运行集成**：媒体服务器与请求后端保持为独立服务。应用通过网络访问 Jellyfin、Plex、Emby、Seer、Radarr、Sonarr、TMDb、可选 OpenAI 兼容大模型端点，以及可选 Trakt、Simkl、OMDb 与 MDBList 提供方。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| SuggestArr 应用容器 | 100m | 1 | 12Mi | 128Mi | `/app/config/config_files` 使用 1Gi |
| `sync-database-config` init 容器 | 50m | 500m | 12Mi | 128Mi | 共享应用持久卷 |
| `wait-for-postgresql` init 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL 16.4 组件 | 50m | 500m | 51Mi | 512Mi | `/home/postgres/pgdata` 使用 1Gi |

2026-12-16 的 Sealos 线上验证覆盖了两个数据库分支。SQLite 分支通过首个管理员创建、登录、退出、重新登录、`/setup` 向导、Swagger UI、`/api/v1/status`、API Key 创建、`/api/v1/jobs`、Job 创建，以及 Requests、Connections、Users、Database 与 Logs 页面；匿名 `/api/config/fetch` 返回 `401`，缺失静态资源返回 `404`。PostgreSQL 分支创建了 46 张 public 表，在 `auth_users` 中保存了管理员记录，并通过管理员创建、登录、配置保存、设置完成与 Users 页面验证。`500m / 128Mi` 档位在冷启动期间记录 `42/72` 个 CFS 节流周期，在操作后记录 `54/300` 个。最终 `1 / 128Mi` 限制搭配 `100m / 12Mi` 请求，在约 18 秒后进入 Ready，冷启动与 60 秒稳定窗口累计记录 `1/642`（`0.16%`）个 CFS 节流周期，cgroup 内存峰值为 `91,738,112` 字节（约 `87.5Mi`），重启与 OOM 均为 0。PostgreSQL 分支的应用容器在约 `81Mi` 时记录 `3/432`（`0.69%`）个节流周期且重启为 0，KubeBlocks PostgreSQL 稳定在约 `185Mi`。

## 为什么在 Sealos 上部署 SuggestArr？

- **一键部署完整栈**：通过一个模板创建 StatefulSet、init 容器、ConfigMap、Service、TLS Ingress、App 入口、持久卷与可选 KubeBlocks PostgreSQL 数据库。
- **托管公网 HTTPS**：获得 Sealos 主机名与证书，为 Web UI、设置向导、API 与 Swagger UI 提供访问入口。
- **持久化自托管状态**：在 Kubernetes 持久存储上保留配置、SQLite 数据、签名密钥与日志，并可选择托管数据库卷。
- **Kubernetes 原生运维**：在 Sealos Canvas 中检查 StatefulSet、Pod、Service、Ingress、PVC、ConfigMap、Job 与 PostgreSQL Cluster。
- **按需使用资源**：随着任务、用户与数据库规模增长，通过资源卡调整 CPU、内存与存储。
- **Canvas 与 AI 对话**：在 Sealos 工作区中查看负载健康、日志、资源用量与存储占用，并使用 AI 对话获取运维指导。
- **安全导向的默认配置**：以非 root 运行，移除 capabilities，启用 seccomp，关闭 ServiceAccount 令牌挂载，开启认证与关闭自助注册，并使用摘要固定镜像。
- **API 就绪的自动化**：通过本地账号、API Key、`/api/v1`、Webhook 与 Swagger 文档支持外部集成。

## 部署指南

1. 打开 [SuggestArr 模板](https://sealos.io/products/app-store/suggestarr) 并点击 **Deploy Now**（立即部署）。
2. 保留自动生成的 `app_name` 与 `app_host`，或填写有效替代值。关闭 `enable_postgresql` 时在应用卷上使用 SQLite；启用后创建独立的 KubeBlocks PostgreSQL 16.4 数据库。提交部署。
3. 典型部署在 2-3 分钟内完成，首次镜像拉取可能更久。部署后打开 Canvas 查看 StatefulSet、Pod、PVC、Service、Ingress 与容器日志。
4. 等待 Pod 显示 `1/1 Running`、应用 PVC 显示 `Bound`，并确认重启次数保持为 0。启用 PostgreSQL 时，还需确认 KubeBlocks Cluster 为 `Running`、`pg-init` Job 为 `Complete`，且两个 init 容器均成功完成。
5. 打开 `https://<app-host>.<Sealos 域名>`，使用至少八位的密码创建首个管理员。
6. 完成 `/setup` 向导：填写 TMDb API Key，选择并测试 Plex、Jellyfin 或 Emby 媒体服务器，配置 Seer 或 Radarr 与 Sonarr 作为请求后端，并选择用户与媒体库。
7. 退出登录并重新登录以确认管理员凭据，随后在 **Users** 创建其他用户并分配权限与媒体账号。
8. 打开 **Connections → Where requests go** 确认投递后端，在 **Jobs** 创建或调整计划任务，并检查 **Requests**、**Logs** 与 **Advanced** 设置。
9. 启用 PostgreSQL 时，打开 **Settings → Database** 或检查 `config.yaml`，确认 `DB_TYPE: postgres` 与托管连接值。选择 SQLite 时，确认 `DB_TYPE: sqlite`。
10. 在把部署用于正式自动化之前，通过 Canvas 检查容器日志、资源卡与 PVC 用量。

## 登录与首次访问

公网入口为 `https://<app-host>.<Sealos 域名>`。全新部署没有预置账号，首位访问者在 **Create Admin Account** 页面通过 `POST /api/auth/setup` 创建管理员，该端点仅在数据库尚无认证账号时可用。创建后的账号获得 `admin` 角色。线上验证使用该流程完成管理员创建、`/setup` 设置、退出登录与重新登录。

首次登录步骤：

1. 打开 `https://<app-host>.<Sealos 域名>`。
2. 在 **Create Admin Account** 设置管理员用户名与至少八位的密码，然后提交表单。
3. 自动登录后，在 `/setup` 向导填写 TMDb API Key、媒体服务器 URL 与令牌，以及 Seer URL 与 API Key，或 Radarr 与 Sonarr 连接。
4. 选择要管理的媒体用户与媒体库，保存配置，并确认仪表盘可以打开。
5. 从账号菜单退出登录，再重新登录以确认凭据保存有效。
6. 在 **Users** 创建其他成员，并分配角色与媒体账号。由于模板设置 `ALLOW_REGISTRATION=false`，自助注册保持关闭，`POST /api/auth/register` 返回 HTTP `403`。
7. 每位用户在 **Profile** 绑定自己的 Plex、Jellyfin 或 Emby 资料，使推荐结果映射到正确的媒体服务器身份。

已登录用户可在个人资料区域输入当前密码与至少八位的新密码来修改密码。修改密码会结束使用旧密码建立的现有会话。若唯一管理员忘记密码，可恢复数据库与配置备份，或在拥有数据库访问权限时，将 SQLite `requests.db` 或 PostgreSQL 中 `auth_users` 的密码哈希更新为 bcrypt cost-12 哈希，然后重启 Pod 并重新登录。

## 使用 SuggestArr

- **连接服务**：打开 **Settings → Services** 或完成 `/setup`，配置 TMDb、可选 OMDb、MDBList、媒体服务器、Seer、Trakt 与 Simkl。保存前先执行连接测试。
- **管理用户**：管理员在 **Users** 创建账号、控制登录启用状态与权限，并分配媒体服务器与 Seer 身份。普通用户从 **Profile** 绑定自己的媒体、Trakt 与 Simkl 账号。
- **创建任务**：打开 **Jobs** 配置计划发现或推荐任务、任务筛选、结果数量、试运行、暂停条件与请求节奏。线上验证确认了界面与 `/api/v1/jobs` 中的任务创建和列表查询。
- **审核请求**：在 **Requests** 与 **Approvals** 查看建议、记录个人反馈、批准或拒绝条目，并跟踪向 Seer、Radarr 或 Sonarr 的投递。
- **使用 AI Search**：在 **Settings → Advanced** 配置 OpenAI 兼容提供方，然后通过 **AI Search** 标签进行自然语言发现与一键请求。
- **使用公共 API**：打开 `/docs` 查看 Swagger UI，登录后创建 API Key，并调用稳定的 `/api/v1` 端点。线上验证确认了 API Key 创建与已认证 `/api/v1/jobs` 访问。
- **检查数据库状态**：使用 SQLite 时，`requests.db` 位于 `/app/config/config_files/requests.db`。启用 PostgreSQL 后，线上数据库包含 46 张 public 表，其中包括 `auth_users`，设置完成后应用保持 PostgreSQL 连接配置。
- **访问健康与诊断接口**：`GET /api/health/live` 返回 HTTP `200`；匿名 `GET /api/config/fetch` 返回 HTTP `401`；不存在的静态资源返回 HTTP `404`。使用界面中的 **Logs** 查看应用历史，使用 Canvas 日志查看容器输出。
- **备份与迁移数据**：使用页脚 **Export** 与 **Import** 控件保存配置快照；需要可恢复备份时勾选 **Include all secrets (full backup)**。同时备份 `/app/config/config_files`（包含 `secret.key`），启用 PostgreSQL 时使用原生导出工具备份数据库。

## 扩缩容

请将 SuggestArr StatefulSet 保持为单个副本。模板把 Launchpad 最小与最大副本注解固定为 `1`，挂载一个 ReadWriteOnce 配置卷，并在应用容器内运行一个调度器。多个副本会争用单个 ReadWriteOnce 卷，并可能重复执行计划工作。可选 PostgreSQL 分支提升数据库容量与备份灵活性，同时保持相同的单副本应用拓扑。

通过 StatefulSet 资源卡进行纵向扩容。经过验证的起始配置为请求 `100m / 12Mi`、限制 `1 / 128Mi`。任务、AI 调用或 API 流量增加时，提高 CPU 或内存，并让请求值匹配下一个 Sealos 资源档位。每次修改后执行全新的滚动发布，并验证冷启动、登录、代表性任务或 API 操作、日志、OOM 事件以及至少 60 秒的 CFS 节流情况。

通过扩展 1Gi 的 `vn-appvn-configvn-configvn-files` 声明来扩大应用存储，以容纳增长的配置、日志与 SQLite 数据。启用 PostgreSQL 时，也需随着请求历史与元数据增长扩展 1Gi 的 KubeBlocks 数据声明。若存储类需要离线扩容，请停止工作负载，创建更大的替代声明并恢复数据，然后重新连接 StatefulSet。切换数据库模式前，请先在 `requests.db` 与 PostgreSQL 之间显式迁移数据，再修改 `enable_postgresql`。

## 故障排查

### 登录反复跳转、每次重启后会话失效，或登录页拒绝 Cookie

SuggestArr 将 JWT 签名密钥保存在 `/app/config/config_files/secret.key`，并把会话保存在数据库中。请确认应用 PVC 为 `Bound`、Pod 正在运行，且卷中包含 `secret.key` 与 `config.yaml`：

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -- ls -la /app/config/config_files
kubectl logs -n <namespace> <app-pod> --tail=200
```

若卷可写且 `secret.key` 能持续保存，请确认浏览器地址与 `SUGGESTARR_ALLOWED_ORIGINS` 一致，并确认 Ingress 正确转发 Host 与 HTTPS 协议。`secret.key` 改变或丢失会使现有会话失效；恢复正确的卷状态后，用户需要重新登录。

### Pod 处于 Running，但页面返回 `502`、`503`，或静态资源加载不完整

检查 Pod 就绪状态、startup 探针、Service 端点与 Ingress：

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl get svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> --tail=200
curl -i 'https://<app-host>.<Sealos 域名>/api/health/live'
```

`/api/health/live` 返回 HTTP `200` 说明后端存活。`502` 或 `503` 通常表示 Pod 仍在启动、startup 探针失败，或 Service selector 与 Pod 不匹配。不存在的静态文件返回 `404` 属于预期结果。若 `/` 可以加载，但设置或保存请求出现源校验错误，请确认 `SUGGESTARR_ALLOWED_ORIGINS` 包含浏览器精确的 HTTPS 源，并确认额外代理没有改写 Host 请求头。

### 首次管理员设置入口缺失，或用户注册返回 `403`

检查 `/api/auth/status` 并查看数据库状态：

```bash
curl -s 'https://<app-host>.<Sealos 域名>/api/auth/status'
kubectl logs -n <namespace> <app-pod> --tail=200
```

首个管理员端点 `/api/auth/setup` 仅在尚无认证账号时可用，完成后返回 HTTP `403`。模板保持 `ALLOW_REGISTRATION=false`，因此 `POST /api/auth/register` 也返回 HTTP `403`。请以管理员身份登录并在 **Users** 创建账号。若 `/api/auth/status` 无法确认数据库就绪，请先修复应用 PVC 或 PostgreSQL 连接；数据库状态不可用时 SuggestArr 返回 HTTP `503`。

### PostgreSQL 分支一直未就绪，或应用无法连接数据库

启用 `enable_postgresql` 后，请检查 KubeBlocks Cluster、初始化 Job、连接 Secret 与两个 init 容器：

```bash
kubectl get cluster.apps.kubeblocks.io -n <namespace> | grep <app-name>
kubectl get job,pod -n <namespace> | grep <app-name>
kubectl get secret <app-name>-pg-conn-credential -n <namespace>
kubectl logs -n <namespace> <app-pod> -c wait-for-postgresql
kubectl logs -n <namespace> <app-pod> -c sync-database-config
```

`pg-init` Job 必须达到 `Complete`，Cluster 必须达到 `Running`，且 `wait-for-postgresql` 必须成功退出后主容器才会启动。检查 `config.yaml` 是否包含 `DB_TYPE: postgres`、数据库名 `suggestarr`，以及与 KubeBlocks Secret 一致的连接值。从 SQLite 切换到 PostgreSQL 会改写 `config.yaml` 并在 PostgreSQL 创建空应用表；修改输入前请先显式迁移现有 SQLite 数据。

### 媒体服务器、TMDb、Seer、Radarr 或 Sonarr 连接测试失败

连接测试从 SuggestArr Pod 内发起。在容器内，`localhost` 指向 SuggestArr 自身，因此请使用集群内 Service FQDN 或外部可达 URL。从 Pod 内测试 DNS 与 HTTPS 出站连接：

```bash
kubectl exec -n <namespace> <app-pod> -- python3 -c "import urllib.request; print(urllib.request.urlopen('https://www.themoviedb.org', timeout=10).status)"
kubectl logs -n <namespace> <app-pod> --tail=200 | grep -i -E 'timeout|connection|401|403|error'
```

确认 TMDb Key 有效、媒体服务器令牌具有媒体库访问权限、Seer Key 可以管理请求，且 Radarr 或 Sonarr 已配置默认质量配置与根目录。使用 AI 功能时，确认 Base URL 在需要时包含 `/v1`，且模型存在或已拉取。使用 Trakt 与 Simkl 时，每位用户需要先绑定媒体服务器账号，再从 **Profile** 绑定个人账号。

### 出现 OOMKilled、CPU 节流，或冷启动缓慢

`500m` CPU 限制可以完成功能检查，但在冷启动期间记录 `42/72` 个 CFS 节流周期，在操作后记录 `54/300` 个。最终 `1` 核与 `128Mi` 内存限制将节流保持在 `1/642`（`0.16%`）。检查当前用量与 CFS 计数：

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

负载增长时，通过 StatefulSet 资源卡提高 CPU 或内存限制，然后重新执行冷启动、代表性操作与 60 秒检查。使用标准 `kubectl` 时，请带上 Sealos kubeconfig 与 `--insecure-skip-tls-verify`，并使用 Canvas 中显示的命名空间。

### 管理员密码丢失

SuggestArr 没有自助邮件密码重置。已登录时可在个人资料区域输入当前密码与至少八位的新密码完成修改。若唯一管理员无法登录，可恢复 `config_files` 与数据库备份，或停止 Pod，并在 SQLite `requests.db` 或 PostgreSQL 中把 `auth_users` 的密码哈希替换为新密码的 bcrypt cost-12 哈希。随后重启 Pod 并验证新登录。请像保护凭据一样保护 `secret.key`、`config_files` 与数据库转储。

### 获取帮助

- [SuggestArr 安装指南](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docs/INSTALLATION.md)
- [SuggestArr API 指南](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docs/API.md)
- [SuggestArr GitHub Issues](https://github.com/giuseppe99barchetta/SuggestArr/issues)
- [SuggestArr Discord](https://discord.gg/JXwFd3PnXY)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

SuggestArr 采用 [MIT 许可证](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/LICENSE.md) 发布。复制、修改或再分发应用前，请阅读完整上游许可证。
