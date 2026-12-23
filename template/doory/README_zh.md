# 在 Sealos 上部署和托管 Doory

Doory 是开源的 Canva 替代方案，支持实时协同画布编辑、演示文稿、打印排版、海报设计与 PDF 导出。本 Sealos 模板运行固定版本 `0.4.1` 的一体化容器，配套 KubeBlocks PostgreSQL `16.4.0` 托管数据库、一次性建库 Job、用于上传与导出的持久化卷，以及独立的 HTTP 与 WebSocket Ingress 路由。

![Doory 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/doory/website-screenshot.webp)

## 托管说明

本部署创建单个单副本 Doory StatefulSet（内置 `gunicorn`、`uvicorn` 与 `nginx`）、一个 `wait-for-pg` 初始化容器、一个单副本 KubeBlocks PostgreSQL `16.4.0` 集群、一个用于创建 `doory` 数据库的 `pg-init` Job、两个挂载到 `/app/media` 与 `/app/exports` 的 `1Gi` ReadWriteOnce 持久化卷、一个 ClusterIP Service、两条 TLS Ingress 规则（`/` 转发 HTTP，`/ws` 转发实时协作 WebSocket），以及一个 Sealos 应用入口。

启动时，`railway-start.sh` 会切换到 `doory` 非特权用户，执行 Django 数据库迁移、收集静态文件，自动写入 14 个模板分类、5 张起步照片与 10 个起步设计模板，并在容器内同时启动 `127.0.0.1:8000` API、`127.0.0.1:8001` 实时协作服务和 `8080` 端口的 `nginx`。健康探针携带 `Host: localhost` 请求 `GET /api/v1/health/`，确保 Kubernetes 在 `nginx`、Django 和 PostgreSQL 全部就绪后再导入流量。

Sealos 线上实测确认：`doory-pg` 状态为 `Running`，StatefulSet 零重启完成发布，`/api/v1/health/` 返回 HTTP `200`，`/api/v1/size-presets/` 返回 HTTP `200`（`378KB`），未知 API 路径返回 HTTP `404`；浏览器自助注册后顺利进入工作台，新建设计进入画布编辑器，`wss://<host>/ws/designs/<id>/` 成功握手（日志显示 `[accepted]` 与 `role=owner`）。

## 常见使用场景

- **实时协同平面设计**：在浏览器中编辑卡片、社媒帖文、海报、传单与标志，支持多人实时协作。
- **演示文稿与幻灯片**：基于内置多页模板快速调整字体、配色与版式。
- **打印与 PDF 导出**：通过容器内无头 Chromium 生成服务端 PDF 文件（`SERVER_PDF_ENABLED=true`）。
- **品牌套件与素材库**：按账号持久化保存配色、字体与上传媒体文件。
- **私有化 Canva 替代**：使用 PostgreSQL 托管设计数据，完整掌握创作数据与访问权限。

## Doory 部署依赖

- 可调度一个 StatefulSet（上限 `2` CPU / `1024Mi`）和一个 KubeBlocks PostgreSQL `16.4.0` 集群（上限 `500m` CPU / `512Mi`）的 Sealos 工作区。
- 位于 `openebs-backup` StorageClass 上的两个 `1Gi` ReadWriteOnce 卷（挂载 `/app/media` 与 `/app/exports`），以及一个 `1Gi` ReadWriteOnce PostgreSQL 数据卷。
- 支持 WebSocket 的现代浏览器，用于实时协同画布。

### 部署相关链接

- [Doory 官网](https://doory.art)：产品介绍与在线展示。
- [Doory GitHub 仓库](https://github.com/shaongitbd/doory)：源码、发布版本与文档。
- [Doory 一体化启动脚本](https://github.com/shaongitbd/doory/blob/main/deploy/railway/start.sh)：`8080` 端口上 `gunicorn`、`uvicorn` 和 `nginx` 的运行契约。
- [Doory GitHub 问题反馈](https://github.com/shaongitbd/doory/issues)：上游缺陷报告与支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/doory`）**：定义元数据、图标、截图、README 链接、`tool` 与 `frontend` 分类、自动生成的 `app_name` 与 `app_host`，以及随机生成的 64 位 `django_secret_key`。
- **PostgreSQL 集群（`${{ defaults.app_name }}-pg`）**：单副本 KubeBlocks PostgreSQL `16.4.0` 集群，使用 `openebs-backup` 上的 `1Gi` ReadWriteOnce 卷，并配套 ServiceAccount、Role 与 RoleBinding。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：使用固定摘要的 `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`，通过 `pg_isready` 等待数据库就绪并幂等创建 `doory` 数据库。
- **StatefulSet（`${{ defaults.app_name }}`）**：单副本运行 `ghcr.io/shaongitbd/doory:0.4.1@sha256:71d6d25b841734751f1e25c3d94095e56fc69a5cce72fa20feaa2e3ad0bd57a1`，并通过 `wait-for-pg` 初始化容器等待 `doory` 库可用后启动。
- **持久化卷（`vn-appvn-media`、`vn-appvn-exports`）**：两个 `1Gi` ReadWriteOnce 卷分别挂载到 `/app/media` 与 `/app/exports`。`/dev/shm` 直接使用容器运行时默认可写 `tmpfs`，确保非特权 `doory` 用户可以顺利写入 `gunicorn` 的 `--worker-tmp-dir /dev/shm`。
- **Service 与 Ingress**：ClusterIP Service 将 `80/tcp` 映射到容器 `8080/tcp`；根路径 Ingress（`/`）转发 HTTP，独立 WebSocket Ingress（`/ws`，`backend-protocol: WS`，读写超时 3600 秒）转发实时协作连接。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：从 Launchpad 与 Canvas 直接打开 `https://<app_host>.<Sealos 域名>`。

**配置：**

- **镜像与端口**：`ghcr.io/shaongitbd/doory:0.4.1@sha256:71d6d25b841734751f1e25c3d94095e56fc69a5cce72fa20feaa2e3ad0bd57a1`，由 `nginx` 在 `8080/tcp` 监听。
- **数据库与缓存**：从 KubeBlocks Secret 组装连接 `doory` 数据库的 `DATABASE_URL`；`CACHE_URL=dbcache://doory_cache`。
- **域名与安全**：`DJANGO_SETTINGS_MODULE=doory.settings.prod`，自动生成 `DJANGO_SECRET_KEY`，`SITE_URL` 与 `CSRF_TRUSTED_ORIGINS` 绑定到 `https://<app_host>.<Sealos 域名>`，`DJANGO_ALLOWED_HOSTS` 包含公网域名与 `localhost,127.0.0.1`。
- **功能开关**：`SIGNUP_ENABLED=true`、`DOORY_SEED_TEMPLATES=true`、`SERVER_PDF_ENABLED=true`、`VIDEO_ENABLED=false`、`EXPORT_CHROMIUM_NO_SANDBOX=true`、`REALTIME_WORKERS=1`、`WEB_CONCURRENCY=2`。
- **健康探针**：启动探针（`periodSeconds: 5`、`failureThreshold: 60`）、就绪探针（`10s`）与存活探针（`30s`）携带 `Host: localhost` 请求 `http` 端口的 `GET /api/v1/health/`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Doory StatefulSet | 200m | 2 | 102Mi | 1024Mi | 1Gi RWO `/app/media` + 1Gi RWO `/app/exports` |
| `wait-for-pg` / `pg-init` | 20m | 200m | 25Mi | 256Mi | 无 |
| PostgreSQL `16.4.0` | 50m | 500m | 51Mi | 512Mi | 1Gi RWO `/data` |

在 `2` CPU / `1024Mi` 档位下实测 cgroup 统计：启动迁移与静态资源处理期间出现 `148` 个限流 CFS 周期，进入稳态后的 `290` 个周期中限流为 `0`，内存占用 `317.0MiB`（`332451840` 字节），零 OOM、零重启。

## 为什么在 Sealos 上部署 Doory？

- **一键全栈部署**：通过 [Sealos](https://sealos.io) 单个模板自动创建应用容器、KubeBlocks PostgreSQL、建库 Job、持久化卷与支持 WebSocket 的 Ingress。
- **托管 PostgreSQL**：基于 KubeBlocks PostgreSQL `16.4.0` 提供持久化存储与自动凭据管理。
- **自动 HTTPS 与 WebSocket**：同时为 HTTP API 与 `/ws` 实时协作连接提供 TLS 证书终结。
- **媒体与导出持久化**：Pod 重建后完整保留上传素材和导出 PDF。
- **按量付费弹性扩容**：从 `200m / 102Mi` 请求起步，随团队人数增长在 Canvas 中按需纵向调整。

## 部署指南

1. 打开 [Doory 模板](https://sealos.io/products/app-store/doory) 并点击 **Deploy Now**。
2. 确认自动生成的应用名与公网域名，直接提交部署，无需手动填写机密参数。
3. 镜像拉取完成后，典型部署耗时约 2-3 分钟。等待 `doory-pg` 进入 `Running`，且 Doory StatefulSet 达到 `1/1 Running` 与 `0` 次重启（包含迁移与模板初始化）。
4. 从 Canvas 打开生成的 HTTPS 地址或应用卡片。
5. 确认 `/api/v1/health/` 返回 HTTP `200` 与 `{"status":"ok"}`。
6. 访问 `/signup` 创建账号或直接进入 `/create`，确认起步模板加载正常且编辑器实时协作连接成功。
7. 验证完成后及时清理测试设计与临时实例。

## 登录与访问

Doory 默认开启邮箱密码自助注册（`SIGNUP_ENABLED=true`），不预设固定管理员账号。

1. 打开 `https://<app_host>.<Sealos 域名>/signup`。
2. 填写可选昵称、邮箱与密码（至少 8 位，包含非数字字符），点击 **创建免费账号**。
3. 提交后自动跳转至 `/dashboard` 工作台。
4. 已有账号在 `/login` 登录；访客也可直接浏览 `/` 首页与 `/templates` 模板库。
5. 创建完团队账号后如需关闭开放注册，可在 StatefulSet 环境变量中将 `SIGNUP_ENABLED` 设为 `false`。

## 使用 Doory

### 创建设计与实时协作

点击 **开始设计**（`/create`）或在 `/templates` 选择起步模板即可进入 `/design/<uuid>/` 画布编辑器。顶部状态栏会显示实时协作状态，并通过 `wss://<app_host>.<Sealos 域名>/ws/designs/<uuid>/` 建立连接，可直接操作文字、形状、贴纸、上传、撤销/重做、评论与分享。

### 品牌套件、模板与上传

在 `/dashboard` 左侧可切换 **设计**、**已加星标**、**模板**、**我的模板**、**品牌**、**上传内容**、**回收站** 与 **设置**。模板首次启动时会自动初始化 14 个分类、5 张起步图片和 10 个设计模板。

## 存储与持久化

两个 `1Gi` ReadWriteOnce 卷分别保存上传图片与品牌素材（`/app/media`）以及打印/PDF 导出文件（`/app/exports`）。账号、设计、评论、字体与协作数据持久化在 `1Gi` KubeBlocks PostgreSQL 卷的 `doory` 数据库中。替换 Pod 后上述数据均会保留。请勿将 root 属主的 PVC 挂载到 `/dev/shm`；`gunicorn` 需要容器默认的 `tmpfs` 权限。

## 扩缩容

本模板将 Doory 固定为单副本，因为 `REALTIME_WORKERS=1` 在进程内存中维护 WebSocket 房间且媒体与导出卷采用 `ReadWriteOnce`。并发人数或无头 Chromium PDF 导出压力上升时，请按 Sealos 资源阶梯逐档提高 CPU 与内存。如需多副本实时协作，请先配置外部 Redis（`REDIS_URL`）与共享对象存储。

## 故障排查

### 启动报 `PermissionError: '/dev/shm/...'`

请勿将 PVC 挂载到 `/dev/shm`。OpenEBS ext4 卷默认挂载为 `root:root` `0755`，会导致非特权 `doory` 用户无法创建 `gunicorn` 心跳文件。保持 `/dev/shm` 不挂载即可使用 Kubernetes 默认可写 `tmpfs`。

### 首次启动访问 API 返回 502

首次启动约需 45-60 秒完成数据库迁移、静态资源收集和模板初始化。请等待 `/api/v1/health/` 探针通过；模板直接携带 `Host: localhost` 探测后端健康接口，避免静态 `/healthz` 提前放行流量。

### 日志提示缺少起步字体

日志会提示 `Anton`、`Inter`、`Poppins` 等字体在同步前使用回退字体。需要精确排版时，可在 Pod 内执行 `python manage.py sync_fonts ...` 安装可选字体。

### 实时协作连接断开

请确认 `/ws` Ingress 存在且包含 `nginx.ingress.kubernetes.io/backend-protocol: WS` 与 3600 秒读写超时，并查看 `uvicorn` 日志是否出现 `WebSocket /ws/designs/... [accepted]`。

### 获取帮助

- [Doory GitHub 仓库](https://github.com/shaongitbd/doory)
- [Doory GitHub 问题反馈](https://github.com/shaongitbd/doory/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Doory 为开源软件，上游许可条款请查阅 [Doory GitHub 仓库](https://github.com/shaongitbd/doory)。本 Sealos 模板遵循 templates 仓库的许可证。
