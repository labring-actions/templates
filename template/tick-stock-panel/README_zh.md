# 在 Sealos 上部署和托管 Tick Stock Panel

Tick Stock Panel 是一个自托管的 A 股量化研究工作台，覆盖行情数据、选股、因子研究、策略回测、盘中监控、模拟盘和可选的 AI 辅助分析。

![Tick Stock Panel 量化研究工作台](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/tick-stock-panel/website-screenshot.webp)

## 关于 Tick Stock Panel 托管

Tick Stock Panel 将浏览器工作台、FastAPI 后端、行情数据管道、策略引擎、Tivelo Data 和 Tivelo Backtest 集成在同一个容器镜像中。行情历史、策略、因子、偏好和账户状态都保存在本地持久卷中。默认 TickFlow 免费通道支持历史日 K，无需 API Key；实时行情、分钟 K、盘口深度和财务报表需要 TickFlow 订阅或其他数据源。

这个模板运行一个 StatefulSet，并在 `/app/data` 挂载 1Gi 持久卷。Service 把 `80` 端口转发到应用的 `3018` 端口，Ingress 提供生成的 HTTPS 地址和 `32m` 请求体上限，便于导入研究与扩展包。核心工作台无需外部数据库、缓存或对象存储。

首次启动时，模板使用必填输入 `auth_password`，将 PBKDF2 哈希写入 `/app/data/user_data/auth.json`。登录后会进入五步初始化向导，了解研究工作流、验证数据源能力，并启动第一次全市场日 K 同步。

## 常见使用场景

- **A 股策略研究**：创建或导入日线、分钟策略，在本地股票池中筛选并比较候选方案。
- **因子与信号验证**：创建因子和自定义信号，检查因子表现以及它们对回测交易的影响。
- **历史回测**：通过 Tivelo Backtest 设置区间、费用、滑点、仓位和风控假设，保留有价值的候选方案用于对比。
- **盘中监控**：配置价格、信号和策略告警，用于盘中观察和模拟交易流程。
- **私有量化工作台**：把策略源码、研究数据、API Key 和偏好保存在自托管实例中。

## Tick Stock Panel 托管依赖

模板包含应用 StatefulSet、1Gi ReadWriteOnce 数据卷、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。工作台、初始化向导和图表需要现代浏览器。

集群需要访问 GitHub Container Registry 以拉取固定镜像。行情请求只会流向已配置的数据源。TickFlow 可以免费使用历史日 K；Fuyao 和 TdxQuant 是可提供额外能力的可选数据源。配置兼容的模型服务后，可以启用 AI 辅助。

### 部署依赖

- [Tick Stock Panel 官方网站](https://tsp.shy313.com/) - 产品介绍、下载、用户手册和项目文档
- [Tick Stock Panel 使用手册](https://tsp.shy313.com/manual) - 工作台、数据、策略、回测和监控说明
- [GitHub 仓库](https://github.com/shy3130/tick-stock-panel) - 源代码、版本发布和问题跟踪
- [部署指南](https://github.com/shy3130/tick-stock-panel/blob/main/docs/deployment.md) - Docker、Compose、开发、升级和低配置运行说明
- [容器镜像](https://github.com/shy3130/tick-stock-panel/pkgs/container/tick-stock-panel) - 模板使用的 Tick Stock Panel 已发布镜像
- [TickFlow 定价](https://tickflow.org/pricing/) - 默认行情源的订阅档位与能力矩阵
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维文档

## 实现细节

**架构组件：**

- **Tick Stock Panel StatefulSet**：一个副本运行 `ghcr.io/shy3130/tick-stock-panel:v0.4.3`，在 `3018` 端口提供 Web 前端、FastAPI API、调度器、数据管道、策略服务、Tivelo Data 和 Tivelo Backtest。
- **持久研究卷**：一个 1Gi ReadWriteOnce 卷挂载到 `/app/data`，保存日 K 与 enriched Parquet、本地元数据、认证、偏好、策略、因子、信号、监控规则、已安装扩展、API Key 和研究产物。
- **Service**：ClusterIP Service 监听 `80` 端口，转发到容器的 `http` 端口 `3018`。
- **Ingress**：为生成的 Sealos 域名提供根路径 HTTPS，配置 `32m` 请求体上限、300 秒代理超时、更大的请求缓冲区和静态资源缓存。
- **App 入口**：从 Sealos 桌面打开生成的 Tick Stock Panel 地址。
- **密码输入**：必填输入 `auth_password` 在首次启动时初始化单工作台密码。
- **内部计算服务**：数据管道、指标缓存、策略运行器、回测引擎、优化器、选股器、监控循环和模拟盘服务都在同一个 Pod 内运行，并共享挂载的工作区。

**配置：**

- **镜像**：`ghcr.io/shy3130/tick-stock-panel:v0.4.3`
- **端口**：应用端口 `3018`，Service 端口 `80`，Ingress 在生成域名上提供 HTTPS
- **公网路由**：`https://<生成域名>/`，以及由同一应用提供的 `/login`、`/onboarding`、`/data`、`/screener`、`/factors`、`/backtest` 等工作台路由
- **服务参数**：`HOST=0.0.0.0`、`PORT=3018`、`DATA_DIR=/app/data`、`TZ=Asia/Shanghai`、`LOG_LEVEL=INFO`
- **访问密码**：`auth_password` 为必填项，至少 6 个字符；首次启动时把哈希写入 `/app/data/user_data/auth.json`
- **持久化**：`/app/data` 使用 1Gi 卷；验证时一年的全市场日 K、enriched 数据和指数数据约占 97MB
- **数据源**：TickFlow 免费模式无需 Key，提供历史日 K；可选的 TickFlow、Fuyao、TdxQuant 凭据可以解锁更多能力，也可以在设置中接入自定义 HTTP 或插件数据源
- **AI 设置**：可选的 OpenAI 兼容服务、Ollama 或受支持 CLI 配置可启用应用内助手、个股分析和策略生成
- **健康检查**：Startup、readiness 和 liveness 探针访问 `3018` 端口的 `/health`
- **运行时安全**：`automountServiceAccountToken: false`、`allowPrivilegeEscalation: false`、移除全部 Linux capabilities，并启用 `RuntimeDefault` seccomp 配置；上游镜像的默认用户保持不变
- **Ingress 限制**：`nginx.ingress.kubernetes.io/proxy-body-size: 32m`，代理读写超时 300 秒，静态资源缓存 30 天
- **首次启动**：容器创建应用状态，在尚无密码时对 `AUTH_PASSWORD` 做哈希，启动 Web 服务和调度器，并打开登录与初始化流程

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tick Stock Panel | 100m | 1 | 204Mi | 2048Mi | 1Gi 数据 |

在一个全新的 Sealos 实例上，Pod 完成了启动、密码登录、初始化、5,897 只标的的一年日 K 同步、看板加载和 Pod 替换，重启次数为零。同步生成 242 个交易日分区和约 97MB 数据；同步后的 cgroup 内存约为 1.13GiB，OOM 次数为零，2GiB 上限仍为全市场矩阵和回测任务保留了余量。

## 为什么在 Sealos 上部署 Tick Stock Panel？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将部署、网络、存储和运维整合在一个界面中。在 Sealos 上部署 Tick Stock Panel 可以获得：

- **一键私有研究环境**：从单个模板创建应用、持久数据卷、Service、HTTPS 入口和 App 入口。
- **自动 HTTPS**：通过托管域名和有效证书访问工作台与 API。
- **持久行情历史**：日 K、enriched 指标、指数、策略、因子和偏好在 Pod 替换后保留。
- **本地凭据控制**：数据源 Key、AI 凭据和 API Token 保存在持久工作区中。
- **经过验证的资源档位**：使用实测的 1 CPU、2GiB 内存上限启动一年全市场研究数据集。
- **运行状态可视**：在 Canvas 或 Sealos AI 对话框中检查 Pod、日志、事件、存储和资源卡片。
- **按量增长**：研究历史和计算需求增加时，从应用资源视图调整 CPU、内存和存储。

## 部署指南

1. 打开 [Tick Stock Panel 模板](https://sealos.io/products/app-store/tick-stock-panel)，点击 **Deploy Now**。
2. 输入至少 6 个字符的访问密码，检查生成的应用名称和公网域名，然后提交部署。
3. 等待 StatefulSet 就绪，通常需要 2-3 分钟，期间会拉取镜像并初始化应用。可以在 Canvas 中观察 Pod 和卷状态。
4. 打开生成的 URL，在 `/login` 使用部署时填写的 `auth_password` 登录。
5. 完成使用须知、功能介绍、数据源、能力路由和最终确认五步初始化。
6. 打开 **数据**，启动引导的全市场历史日 K 同步。验证中的一年、5,897 只标的同步在数分钟内完成，并自动填充看板。

### 登录与访问

Tick Stock Panel 面向自托管单用户场景，使用一个工作台访问密码。密码来自必填输入 `auth_password`。当持久工作区为空时，首次启动会用该值初始化 `/app/data/user_data/auth.json`。

在 `https://<生成域名>/login` 登录。密码哈希和会话状态都位于 `/app/data/user_data`，因此 Pod 替换后仍可继续登录。环境变量在初始化时生效；已有数据卷的后续部署会保留已存储的密码。

忘记密码时，把 StatefulSet 的 `AUTH_PASSWORD` 环境变量更新为新密码，停止应用后从数据卷中删除 `/app/data/user_data/auth.json`，再启动 Pod。下一次启动会从环境变量重新初始化哈希。该操作属于管理员级重置，请妥善保存新密码。

### 首次数据同步

初始化中的能力检测会显示当前数据源能够提供哪些数据集。TickFlow 免费模式只提供历史日 K，因此初始状态通常显示七项能力中有一项可用。选择 **下一步**，确认能力路由，并完成初始化。

打开 **数据 → 立即同步**。默认的一年同步会获取 A 股个股维表、历史日 K、本地 enriched 指标和指数历史。验证中写入了 5,897 只标的、599 个指数、242 个交易日分区。行情源有限流，首次同步通常需要数分钟。

### 配置可选数据源

打开 **设置 → 数据源** 添加或更新数据源。TickFlow Key 按订阅档位解锁能力；Fuyao 可以提供实时行情、日 K、除权因子和财务数据；TdxQuant 可以提供实时快照、盘口、日 K、除权因子和分钟 K。保存 Key 前会先检测能力，能力路由区域决定每类数据集由哪个数据源提供。

同一页面支持自定义 HTTP 数据源和插件包。连接第三方服务前，请核对数据授权和服务条款。数据源凭据保存在持久工作区中。

### 策略、回测与监控

策略库按设计初始为空。可以先用编辑器或 AI 工作流创建策略，导入受支持的策略包，或先添加自定义信号和因子。**策略** 页面通过 enriched 数据上的 SQL 筛选本地股票池，**回测** 页面配置区间、价格口径、仓位、交易费用、滑点和风控假设。

回测结果包含净值曲线、回撤、成交、候选方案对比和证据检查。可以在 **监控中心** 和 **模拟盘** 中把验证过的规则用于告警或模拟执行。行情质量和回测假设都属于研究输入，采用结果前应复核证据。

### AI 与开放接口

AI 功能属于可选项。在 **设置 → AI 设置** 中配置受支持的模型服务并测试连接后保存。没有模型凭据时，数据同步、选股、回测、监控和模拟盘仍可使用。

在 **设置 → 开放接口** 中为脚本、MCP 客户端或其他自动化创建带权限范围的 Token。上游默认的 API Token 网络门禁只接受本机和私网客户端；需要从公网调用 Token API 时，应使用上游的 `API_TOKEN_LOCAL_ONLY=0` 设置，或通过私网路径访问。

## 扩缩容

这个模板运行一个 Tick Stock Panel 副本。研究工作台使用本地 Parquet 和 DuckDB 风格状态，并挂载 ReadWriteOnce 卷；调度器、数据管道和回测 worker 通过单写入方协调。多副本会生成彼此独立的工作区副本。

支持的扩展方式是垂直扩缩容：数据同步、选股、因子挖掘、优化或长周期回测增加负载时，从 Sealos 应用资源视图提高 CPU 和内存限制。保持一个副本挂载数据卷，行情历史和研究产物增长时扩展 1Gi 持久卷；存储成为限制时，可以归档或删除旧数据。不同研究团队可以运行独立实例，各自使用独立凭据和数据卷。

## 故障排查

### 登录页拒绝访问，或提示通过回环地址设置密码

确认部署时提供了非空且至少 6 个字符的 `auth_password`。存在 `auth.json` 时，在 `/login` 使用已保存的工作台密码。哈希文件丢失或密码未知时，按 **登录与访问** 中的流程，用新的 `AUTH_PASSWORD` 值完成重置。

### 能力矩阵中只有日 K 可用

TickFlow 免费模式提供历史日 K，实时行情、除权因子、分钟 K、盘口、财务报表和全量分钟需要更高订阅档位或其他数据源。在 **设置 → 数据源** 添加付费 TickFlow Key，或配置 Fuyao、TdxQuant，完成检测后在能力区域为对应数据集选路。

### 首次数据同步很慢、停止或返回数据源错误

全市场首次同步会发出大量分页请求，在限流条件下可能需要数分钟。打开 **数据** 查看当前阶段和最近任务日志，等待行情源限流窗口后从同一工作区重试。已有分区会复用，重试会按增量继续。

### 长周期回测被终止或 Pod 内存不足

全市场矩阵、优化、因子挖掘和长历史区间都会占用 2GiB 容器内存。缩短回测区间、一次只运行一个重任务，或从 Sealos 资源卡片把内存上限提高到 4GiB 以上。保持一个副本，并在任务运行时观察资源卡片。

### Pod 一直 Pending，或数据同步把卷写满

确认工作区至少有 1Gi 可用存储，且 `vn-appvn-data` PVC 已绑定。验证中一年全市场数据约占 97MB；多年数据和分钟数据会显著增长。可以从应用资源视图扩展卷，或在重试前删除不再需要的历史数据。

### API Token 在一个客户端可用，在另一个客户端返回 403

上游 Token 门禁会区分私网和公网来源。使用本机或私网路径，配置到 Pod 的允许网络路径，或在确实需要公网 Token 访问且部署已得到适当保护时，应用文档中的 `API_TOKEN_LOCAL_ONLY=0` 设置。

### 获取帮助

- [Tick Stock Panel 使用手册](https://tsp.shy313.com/manual)
- [Tick Stock Panel 部署指南](https://github.com/shy3130/tick-stock-panel/blob/main/docs/deployment.md)
- [Tick Stock Panel 数据源配置](https://github.com/shy3130/tick-stock-panel/blob/main/docs/configuration.md)
- [Tick Stock Panel GitHub Issues](https://github.com/shy3130/tick-stock-panel/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Tick Stock Panel 工作台使用 [MIT License](https://github.com/shy3130/tick-stock-panel/blob/main/LICENSE)。`tivelo-data`、`tivelo-backtest`、`tivelo-contracts`、`tivelo-market-cn` 和 `tivelo-extensions` 中由 Tivelo 有权许可的实现采用 PolyForm Noncommercial License 1.0.0；该许可范围外的商用需要另行获得书面授权。此前已经授予的 MIT 权利继续有效，第三方数据源和扩展遵循各自的条款。这个 Sealos 模板是独立部署定义，并遵循 templates 仓库许可证。
