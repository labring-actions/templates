# 在 Sealos 上部署和托管 openGym

openGym 是一个自托管的健身与体重追踪应用，内置 5,600 多个动作、引导式训练、肌肉恢复图、进度统计、数据导入，以及通行密钥和密码登录。本 Sealos 模板以双容器 StatefulSet 运行 openGym 1.4.6，挂载 1Gi 持久化数据卷，并提供公网 HTTPS 地址。

![openGym 网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/opengym/website-screenshot.webp)

## 关于 openGym 托管

openGym 把每个用户的训练计划、训练历史、体重、自定义动作和设置保存在 Sealos 工作空间自己的数据目录中。Web 容器提供 React 应用，并把 `/api` 请求转发到同一 Pod 内的 API 容器，浏览器通过一个公网源访问界面、同步接口、通行密钥、上传和推送订阅。

本模板运行一个包含两个容器的 StatefulSet：API 监听 `3000` 端口，nginx Web 容器监听 `8080` 端口。1Gi ReadWriteOnce 卷挂载到 `/data`，ClusterIP Service 把 `80` 端口转发到 Web 容器，Sealos Ingress 提供生成的 HTTPS 域名。部署表单全部使用自动生成的默认值。

实例上的第一个用户自动成为管理员。注册保持开放，访客模式关闭，密码登录与通行密钥同时启用，会话有效期为 90 天。管理后台提供用户统计、活跃账户、邀请码、账户禁用、审计事件和可选的 AI 教练配置。

## 常见使用场景

- **个人训练日志**：制定每周计划或轮换计划，运行引导式训练，记录组数、次数、重量、RPE 和个人纪录。
- **家庭健身房管理**：为不同场地维护独立的杠铃片、哑铃、杠铃和器械配重档案。
- **进度回顾**：查看估算 1RM 曲线、肌肉恢复图、连续训练徽章、等级进度和 12 个月活动热力图。
- **数据迁移**：导入 FitNotes、Strong、Hevy、Liftosaur、StrongLifts、Fitbod、JEFIT、Strava 和 Apple Health 的历史数据。
- **家庭或团队共用**：在一个实例上为每个人提供独立档案，并支持通行密钥或密码访问。
- **私密健身数据**：把训练历史、身体测量和自定义动作媒体保存在自己的工作空间中。

## openGym 托管依赖

本部署需要一个能够调度约 640Mi 容器内存上限和 1Gi 持久化存储的 Sealos 工作空间。集群从 `ghcr.io` 拉取两个镜像。openGym 把所有状态保存在本地 JSON 文件和 `/data` 卷中；模板创建 StatefulSet、数据卷、Service、HTTPS Ingress、TLS 证书、公网域名和 Sealos 应用入口。

手机应用和通行密钥要求公网域名保持 HTTPS 和同一主机名。通行密钥绑定到精确的 `RP_ID`，后续更换域名需要重新注册通行密钥。

### 部署依赖

- [openGym 官网](https://opengym.ch) - 产品概览、在线演示、功能导览和下载入口
- [自托管指南](https://github.com/DuarteSantos8/openGym/blob/main/docs/SELF_HOSTING.md) - Docker Compose、HTTPS、通行密钥、用户、备份和运维
- [Kubernetes 指南](https://github.com/DuarteSantos8/openGym/blob/main/docs/SELF_HOSTING_KUBERNETES.md) - 容器拓扑、健康检查和集群部署说明
- [环境变量参考](https://github.com/DuarteSantos8/openGym/blob/main/.env.example) - WebAuthn、用户、语言、审计和可选集成的运行参数
- [数据导入指南](https://github.com/DuarteSantos8/openGym/blob/main/docs/DATA_IMPORTS.md) - FitNotes、Strong、Hevy、Liftosaur、Strava、Apple Health 等应用的导出格式
- [AI 教练指南](https://github.com/DuarteSantos8/openGym/blob/main/docs/AI_COACH.md) - 可选模型提供商配置和 MCP 入口
- [常见问题](https://github.com/DuarteSantos8/openGym/blob/main/docs/FAQ.md) - 通行密钥、同步和托管相关问题
- [GitHub 仓库](https://github.com/DuarteSantos8/openGym) - 源码、发布版本、问题跟踪和变更日志
- [API 镜像](https://github.com/DuarteSantos8/openGym/pkgs/container/opengym-api) - 已发布的 `ghcr.io/duartesantos8/opengym-api` 镜像
- [Web 镜像](https://github.com/DuarteSantos8/openGym/pkgs/container/opengym-web) - 已发布的 `ghcr.io/duartesantos8/opengym-web` 镜像
- [Sealos 应用商店](https://sealos.io/products/app-store/opengym) - 一键部署入口

## 实现细节

**架构组件：**

- **openGym API 容器**：`ghcr.io/duartesantos8/opengym-api:1.4.6` 监听 `3000` 端口，处理用户档案、通行密钥、会话、同步、上传、推送订阅、管理操作和可选的教练任务。
- **openGym Web 容器**：`ghcr.io/duartesantos8/opengym-web:1.4.6` 在 `8080` 端口运行 nginx，提供构建后的 React 应用和内置动作媒体，并把 `/api` 转发到 `127.0.0.1:3000`。
- **持久化数据卷**：1Gi ReadWriteOnce 卷挂载到 `/data`，保存 `db.json`、`db.json.bak`、`secret`、每个用户的 `state-<uid>.json`、`vapid.json`、`audit.log`，以及使用相应功能时生成的 `uploads/` 和 `shared/`。
- **Service**：ClusterIP Service 把 `80` 端口转发到 Web 容器名为 `web` 的 `8080` 端口。
- **Ingress**：为生成的 Sealos 域名提供根路径 HTTPS 访问，请求体上限 `32m`，请求和代理缓冲区 64KiB，读写超时 300 秒，静态图片、脚本和样式缓存 30 天。
- **应用入口**：Sealos 桌面链接到生成的 openGym 登录页面。
- **账户模型**：空实例上的第一个用户获得管理员权限；每个用户的数据相互隔离，管理后台展示用户数量、活跃用户、邀请码和审计事件。
- **身份认证**：通行密钥使用生成的域名作为 `RP_ID`；密码登录服务不支持 WebAuthn 的浏览器，并支持通过管理员签发的一次性重置码恢复账户。
- **可选 AI 教练**：管理员可以使用 Anthropic、OpenAI、Gemini 或兼容接口的 API Key，或本地 Ollama 模型启用教练。

**配置：**

- **镜像**：`ghcr.io/duartesantos8/opengym-api:1.4.6` 和 `ghcr.io/duartesantos8/opengym-web:1.4.6`
- **端口**：API `3000`、Web `8080`、Service `80`、公网 HTTPS Ingress `443`
- **公网地址与 WebAuthn**：`RP_ID` 和 `ORIGIN` 根据部署域名生成；`RP_NAME=openGym`
- **注册策略**：`FIRST_USER_ADMIN=1`、`INVITE_ONLY=0`、`ALLOW_GUEST=0`；第一个用户成为管理员，后续用户通过公开注册页面创建档案
- **密码登录**：`PASSWORD_LOGIN=1` 启用名称加密码登录，并在设置 → 账户中显示密码选项
- **会话与审计**：`SESSION_DAYS=90`、`AUDIT_LOG=1`、`AUDIT_IP=off`，审计日志记录事件，客户端 IP 地址保持不记录
- **语言**：`DEFAULT_LANG=en` 让登录页和未设置语言的用户使用英文；每个用户可以另行选择语言
- **持久化**：1Gi ReadWriteOnce 卷挂载到 `/data`；`secret` 保护加密设置并签名会话，备份时需要整目录一起保存
- **上传限制**：Ingress 接受最大 `32m` 请求体；nginx 对 JSON 同步请求允许 `5m`，对 `/api/media/` 图片、GIF 和视频上传允许 `32m`
- **健康检查**：API 的启动、就绪和存活探针调用 `/api/health`；Web 探针调用 `/`
- **运行安全**：API UID/GID `1000`，Web UID/GID `101`，`fsGroup: 1000`，`fsGroupChangePolicy: OnRootMismatch`，移除 Linux capabilities，禁用权限提升，关闭服务账户令牌挂载，并使用 `RuntimeDefault` seccomp 配置
- **部署输入**：模板为应用名称和域名提供自动生成的默认值，部署表单使用默认值直接提交

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| openGym API | 50m | 500m | 51Mi | 512Mi | 1Gi 共享数据 |
| openGym Web | 50m | 200m | 12Mi | 128Mi | 共享数据卷 |

全新实例达到 `2/2 Ready`，容器重启次数为 0，成功创建第一个管理员，加载 `No equipment` 起始计划，完成三组俯卧撑训练，并在统计页显示 1 次训练。替换 Pod 后，`/api/health` 返回 `{"ok":true,"users":1,"writable":true}`，训练次数保持为 `1`。替换后的 Pod 中，API 容器实测约 `1m` CPU 和 `37Mi` 内存，Web 容器实测约 `1m` CPU 和 `24Mi` 内存。

## 为什么在 Sealos 上部署 openGym？

Sealos 把 openGym 的两个容器、数据卷、Service、Ingress、TLS 证书和公网域名组合成一个可直接部署的应用。工作空间提供 Kubernetes 调度、Pod 替换、Canvas 资源视图、按量计费的 CPU 和内存，以及跨 Pod 和节点保留的持久化存储。应用商店入口实现一键部署，生成的 HTTPS 地址满足通行密钥和手机应用配对对安全上下文的要求。

## 部署指南

1. 打开 [openGym 应用模板](https://sealos.io/products/app-store/opengym)，点击 **Deploy Now**。
2. 保留自动生成的应用名称和公网域名，或替换为自己的值。模板为所有字段提供默认值。
3. 确认资源配额并提交部署。StatefulSet 通常在 2-3 分钟内进入就绪状态。
4. 打开生成的 HTTPS 地址，在分享地址之前先创建自己的档案。第一个档案自动成为管理员。
5. 使用通行密钥创建档案以走默认 WebAuthn 流程；浏览器无法使用通行密钥时，在 **Create new profile** 中选择密码方式。
6. 打开 **Plan**，加载 `No equipment` 等起始计划，或创建每周计划或轮换计划。
7. 打开 **Start**，运行一次训练，为每组填写重量、次数、RPE 或时间。
8. 打开 **Stats**，确认训练次数、活动热力图、连续训练和等级进度。

### 登录与用户管理

公网地址打开 openGym 登录页面。新实例上创建的第一个档案自动获得管理员角色。注册保持开放，分享链接前先创建自己的账户；后续访问者可以使用通行密钥或密码创建独立档案。

管理员打开 **设置 → 账户 → 管理后台**，查看用户、活跃会话、邀请码、已禁用账户和活动日志。管理后台还提供可选的 AI 教练配置和一次性密码重置码。忘记密码的用户可以在登录页面兑换管理员签发的重置码。

通行密钥绑定到生成的域名并要求 HTTPS。实例生命周期内保持同一公网域名；更换域名后，每个用户都需要重新注册通行密钥。

### 使用 openGym

- **Plan**：加载起始计划，按星期编排训练，或切换到按顺序推进的轮换计划。
- **Start**：运行引导式训练，使用上次重量预填、休息计时器、组备注、超级组、热身组、递减组和单侧次数。
- **Exercises**：浏览 5,600 多个带动作演示的动作，按肌肉或可用器械筛选，并上传自己的图片或视频创建自定义动作。
- **Stats**：查看训练总量、连续训练徽章、等级进度、估算 1RM 曲线、结构平衡、恢复图和 12 个月热力图。
- **设置 → 数据与备份**：从其他应用导入历史数据，使用 API Key 从 Hevy 导入，导出完整备份，或分享单个计划文件。
- **管理后台**：管理用户、禁用账户、创建邀请码、查看审计事件并配置教练。

### 数据、备份与恢复

所有服务端状态都保存在 `/data` 下。完整备份需要复制整个目录：`db.json` 保存用户、通行密钥、邀请和推送订阅；`state-<uid>.json` 保存每个用户的训练计划、训练记录和设置；`uploads/` 保存自定义动作媒体；`secret` 保护加密设置并签名会话；`vapid.json` 保存生成的推送密钥；`audit.log` 保存活动日志。

`secret` 需要与 JSON 文件一起保存。恢复时同时放回 `db.json`、`state-*.json` 和原始 `secret`，可以保留会话、加密的教练或集成设置以及通行密钥记录。把数据恢复到新数据卷并重启 Pod 是受支持的恢复路径。

## 扩缩容

本模板以单个 openGym 副本运行。应用把状态保存在 ReadWriteOnce 卷上的 JSON 文件中，增加副本会各自维护独立的数据副本。支持的扩展路径是纵向调整：并发用户、导入任务或教练任务增加时，在实例或 Sealos 应用资源视图中提高 API 容器的 CPU 或内存上限；静态资源流量或上传增加时，提高 Web 容器上限。

默认 1Gi 卷适合保存家庭或小团队的训练历史和常规自定义媒体。`uploads/` 增长后可以提高数据卷容量，扩容或迁移实例前先备份 `/data`。更大的多用户部署保持单个 API 写入实例，并围绕这个 StatefulSet 扩展 CPU、内存和存储。

## 故障排查

### 通行密钥注册或登录失败

确认浏览器地址与 `RP_ID` 和 `ORIGIN` 中保存的 HTTPS 域名完全一致。通行密钥绑定到该域名，通过其他域名、Pod IP 或纯 HTTP 打开实例时无法弹出 WebAuthn 提示。先使用档案密码登录，然后在 **设置 → 账户 → 通行密钥** 中添加新的通行密钥。

### 页面返回 502 或 Web 容器反复重启

Web 镜像以 UID `101` 运行，并使用 `NGINX_PORT=8080`，因为非 root 进程无法绑定 `80` 端口。保持 Service 的 `targetPort` 指向名为 `web` 的端口，并用 `kubectl logs <pod> -c web` 查看 nginx 错误。自定义镜像修改监听端口后，需要同步调整容器、探针和 Service 端口。

### 第一个账户没有管理后台

`FIRST_USER_ADMIN=1` 只在实例尚无任何档案时生效。其他档案先完成注册时，从 **设置 → 账户 → 账户 ID** 复制目标账户 ID，加入 `ADMIN_UIDS`，然后重启 Pod 让新环境变量生效。管理员标记也会以 `"admin": true` 保存在 `/data/db.json` 中。

### 上传返回 413

Ingress 接受 `32m` 请求体，nginx 对 `/api/media/` 应用 `32m`，JSON 同步请求保持 `5m`。同时提高 `nginx.ingress.kubernetes.io/proxy-body-size` 和 `MEDIA_UPLOAD_MAX`，并确认 API Pod 可以写入 `/data/uploads`。较大的视频附件还需要 1Gi 数据卷提供足够剩余空间。

### Pod 报告数据目录不可写

确认 PVC 已绑定，且 `fsGroup: 1000` 可以写入 `/data`。API 以 UID/GID `1000` 运行，首次启动时创建 `db.json`、`state-*.json`、`secret` 和 `vapid.json`。数据卷原先属于其他 UID 时，可能需要重置所有权，健康检查才会返回 `"writable":true`。

### 恢复后登录会话消失

把原始 `secret` 文件与 `db.json` 和每个用户的 state 文件一起恢复。`secret` 不一致会使已签名的会话失效，并让加密的教练或集成设置无法读取。恢复完成后重启 Pod，再使用通行密钥或密码登录。

### 获取帮助

- [openGym 自托管指南](https://github.com/DuarteSantos8/openGym/blob/main/docs/SELF_HOSTING.md)
- [openGym 常见问题](https://github.com/DuarteSantos8/openGym/blob/main/docs/FAQ.md)
- [openGym GitHub Issues](https://github.com/DuarteSantos8/openGym/issues)

## 许可证

openGym 自身代码采用 [GNU Affero General Public License v3.0](https://github.com/DuarteSantos8/openGym/blob/main/LICENSE) 许可。内置的动作静态图和动画来自 Gym visual，使用独立许可，并排除在 AGPL 之外；详情见 [NOTICE](https://github.com/DuarteSantos8/openGym/blob/main/NOTICE.md)。
