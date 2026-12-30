# 在 Sealos 上部署和托管 OpenStock

OpenStock 是一个自托管股票研究工作台，提供市场仪表盘、公司页面、TradingView 图表、持久化自选列表、命名列表，以及 Finnhub 行情和新闻。此 Sealos 模板运行固定版本 OpenStock 容器，搭配 KubeBlocks MongoDB 集群、自动生成的 Better Auth 密钥、公网 HTTPS 入口，以及经过实测的低负载资源配置。

![OpenStock 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openstock/website-screenshot.webp)

## 关于托管 OpenStock

该模板部署一个 Web Deployment 和一个单副本 KubeBlocks MongoDB `8.0.4` 集群。Next.js 应用监听 `3000` 端口，在 MongoDB 中保存账户、会话、已加星标的股票代码、命名列表及其他应用数据，并通过一个自动生成的 HTTPS 主机名发布完整工作台。

预构建的 OpenStock 镜像以 `cached` 数据模式运行。行情每小时缓存并刷新，TradingView 图表和公司页面保持交互。随附模板未启用实时价格提醒、SMTP 邮件发送或 Inngest 后台任务；这些功能需要自定义构建和上游项目记录的其他凭据。

登录入口公开，账户创建采用自助注册。OpenStock 不预置管理员账户，首个注册访客拥有普通用户权限。需要将注册限制在私有群组时，请在部署前添加访问控制。

## 常见使用场景

- **个人股票研究工作台**：在一个自托管界面中跟踪自选列表，查看公司页面，并研究行情、财务、技术指标和图表。
- **命名自选列表管理**：将股票代码归入持久化命名列表；Pod 替换后列表仍会保留并绑定到用户账户。
- **市场探索**：使用个人 Finnhub API Key 浏览支持的市场、指数脉搏、公司资料和近期市场新闻。
- **私有投资仪表盘**：在受控的 Sealos 工作区中，以自有 MongoDB 数据卷和自动生成的 HTTPS 主机名运行应用。
- **小型团队研究实例**：共享一个 Deployment 和 MongoDB 集群，同时让每位用户保留独立的 OpenStock 账户。

## 托管 OpenStock 的依赖

- 一个能够调度 Web 应用与 MongoDB 集群合计 `2.5` CPU 和 `768Mi` 内存上限的 Sealos 工作区，以及 `1Gi` 持久化存储。
- 必需的一个免费 Finnhub API Key。可提供以英文逗号分隔的多个 Key，以增加可用请求池。
- 集群能够通过出站 HTTPS 访问 Finnhub 以获取行情、公司数据、搜索和新闻，并访问受支持区域市场使用的行情数据端点。
- 能够渲染 TradingView 图表和财务组件的现代浏览器。
- 模板包含 MongoDB。无需 Redis 缓存、对象存储桶、消息代理或外部数据库。
- 实时行情、邮件价格提醒、欢迎邮件和每周摘要需要自定义实时构建，以及 Inngest、Nodemailer 和可选的 AI 提供商配置；随附模板未暴露这些配置。

### 部署依赖

- [OpenStock 官网](https://openstock.opendevsociety.org/)：产品概览、公开功能和托管应用。
- [OpenStock GitHub 仓库](https://github.com/Open-Dev-Society/OpenStock)：应用源码、发布记录和自托管文档。
- [OpenStock 自托管指南](https://github.com/Open-Dev-Society/OpenStock#self-hosting)：环境变量、Docker Compose、预构建镜像和实时构建指南。
- [OpenStock Docker Compose](https://github.com/Open-Dev-Society/OpenStock/blob/86506cf5520ca628f010e645703cd24f4c176d71/docker-compose.yml)：用作转换基准的官方应用与 MongoDB 拓扑。
- [OpenStock 容器镜像](https://github.com/Open-Dev-Society/OpenStock/pkgs/container/openstock)：适用于 amd64 和 arm64 的官方 GHCR 镜像。
- [Finnhub API 控制台](https://finnhub.io/dashboard)：创建免费 API Key 并管理请求。
- [OpenStock Issues](https://github.com/Open-Dev-Society/OpenStock/issues)：上游支持和缺陷报告。

## 实现细节

**架构组件：**

- **Template CR（`Template/openstock`）**：定义标题、官方 URL、双语描述与 README 链接、图标、截图、自动生成的 `app_name`、`app_host` 和 64 字符 `better_auth_secret`，以及必需的 `finnhub_api_key` 输入。
- **OpenStock Deployment（`${{ defaults.app_name }}`）**：运行一个应用副本，设置 `revisionHistoryLimit: 1`，并将 Launchpad 的最小和最大副本数固定为 `1`。Pod 禁用 ServiceAccount Token 挂载，采用 `RuntimeDefault` seccomp，禁止权限提升并移除全部 Linux capabilities。
- **OpenStock 容器（`${{ defaults.app_name }}`）**：运行固定版本的 Next.js 镜像，在 `3000/tcp` 上监听名为 `http` 的端口，并提供营销页面、注册与登录路由、仪表盘、自选列表、股票页面、个人资料和公开股票页面。
- **KubeBlocks MongoDB Cluster（`${{ defaults.app_name }}-mongo`）**：以 `mongodb-8.0.4` 组件运行一个副本，资源上限为 `500m` CPU / `512Mi` 内存，请求为 `50m` CPU / `51Mi` 内存，并使用 `openebs-backup` StorageClass 提供一个 1Gi ReadWriteOnce `data` 存储声明。其 `Delete` 终止策略会在部署删除时移除数据库资源，因此删除前应先创建备份。
- **MongoDB 凭据与 RBAC**：KubeBlocks 自动管理最小权限数据库 Pod RBAC（绑定 `kubeblocks-cluster-pod-role` 的 `kb-<cluster>`）并在删除集群时自动清理。应用从 Secret `${{ defaults.app_name }}-mongo-mongodb-account-root` 读取 root 密码。URI 指向 `${{ defaults.app_name }}-mongo-mongodb` Service 的 `27017` 端口，使用数据库 `openstock` 和 `authSource=admin`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp` 端口 `http`，并转发到容器端口 `3000/tcp`。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过托管 TLS 发布 `https://<app-host>.<Sealos domain>`，启用 HTTP 到 HTTPS 跳转、32Mi 请求体、64k 缓冲区、300 秒代理读写超时，以及常见静态资源扩展名的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：从 Launchpad 和 Sealos Desktop 打开自动生成的 HTTPS 根 URL。
- **运行时清单**：渲染后的模板包含一个 Deployment、一个带 1Gi 存储声明的单副本 MongoDB 集群、一个 Service、一个 Ingress 和一个 App 入口。模板不创建 init 容器、Job、CronJob、sidecar、Redis、对象存储桶或本地应用数据卷。

**配置：**

- **镜像与端口**：使用 `ghcr.io/open-dev-society/openstock:sha-86506cf@sha256:86ae0d0faea87c216af7ad6b723ddfb3256a61a571c92294df637cb4393ea22c`，设置 `imagePullPolicy: IfNotPresent`、容器端口 `3000`、`PORT=3000` 和 `HOSTNAME=0.0.0.0`。
- **公网 URL 与认证**：`BETTER_AUTH_URL=https://<app-host>.<Sealos domain>`、`NODE_ENV=production` 和自动生成的 64 字符 `BETTER_AUTH_SECRET` 用于签发 Better Auth 会话。随附模板支持邮箱/密码账户；Google 和 GitHub 登录尚未配置。
- **必需的市场数据输入**：`finnhub_api_key` 为必填项，并映射为 `FINNHUB_API_KEY`。上游代码按英文逗号拆分该值，并在 Finnhub 返回 HTTP `429` 时轮换 Key。
- **MongoDB 连接**：应用从 KubeBlocks Secret 获取 `MONGO_PASSWORD`，并构造指向内部 MongoDB Service 的 `MONGODB_URI`。部署者无需提供数据库凭据。
- **数据模式**：预构建镜像以 `cached` 模式编译，每小时刷新共享行情。切换为 `realtime` 需要使用 `NEXT_PUBLIC_OPENSTOCK_DATA_MODE=realtime` 重新构建；此模板有意使用官方预构建缓存镜像。
- **邮件与后台任务**：`NODEMAILER_EMAIL` 和 `NODEMAILER_PASSWORD` 未设置，因此欢迎邮件、重置邮件和提醒邮件发送会被跳过，日志会包含上游的邮件禁用警告。Inngest 事件和签名 Key 同样未设置；非关键的 `app/user.created` 事件无法发送，但注册仍会成功。
- **持久化**：所有持久化应用记录都保存在单副本 MongoDB 集群的 1Gi `data` 存储声明中。应用 Pod 无状态，替换 Pod 不会丢失账户、会话、命名列表或自选列表条目。
- **健康检查**：启动、就绪和存活探针均使用端口 `3000` 上的 `GET /sign-in`。启动探针周期为 5 秒、超时 5 秒、失败阈值 `60`；就绪探针为 10 秒、5 秒和阈值 `6`；存活探针为 30 秒、5 秒和阈值 `3`。
- **时区与遥测**：`TZ=Asia/Shanghai` 和 `NEXT_TELEMETRY_DISABLED=1`。
- **运行时身份与安全**：上游 `node:22-alpine` 镜像默认以 `root` 用户运行。Pod 使用 `RuntimeDefault` seccomp，禁止权限提升，移除全部 capabilities，并且不挂载 ServiceAccount Token。
- **首次启动行为**：KubeBlocks 先配置 MongoDB 及其凭据，之后 Web Pod 才能解析密码 Secret。随后应用连接 MongoDB、提供公开营销页面，并通过 `/sign-up` 接受首个自助注册账户。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenStock Web | 200m | 2 | 25Mi | 256Mi | 无 |
| KubeBlocks MongoDB 8.0.4 | 50m | 500m | 51Mi | 512Mi | 1Gi，挂载到 `/data/db` |

2026-12-17 在线上 Sealos 环境中验证了注册、登录、退出、命名列表创建、AAPL 查询、实时 Finnhub 行情与新闻、TradingView 图表、Pod 替换以及 60 秒稳定性窗口。`1` CPU 上限记录了 `36/184` 个受限 CFS 周期（`19.6%`），而最终 `2` CPU 上限在最后一次发布中以 `0.618` 核峰值和 `2/314` 个受限周期（`0.64%`）通过验收。`128Mi` 内存上限在启动期间触发 OOMKilled；`256Mi` 通过了完整流程，在 119 秒测试中内存峰值为 `178.4MiB`，在最终 70 秒采样中为 `170.8MiB`，期间零 OOM、零重启、零就绪状态抖动。

## 为什么在 Sealos 上部署 OpenStock？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，通过一个界面提供 OpenStock 所需的计算、数据库、存储、网络和运维能力：

- **一键部署**：通过一个模板创建 Web Deployment、KubeBlocks MongoDB 集群、凭据、持久化存储声明、Service、Ingress 和 App 入口。
- **托管 HTTPS 访问**：通过自动生成的公网主机名和 TLS 证书发布带认证的浏览器工作流。
- **持久化存储**：在 MongoDB 存储声明中保存账户、会话、自选列表和命名列表，并在 Pod 替换后继续保留。
- **Kubernetes 基础能力**：以健康检查、重启恢复、资源请求与限制以及可见工作负载状态运行应用和数据库。
- **资源卡与按需扩缩容**：当并发研究会话增加时，提高 CPU、内存或 MongoDB 存储。
- **Canvas 运维**：在同一工作区中查看 Pod、日志、事件、集群状态和存储使用量。
- **AI 对话**：无需离开 Sealos 即可检查工作负载状态并获取运维指导。

## 部署指南

1. 打开 [OpenStock 模板](https://sealos.io/products/app-store/openstock)，点击 **Deploy Now**。
2. 保留自动生成的应用名称和主机名，在 `finnhub_api_key` 中填写免费 Finnhub API Key，然后提交部署。支持以英文逗号分隔的 Key 池；MongoDB 凭据和 Better Auth 密钥会自动生成。
3. 典型部署耗时 2-3 分钟。首次镜像拉取和数据库启动可能更久；部署完成后打开 Canvas，查看 Deployment、MongoDB 集群、PVC、Service、Ingress 和 App 入口。
4. 等待 MongoDB 集群进入 `Running`、`data` PVC 进入 `Bound`，且 OpenStock Pod 进入 `1/1 Running` 并保持零重启。
5. 检查 OpenStock 日志，确认出现 `Ready`、`MongoDB Connected`，且没有持续出现 `Invalid API key` 错误。
6. 打开 App 卡片或自动生成的 HTTPS URL，选择 **Create an account** 并完成注册表单。
7. 确认仪表盘加载指数行情和市场新闻，然后打开 **Watchlist**，创建命名列表，添加例如 `AAPL` 的股票代码，并确认该行显示价格和市值数据。
8. 打开 `/stocks/AAPL`，确认行情、公司资料、TradingView 图表、财务信息和技术指标正常加载。
9. 退出后重新登录，替换 Web Pod，并确认会话或重新登录流程、命名列表和股票代码仍然存在。验证完成后删除测试账户、列表和不再使用的部署。

## 登录与访问

访问入口为 `https://<app-host>.<Sealos domain>/`。未登录访客会被重定向到 `/sign-in`。

OpenStock 不预置管理员或默认密码。请通过 `/sign-up` 创建账户：

1. 输入姓名、邮箱地址和密码。实测密码策略要求至少八个字符，并同时包含大写字母、小写字母和数字。
2. 选择国家、投资目标、风险承受能力和偏好行业。这些字段由上游注册 Server Action 要求必填，并用于定制可选的欢迎邮件。
3. 提交 **Create account**。在已验证的部署中，账户立即生效，浏览器会进入 `/dashboard`；邮件发送功能禁用时无需验证邮箱。
4. 打开 **Watchlist**，创建命名列表并添加股票代码，然后返回 **Overview** 或股票页面确认访问正常。
5. 使用账户菜单打开 `/profile` 或选择 **Sign out**。随后可在 `/sign-in` 使用相同邮箱和密码再次登录。

首个账户拥有普通用户权限；OpenStock 不会创建具有特权的站点管理员。只要公网 Ingress 可访问，访客即可自助注册，因此需要限制账户时，请在部署前加入认证代理或允许列表。

密码恢复使用 `/forgot-password`，并将通过 Nodemailer 发送 Better Auth 重置链接。随附模板有意省略 SMTP 凭据，因此重置表单会提示邮件未配置。如需启用密码恢复，请创建包含 `NODEMAILER_EMAIL`、`NODEMAILER_PASSWORD` 和自动生成 `BETTER_AUTH_URL` 的自定义部署，并在依赖该功能前验证外发邮件投递。

## 使用 OpenStock

登录后，**Overview** 提供市场选择器、指数脉搏、领涨股、行情和头条新闻。`/watchlist` 保存已加星标的股票和命名列表。在 Sealos 上验证的命名列表流程创建了 `Sealos QA Final256`，加入 `AAPL`，并在列表表格中显示实时价格和市值。

从搜索或自选列表行打开股票即可进入 `/stocks/<symbol>`。AAPL 验证显示了 Finnhub 行情、市值、日内区间、公司资料、TradingView 高级图表、财务信息、技术指标和股息信息。TradingView 组件由浏览器嵌入，OpenStock Server Actions 则按编译后的数据模式获取并缓存 Finnhub 数据。

随附镜像使用每小时缓存行情。实时行情和价格提醒需要使用 `NEXT_PUBLIC_OPENSTOCK_DATA_MODE=realtime` 构建的自定义镜像、Inngest 签名和事件 Key、指向 `https://<app-host>/api/inngest` 的 Inngest 生产应用，以及可用的 Nodemailer 凭据。欢迎邮件和每周摘要还依赖上游 AI 提供商或 Kit 配置。这些可选组件不在随附 Sealos 模板的处理范围内。

## 数据持久化与 MongoDB

Web 容器不在本地文件系统中保存持久化应用状态。账户、会话、自选记录、命名列表和应用元数据均写入 KubeBlocks MongoDB 集群中的 `openstock` 数据库。在线上测试中替换 Web Pod 后，已认证的浏览器会话、命名列表、AAPL 条目和已加载的价格数据均被保留。

MongoDB 使用一个副本和一个 1Gi ReadWriteOnce 存储声明，并挂载到 `/data/db`。root 密码在 Secret `${{ defaults.app_name }}-mongo-mongodb-account-root` 中自动生成并注入为 `MONGO_PASSWORD`；应用获得完整的内部连接 URI，数据库不会通过公网 Service 暴露。

由于模板使用 `terminationPolicy: Delete`，删除部署也会删除 MongoDB 集群及其存储声明。移除或替换数据卷前请创建逻辑备份。对于更大的数据集，请使用支持卷扩展的 StorageClass 扩展存储声明，或以更大的 MongoDB 存储请求重新部署并恢复备份。

## 扩缩容

此模板将 Web Deployment 和 MongoDB 均固定为单副本。MongoDB 是唯一的有状态组件并使用单个 ReadWriteOnce 卷，模板发布一个 Service 和一个 Ingress。受支持的纵向扩缩容路径是通过 Deployment 资源卡调整资源：每次提高一个 Sealos 资源档位，执行新的滚动发布，然后重复注册或登录、命名列表创建、股票加载、日志检查、OOM 检查以及 60 秒稳定性窗口。

已验证配置使用 `200m` CPU / `25Mi` 内存请求和 `2` CPU / `256Mi` 内存上限。对于更多并发用户或更重的服务端渲染，请先提高 Web 资源，并验证 CPU 限流和内存余量。横向扩展 Web 需要更高容量的 MongoDB 拓扑，并需要主动修改固定副本数注解；随附单副本模板未配置该拓扑。部署多个独立实例是分离无需共享账户的工作负载时最简单的方式。

MongoDB 初始提供 1Gi 数据存储声明。请在 Canvas 中监控 PVC 使用量，只保留所需账户和列表，并在存储声明写满前扩展存储。更大的数据库拓扑应使用复制的 KubeBlocks 配置并验证故障切换，避免多个副本共享一个 ReadWriteOnce 卷。

## 故障排查

### Web Pod 等待缺失的 MongoDB Secret

Deployment 引用 `${{ defaults.app_name }}-mongo-mongodb-account-root`，该 Secret 由 KubeBlocks 在数据库配置过程中创建。如果 Pod 报告 `CreateContainerConfigError` 或 `secret not found`，请先检查数据库集群和事件：

```bash
kubectl get cluster,pvc,pod,secret -n <namespace> | grep <app-name>
kubectl describe cluster <app-name>-mongo -n <namespace>
kubectl get events -n <namespace> --sort-by=.lastTimestamp
```

等待 MongoDB 集群进入 `Running`、其 `data` PVC 进入 `Bound`，并确认 root Secret 已出现。在数据库就绪前只重启 Web Pod 无法创建缺失的凭据。

### 行情显示 HTTP 401 或没有近期新闻

`401 Invalid API key` 表示 `FINNHUB_API_KEY` 为空、过期、有误或受到速率限制。请从 [Finnhub](https://finnhub.io/dashboard) 获取新 Key 并替换。模板支持以英文逗号分隔的多个 Key，应用会在 Finnhub 返回 HTTP `429` 时轮换它们。

Finnhub 请求在五秒后超时。在验证过程中，一次 `/news` 超时触发了短时内存故障冷却，导致近期新闻暂不显示，同时行情和自选列表保持正常。冷却期结束后，刷新即可恢复真实头条。请检查 Pod 日志中的 `Error fetching quote` 或 `getNews error`，确认集群能够访问 `finnhub.io`，并使用有效 Key 重试。

### Pod 被 OOMKilled 或运行缓慢

`128Mi` 上限在启动期间触发了 OOMKilled。`1` CPU 上限在验收流程中记录了 `19.6%` 的 CFS 限流。低负载场景请保留已验证的 `2` CPU / `256Mi` 上限，并在并发用户或渲染负载增加时提高资源。

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> --tail=300
kubectl top pod -n <namespace> <app-pod>
```

在容器状态中确认 OOM 状态，随后提高一个 Sealos 内存档位并重复新的滚动发布。请勿将内存上限降到 `256Mi` 以下。

### 邮件、密码重置或价格提醒不可用

日志会显示缺少 `NODEMAILER_EMAIL` 和 `NODEMAILER_PASSWORD`，注册过程可能记录 Inngest 事件 Key 警告。这在使用随附缓存镜像时属于预期情况：邮件发送和 Inngest 后台任务尚未配置。账户仍可用于登录、行情、新闻、自选列表和命名列表。

密码重置需要 Nodemailer 凭据。邮件价格提醒还需要自定义实时构建、两个 Inngest Key，以及为 `/api/inngest` 注册的 Inngest 应用。请将上述值加入自定义部署；修改 `NEXT_PUBLIC_OPENSTOCK_DATA_MODE` 时需要重新构建镜像。

### 日志显示 Next.js 流式处理 TypeError

已验证的版本偶尔会在启动或页面渲染期间记录 `controller[kState].transformAlgorithm is not a function`。即便出现该警告，页面、登录、自选列表、行情、新闻和 Pod 替换仍保持可用，且符合零重启状态。如果反复出现该错误并伴随页面失败，请将其作为应用问题报告给上游；单次警告且没有用户可见故障不会影响验收。

### 公网访客可以创建账户

OpenStock 不提供内置管理员审批或邀请门禁。任何能够访问 `/sign-up` 的访客都可以创建普通账户。在保存私有自选列表前，请使用认证代理、NetworkPolicy 或工作区级访问控制限制 Ingress。

### 获取帮助

- [OpenStock 自托管文档](https://github.com/Open-Dev-Society/OpenStock#self-hosting)
- [OpenStock Issues](https://github.com/Open-Dev-Society/OpenStock/issues)
- [Finnhub API 文档](https://finnhub.io/docs/api)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

OpenStock 使用 [GNU Affero General Public License v3.0](https://github.com/Open-Dev-Society/OpenStock/blob/86506cf5520ca628f010e645703cd24f4c176d71/LICENSE) 分发。修改应用并通过网络提供服务的运营者应审查 AGPL 的源码提供义务。此 Sealos 模板遵循 templates 仓库许可证。
