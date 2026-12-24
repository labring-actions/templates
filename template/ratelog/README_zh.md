# 在 Sealos 上部署和托管 Ratelog

Ratelog 是一款开源、可自托管的影视追踪与多维度评分 Web 应用，支持 TMDB 搜索、Letterboxd 批量导入、自定义榜单与多用户认证。本 Sealos 模板部署 Ratelog `v2.7.0`（Kotlin/Spring Boot），并配套托管的 KubeBlocks PostgreSQL `16.4.0` 数据库。

![Ratelog GitHub 仓库首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ratelog/website-screenshot.webp)

## 关于 Ratelog 托管

Ratelog 通过 Flyway 迁移（`V1` 至 `V24`，共 17 张表）将用户、评分、观看进度、自定义片单、影评与 TMDB 配置存储在 PostgreSQL 中。虽然上游 Docker Compose 默认使用 PostgreSQL 18，但 `v2.7.0` 的全部 24 条迁移已实测在 KubeBlocks PostgreSQL `16.4.0` 上顺利执行（耗时 `0.59s`）。

本模板通过幂等 `pg-init` Job 创建 `ratelog` 数据库，通过 `wait-for-pg` 初始化容器等待数据库就绪，并在 `/api/health` 上配置启动、就绪与存活探针。首次启动时，迁移脚本 `V20__add_role_and_seed_admin.sql` 会预置 `SUPERADMIN` 引导账号（`admin` / `admin`，邮箱 `admin@admin.com`）。部署后请立即登录修改管理员密码，并在 **Configuration**（`/admin/configuration`）填写 TMDB API Key。

## 常见使用场景

- **个人与家庭观影记录**：记录电影、剧集、分季与分集进度，并支持多维度自定义评分。
- **榜单与影评分享**：生成个人排名前列片单、撰写影评并与多用户社区互动。
- **Letterboxd 导入**：批量迁移历史评分与想看片单。
- **移动端 PWA 安装**：支持从登录页直接添加到 iOS 或 Android 主屏幕使用。

## Ratelog 托管依赖

### 部署依赖

- [Ratelog GitHub 仓库](https://github.com/golmenero/ratelog)
- [Ratelog Docker Compose 参考](https://github.com/golmenero/ratelog/blob/v2.7.0/docker-compose.yml)
- [TMDB API Key 申请地址](https://www.themoviedb.org/settings/api)

## 实现细节

**架构组件：**

- **Deployment（`${{ defaults.app_name }}`）**：单副本 Ratelog `v2.7.0` Spring Boot 容器，监听端口 `8080`，探测 `GET /api/health`，前置 `wait-for-pg` 初始化容器。
- **KubeBlocks PostgreSQL 集群（`${{ defaults.app_name }}-pg`）**：托管 `postgresql-16.4.0` 单副本数据库，配套 RBAC（`ServiceAccount`、`Role`、`RoleBinding`）与 `openebs-backup` 上的 `1Gi` `ReadWriteOnce` 数据卷。
- **数据库初始化 Job（`${{ defaults.app_name }}-pg-init`）**：使用 `postgres:16.4-alpine` 等待 PostgreSQL 并幂等创建 `ratelog` 数据库。
- **Service（`${{ defaults.app_name }}`）**：`ClusterIP` 服务，将端口 `80` 转发至容器端口 `http`（`8080`）。
- **Ingress（`${{ defaults.app_name }}`）**：公网 HTTPS Ingress，自动托管 TLS 证书，请求体上限 `32m`，超时 `300s`。
- **App CR（`${{ defaults.app_name }}`）**：在 Sealos 工作台注册指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 的应用卡片。

**配置：**

- **镜像**：`ghcr.io/golmenero/ratelog:v2.7.0@sha256:83c8838ed8657ca35606a46e4c4d1af4504a1bf80`（`amd64`，压缩体积约 112 MB）与辅助镜像 `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`（`IfNotPresent`）。
- **部署输入**：无必填模板参数；PostgreSQL 连接凭据自动从 KubeBlocks Secret `${{ defaults.app_name }}-pg-conn-credential` 注入。
- **数据库连接**：`POSTGRES_HOST`、`POSTGRES_PORT`、`POSTGRES_USER` 与 `POSTGRES_PASSWORD` 均引用 `${{ defaults.app_name }}-pg-conn-credential`，配合 `POSTGRES_DB=ratelog` 与 `PORT=8080`。
- **健康探针**：在 `GET /api/health`（返回 `{"status":"ok"}`）配置 HTTP `startupProbe`（`180s` 预算）、`readinessProbe` 与 `livenessProbe`。
- **持久化**：PostgreSQL `data`（`1Gi` `ReadWriteOnce`，24 条 Flyway 迁移后共 17 张表）。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ratelog（`${{ defaults.app_name }}`） | 200m | 2 | 51Mi | 512Mi | 无 |
| 初始化容器（`wait-for-pg`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 数据库初始化 Job（`${{ defaults.app_name }}-pg-init`） | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL（`${{ defaults.app_name }}-pg`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |

Sealos 线上实测（2026-12-23）：初始 `1 CPU / 512Mi` 在 JVM 冷启动期间内存为 `252.2MiB`，产生 `276/337`（`81.9%`、`33.26s`）CFS 节流。上调至 `2 CPU / 512Mi`（请求 `200m / 51Mi`）后，节流耗时从 `33.26s` 降至 `0.65s`（降幅 51 倍，`40/147` 冷启动周期），内存 `250.3MiB`，零 OOMKilled、零重启。

## 为什么在 Sealos 上部署 Ratelog？

- **一键部署 Spring Boot + PostgreSQL**：同时创建 Ratelog、KubeBlocks PostgreSQL `16.4.0`、初始化 Job、HTTPS Ingress 与应用卡片。
- **无额外本地卷开销**：所有数据均存储在 PostgreSQL 中，备份与重建 Pod 更简单。
- **按需弹性计费**：采用实测 `2 CPU / 512Mi` 档位兼顾快速 JVM 启动与低内存常驻。
- **自动 HTTPS**：为响应式 Web 界面与移动端 PWA 自动提供托管 TLS 证书。
- **Kubernetes 可观测性**：在隔离命名空间内查看 Flyway 迁移日志、探针与数据库状态。
- **Canvas 可视化运维**：直接在控制台调整环境变量、重启服务与修改资源配额。
- **Sealos AI 对话**：排障时直接让内置助手检查数据库就绪状态与 JVM 启动日志。
- **多用户开箱即用**：内置独立账号体系、评分、片单与管理员配置页面。

## 部署指南

1. 打开 [Ratelog 模板页面](https://sealos.io/products/app-store/ratelog)，点击 **Deploy Now**（立即部署）。
2. 等待 2-3 分钟，完成镜像拉取、PostgreSQL `16.4.0` 启动、`ratelog` 建库、24 条 Flyway 迁移与 Spring Boot 启动（冷启动约 26 秒）。
3. 打开 Sealos Canvas，确认 `${{ defaults.app_name }}-pg` 为 `Running`、`${{ defaults.app_name }}` 为 `1/1 Ready`。
4. 点击 **Ratelog** 应用卡片（或访问 `https://<app-host>.<Sealos domain>`）进入登录页面。

## 首次登录与配置

- **访问入口**：`https://<app-host>.<Sealos domain>`（根路径以 `HTTP 302` 跳转至 `/login`）。
- **凭据来源**：Flyway 迁移 `V20__add_role_and_seed_admin.sql` 预置 `SUPERADMIN` 引导账号：用户名 `admin`，密码 `admin`，邮箱 `admin@admin.com`。
- **首登步骤**：
  1. 打开公网地址，使用 `admin` / `admin` 登录。
  2. 登录后请立即在个人资料或管理设置中修改默认管理员密码。
  3. 打开 **Configuration**（`/admin/configuration`）填写并保存 TMDB API Key（用于搜索、热门榜单与影视元数据）。
  4. 可访问 **Search**（`/`）、**Movies**（`/movies`）、**TV Shows**（`/tvshows`）、**Community**（`/community`）与 **Profile**（`/profile/1`）。
- **预期未鉴权响应**：`GET /` 与 `GET /admin/configuration` 返回 `HTTP 302` 至 `/login`；`GET /api/health` 返回 `HTTP 200 {"status":"ok"}`。

## 扩缩容

Ratelog 在 PostgreSQL 之外为无状态服务。个人或小团队保持默认 `1` 副本即可；如需提升并发能力，可在 Sealos Canvas 中上调 CPU/内存限制或增加 Deployment 副本数。若影视元数据增长超过 `1Gi`，可在存储管理中在线扩容 PostgreSQL `data` PVC。

## 故障排查

### 登录后首页提示 `A TMDB API key must be configured for Ratelog to work.`

- **现象**：登录后搜索影视无结果并提示需要配置 TMDB API Key。
- **处理**：前往 [TMDB API 设置页](https://www.themoviedb.org/settings/api) 申请免费密钥，以 `admin` 登录 **Configuration**（`/admin/configuration`）粘贴并保存。

### JVM 启动偏慢或出现高 CPU 节流

- **现象**：CPU 限制为 `1` 核或更低时，启动耗时延长至 30-45 秒。
- **处理**：请保留本模板调优后的 `2 CPU / 512Mi`（请求 `200m / 51Mi`）配置。

### 官方支持

- [Ratelog GitHub Issues](https://github.com/golmenero/ratelog/issues)
- [Ratelog README](https://github.com/golmenero/ratelog/blob/v2.7.0/README.md)

## 许可证

Ratelog 基于 [GNU Affero General Public License v3.0（AGPL-3.0）](https://github.com/golmenero/ratelog/blob/v2.7.0/LICENSE) 开源发布。
