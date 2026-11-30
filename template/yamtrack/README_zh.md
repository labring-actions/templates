# 在 Sealos 上部署和托管 Yamtrack

Yamtrack 是自托管媒体追踪应用，支持电影、剧集、动画、漫画、游戏、图书、漫画书和桌游。本 Sealos 模板运行 Yamtrack 0.26.3，使用 SQLite、托管 Redis、持久追踪数据、个人列表和托管 HTTPS。

![Yamtrack 个人媒体列表](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/yamtrack/website-screenshot.webp)

## 关于 Yamtrack 托管

Yamtrack 在一个 StatefulSet 中运行，监听 `8000` 端口。容器通过 Supervisor 启动 nginx、两个 Gunicorn worker、Celery worker 和 Celery beat。SQLite 在 `/yamtrack/db` 的 1Gi 卷上保存账号、媒体记录、进度、评分、笔记、列表、会话和日历状态。KubeBlocks Redis 7.2.7 集群提供一个 Redis 副本和一个 Sentinel 副本，为 Yamtrack 提供缓存与 Celery broker。

模板开放初始账号注册，保持 Django 管理界面关闭，并生成稳定的 64 字符 Django 密钥。Sealos 在生成的公网域名上提供 HTTPS。

`seed-watch-regions` 初始化容器会在 Yamtrack 启动前把 TMDB 观看服务区域列表写入 Redis。集群无法访问 `api.themoviedb.org` 时，偏好设置页仍能快速打开；媒体搜索和导入仍需要访问各自的上游服务。

## 常见使用场景

- **个人媒体日记**：在同一个私有收藏中追踪电影、剧集、动画、图书、漫画、游戏和桌游。
- **家庭共享媒体库**：为家庭成员创建独立账号，各自维护评分、进度、笔记和列表。
- **观看计划**：使用状态、进度、发行日历和通知安排即将上映的媒体。
- **主题清单**：创建个人或协作列表，用于当季片单、待看收藏、最爱内容和专题合集。
- **迁移与自动化**：导入受支持服务的数据、导出 CSV、订阅日历，并接入 Jellyfin、Plex 或 Emby。

## Yamtrack 托管依赖

- 一个至少具备 1Gi 应用内存和 1Gi 托管 Redis 内存的 Sealos 工作空间。
- 一个 Yamtrack 使用的 1Gi 持久卷，以及 Redis 和 Sentinel 各一个 1Gi 持久卷。
- 用于注册、追踪、列表、设置和统计的现代浏览器。
- 首次拉取镜像时需要访问 `ghcr.io`。
- 搜索和导入需要访问 TMDB 及所选媒体类型的上游服务；这些服务不可用时仍可创建手工自定义条目。

### 部署依赖

- [Yamtrack 官网](https://yamtrack.fuzzygrim.com) - 产品介绍与公开演示
- [Yamtrack 文档](https://fuzzygrim.github.io/Yamtrack/) - 安装、管理、认证、导入和环境变量参考
- [Yamtrack GitHub 仓库](https://github.com/FuzzyGrim/Yamtrack) - 源码与版本发布
- [Yamtrack 安装指南](https://github.com/FuzzyGrim/Yamtrack/blob/v0.26.3/docs/setup.md) - Docker Compose、SQLite、PostgreSQL 和反向代理说明
- [Yamtrack 环境变量](https://github.com/FuzzyGrim/Yamtrack/blob/v0.26.3/docs/env-variables.md) - 媒体服务、Redis、认证和健康检查设置
- [Yamtrack 容器镜像](https://github.com/FuzzyGrim/Yamtrack/pkgs/container/yamtrack) - 本模板使用的 GHCR 镜像
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **Yamtrack StatefulSet**：单副本运行 nginx、两个 Gunicorn worker、Celery worker、Celery beat 和 Django Web 应用，容器端口为 `8000`。
- **seed-watch-regions 初始化容器**：在应用启动前把内置 TMDB 区域列表写入 Django Redis 缓存，并在托管 Redis 就绪前自动重试。
- **watch-regions ConfigMap**：保存区域列表和缓存写入脚本，以只读方式挂载到 `/config`。
- **Yamtrack 数据卷**：1Gi ReadWriteOnce 卷挂载到 `/yamtrack/db`，保存 `db.sqlite3`、SQLite 附属文件、会话、媒体记录、列表和日历状态。
- **Redis Cluster**：KubeBlocks Redis 7.2.7，包含一个 `redis` 副本和一个 `redis-sentinel` 副本，并创建 ServiceAccount、命名空间 Role、RoleBinding 和每个组件各一个 1Gi 卷。
- **Redis 凭据**：KubeBlocks 生成密码 Secret，供 Yamtrack 和缓存初始化容器读取。
- **Service**：ClusterIP 的 `80` 端口转发到应用 Pod 的命名 `http` 端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，扩大请求头缓冲区，代理超时 300 秒，并为常见静态资源设置 30 天缓存。
- **App 入口**：打开 `/` 的 Yamtrack；未登录访客会跳转到 `/accounts/login/`。
- **健康端点**：`GET /health/` 检查 Django 缓存、数据库、Celery ping 和 Redis，并驱动启动、就绪和存活探针。

**配置：**

- **镜像**：`ghcr.io/fuzzygrim/yamtrack:0.26.3`
- **容器端口**：`8000`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Django 密钥**：`SECRET` 接收生成的 `defaults.secret_key`，在 Pod 重启后保持不变。
- **允许地址**：`URLS` 接收生成的 HTTPS 地址，用于 CSRF 和主机校验。
- **注册**：`REGISTRATION=true` 开放 `/accounts/signup/`；创建所需账号后应改为 `false`。
- **Django 管理界面**：`ADMIN_ENABLED=false`；账号和应用设置继续通过 Yamtrack UI 管理。
- **Web worker**：`WEB_CONCURRENCY=2` 使外部服务请求等待期间仍能响应健康检查。
- **Redis 连接**：`REDIS_HOST`、`REDIS_PORT`、`REDIS_PASSWORD` 和 `REDIS_URL` 将缓存与 Celery broker 连接到托管 Redis 主节点。
- **Celery 健康超时**：`HEALTHCHECK_CELERY_PING_TIMEOUT=5` 为 worker ping 留出五秒。
- **SQLite 路径**：`/yamtrack/db/db.sqlite3`
- **运行用户**：`PUID=1000`、`PGID=1000` 和 Pod `fsGroup: 1000`。
- **时区**：`TZ=Asia/Shanghai`
- **观看区域缓存**：初始化容器写入全部 140 个 TMDB 区域且不设置过期时间，使偏好设置页在外部服务不可达时仍可使用。
- **健康检查**：HTTP `GET /health/`；启动探针允许 300 秒，就绪探针每 10 秒运行，存活探针每 20 秒运行。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Yamtrack | 200m | 2 | 102Mi | 1024Mi | 1Gi |
| seed-watch-regions（初始化） | 50m | 500m | 25Mi | 256Mi | - |
| Redis | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi |

1 CPU 冷启动在 328 个 CFS 周期中限流 76 个周期，累计 `8,802,537us` 限流时间。最终 2 CPU 配置在启动两个 Gunicorn worker、Redis、Celery 和初始追踪数据期间，127 个周期中记录 21 个限流周期。一次 60 秒登录会话完成 62 次页面导航，覆盖首页、媒体库、列表、统计和设置，未新增限流周期或错误；`kubectl top` 的 CPU 在导航期间峰值为 `406m`，空闲后降至 `50m` 左右，内存保持在 `410Mi` 到 `428Mi`，cgroup 当前内存约 `450Mi`，应用零重启。

## 为什么在 Sealos 上部署 Yamtrack？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个部署流程提供 Yamtrack 所需的计算、存储、托管数据库、HTTPS 入口和运维能力：

- **一键部署**：通过一个模板创建应用、托管 Redis、持久卷、Service、Ingress 和 App 入口。
- **托管 HTTPS**：用稳定公网域名和自动管理的证书发布注册、追踪和列表页面。
- **持久媒体收藏**：账号、媒体记录、评分、笔记、列表和会话保存在独立卷上，Pod 重启后继续可用。
- **资源可控**：在保持 SQLite 单写入模型的同时，通过 Sealos 调整应用和数据库资源。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod 健康、事件、日志、资源指标和存储。
- **按量扩容**：从实测配置起步，在媒体收藏和用户数量增长时增加内存、CPU 或存储。

## 部署指南

1. 打开 [Yamtrack 模板](https://sealos.io/products/app-store/yamtrack)，点击 **Deploy Now**。
2. 保留自动生成的应用名称和默认 1Gi 卷。
3. 部署并等待 2-3 分钟，直到 Redis 集群、应用 Pod、健康检查和 HTTPS 证书就绪。
4. 打开 App 卡片，选择 **Sign in**，再进入 **Create account**。
5. 创建首个账号，在添加成员期间保持注册开放，账号创建完成后关闭注册。

### 访问与初始设置

注册地址为 `/accounts/signup/`，需要填写用户名、密码和确认密码。本模板未配置邮件验证，因此 `REGISTRATION=true` 时，任何能访问公网地址的人都可以创建账号。创建所需账号后，把工作负载环境中的 `REGISTRATION` 改为 `false` 并重启 Pod。

登录地址为 `/accounts/login/`。首个账号和后续账号拥有相同的普通应用权限；本模板保持 Django 管理界面关闭。通过 **Settings** 入口修改资料、密码、通知、导入、导出和偏好。

在 `/settings/account` 输入当前密码，并两次填写新密码即可修改。密码遗失时，在 Yamtrack Pod 中执行 `python manage.py changepassword <username>`。重置期间保持数据卷挂载。

### 追踪媒体与创建列表

使用搜索框和媒体类型选择器查找条目，然后打开详情页设置状态、评分、进度、开始与结束日期、重看次数和笔记。**Create Custom** 页面用于添加上游服务中找不到的条目。媒体库提供网格和表格视图，**Statistics** 汇总账号中的追踪活动。

在 **Lists** 中创建列表，并通过每个详情页的 **Add to lists** 添加条目。列表支持描述和协作者，并可在工具栏切换网格或表格布局。日历展示即将发行的内容，并可通过 iCalendar 链接在外部应用中订阅。

### 外部元数据与导入

TMDB 提供电影和剧集元数据、观看服务区域以及部分列表推荐。动画、漫画、游戏、图书、漫画书和桌游使用 Yamtrack 文档列出的其他上游 API。搜索结果或自动元数据更新失败时，确认集群可以访问对应服务。

导入功能支持 Yamtrack、Trakt、SIMKL、MyAnimeList、AniList、Kitsu、Goodreads 和其他受支持来源。大型导入通过 Celery 执行，可能需要数分钟。导入期间保持 Redis 集群健康并观察 Celery worker 日志。

## 扩缩容

本模板运行一个 Yamtrack 副本，因为 SQLite 和 ReadWriteOnce 数据卷采用单写入模型。该副本支持多个应用用户、媒体库和并发会话。页面编译、导入或元数据更新持续限流时提高 2 CPU 限制；收藏、导入或 worker 队列增长时提高 1024Mi 内存限制。

在负载或资源卡片中应用资源变更后，Pod 会用新限制重启，`/yamtrack/db` 继续挂载。SQLite 数据库、会话和日历数据增长时扩展 Yamtrack 卷；缓存、Celery 队列、任务结果和快照接近容量时扩展 Redis 与 Sentinel 卷。

横向扩容需要 PostgreSQL 版 Yamtrack 和共享配置，使多个应用副本访问同一数据库。当前模板保留 SQLite 和单应用副本，以维持可预测的自托管运行方式。

## 故障排查

### Pod 停留在 CreateContainerConfigError

新部署会短暂出现 `CreateContainerConfigError`，等待 KubeBlocks 创建 Redis 密码 Secret。确认 `yamtrack-<id>-redis-redis-account-default` 已存在，并检查 Redis Cluster 是否为 `Running`。Secret 出现后，kubelet 会自动重试初始化和应用容器。

### 注册对所有访客开放

`REGISTRATION=true` 是初始设置模式。创建所需账号后，把环境变量改为 `false` 并重启 Pod，再确认 `/accounts/signup/` 不再接受新账号。注册保持开放期间应限制公网地址的访问范围。

### 偏好设置卡住或 Pod 重启

上游偏好设置页会调用 TMDB 获取观看区域列表，该服务不可达时请求可能等待 120 秒。本模板在启动前从 ConfigMap 把区域列表写入 Redis。页面变慢时检查 `seed-watch-regions` 初始化日志、Redis Cluster 状态和 `tmdb_watch_provider_regions` 缓存值。

### 元数据搜索返回网络错误

在 **Settings** 中重试已知条目，并检查集群到 `api.themoviedb.org:443`、`image.tmdb.org:443` 和所选媒体类型对应服务的出网连接。手工自定义条目使用应用数据库，上游 API 不可用时仍可继续使用。

### 健康端点或 Celery worker 失败

`GET /health/` 会检查缓存、数据库、Redis 和 Celery。联合检查 Yamtrack、Redis 和 Sentinel Pod 以及生成的 Redis Secret。Celery worker 重启、Redis 凭据缺失或磁盘写满都会导致探针失败。先恢复 Redis，再确认 `/health/` 返回 HTTP `200`。

### SQLite 或 Redis 卷写满

模板为 Yamtrack、Redis 和 Sentinel 各分配 1Gi。在 Sealos 卷视图中检查使用量，并在达到容量前扩展对应卷。Yamtrack 卷写满会阻止 SQLite 写入并使会话失效；Redis 卷写满会中断 Celery 任务和缓存写入。

### 导入或长时间元数据请求导致限流

在资源卡片中比较操作期间的 CPU 和内存。实测配置使用 2 CPU 限制、两个 Gunicorn worker 和 1Gi 应用内存。长时间导入时提高 CPU；数据库较大或 worker 队列较长时提高内存。批量导入适合安排在浏览器低峰时段。

### 获取帮助

- [Yamtrack 文档](https://fuzzygrim.github.io/Yamtrack/)
- [Yamtrack 安装与管理](https://github.com/FuzzyGrim/Yamtrack/tree/v0.26.3/docs)
- [Yamtrack GitHub Issues](https://github.com/FuzzyGrim/Yamtrack/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Yamtrack 采用 [GNU Affero General Public License v3.0](https://github.com/FuzzyGrim/Yamtrack/blob/v0.26.3/LICENSE)。本模板是独立部署定义，与 Yamtrack 项目无隶属关系，也未获得其背书。本 Sealos 模板遵循 templates 仓库许可证。
