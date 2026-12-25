# 在 Sealos 上部署和托管 GeoLens

GeoLens 是开源的自托管地理空间数据目录平台，支持地图、故事、看板、OGC API 与 STAC，底层基于 PostGIS 与 pgvector。此 Sealos 模板部署 GeoLens v1.37.0，包含 React/Nginx 前端、FastAPI 后端、Procrastinate 后台任务服务、TiTiler 栅格瓦片服务、数据库初始化与 Alembic 迁移任务、KubeBlocks PostgreSQL 16.4 以及可选的私有 Sealos 对象存储。

![GeoLens 官网首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/geolens/website-screenshot.webp)

## 关于托管 GeoLens

本模板将 GeoLens 封装为两个工作负载，并连接单个启用了 `postgis 3.4.2`、`pg_trgm 1.6`、`vector 0.8.0` 与 `unaccent 1.1` 的 KubeBlocks PostgreSQL 16.4 集群。非特权 Nginx 前端监听 `8080` 端口并将 `/api` 代理至后端 StatefulSet；后端 StatefulSet 在同一 Pod 内编排 FastAPI API（`8000`）、后台 worker（`8001`）与 TiTiler COG 服务（`8002`），共同挂载 `1Gi` `ReadWriteOnce` `/app/staging` 持久卷（`fsGroup: 1001`）。

上游默认禁用自助注册（`REGISTRATION_ENABLED=false`）。首次启动时，初始化与迁移任务会将 `catalog.alembic_version` 推进至 `0113_users_case_insensitive_names`，随后 API 自动创建 `admin`、`editor`、`viewer` 角色，并使用 `GEOLENS_ADMIN_USERNAME`（输入项，默认 `admin`）和 `GEOLENS_ADMIN_PASSWORD`（自动生成的 24 位随机密钥）初始化管理员账号。

## 常见使用场景

- **自托管 GIS 数据目录**：统一发布矢量、栅格与虚拟栅格数据集，记录数据血缘并按集合与权限管理。
- **交互式地图、故事与看板**：构建并向团队或公众分享 Web 地图、叙事故事和属性看板。
- **开放标准互操作**：通过 OGC API 与 STAC 接口供 QGIS、ArcGIS Pro、脚本及 AI 智能体直接读取同一份数据。
- **云优化栅格动态切片**：利用同 Pod 的 TiTiler 服务动态渲染 GeoTIFF 与 COG 图层。

## GeoLens 托管依赖

本模板自动部署 KubeBlocks PostgreSQL `16.4.0` 集群、`-pg-init` 初始化任务（启用 `postgis`、`pg_trgm`、`vector`、`unaccent` 并创建 `catalog` 与 `data` Schema）、Alembic 迁移任务、API/worker/TiTiler StatefulSet、Nginx 前端 Deployment、ClusterIP Service、HTTPS Ingress 与 Sealos App 入口。启用 `enable_s3_storage` 时将创建私有 Sealos `ObjectStorageBucket` 替代本地 `/app/staging` 对象存储。

### 部署依赖

- [GeoLens 官方网站](https://getgeolens.com) - 产品介绍、在线演示与版本说明
- [GeoLens GitHub 仓库](https://github.com/geolens-io/geolens) - 源代码、Docker Compose 与发布版本
- [GeoLens 安装与运维手册](https://github.com/geolens-io/geolens/blob/main/RUNBOOK.md) - 上游部署、存储与运维文档
- [TiTiler 文档](https://developmentseed.org/titiler/) - GeoLens 内置的动态栅格瓦片服务文档

## 实现细节

**架构组件：**

- **PostgreSQL（`-pg`）**：KubeBlocks `postgresql-16.4.0` 单副本集群，挂载 `1Gi` `openebs-backup` 持久卷，并配套 RBAC（`ServiceAccount`、`Role`、`RoleBinding`）。
- **数据库初始化任务（`-pg-init`）**：创建 `geolens` 数据库，在安装 `postgis 3.4.2` 前设置 `pgaudit.log = 'none'`，继续安装 `pg_trgm 1.6`、`vector 0.8.0`、`unaccent 1.1`，并创建 `catalog` 与 `data` Schema。
- **迁移任务（`-migrate`）**：等待 `postgis` 与 `unaccent` 就绪后执行 `uv run --no-dev alembic upgrade heads`，推进至 `0113_users_case_insensitive_names`（61 张 `catalog.*` 表）。
- **API、Worker 与 TiTiler（`-api`）**：单副本 StatefulSet，同 Pod 运行 FastAPI API（`8000`）、Procrastinate worker（`8001`）与 TiTiler（`8002`），共享 `1Gi` `ReadWriteOnce` `/app/staging` 持久卷（`fsGroup: 1001`、`fsGroupChangePolicy: OnRootMismatch`），启动前等待 `catalog.alembic_version='0113_users_case_insensitive_names'`。
- **前端 Web UI（`geolens`）**：单副本非特权 Nginx Deployment，监听 `8080` 端口，将 `/api` 代理至 `http://<app>-api.<ns>.svc.cluster.local:8000`，`CLIENT_MAX_BODY_SIZE=32m`。
- **存储开关（`ObjectStorageBucket` / `-local-storage`）**：`enable_s3_storage=true` 时创建私有 Sealos `ObjectStorageBucket` 并注入 `S3_*` 与 GDAL `AWS_*` 配置；`enable_s3_storage=false` 时创建 `-local-storage` 标记 ConfigMap 并使用 `STORAGE_PROVIDER=local`。
- **Service 与 Ingress**：为 `-api`（`8000`）和 `geolens`（`8080`）创建 ClusterIP Service；Sealos 托管的 HTTPS Ingress 将 `/` 路由至前端（`8080`），配置 `proxy-body-size: 32m` 并注册 Sealos App 入口。

**配置：**

- **镜像**：`ghcr.io/geolens-io/geolens-api:1.37.0@sha256:ae24a9ade3f8c169e0e4f56753c1842f067a59bc0c30e2b59a682de337e1534d`（`api`、`worker`、`migrate`）、`ghcr.io/developmentseed/titiler:2.5.1@sha256:c71447aad4d9fe3ad3917863c840f619cf70ca0fc9df9307a59e1989807fa576`（`titiler`）、`ghcr.io/geolens-io/geolens-frontend:1.37.0@sha256:23ae87e610d01382c8a2efa64f2479be4cf068dc57bb609851cc5b47ba72c8a0`（`frontend`）以及 `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`（`pg-init` 与等待容器）
- **端口**：前端 `8080`（经 HTTPS Ingress 对外），API `8000`（内网），worker `8001`（内网），TiTiler `8002`（内网）
- **公网与内网地址**：`PUBLIC_APP_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`、`PUBLIC_API_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/api`、`TITILER_BASE_URL=http://127.0.0.1:8002`、`API_UPSTREAM=http://<app>-api.<ns>.svc.cluster.local:8000`
- **认证**：`JWT_SECRET_KEY`（48 位随机默认值；缺省省略 `SECRET_ENCRYPTION_KEY`，由上游基于 `JWT_SECRET_KEY` 派生）、`GEOLENS_ADMIN_USERNAME`（必填输入，默认 `admin`）、`GEOLENS_ADMIN_PASSWORD`（自动生成的 24 位随机密钥）、`GEOLENS_ADMIN_PASSWORD_GENERATED=false`、`REGISTRATION_ENABLED=false`、`PASSWORD_LOGIN_ENABLED=true`
- **存储模式**：布尔输入 `enable_s3_storage`（默认 `'false'`）；关闭时使用 `STORAGE_PROVIDER=local` 与 `/app/staging`（`1Gi`），开启时使用 `STORAGE_PROVIDER=s3`、`S3_ADDRESSING_STYLE=path`、`S3_ALLOW_HTTP=false`、`AWS_VIRTUAL_HOSTING=FALSE`、`AWS_DEFAULT_REGION=us-east-1`
- **运行用户与权限**：`api`/`worker` 以 `appuser`（`1001:1001`）运行，`titiler` 以 `nonroot`（`65532:65532`）通过 `fsGroup: 1001` 加入附加组 `1001`，`frontend` 以 `nginx` 运行
- **健康探针**：API TCP `8000`；worker `GET /health/live`（`8001`）；TiTiler `GET /healthz`（`8002`）；frontend `GET /`（`8080`）

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 前端（`geolens`） | 50m | 500m | 12Mi | 128Mi | - |
| API（`-api` 容器） | 100m | 1 | 102Mi | 1024Mi | 1Gi（`/app/staging`） |
| Worker（`worker` 容器） | 100m | 1 | 102Mi | 1024Mi | 共享 `/app/staging` |
| TiTiler（`titiler` 容器） | 100m | 1 | 51Mi | 512Mi | 共享 `/app/staging` |
| PostgreSQL（`-pg`） | 50m | 500m | 51Mi | 512Mi | 1Gi |
| 初始化与等待容器 | 50m | 500m | 12Mi | 128Mi | - |
| 迁移任务（`-migrate`） | 100m | 1 | 51Mi | 512Mi | - |

在 Sealos Cloud 线上实测完整验证了 `enable_s3_storage=false` 分支：`-pg-init` 自动安装 `postgis 3.4.2`、`pg_trgm 1.6`、`vector 0.8.0` 与 `unaccent 1.1`，Alembic 完成至 `0113_users_case_insensitive_names`（共 61 张 `catalog.*` 表），`/api/health/live` 与 `/api/health/ready` 返回 `200`，未授权 `/api/datasets` 返回 `401`，缺失路由 `/api/nonexistent-check` 返回 `404`，管理员登录后正常访问 `/collections`、`/maps` 与 `/admin/overview`（数据库 `31ms`、本地存储 `0.8ms`），`/app/staging` 对 `appuser`（`1001`）与 `nonroot`（`65532`）均可写并在 StatefulSet Pod 重建后完整保留且 0 次重启；实测内存为前端 `35.8Mi`（CFS 限流 `0/82 = 0%`）、API `297.2Mi`（CFS 限流 `19/300 = 6.3%`）、worker `205.6Mi`（CFS 限流 `19/486 = 3.9%`）、TiTiler `170.1Mi`（在 `500m` 下曾达 `64/160 = 40.0%` 限流，已上调至 `1` 核）。

## 为什么在 Sealos 上部署 GeoLens？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将容器部署、公网访问、持久化存储与运维统一在同一界面。在 Sealos 上部署 GeoLens 可获得：

- **一键部署**：自动完成含 PostGIS、`pgvector` 与 `unaccent` 的 KubeBlocks PostgreSQL、全部 113 个 Alembic 迁移及前端/API/worker/TiTiler 编排。
- **按量计费**：按实测稳态基准配置资源，处理大规模栅格切片时按需弹性升配。
- **自动 HTTPS 与域名对齐**：自动配置 TLS 证书、`PUBLIC_APP_URL` 与 `PUBLIC_API_URL`，确保 OGC API、STAC 与 Cookie 认证开箱可用。
- **持久化托管数据库与存储**：元数据保存在 KubeBlocks PostgreSQL 中，数据集存于 `/app/staging`（`1Gi` 持久卷）或可选的私有 Sealos `ObjectStorageBucket`。
- **Canvas 与 AI 对话运维**：在 Sealos Canvas 中随时查看 `GEOLENS_ADMIN_PASSWORD`、检查多容器日志与调整资源配额。

## 部署指南

1. 打开 [GeoLens 模板](https://sealos.cn/products/app-store/geolens)，点击 **立即部署**（Deploy Now）。
2. 确认 `admin_username`（默认 `admin`）并选择是否开启 `enable_s3_storage`（默认 `false` 使用本地 `/app/staging` 存储），开始部署。
3. 等待 2-3 分钟，直至 Sealos Canvas 中 PostgreSQL、`-pg-init`、`-migrate`、`-api`（`api`、`worker`、`titiler`）与 `geolens` 全部就绪。
4. 在 Sealos Canvas 的 `geolens-*-api` 工作负载 **环境变量** 面板获取自动生成的 `GEOLENS_ADMIN_PASSWORD`，然后访问 `/login` 登录。

## 登录与访问

GeoLens 禁用自助注册，仅在 `catalog.users` 为空时自动创建一次初始管理员：

1. 在 **Sealos Canvas** 打开 `<app>-api` StatefulSet -> **环境变量**，复制 `GEOLENS_ADMIN_PASSWORD`。
2. 打开 `https://<app_host>.<domain>/login`（根路径 `/` 为公开目录搜索页）。
3. 输入 `admin_username`（默认 `admin`）与上一步复制的密码并提交。由于 `GEOLENS_ADMIN_PASSWORD_GENERATED` 设为 `'false'`，登录后直接进入目录，无需强制改密。
4. 可在 **Collections**（`/collections`）、**Maps**（`/maps`）与 **Admin -> Overview**（`/admin/overview`）核查系统状态并管理用户、用户组、存储与 AI 设置。
5. **未授权响应**：未携带会话调用 `/api/datasets` 返回 HTTP `401`；`/api/health/live` 与 `/api/health/ready` 返回 `200`。
6. **密码找回**：`seed_initial_admin()` 仅在 `catalog.users` 行数为 0 时执行，后续修改 `GEOLENS_ADMIN_PASSWORD` 不会覆盖已有账号；请在已登录界面内修改密码，或通过上游 GeoLens 管理 CLI 连接 PostgreSQL 重置。

## 扩缩容

建议保持 PostgreSQL 为 `1` 副本（`1Gi` `ReadWriteOnce` 持久卷），并将 `-api` StatefulSet 保持为 `1` 副本，因为 `api`、`worker` 与 `titiler` 共享 `ReadWriteOnce` `/app/staging` 卷且默认缓存驻留内存。处理大型栅格导入或 COG 转换时，可在 Sealos Canvas 纵向提升 `-api`（`api`、`worker`、`titiler`）的 CPU 与内存，并扩容 `/app/staging` 持久卷（或开启 `enable_s3_storage=true` 改用对象存储）。

## 故障排查

### `-pg-init` 在 KubeBlocks PostgreSQL 上安装 PostGIS 失败

KubeBlocks PostgreSQL 默认开启 `pgaudit.log`，会拦截 `CREATE EXTENSION postgis`。本模板在 `-pg-init` 会话中先执行 `SET pgaudit.log = 'none';` 再安装 `postgis`、`pg_trgm`、`vector` 与 `unaccent`。若在其他数据库手动初始化，请在同会话中加入该设置。

### API 或 worker 启动报错 `schema skew: DB at []`

`-migrate` 任务要求先就绪 `postgis` 与 `unaccent` 扩展，再运行 `alembic upgrade heads` 在 `catalog` Schema 下建表并推进至 `0113_users_case_insensitive_names`（共 61 张表）。请在 Sealos Canvas 查看 `-migrate` Job 日志以确认是否存在扩展或连接异常。

### 启动报错 `Invalid SECRET_ENCRYPTION_KEY`

上游要求 `SECRET_ENCRYPTION_KEY` 为合法的 url-safe base64 32 字节 Fernet 密钥。本模板省略该变量，由 GeoLens 基于 `JWT_SECRET_KEY` 自动派生；若后续自定义传入，请使用 `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` 生成。

### 获取帮助

- [GeoLens 官方文档](https://getgeolens.com)
- [GeoLens GitHub Issues](https://github.com/geolens-io/geolens/issues)

## 许可证

本 Sealos 模板遵循模板仓库许可证发布。上游 GeoLens 采用 Apache-2.0 许可证开源。
