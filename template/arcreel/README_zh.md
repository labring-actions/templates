# 在 Sealos 上部署和托管 ArcReel

ArcReel 是由 AI Agent 驱动的开源视频制作工作台，覆盖剧本拆解、角色/场景/道具资产表、分镜图与多镜头时间线剪辑。本 Sealos 模板以单副本 StatefulSet 运行固定摘要的 GHCR 镜像，提供持久化项目存储、显式临时存储配额以及自动生成的管理员认证。

![ArcReel 官方英文网站截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/arcreel/website-screenshot.webp)

## 托管说明

本部署创建单个单副本 StatefulSet（运行 `ghcr.io/arcreel/arcreel`，提交 `cc03881`）、一个挂载到 `/app/projects` 的 `1Gi` ReadWriteOnce 持久化卷、一个 ClusterIP Service、一个 TLS Ingress 与一个 Sealos 应用入口。模板默认开启登录认证（`AUTH_ENABLED=true`），使用用户名 `admin`、自动生成的 24 位随机 `AUTH_PASSWORD` 和 64 位 `AUTH_TOKEN_SECRET`。

Sealos 线上实测发现并修复了默认 `100Mi` 临时存储触发驱逐的问题（已显式增加 `512Mi / 2Gi` 的 `ephemeral-storage` 配额）。重部署后 Pod 零重启稳定运行，`/health` 返回 HTTP `200`（`{"status":"ok"}`），`/` 返回 HTTP `200`，未知 API 路径返回 HTTP `404`，官方模型目录自动同步完成；使用 `admin` 与生成的密码登录后顺利进入 `/app/studio`，**项目**、**素材库**与**全局设置**页面均正常加载。

## 常见使用场景

- **小说与剧本转分镜**：借助 AI Agent 将长文本拆解为分集、镜头与结构化提示词。
- **角色与场景一致性管理**：在多镜头间复用角色、场景和道具资产表。
- **私有化视频工作台**：将项目文件、状态数据与生成素材保存在 Sealos 持久化卷中。
- **多供应商模型路由**：在 **全局设置** 中接入图片、视频、音频及 LLM 服务密钥。

## ArcReel 部署依赖

- 可调度一个 StatefulSet（上限 `1` CPU / `1024Mi` 内存、`512Mi / 2Gi` 临时存储）及 `openebs-backup` 上一个 `1Gi` ReadWriteOnce 卷的 Sealos 工作区。
- 登录后在 ArcReel 网页中配置所需的图片、视频、音频或 LLM 供应商 API 密钥。
- 用于同步官方目录（`raw.githubusercontent.com`）的出网 HTTPS 能力。

### 部署相关链接

- [ArcReel 官网](https://arc-reel.com)：产品概览与在线展示。
- [ArcReel GitHub 仓库](https://github.com/ArcReel/ArcReel)：源码、文档与发布版本。
- [官方 Docker Compose 文件](https://github.com/ArcReel/ArcReel/blob/main/deploy/docker-compose.yml)：上游 `1241` 端口、`AUTH_ENABLED` 与 `/app/projects` 契约。
- [ArcReel GitHub 问题反馈](https://github.com/ArcReel/ArcReel/issues)：上游缺陷报告与支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/arcreel`）**：定义元数据、图标、截图、README 链接、`ai` 与 `tool` 分类，以及自动生成的 `app_name`、`app_host`、`auth_password` 与 `auth_token_secret`。
- **StatefulSet（`${{ defaults.app_name }}`）**：单副本运行 `ghcr.io/arcreel/arcreel@sha256:f8fc3ec4b1eba8e14a0dc617e70fe4db6b323a83618409db87cfe3390428460c`，监听 `1241/tcp`。
- **持久化卷（`vn-appvn-projects`）**：位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷，挂载到 `/app/projects`。
- **Service 与 Ingress**：ClusterIP Service 将 `80/tcp` 映射到容器 `1241/tcp`，根路径 TLS Ingress 启用 HTTPS 重定向与 300 秒代理超时。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：从 Launchpad 与 Canvas 打开 `https://<app_host>.<Sealos 域名>`。

**配置：**

- **镜像与端口**：`ghcr.io/arcreel/arcreel@sha256:f8fc3ec4b1eba8e14a0dc617e70fe4db6b323a83618409db87cfe3390428460c`，监听 `1241/tcp`。
- **认证**：`AUTH_ENABLED=true`、`AUTH_USERNAME=admin`，自动生成 24 位 `AUTH_PASSWORD` 与 64 位 `AUTH_TOKEN_SECRET`。
- **数据与时区**：`ARCREEL_DATA_DIR=/app/projects`、`TZ=Asia/Shanghai`。
- **健康探针**：启动探针（`5s`、`failureThreshold: 60`）、就绪探针（`10s`）与存活探针（`30s`）请求 `http` 端口的 `GET /health`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| ArcReel StatefulSet | 100m | 1 | 102Mi | 1024Mi | 1Gi RWO `/app/projects`；`512Mi / 2Gi` 临时存储 |

在 `1` CPU / `1024Mi` 档位下实测 cgroup 统计：出现 `26/642` 个限流 CFS 周期（累计 `837ms`），内存占用 `802.2MiB`（`841216000` 字节），零 OOM、零重启。显式配置 `ephemeral-storage`（`512Mi / 2Gi`）可避免触及 Sealos 默认 `100Mi` 限制导致驱逐。

## 为什么在 Sealos 上部署 ArcReel？

- **一键部署**：在 [Sealos](https://sealos.io) 通过单个模板完成持久化存储、HTTPS 域名与随机认证密钥配置。
- **默认开启认证**：每次部署自动生成独立的 `AUTH_PASSWORD` 与 `AUTH_TOKEN_SECRET`。
- **工作区持久化**：Pod 替换后保留项目、资产与生成片段。
- **按量付费弹性扩容**：从 `100m / 102Mi` 请求起步，项目增大时可在 Canvas 中直接纵向调整。

## 部署指南

1. 打开 [ArcReel 模板](https://sealos.io/products/app-store/arcreel) 并点击 **Deploy Now**。
2. 确认自动生成的应用名与公网域名并提交部署，无需手动填写机密参数。
3. 镜像拉取完成后，典型部署耗时约 2-3 分钟。等待 StatefulSet 达到 `1/1 Running` 与 `0` 次重启，并确认 `vn-appvn-projects` 状态为 `Bound`。
4. 在 Canvas 的 StatefulSet 详情中读取自动生成的 `AUTH_PASSWORD` 环境变量。
5. 打开公网 HTTPS 地址或应用卡片，使用 `admin` 与 `AUTH_PASSWORD` 登录，按引导完成欢迎弹窗后在 **全局设置** 中配置模型供应商。
6. 确认 **项目** 与 **素材库** 正常加载，验证结束后清理不再使用的测试部署。

## 登录与访问

ArcReel 默认在 `/login` 强制登录（`AUTH_ENABLED=true`、`AUTH_USERNAME=admin`，自动生成 24 位随机 `AUTH_PASSWORD`）。

1. 打开 Sealos Canvas，选择 ArcReel StatefulSet，复制自动生成的 `AUTH_PASSWORD` 环境变量。
2. 打开 `https://<app_host>.<Sealos 域名>/login`。
3. 可在登录页顶部语言选择器中切换 **English** 或 **中文**。
4. 输入用户名 `admin` 与 `AUTH_PASSWORD`，点击 **登录**（或按回车键）。
5. 如需轮换凭据，在 Canvas 中修改 `AUTH_PASSWORD` 或 `AUTH_TOKEN_SECRET` 并等待滚动更新即可。

## 使用 ArcReel

### 项目、素材库与引导

登录后进入 `/app/studio` 工作台，首次打开会展示覆盖剧本、资产表、分镜与时间线导出的欢迎引导。可通过导航栏访问 **项目**（`/app/studio`）、**素材库**（`/app/assets`）、**Agent**、**任务** 与 **全局设置**（`/app/settings`）。

## 存储与持久化

挂载到 `/app/projects` 的 `1Gi` ReadWriteOnce 卷保存项目文件、生成资产与运行元数据。替换 Pod 后所有项目数据均会保留。大量视频合成前建议适当扩容 `/app/projects` 与临时存储上限。

## 扩缩容

由于项目文件与运行状态保存在单个 `ReadWriteOnce` 卷上，本模板将 ArcReel 固定为单副本。若媒体处理或并发 Agent 会话期间内存接近 `1024Mi`，请按 Sealos 资源阶梯逐档提高 CPU 与内存。

## 故障排查

### Pod 因超过 `100Mi` 临时存储被驱逐

ArcReel 启动与同步目录时会写入运行时缓存。请确保 `ephemeral-storage` 至少保持在 `512Mi` 请求 / `2Gi` 上限（模板已内置）。

### 直接访问 `/api/projects` 返回 HTTP 404

SPA 入口位于 `/app/studio`，内部使用带版本前缀的 API 路由。请在浏览器中访问 `/app/studio`，并使用 `/health` 验证后端健康状态（返回 HTTP `200` 与 `{"status":"ok"}`）。

### 获取帮助

- [ArcReel GitHub 仓库](https://github.com/ArcReel/ArcReel)
- [ArcReel GitHub 问题反馈](https://github.com/ArcReel/ArcReel/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

ArcReel 采用 GNU Affero 通用公共许可证第三版（`AGPL-3.0`），详见 [ArcReel GitHub 仓库](https://github.com/ArcReel/ArcReel)。本 Sealos 模板遵循 templates 仓库的许可证。
