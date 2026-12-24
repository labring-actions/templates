# 在 Sealos 上部署和托管 Beaver Habit Tracker

Beaver Habit Tracker 是自托管的习惯追踪应用，围绕每日打卡、连续记录、标签、笔记和可视化统计设计。本 Sealos 模板以单个 StatefulSet 运行 0.10.1 版本，内置 SQLite 数据库，并使用 1Gi 持久化数据卷。

![Beaver Habit Tracker 习惯概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/beaverhabits/website-screenshot.webp)

## 托管 Beaver Habit Tracker 简介

Beaver Habit Tracker 将每个习惯显示为一行每日完成格。一次点击即可完成打卡，习惯详情页还提供日历热力图、历史完成记录、连续记录、笔记、标签和排序能力。界面适配桌面与移动浏览器。

官方 `daya0576/beaverhabits:0.10.1` 镜像通过 Gunicorn 运行 FastAPI 应用，使用一个 Uvicorn Worker，并在同一进程中提供 NiceGUI 界面。SQLite 保存用户、习惯、打卡、笔记、标签、上传的笔记图片、偏好和 API Token。模板将单个 ReadWriteOnce 卷挂载到 `/app/.user`，保存完整应用状态。

首个通过 `/register` 注册的账号会成为唯一账号，因为模板设置了 `MAX_USER_COUNT=1`。后续访问使用 `/login`，首个账号创建后注册入口自动隐藏。实测配置以 `100m` CPU 和 `25Mi` 内存作为请求，以 `1` CPU 和 `256Mi` 内存作为上限。

## 常见使用场景

- **个人习惯日志**：在一个紧凑网格中追踪运动、阅读、服药、家务或其他日常事项。
- **连续记录**：在习惯详情页回顾完成历史与当前连续天数。
- **习惯分组**：使用标签整理相关习惯，并按日常节奏调整首页顺序。
- **私有自托管**：将行为历史和个人笔记保存在自己掌控的基础设施中。
- **单用户家庭部署**：发布一个账号，并关闭开放式注册入口。
- **数据迁移**：将习惯导出为 JSON、导入既有导出文件，或生成 API Token 供外部客户端使用。

## 托管 Beaver Habit Tracker 的依赖

- 具备 1Gi 持久化存储的 Sealos 工作区。
- 用于注册、打卡、习惯详情页和统计页面的浏览器。
- 可选 Gmail SMTP 凭据，用于自助密码重置邮件。
- 正常浏览器访问所需的公网 HTTPS 连接。
- 启用密码重置邮件时，集群到 `smtp.gmail.com:465` 的出网 TCP 连接。

### 部署相关链接

- [Beaver Habit Tracker 官网](https://beaverhabits.com)：产品介绍、在线演示和价格
- [Beaver Habit Tracker 代码仓库](https://github.com/daya0576/beaverhabits)：源码、发布和问题跟踪
- [v0.10.1 发布](https://github.com/daya0576/beaverhabits/releases/tag/v0.10.1)：本模板使用的版本
- [Docker Hub 镜像](https://hub.docker.com/r/daya0576/beaverhabits)：本模板使用的公开镜像
- [环境变量](https://github.com/daya0576/beaverhabits/wiki/Environment-variables)：存储、时区、用户上限和外观设置
- [API 指南](https://github.com/daya0576/beaverhabits/wiki/Beaver-Habit-Tracker-API-How%E2%80%90to-Guide)：Token 认证与习惯自动化示例
- [Sealos 文档](https://sealos.io/docs)：平台概念、存储与运维

## 实现细节

**架构组件：**

- **Beaver Habit Tracker StatefulSet**：单副本运行 FastAPI、Gunicorn、Uvicorn 和 NiceGUI，容器端口 `8080`。
- **应用卷**：挂载到 `/app/.user` 的 1Gi ReadWriteOnce 卷，保存 SQLite、NiceGUI 浏览器存储和全部持久状态。
- **Service**：ClusterIP 端口 `80` 转发到应用的 `http` 容器端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，64k 代理缓冲区和 300 秒代理超时。
- **App 入口**：打开生成的 HTTPS 地址，未认证访问会进入登录页。

**配置：**

- **镜像**：`daya0576/beaverhabits:0.10.1`
- **HTTP 端口**：`8080`
- **存储模式**：`HABITS_STORAGE=DATABASE`，SQLite 路径为 `/app/.user/habits.db`
- **浏览器存储**：`/app/.user/.nicegui`，由官方生产启动脚本创建
- **用户上限**：`MAX_USER_COUNT=1`，首个注册账号成为唯一用户
- **自动生成的密钥**：`JWT_SECRET`、`NICEGUI_STORAGE_SECRET` 和 `RESET_PASSWORD_TOKEN_SECRET`
- **公网地址**：`APP_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **安全会话**：`NICEGUI_SESSION_HTTPS_ONLY=true`
- **时区**：`TIME_ZONE=Asia/Shanghai` 和 `TZ=Asia/Shanghai`
- **外观**：`DARK_MODE=false` 提供稳定的浅色主题
- **Gunicorn 运行目录**：`XDG_RUNTIME_DIR=/tmp`，让非 root 进程可以创建控制套接字
- **健康检查**：启动、就绪和存活探针使用 `GET /health`
- **启动预算**：每 5 秒探测一次，最多 36 次，为冷启动提供最多 3 分钟
- **运行用户**：UID `65534`、GID `65534`，丢弃全部 Linux capability 并禁用权限提升
- **公网路由**：`/gui` 为习惯首页，`/login` 为登录页，`/health` 为健康检查

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Beaver Habit Tracker | 100m | 1 | 25Mi | 256Mi | 1Gi |

最终配置通过冷启动、首位用户注册、习惯创建、连续两天打卡、两轮 60 秒导航压力测试和 Pod 重建，OOMKilled 与重启次数均为零。重建后的 Pod 保留账号、浏览器会话、自定义习惯和两次打卡。CPU 平均值保持在 `175m` 以下；选择 1 CPU 档位后 CFS 节流低于 1%；在测试负载下观测内存约 235Mi。

## 为什么在 Sealos 上部署 Beaver Habit Tracker？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，在一个界面中提供部署、网络、存储和运维能力：

- **一键部署**：通过单个模板创建 StatefulSet、持久卷、Service、HTTPS Ingress 和 App 入口。
- **内置数据库**：应用随 SQLite 一起运行，无需额外数据库集群。
- **托管 HTTPS**：获得可供浏览器访问的公网 TLS 端点。
- **持久化习惯历史**：账号、打卡、笔记、上传图片、API Token 和浏览器会话保存在独立数据卷中。
- **受控注册**：首位账号规则与自动生成的密钥共同构成单用户部署的默认边界。
- **运维可视性**：通过 Canvas 或 Sealos AI 对话查看 Pod、日志、事件、存储和资源使用情况。
- **灵活资源**：随着习惯历史、笔记和使用量增长，在资源卡片中调整 CPU 与内存。

## 部署指南

1. 打开 [Beaver Habit Tracker 模板](https://sealos.io/products/app-store/beaverhabits) 并点击 **Deploy Now**。
2. 确认自动生成的应用名称和公网域名，然后提交部署。
3. 等待 2-3 分钟，直到 Pod、持久卷、Service、Ingress 和 TLS 证书就绪。
4. 打开 App 卡片，首次未认证访问会进入登录页。
5. 点击 **Create account**，填写邮箱和密码，并确认密码。
6. 注册完成后进入习惯首页，页面会显示一组示例习惯。
7. 从菜单创建习惯，完成当天打卡，并打开习惯卡片查看历史。

## 使用 Beaver Habit Tracker

首页默认显示最近五个日期列，今天位于最右侧。点击习惯行中的日期格即可完成打卡，再次点击可清除记录。点击习惯名称进入详情页，可查看月历、近期完成网格、连续记录入口和笔记。

从菜单选择 **Add habit** 创建习惯。添加页同时支持重命名、星标、排序和删除习惯。习惯编辑器与详情视图提供标签、笔记、完成状态和周期设置。

**Tools** 菜单包含统计、导出、导入、设置和 API Token 页面。导出操作会生成以当前日期命名的 JSON 文件。API Token 页面可以创建长期 Token，供外部自动化使用，并支持后续轮换或删除。

## 登录与密码恢复

首次注册会创建唯一用户并自动登录当前浏览器。请在关闭浏览器前妥善保存邮箱和密码。登录页固定为 `/login`，达到用户上限后 `/register` 返回 HTTP 404。

密码重置邮件使用 `APP_URL` 生成链接。在 StatefulSet 环境变量中设置 Gmail 邮箱 `SMTP_EMAIL_USERNAME` 和 Google App Password `SMTP_EMAIL_PASSWORD`，然后重启 Pod。在 `/login` 点击 **Forgot password?**，填写注册邮箱，并按 `smtp.gmail.com:465` 发送的邮件完成重置。

自动生成的 `RESET_PASSWORD_TOKEN_SECRET` 用于签发恢复 Token，有效期为 1 小时。重启前后应保持该值一致，使重启前刚签发的链接继续有效。SMTP 密码请使用 Gmail App Password。

## 数据与持久化

全部应用状态保存在 `/app/.user`。`habits.db` 包含用户账号、习惯、打卡、笔记、标签、上传的笔记图片、偏好和 API Token。`.nicegui` 子目录保存浏览器会话，包括认证 Token 和界面偏好。进行文件系统备份时，应完整保留该目录。

同一 Instance 内，数据卷会跨 Pod 重启和模板更新保持绑定。删除 Instance 会同时移除 StatefulSet、Service、Ingress 和 PVC，并清除全部习惯历史。需要便携的单用户备份时，可使用 Tools 菜单中的 JSON 导出。

默认 1Gi 卷适合带笔记和小型上传图片的个人习惯历史。添加大型笔记图片后应关注卷使用量。Sealos 块存储可能在卷根目录创建 `lost+found`，备份和恢复时保留该目录。

## 扩缩容

Beaver Habit Tracker 以单副本运行。SQLite、单个 Gunicorn Worker、NiceGUI 进程内状态和 ReadWriteOnce 数据卷都依赖一个活跃应用进程。模板将工作负载限制为一个副本，以保持写入和 WebSocket 会话一致。

当数月历史、大型笔记图片或多个并发浏览器标签提高内存压力时，可将内存上限从 `256Mi` 提升到 `512Mi` 或更高。只有实测使用率或 CFS 节流需要时，再将 CPU 提升到 `1` 以上。历史数据和图片接近 1Gi 时，应扩展数据卷。

团队使用或工作负载隔离场景适合部署多个 Beaver Habit Tracker 实例，每个实例使用独立数据卷和公网域名。这样每个 SQLite 数据库和会话存储保持独立。

## 故障排查

### 登录页没有 Create account 入口

模板只创建一个用户。账号存在后，`/login` 隐藏注册入口，`/register` 返回 HTTP 404。请使用原始邮箱和密码登录。新的部署和新的数据卷会重新提供首次注册流程。

### Forgot Password 报告邮件发送失败

恢复流程需要 Gmail SMTP 凭据。在 StatefulSet 中添加 `SMTP_EMAIL_USERNAME` 和 `SMTP_EMAIL_PASSWORD`，使用 Google App Password，确认 `APP_URL` 与公网 HTTPS 域名一致，然后重启 Pod。同时确认集群可以访问 `smtp.gmail.com:465`。

### Gunicorn 日志出现 control server 权限错误

Gunicorn 26 会在进程运行目录创建控制套接字。模板设置 `XDG_RUNTIME_DIR=/tmp`，使非 root 进程可以创建 `/tmp/gunicorn.ctl`。自定义部署覆盖环境变量时，应恢复该设置。

### Pod 因内存超限被终止

实测 `256Mi` 配置在示例数据、自定义习惯、笔记页面和重复导航下峰值约 235Mi。数据库更大、笔记图片更多或并发会话更多时，可将内存上限提升到 `512Mi`。

### 启动阶段页面返回 HTTP 502

Python 应用初始化 SQLite 和 NiceGUI 需要数秒。启动探针最多等待三分钟。请确认 PVC 为 `Bound`、容器为 Ready，并检查 `GET /health` 是否返回 HTTP 200。

### 习惯首页显示示例数据

Beaver Habit Tracker 会为每个新账号创建五个示例习惯和 30 天示例记录。可在添加/编辑页面重命名、星标或删除示例习惯，然后创建自己的习惯。

### 数据卷空间不足

习惯记录占用较小，笔记图片会占用更多空间。可使用 JSON 导出生成轻量备份，删除不需要的图片，并在使用量持续偏高时扩展 1Gi 数据卷。文件系统备份应包含完整的 `/app/.user` 目录。

### 获取帮助

- [Beaver Habit Tracker Wiki](https://github.com/daya0576/beaverhabits/wiki)
- [GitHub Issues](https://github.com/daya0576/beaverhabits/issues)
- [环境变量参考](https://github.com/daya0576/beaverhabits/wiki/Environment-variables)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Beaver Habit Tracker 采用 [BSD 3-Clause License](https://github.com/daya0576/beaverhabits/blob/v0.10.1/LICENSE)。本 Sealos 模板是独立部署定义，遵循 templates 仓库许可证。
