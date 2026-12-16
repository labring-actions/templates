# 在 Sealos 上部署和托管 Inkvoice

Inkvoice 是面向自由职业者和小型团队的自托管开票应用，支持发票、报价、定期账单、费用、多币种报表、在线支付集成和单文件 SQLite 存储。本 Sealos 模板以单副本 StatefulSet 运行固定摘要的官方 Inkvoice v0.6.1 镜像，提供公网 HTTPS、持久化存储、必填 Owner 凭据，以及经过实测的低负载资源配置。

![Inkvoice 官网预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/inkvoice/website-screenshot.webp)

## 关于 Inkvoice 托管

Inkvoice 将 Bun 与 Hono 后端和内嵌 React 网页界面合并在端口 `3000` 的单个容器中。同一进程提供浏览器应用、REST API、公开发票页面和 `/health` 探针，并将全部应用状态保存在 `/app/data/invoice.db` 的单个 SQLite 数据库中。产品包含引导流程、仪表盘、客户、产品、发票、报价、定期发票、贷项通知单、费用、税务、模板、报表、CSV 导出、多用户角色、API 令牌和五种界面语言。

本 Sealos 模板创建一个单副本 StatefulSet、一个 ClusterIP Service、一个根路径 TLS Ingress、一个 Sealos App 入口，以及挂载到 `/app/data` 的 1Gi ReadWriteOnce 卷。模板要求填写 `admin_username` 和 `admin_password` 输入，在首次创建数据库时初始化 Owner 账号；生成 64 个字符的 `JWT_SECRET`，将 `PUBLIC_BASE_URL` 设为生成的公网 HTTPS 源地址，并启用安全 Cookie 与 HSTS。

模板提供核心开票服务与 SQLite 存储。SMTP 邮件投递、Stripe 或 PayPal 支付、OIDC 单点登录、PEPPOL 传输、出站 webhook 以及外部 HTML 转 PDF 渲染器属于 Inkvoice 可选集成，需要单独配置环境变量、凭据和出站网络访问后启用。模板运行环境未部署外部数据库、Redis 缓存、对象存储桶、SMTP 服务器或 PDF 渲染器。

## 常见使用场景

- **自由职业与小微企业开票**：开具编号发票、报价、定期发票和贷项通知单，并将业务记录保存在自有基础设施中。
- **客户与产品管理**：维护客户联系和税务信息、可复用产品与服务目录、计价单位、标签以及多币种记录。
- **税务与会计报表**：跟踪收入、未结余额、账龄、税务、付款和费用，并向会计导出 CSV 文件或会计报表。
- **客户收款流程**：发布只读发票链接、手动登记付款，并在提供网关凭据后启用 Stripe 或 PayPal 结账。
- **私有化多人协作**：为 Owner、Admin、Accountant、Viewer 与 ExternalAccountant 分配发票、客户、设置和导出的细粒度权限。

## Inkvoice 托管依赖

部署后的工作负载包含一个 StatefulSet、一个 ClusterIP Service、一个 TLS Ingress、一个 App 入口和一个 1Gi 持久卷。容器镜像自包含 Bun `1.4.5`、Hono 后端、已构建 React 前端、内置发票 HTML 模板与 `bun:sqlite`。Pod 不挂载 ServiceAccount 令牌，也不需要 Kubernetes API 权限。

公网浏览器访问使用由 `app_host` 与 Sealos 云域名组合生成的 HTTPS 主机名。核心开票、登录、数据库写入、报表和备份均在 Pod 内本地完成。可选更新检查、邮件投递、支付 webhook、OIDC 发现、PEPPOL 发送、汇率查询和外部集成需要出站 HTTPS 访问及其自身配置。本模板不提供 SMTP 服务器、支付网关、OIDC 提供方或 Gotenberg/Browserless 渲染器。

### 部署依赖

- [Inkvoice 官方网站](https://inkvoice.app) - 产品概览、托管与自托管方案以及移动应用入口
- [Inkvoice 文档](https://docs.inkvoice.app) - 入门、部署、配置、API、功能特性与运维指南
- [Inkvoice 部署指南](https://docs.inkvoice.app/guide/deployment) - Docker、反向代理、备份与升级说明
- [Inkvoice 配置参考](https://docs.inkvoice.app/guide/configuration) - 环境变量、SMTP、支付、OIDC、PDF 渲染与安全设置
- [Inkvoice 入门指南](https://docs.inkvoice.app/guide/getting-started) - 首次启动设置与初始环境变量
- [官方 Docker Compose 配置](https://github.com/pigontech/inkvoice/blob/v0.6.1/docker-compose.yml) - 参考容器运行时、`/app/data` 卷、必需密钥与可选服务
- [Inkvoice 架构概览](https://github.com/pigontech/inkvoice/blob/v0.6.1/docs/ARCHITECTURE.md) - Bun、Hono、SQLite、React SPA、API 布局与备份模型
- [Inkvoice 官方容器镜像](https://github.com/pigontech/inkvoice/pkgs/container/inkvoice) - 多架构 `ghcr.io/pigontech/inkvoice` 镜像
- [Inkvoice GitHub 仓库](https://github.com/pigontech/inkvoice) - 源代码、发布版本、Issue 与项目文档
- [Inkvoice v0.6.1 README](https://github.com/pigontech/inkvoice/blob/v0.6.1/README.md) - 功能概览、快速开始与社区链接
- [Inkvoice GitHub Issues](https://github.com/pigontech/inkvoice/issues) - 上游缺陷报告与社区支持
- [Sealos 文档](https://sealos.io/docs) - Kubernetes、持久化存储、公网访问、Canvas 与资源管理指南

## 实现细节

**架构组件：**

- **Template CR（`Template/inkvoice`）**：定义 Inkvoice 元数据、中英文说明、`https://inkvoice.app` 网址、GitHub 仓库、图标、官网截图、README 链接、`tool` 与 `backend` 分类、生成默认值以及必填部署输入。
- **Inkvoice StatefulSet（`${{ defaults.app_name }}`）**：单副本，`revisionHistoryLimit: 1`，`serviceName: ${{ defaults.app_name }}`，Launchpad 最小与最大副本注解固定为 `1`。Pod 禁用 ServiceAccount 令牌挂载，以 UID/GID `1000:1000` 与 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch` 运行，启用 `RuntimeDefault` seccomp，阻止权限提升，移除全部 Linux capabilities，并将 `vn-appvn-data` 挂载到 `/app/data`。
- **Inkvoice 主容器（`${{ defaults.app_name }}`）**：运行固定摘要的官方 v0.6.1 镜像，并暴露名为 `http` 的 `3000/tcp` 端口。Bun 运行 Hono 服务端，提供 `/api/v1/*`、`/health`、公开发票页面与已构建 React 单页应用。SQLite 将用户、设置、客户、产品、发票、明细、付款、费用、模板、插件与活动日志保存在 `/app/data/invoice.db`。
- **持久化卷（`vn-appvn-data`）**：存储类为 `openebs-backup` 的 1Gi ReadWriteOnce 卷声明，带有 `path: /app/data` 注解并挂载到 `/app/data`。它保存 `invoice.db`、SQLite WAL/SHM 文件以及 Inkvoice 自动创建的迁移前数据库备份。替换或扩容卷声明时请先停止工作负载并准备已验证的备份。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service，暴露 `80/tcp` 并转发到主容器的 `http` 端口 `3000/tcp`，带有匹配的 `app` 与 `cloud.sealos.io/app-deploy-manager` 标签。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，启用 HTTP 到 HTTPS 重定向，将 `/` 路由到端口 `80` 的应用 Service，允许 `32m` 请求体，将请求头与代理缓冲区扩大到 `64k`，配置 `300` 秒读写超时，关闭代理缓冲，并为常见脚本、样式和图片资源设置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：`app.sealos.io/v1` 链接，使用 Inkvoice 名称与图标，从 Launchpad 与 Desktop 打开生成的 HTTPS 地址。
- **运行时资源清单**：模板输出 Template CR、StatefulSet、Service、Ingress 与 App 资源。模板运行环境未创建独立数据库 Cluster、Redis、ObjectStorageBucket、ConfigMap、Secret、Job 或 sidecar 容器。

**配置：**

- **镜像**：`ghcr.io/pigontech/inkvoice:0.6.1@sha256:5ed2fedecbcb6a5446b5464604a1aac7824fad70e81b1d3b5ab9196cbf685a13`，固定为官方多架构 v0.6.1 镜像摘要，`imagePullPolicy: IfNotPresent`。
- **生成默认值**：`app_name` 与 `app_host` 采用 `inkvoice-<random(8)>` 模式；`jwt_secret` 生成 64 个随机字符并注入 `JWT_SECRET`。恢复和升级时请保留 `jwt_secret`；更改该值会使现有浏览器会话失效。
- **必填部署输入**：`admin_username` 映射到 `ADMIN_USER`，`admin_password` 映射到 `ADMIN_PASS`。两项均为没有默认值的必填字符串。空数据库首次启动时，Inkvoice 使用这两个值创建 Owner 账号。密码必须非空且不能使用被拒绝的默认值 `changeme`；使用至少 12 个字符可与应用后续修改密码和创建用户的规则保持一致。数据库已有 Owner 后，后续启动会忽略这两个变量。
- **公网源地址与 TLS**：`PUBLIC_BASE_URL` 设为 `https://<app_host>.<Sealos 域名>`，让邮件中的链接、发票分享地址、密码重置链接与支付返回地址使用生成的 HTTPS 源地址。模板同时设置 `COOKIE_SECURE=true`、`ENABLE_HSTS=true` 和 `TRUST_PROXY=private` 以适配 Sealos 反向代理。
- **运行时环境**：`NODE_ENV=production`、`HOST=0.0.0.0`、`PORT=3000`、`DATABASE_PATH=/app/data/invoice.db` 和 `DEMO_MODE=false`。公开注册与演示凭据保持关闭，线上验证确认 `/api/v1/public/config` 返回 `demo_mode=false` 与 `oidc_enabled=false`。
- **认证与会话**：成员权限基于 Owner、Admin、Accountant、Viewer 和 ExternalAccountant 角色。登录会设置 `HttpOnly`、`Secure`、`SameSite=Strict` 的 JWT Cookie，默认会话有效期为 1 小时。失败登录默认按客户端地址限流为每 15 分钟窗口 5 次。模板线上验证确认登录、`/api/v1/auth/me`、登出、重新登录以及 Pod 替换后会话保持均正常。
- **持久化与备份**：全部持久化应用状态位于 `/app/data`，活动数据库为 `/app/data/invoice.db`。应用在 **Settings → Data** 中提供仅 Owner 可用的备份控制，以及已认证端点 `/api/v1/export/sqlite` 和 `/api/v1/export/backup`。SQLite 下载使用 `VACUUM INTO` 生成一致的在线快照；JSON 导出适合检查数据与部分迁移。
- **健康探针**：容器端口 `3000` 的 `GET /health` 检查 SQLite 连接、调度器状态与核心应用就绪情况。startup 探针使用 5 秒周期、5 秒超时和失败阈值 `60`；readiness 使用 10 秒周期、5 秒超时和失败阈值 `6`；liveness 使用 30 秒周期、5 秒超时和失败阈值 `3`。
- **安全上下文**：容器以非 root UID/GID `1000:1000` 运行，启用 `fsGroup: 1000`、`RuntimeDefault` seccomp、`allowPrivilegeEscalation: false`，移除全部 Linux capabilities，并设置 `automountServiceAccountToken: false`。官方镜像中的 `bun` 用户拥有 `/app/data`。
- **Ingress 与请求限制**：Ingress 允许最大 `32m` 请求体，使用 64k 客户端与代理缓冲区，并设置 300 秒代理读写超时。应用内部 API 请求体默认限制为 10MiB，费用收据 multipart 上传允许 11MiB。
- **可选集成**：SMTP 邮件、Stripe 与 PayPal 结账、OIDC 登录、PEPPOL 传输、出站 webhook 以及通过 Gotenberg 或 Browserless 渲染 PDF 需要额外环境变量或设置，并需要出站网络访问。默认模板保持核心开票与 SQLite 功能自包含，线上验证状态为 `demo_mode=false`、`oidc_enabled=false`。
- **启动与升级**：Inkvoice 启动时自动执行待处理的 SQLite 迁移并记录迁移完成日志。更改镜像前请备份 `/app/data` 或下载 SQLite 快照。恢复现有实例时保持 `jwt_secret` 不变。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Inkvoice 主容器 | 100m | 1 | 12Mi | 128Mi | `/app/data` 使用 1Gi |

2026-12-16 的 Sealos 线上验证冷启动 StatefulSet，并执行登录、已认证资料查询、客户创建、产品创建、发票创建、列表查询和仪表盘查询，随后观察 60 秒稳定性窗口。`500m` CPU 限制在 `128Mi` 内存下冷启动峰值达到 `0.490` 核，CFS 节流 `2.71%`，未满足 30% 余量要求。`1` CPU / `128Mi` 档位通过验证，峰值为 `0.326` 核，CFS 节流 `0.29%`（`2/692` 周期），峰值内存 `53.9Mi`，7 秒进入 Ready，OOM kill、重启与就绪抖动均为 0。请求值按 Sealos 阶梯映射为 `100m` CPU 与 `12Mi` 内存。

## 为什么在 Sealos 上部署 Inkvoice？

- **一键部署完整开票栈**：通过单个模板创建 StatefulSet、持久卷、Service、TLS Ingress、App 入口、必填 Owner 凭据与运行时密钥。
- **托管公网 HTTPS**：为网页应用、发票链接和 API 提供 Sealos 主机名与证书，并自动对齐 `PUBLIC_BASE_URL`、安全 Cookie 与 HSTS。
- **持久化 SQLite 存储**：将发票、客户、产品、付款、报表、设置与用户保存在 Kubernetes 持久卷上的 `/app/data/invoice.db`。
- **经过验证的低负载配置**：从请求 `100m / 12Mi` 与限制 `1 CPU / 128Mi` 开始，覆盖冷启动、已认证写入和 60 秒稳定性实测。
- **按需使用资源**：随着发票规模与团队增长，通过 Sealos 资源卡调整 CPU、内存和存储。
- **Kubernetes 原生运维**：在 Sealos Canvas 中检查 StatefulSet、Pod、PVC、Service、Ingress、日志、探针、事件与资源用量。
- **Canvas 与 AI 对话**：在工作区中监控负载健康与存储消耗，并使用 Sealos AI 对话获取运维指导。
- **安全导向默认配置**：以非 root 运行并移除 capabilities，启用 seccomp，关闭 ServiceAccount 令牌挂载，使用固定摘要镜像、必填初始化凭据、TLS 终止、安全 Cookie 与 HSTS。
- **内置备份与恢复**：在 Owner 界面下载一致的 SQLite 快照或 JSON 导出，并可在无需外部工具的情况下恢复 SQLite 备份。
- **可扩展的应用能力**：在工作流需要时启用邮件、在线支付、OIDC、电子发票、插件、API 令牌与多用户角色。

## 部署指南

1. 打开 [Inkvoice 模板](https://sealos.io/products/app-store/inkvoice)并点击 **Deploy Now**（立即部署）。
2. 填写非空 `admin_username` 与强 `admin_password`，用于创建首个 Owner 账号。确认生成的 `app_name`、`app_host` 和 64 字符 `jwt_secret` 后提交部署。请将 Owner 凭据保存到密码管理器。
3. 典型部署在 2-3 分钟内完成。首次镜像拉取可能更久；部署后打开 Canvas 监控 StatefulSet、Pod、PVC、Service、Ingress、日志与资源卡。
4. 等待 Inkvoice Pod 显示 `1/1 Running`、`vn-appvn-data` PVC 显示 `Bound`，并确认重启次数保持为 0。
5. 打开 Canvas 检查 Inkvoice 容器日志中的数据库迁移完成记录、`Schema migrations up to date`、`Admin user created` 以及端口 `3000` 的 `Server running`。
6. 从 Launchpad 打开 App URL 或访问 `https://<app-host>.<Sealos 域名>/login`，使用部署时填写的 `admin_username` 和 `admin_password` 登录。
7. 在全新数据库上完成或跳过 `/onboarding`，然后确认仪表盘正常加载。线上验证使用 **Skip setup** 并成功进入仪表盘。
8. 创建测试客户，添加带价格的产品或服务，再创建包含明细行的草稿发票。确认计算后的总额出现在发票列表与仪表盘中。
9. 打开 **Settings → Data** 下载 SQLite 快照，然后退出并重新登录，验证 Owner 账号与会话流程。
10. 在将实例用于生产开票前，检查 Pod 日志、PVC 用量、资源卡、`/health` 与备份文件。

## 登录与首次访问

公网登录入口为 `https://<app-host>.<Sealos 域名>/login`。Inkvoice 要求部署者在 Sealos 部署表单中填写 `admin_username` 和 `admin_password`。模板没有默认 Owner 密码，也不提供公开的首用户注册页面。在空 SQLite 数据库首次启动时，Inkvoice 使用 `ADMIN_USER` 与 `ADMIN_PASS` 创建 Owner 账号；后续启动会忽略这两个环境变量。

首次登录步骤：

1. 打开 Sealos App 链接或 `https://<app-host>.<Sealos 域名>/login`。
2. 使用部署时填写的完整 `admin_username` 与 `admin_password` 登录。
3. 出现引导时填写业务信息，或选择 **Skip setup** 直接进入仪表盘。
4. 打开 **Customers** 创建客户记录，再打开 **Products** 添加带单价的服务。
5. 打开 **Invoices** 创建包含至少一条明细的草稿发票，并核实小计、税额和总额。
6. 打开账号菜单并选择 **Logout**，再次登录确认凭据保持有效。

### 密码恢复与用户管理

初始 Owner 可在 **Users** 中管理其他用户和角色。新用户和密码修改要求至少 12 个字符。Owner 或 Admin 可为其他用户设置新密码；修改后会退出该用户现有的浏览器和设备会话。

由于本模板不包含 SMTP 服务器，在模板外配置邮件投递前，**Forgot password?** 邮件流程保持不可用。全新部署无法通过复用 `admin_password` 恢复被锁定的 Owner，因为 Inkvoice 在 Owner 创建完成后会忽略该变量。若需由运维执行恢复，请先下载 SQLite 备份或复制 `/app/data/invoice.db*`，停止 StatefulSet，从 PVC 中移除现有数据库文件，然后用新的 `admin_username` 与 `admin_password` 重新部署。该操作会创建新的空数据库和 Owner 账号，原备份可保留旧记录。

## 使用 Inkvoice

- **引导与仪表盘**：登录后，全新数据库会显示 `/onboarding`。完成或跳过引导后进入仪表盘，查看收入、未结余额、发票数、客户数、活动流与最近发票。线上验证确认了跳过引导流程与仪表盘查询。
- **客户与产品**：为客户填写联系、地址、税务、币种、语言与标签字段；为产品或服务设置价格、单位、分类与描述。线上浏览器验证创建了客户与带价格产品，线上 API 验证重复了这两个动作。
- **发票与报价**：创建包含明细行、数量、单价、税项、折扣、到期日、付款条款、备注、标签与多币种的发票。Inkvoice 支持草稿流程、发票发布、报价、定期发票、贷项通知单和发票历史导入。线上验证通过浏览器与 API 均创建了草稿发票并核对了计算总额。
- **付款、费用与报表**：登记手动付款、管理带收据的费用，并查看收入、税务、账龄与未结余额报表。发票、客户、产品和会计工作流均支持 CSV 导出。在线 Stripe 与 PayPal 结账需要外部网关凭据和 webhook。
- **模板与 PDF 输出**：使用 Mustache HTML 模板自定义发票外观，并通过浏览器打印生成 PDF。配置 `PDF_RENDERER_URL` 后，可选外部 Gotenberg 或 Browserless 服务可提供直接 PDF 下载和邮件附件。
- **用户、角色与 API 访问**：Owner 管理用户与权限；Owner 与 Admin 管理设置和 webhook。在 **Settings → API and webhooks** 中创建限定范围的长效 API 令牌，并以 `Authorization: Bearer ink_...` 调用集成接口。
- **备份与恢复**：Owner 可打开 **Settings → Data → Backup**，选择 **Download SQLite** 下载一致且可恢复的快照，或选择 **Download JSON** 用于检查。同一标签页提供 **Restore from backup**，并将被替换的数据库保留在磁盘上作为恢复副本。对应 API 为 `GET /api/v1/export/sqlite` 与 `GET /api/v1/export/backup`。
- **Pod 替换后的持久化**：PVC 在 Pod 重启后保留 Owner 账号、客户、产品和发票。线上验证删除 Pod 并等待新 Pod 进入 Ready，确认登录状态、客户、产品和草稿发票保持可用。
- **健康与 API 行为**：`GET /health` 返回 HTTP `200`，`/api/v1/public/config` 返回 HTTP `200` 并报告 `demo_mode=false`、`oidc_enabled=false`，已认证的不存在 API 路由返回 HTTP `404` 与 JSON `{"success":false,"error":"Not found"}`。容器日志显示迁移完成、管理员创建、调度器与 worker 启动，且没有持续错误。
- **日志与诊断**：Inkvoice 向标准输出写入结构化 JSON 请求与生命周期日志。在登录、写入、Pod 替换和升级后，可通过 Canvas 或 `kubectl logs` 检查日志。

## 扩缩容

请将 Inkvoice StatefulSet 保持为单个副本。SQLite 作为本地单文件运行在 ReadWriteOnce 卷上，Bun 进程独占数据库连接、迁移、定时任务和事务写入。模板将 Launchpad 最小与最大副本固定为 `1`，并让 `serviceName`、Service 与 Ingress 绑定到同一工作负载。横向扩展需要共享外部数据库架构，本模板不部署该架构；请通过纵向 Pod 扩容与存储扩展满足增长需求。

请通过 StatefulSet 资源卡调整 CPU 与内存。经过验证的起始配置为请求 `100m` CPU、`12Mi` 内存，限制 `1` CPU、`128Mi` 内存。线上验证中，`500m` CPU 档位冷启动达到 `0.490` 核，未满足 30% 余量阈值；`1` CPU 档位峰值为 `0.326` 核，CFS 节流 `0.29%`，峰值内存 `53.9Mi`，OOM kill、重启与就绪抖动均为 0。面对更大的客户列表、报表、插件或并发用户时，请按 Sealos 资源阶梯逐档提高 CPU 与内存。每次调整后执行全新发布，并验证冷启动、登录、客户/产品/发票写入、`/health`、日志、OOM 计数以及至少 60 秒稳定性。

初始 `/app/data` 声明为 1Gi。随着客户、发票、附件、费用和迁移备份增长，请使用支持在线扩展的存储类扩容声明；也可以停止 StatefulSet、创建更大的替代声明、恢复 SQLite 快照与 `/app/data` 内容，再以单副本重新启动。调整容量或恢复前，请通过 **Settings → Data → Backup** 下载经过验证的 SQLite 备份。备份时请同时保留 `jwt_secret`，确保恢复后的会话与配置保持兼容。

## 故障排查

### Pod 保持 Pending、显示 `0/1` 或持续重启

请检查 Pod 事件、PVC 状态、镜像拉取状态、资源限制和容器日志：

```bash
kubectl get pod,pvc,svc,ingress -n <namespace> | grep <app-name>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300
```

确认 `vn-appvn-data` PVC 为 `Bound`、镜像摘要拉取成功，并确认 Pod 内端口 `3000` 的 `/health` 正常响应。日志出现 `FATAL: JWT_SECRET` 说明运行时密钥缺失或长度不足；模板会生成 64 字符值，如该变量被手动移除，请重新应用最终模板。数据库路径或权限错误通常来自卷挂载或 `fsGroup` 设置；请保持工作负载以 UID/GID `1000:1000` 运行，并保持 `/app/data` 挂载路径。

### 登录失败、HTTP 下 Cookie 失效或 Owner 密码被拒绝

请使用生成的 HTTPS URL 访问 `/login`。`COOKIE_SECURE=true` 表示浏览器仅通过 HTTPS 发送会话 Cookie，`PUBLIC_BASE_URL` 必须与公网主机名一致。请检查 Pod 与应用日志中的认证错误：

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'auth|login|admin|error'
curl -i 'https://<app-host>.<Sealos 域名>/health'
```

空数据库首次启动时，`ADMIN_USER` 与 `ADMIN_PASS` 会创建 Owner。密码不能为空，也不能等于 `changeme`。数据库一旦存在，在部署表单中更改 `admin_password` 不会更新现有 Owner 密码。15 分钟内连续 5 次失败后，登录限流器会阻止该客户端地址继续尝试；请等待窗口结束或移除被阻止的来源后重试。确认账号创建后 `jwt_secret` 保持不变。

### Owner 被锁定或密码重置邮件不可用

本模板未配置 SMTP 服务器，因此 `/forgot-password` 无法投递重置邮件，登录页可能不显示相关入口。若存在其他 Owner 或 Admin 账号，可在 **Users** 中为其设置至少 12 个字符的新密码。若唯一 Owner 被锁定，可恢复包含已知密码的早期 SQLite 快照，或执行运维重置：

1. 从现有会话下载最新 SQLite 备份，或在停止 StatefulSet 后将 `/app/data/invoice.db*` 复制出 PV。
2. 将 StatefulSet 缩容到 0，并将备份保存在安全位置。
3. 从挂载的 `/app/data` 卷中移除现有 `invoice.db`、`invoice.db-wal` 与 `invoice.db-shm` 文件。
4. 使用所需的 `admin_username` 与 `admin_password` 重新部署，让 Inkvoice 创建全新数据库与 Owner。
5. 登录后通过 SQLite 备份、JSON 导出或 CSV 导入恢复所需记录。

### CPU 节流、`OOMKilled` 或冷启动缓慢

请检查实时 CPU 与内存用量、重启原因和 cgroup 计数器：

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/memory.events
```

经过验证的最终档位为限制 `1` CPU、`128Mi` 内存，请求 `100m` CPU、`12Mi` 内存。`500m` 限制在冷启动期间达到 `0.490` 核峰值，未满足 70% 用量上限要求；请至少保留 `1` CPU，除非后续工作负载实测显示持续峰值更低。若重新调度或更高活动触发 `OOMKilled`，请将内存提升到下一个 Sealos 阶梯档位（`256Mi`），触发全新发布，并重复登录、写入动作、日志检查与 60 秒稳定性验证。

### Pod 替换、重新部署或卷声明变更后数据消失

请确认 PVC 保持 Bound，且容器将其挂载到 `/app/data`：

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -lah /app/data
```

Inkvoice 将 `/app/data/invoice.db` 保存在 StatefulSet 卷声明上。删除 StatefulSet PVC、更改挂载路径或使用全新卷都会生成空数据库。升级和调整存储前请下载 SQLite 快照。恢复时保持 `jwt_secret` 不变，以保持现有会话有效；更改 `jwt_secret` 会使用户退出登录。

### 新镜像出现数据库结构或迁移错误

Inkvoice 会自动执行数据库结构迁移，并在迁移前写入备份。重试前请检查启动日志与数据库状态：

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300 | grep -i -E 'migration|schema|database|backup|error'
ls -lah /app/data
```

若旧镜像拒绝较新的 SQLite 数据库结构，请重新部署较新的固定镜像，或停止工作负载并从 `/app/data` 恢复升级前的 SQLite 备份。回滚时请保持相同的 `jwt_secret`。受控升级流程包括下载 SQLite 快照、更新镜像摘要、监控发布进度，并验证 `/health`、登录、发票创建以及 Pod 替换后的持久化。

### 可选邮件、支付、SSO 或 PDF 功能未出现

Inkvoice 会在配置相应依赖前保持这些能力关闭。SMTP 需要 `SMTP_HOST`、`SMTP_PORT`、发件人凭据和可达的邮件服务器。Stripe 与 PayPal 需要网关密钥和 webhook 密钥/ID。OIDC 需要发放方 URL、客户端 ID、客户端密钥和公网回调 URL。直接生成 PDF 文件需要 `PDF_RENDERER_URL` 指向可达的 Gotenberg 或 Browserless 服务。请验证 Pod 的出站 HTTPS、确认 `PUBLIC_BASE_URL` 与公网源地址一致，并在修改环境变量后重启工作负载。线上验证确认默认部署的 `demo_mode=false` 与 `oidc_enabled=false`。

### 获取帮助

- [Inkvoice 部署指南](https://docs.inkvoice.app/guide/deployment)
- [Inkvoice 配置参考](https://docs.inkvoice.app/guide/configuration)
- [Inkvoice 架构概览](https://github.com/pigontech/inkvoice/blob/v0.6.1/docs/ARCHITECTURE.md)
- [Inkvoice GitHub Issues](https://github.com/pigontech/inkvoice/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Inkvoice 使用 [MIT 许可证](https://github.com/pigontech/inkvoice/blob/v0.6.1/LICENSE)发布。复制、修改或再分发应用前，请检查上游许可证与商标政策。
