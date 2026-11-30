# 在 Sealos 上部署和托管 Leantime

Leantime 是面向神经多样性团队和专注工作场景的开源项目管理系统，用于管理项目、任务、目标、想法、工时和团队协作。本 Sealos 模板运行 Leantime 3.17.0，并提供托管 MySQL、四个应用持久卷和公网 HTTPS 地址。

![Leantime 工作台](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/leantime/website-screenshot.webp)

## 关于 Leantime 托管

Leantime 以单副本 StatefulSet 运行，容器端口为 `8080`。容器通过 Supervisor 启动 nginx、PHP-FPM 和 Leantime 调度进程。KubeBlocks ApeCloud MySQL 8.0.30 集群保存用户、项目、任务、里程碑、目标、工时和应用设置。

模板通过 MySQL 初始化任务创建 `leantime` 数据库，从 KubeBlocks 生成的 Secret 注入数据库凭据，并用四个 1Gi 卷持久化上传文件、已安装插件和日志。Sealos 通过 Ingress 提供公网 HTTPS 域名，并创建应用入口。

首次访问通过 Leantime 的 `/install` 页面创建管理员账号。Leantime 3.17.0 随后进入一次性的账号设置流程，由管理员设置密码并完成初始偏好。完成后应用进入 My Work 工作台。

## 常见使用场景

- **项目规划**：在同一个工作空间组织项目、里程碑、任务看板、目标和依赖关系。
- **小团队交付**：为每位成员提供聚焦的视图，展示分配任务、截止日期、优先级和进度。
- **个人任务管理**：用私有看板管理每日任务、例行事项、想法和时间记录。
- **客户或产品工作区**：通过项目访问控制区隔内部项目、客户交付和产品计划。
- **想法与目标跟踪**：记录想法、设定目标，并把目标与推动工作的具体任务关联起来。

## Leantime 托管依赖

- 一个能够容纳一个 Leantime 副本、一个 MySQL 集群和四个应用卷的 Sealos 工作空间。
- 用于安装、初始化、项目管理和文件上传的现代浏览器。
- 首次拉取 `leantime/leantime:3.17.0` 和 `mysql:8.0.30` 镜像时需要访问 Docker Hub。
- 启用邮件邀请、通知或密码重置时需要可用的 SMTP 出站连接。

### 部署依赖

- [Leantime 官网](https://leantime.io) - 产品介绍、功能演示和价格
- [Leantime 文档](https://docs.leantime.io) - 安装、管理、用户和开发文档
- [Leantime GitHub 仓库](https://github.com/Leantime/leantime) - 源码、版本发布和问题跟踪
- [Leantime Docker 镜像](https://hub.docker.com/r/leantime/leantime) - 容器标签和镜像说明
- [Leantime 环境变量](https://github.com/Leantime/leantime/blob/v3.17.0/config/sample.env) - 支持的运行配置名称
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **Leantime StatefulSet**：单副本运行 nginx、PHP-FPM 和 `php bin/leantime schedule:work`，容器端口为 `8080`。
- **MySQL 集群**：KubeBlocks ApeCloud MySQL `ac-mysql-8.0.30-1`，包含一个副本、一个 1Gi 数据卷和生成的连接凭据。
- **MySQL 初始化任务**：等待 MySQL 就绪后创建使用 `utf8mb4` 和 `utf8mb4_unicode_ci` 的 `leantime` 数据库。
- **应用卷**：四个 1Gi ReadWriteOnce 卷分别挂载到 `/var/www/html/public/userfiles`、`/var/www/html/userfiles`、`/var/www/html/app/Plugins` 和 `/var/www/html/storage/logs`。
- **Service**：ClusterIP 的 `80` 端口转发到命名 `http` 容器端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，扩大请求头缓冲区，代理超时 300 秒，并缓存静态资源。
- **App 入口**：打开 `/` 的 Leantime；没有用户的实例会进入 `/install`。
- **健康端点**：`GET /health` 返回 `200 application/json`，驱动启动和就绪探针；存活探针检查 TCP 端口。

**配置：**

- **镜像**：`leantime/leantime:3.17.0`
- **容器端口**：`8080`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **应用地址变量**：`LEAN_APP_URL` 接收生成的 HTTPS 地址，用于链接、Cookie 和跳转。
- **数据库连接**：`LEAN_DB_HOST`、`LEAN_DB_PORT`、`LEAN_DB_USER`、`LEAN_DB_PASSWORD` 和 `LEAN_DB_DATABASE` 读取 KubeBlocks 连接 Secret，并使用 `leantime` 数据库。
- **会话密钥**：`LEAN_SESSION_PASSWORD` 接收生成的 64 字符值，在部署生命周期内保持稳定。
- **会话策略**：`LEAN_SESSION_SECURE=true` 要求 HTTPS，`LEAN_SESSION_EXPIRATION=480` 将会话保持 480 分钟。
- **语言与时区**：`LEAN_SITENAME=Leantime`、`LEAN_LANGUAGE=en-US`、`LEAN_DEFAULT_TIMEZONE=Asia/Shanghai` 和 `TZ=Asia/Shanghai`。
- **遥测与日志**：`LEAN_ALLOW_TELEMETRY=false` 关闭使用遥测；`LEAN_LOG_CHANNELS=stderr` 将应用日志写入 Pod 日志。
- **运行用户**：Pod 以 UID/GID `1000` 运行，设置 `fsGroup: 1000`、`runAsNonRoot: true`、`RuntimeDefault` seccomp 配置、`allowPrivilegeEscalation: false`，并丢弃全部 Linux capabilities。
- **健康检查**：启动和就绪探针调用 `GET /health`；启动探针允许 300 秒，就绪探针每 10 秒运行，存活探针每 30 秒检查 TCP。
- **首次启动**：`/install` 创建数据库结构和首个用户，随后进入账号设置与初始化流程。
- **邮件发送**：模板默认不包含 SMTP 凭据。Leantime 在添加 SMTP 环境变量前使用 PHP `mail()`，因此邮件邀请和密码重置消息需要先配置 SMTP。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Leantime | 50m | 500m | 51Mi | 512Mi | 4 x 1Gi |
| mysql-init（任务） | 50m | 500m | 12Mi | 128Mi | - |
| MySQL | 50m | 500m | 51Mi | 512Mi | 1Gi |

一次全新部署完成了安装、初始化、邮箱密码登录、项目创建、任务创建、头像上传、登出与重新登录以及 Pod 重建验证，应用零重启。一次 60 秒的登录态导航覆盖工作台、项目中心、看板、项目设置和公司设置，容器内存峰值为 `235MiB`。`512Mi` 限制为 PHP-FPM worker 和 32MiB 上传提供稳定的下一档余量；`256Mi` 无法覆盖突发内存需求。

## 为什么在 Sealos 上部署 Leantime？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个部署流程提供应用、数据库、存储、HTTPS 入口和运维能力：

- **一键部署**：通过一个模板创建 Leantime、MySQL、四个持久卷、Service、Ingress 和 App 入口。
- **托管数据库**：使用 KubeBlocks MySQL 集群、生成的凭据和数据库初始化任务。
- **持久工作数据**：上传文件、插件、日志、项目和任务在 Pod 重启后继续保留。
- **公网 HTTPS**：在生成的 Sealos 域名上发布工作空间，并自动管理证书。
- **资源可控**：在 Canvas 或 Sealos AI 对话中查看并调整 CPU、内存和存储。
- **按量扩容**：从实测配置起步，在团队规模和文件数量增长时增加资源。

## 部署指南

1. 打开 [Leantime 模板](https://sealos.io/products/app-store/leantime)，点击 **Deploy Now**。
2. 保留自动生成的应用名称和域名，并使用默认 1Gi 卷完成部署。
3. 等待 2-3 分钟，直到 MySQL 集群、数据库初始化任务、Leantime Pod 和 HTTPS 证书就绪。
4. 打开生成的 Leantime 地址。全新部署会进入 **Installation** 页面。
5. 填写管理员邮箱、名字、姓氏和公司名称，然后点击 **Install**。
6. 进入 **Setting Account Details**，填写显示名称、职位或角色，并设置至少八位、同时包含大写字母、小写字母、数字和特殊字符的密码。
7. 完成 Theme、Personalization 和 Routine 步骤，然后点击 **Complete Sign up**。Leantime 会进入 My Work 工作台。
8. 在 **Project Hub** 创建项目，并在项目 Kanban 看板中添加任务。

### 访问与首次登录

首个管理员使用 Installation 页面填写的邮箱和账号设置阶段选择的密码登录。一次性设置流程会在 `/install` 之后立即开始，请在关闭浏览器前完成。该设置链接与安装会话绑定，本模板未配置可用于重发邀请的 SMTP。

后续登录地址为 `/auth/login`。会话保持 480 分钟，并存储在应用容器内，因此 Pod 重启后需要重新登录，项目、任务和上传文件会继续保留。

在 Company 或项目 Team 页面添加其他成员。邮件邀请需要 SMTP 配置。把官方 `LEAN_EMAIL_USE_SMTP`、`LEAN_EMAIL_SMTP_HOSTS`、`LEAN_EMAIL_SMTP_PORT`、`LEAN_EMAIL_SMTP_USERNAME`、`LEAN_EMAIL_SMTP_PASSWORD`、`LEAN_EMAIL_SMTP_SECURE` 和 `LEAN_EMAIL_RETURN` 环境变量添加到 StatefulSet，然后重启 Pod。

密码找回使用 `/auth/resetPw`，并通过邮件发送重置链接。依赖自助找回前请先配置 SMTP。全新部署尚未设置管理员密码且设置链接已丢失时，删除并重新部署实例，然后立即完成账号设置。

## 扩缩容

本模板运行一个 Leantime 副本，因为上传文件、插件和日志使用 ReadWriteOnce 卷，且容器内有一个调度进程处理提醒、Webhook 和邮件队列。单副本可以支持多个团队、项目和并发浏览器会话。

在 Leantime StatefulSet 资源卡片中纵向调整资源。页面渲染或上传持续触发限流时增加 CPU；PHP-FPM worker、上传文件或已安装插件推高工作集时增加内存。MySQL 组件资源在 KubeBlocks 集群卡片中独立调整。

用户文件、插件包或保留日志接近容量时扩展四个 1Gi 应用卷。项目数据库增长时扩展 MySQL 卷。横向扩展需要共享会话存储、共享插件与上传后端，并只保留一个调度进程；本模板使用单应用副本，保持可预测的自托管运行方式。

## 故障排查

### Installation 页面日志提示缺少 `zp_user` 表

首次安装前，Leantime 会查询空的 `leantime` 数据库，并记录 `Table 'leantime.zp_user' doesn't exist`。这是全新部署的预期行为。打开 `/install` 创建管理员并确认数据库结构创建完成，错误会在安装后停止。

### 邮件邀请或密码重置失败

Leantime 在没有 SMTP 服务时通过 PHP `mail()` 发送邮件，Pod 日志会记录 `production.ERROR: Could not instantiate mail function.`。在 StatefulSet 环境中添加 `LEAN_EMAIL_USE_SMTP` 和 SMTP 设置，重启 Pod，再发送测试邀请。配置 SMTP 前，可以直接在 Leantime 界面创建用户，并在创建账号时设置密码。

### 管理员密码尚未设置时丢失了设置链接

Leantime 3.17.0 会在安装后立即进入设置流程并设置管理员密码。全新部署丢失链接时，删除实例并重新部署，然后在下一次打开浏览器时完成设置流程。已有数据的实例应先配置 SMTP 并使用忘记密码流程，或通过受控的数据库维护流程重置凭据。

### Leantime Pod 重启或提示数据库连接错误

同时检查 `leantime-<id>-mysql` 集群和 `leantime-<id>-mysql-init` 任务。应用可能在 MySQL 接受连接前启动，请等待集群进入 `Running`，并确认任务显示 `1/1 Completed`。Pod 无法解析主机、用户或密码时，检查 `leantime-<id>-mysql-conn-credential` Secret。

### Pod 已就绪但 Installation 页面不可用

`/health` 检查 Web 运行时，数据库结构由 `/install` 创建。MySQL 初始化任务完成后刷新页面；数据库仍然缺失时检查任务日志。初始化任务负责创建数据库，Leantime 在安装阶段创建数据表。

### 上传文件或安装插件失败

检查四个挂载路径和各自卷的剩余空间。Ingress 允许最大 32Mi 的请求体。项目头像保存在 `/var/www/html/userfiles`，公开用户文件保存在 `/var/www/html/public/userfiles`，插件保存在 `/var/www/html/app/Plugins`，日志保存在 `/var/www/html/storage/logs`。容量接近 1Gi 前扩展对应卷。

### 获取帮助

- [Leantime 文档](https://docs.leantime.io)
- [Leantime 安装指南](https://docs.leantime.io/getting-started/installation/)
- [Leantime GitHub Issues](https://github.com/Leantime/leantime/issues)
- [Leantime Docker 镜像](https://hub.docker.com/r/leantime/leantime)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Leantime 使用 [GNU Affero General Public License v3.0](https://github.com/Leantime/leantime/blob/v3.17.0/LICENSE) 授权。本模板是独立的部署定义，与 Leantime 项目不存在隶属或背书关系。本 Sealos 模板遵循 templates 仓库的许可证。
