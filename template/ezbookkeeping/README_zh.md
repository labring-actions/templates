# 在 Sealos 上部署和托管 ezBookkeeping

ezBookkeeping 是一款自托管个人记账应用，用于记录日常收支、导入银行账单，并通过图表和自定义查询分析消费。本 Sealos 模板运行 ezBookkeeping 2.2.0，使用 SQLite 和本地文件存储，并分别挂载 1Gi 持久卷。

![ezBookkeeping 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ezbookkeeping/website-screenshot.webp)

## 关于 ezBookkeeping 托管

ezBookkeeping 以一个 StatefulSet 和单个 Go 容器运行。Web 应用、API、定时交易逻辑和汇率获取都在同一进程内，监听 `8080` 端口。SQLite 在 `/ezbookkeeping/data` 保存用户、账户、分类和交易，头像与交易图片保存在 `/ezbookkeeping/storage`。

模板保留上游默认的自助注册，因此没有预置管理员账号。第一位访客在注册页创建账号，选择默认货币并添加预设分类。后续用户也通过同一页面注册，各自维护独立的账本。

实测资源配置为：requests `50m` CPU、`12Mi` 内存，limits `500m` CPU、`128Mi` 内存。Pod 启动时 CFS 限流周期为零，运行内存约 `14Mi`，重启后账号、分类和交易均保留。

## 常见使用场景

- **个人记账**：记录收入和支出，按账户、分类拆分并查看月度趋势。
- **多币种管理**：用不同货币建立账户，并使用内置汇率数据换算。
- **账单导入**：导入 CSV、Excel、OFX、QFX、QIF 等银行导出文件进行对账。
- **家庭财务**：为每位家庭成员建立独立账号，共用一套自托管实例。
- **消费分析**：按标签、账户和时间范围筛选交易，并构建自定义图表。

## ezBookkeeping 托管依赖

- 一个至少具备 128Mi 内存和 2Gi 持久存储的 Sealos 工作空间。
- 用于桌面端或移动端 Web 界面的浏览器。
- 用于汇率更新和可选 AI 功能的外网 HTTPS 访问。
- 默认 SQLite 方案无需外部数据库、Redis 或对象存储。

### 部署依赖

- [ezBookkeeping 文档](https://ezbookkeeping.mayswind.net) - 安装、配置和使用指南
- [ezBookkeeping GitHub 仓库](https://github.com/mayswind/ezbookkeeping) - 源码与版本发布
- [Docker 安装指南](https://ezbookkeeping.mayswind.net/installation/installation-docker) - 官方容器命令和持久化路径
- [Docker Hub 镜像](https://hub.docker.com/r/mayswind/ezbookkeeping) - 本模板使用的官方镜像
- [2.2.0 版本](https://github.com/mayswind/ezbookkeeping/releases) - 本模板使用的版本
- [在线演示](https://ezbookkeeping-demo.mayswind.net) - 公开演示实例
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **ezBookkeeping StatefulSet**：单副本，运行 Go Web 服务、REST API、调度器和汇率客户端，监听 `8080` 端口。
- **数据库卷**：1Gi 卷挂载到 `/ezbookkeeping/data`，保存 SQLite 数据库 `ezbookkeeping.db`。
- **存储卷**：1Gi 卷挂载到 `/ezbookkeeping/storage`，保存头像、自定义图标和交易图片。
- **Service**：ClusterIP 的 `80` 端口转发到 ezBookkeeping HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，请求体上限 32Mi，代理超时 300 秒。
- **App 入口**：打开 `/desktop#/` 桌面 Web 客户端。

**配置：**

- **镜像**：`mayswind/ezbookkeeping`，固定到 2.2 清单摘要
- **HTTP 端口**：`8080`
- **数据库路径**：`/ezbookkeeping/data/ezbookkeeping.db`
- **对象存储路径**：`/ezbookkeeping/storage`
- **公网域名**：`EBK_SERVER_DOMAIN` 设置为自动生成的 Sealos 主机名
- **公网根地址**：`EBK_SERVER_ROOT_URL` 设置为 HTTPS App 地址
- **加密密钥**：自动生成的 64 位 `EBK_SECURITY_SECRET_KEY`
- **健康检查**：`GET /healthz.json`
- **注册开关**：通过 `enable_register = true` 保留默认自助注册
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/`
- **安全上下文**：以 UID `1000`、GID `1000` 运行，移除全部 Linux capabilities，禁用权限提升，并启用 `RuntimeDefault` seccomp 配置

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| ezBookkeeping | 50m | 500m | 12Mi | 128Mi | 2Gi |

以上为实测配置。Pod 达到 Ready 且重启次数为零，注册和登录成功，创建了余额 `$1,234.56` 的账户和 `$42.50` 的支出，重启 Pod 后两条记录仍然存在。运行内存约 `14Mi`，CFS 限流周期保持为零。

## 为什么在 Sealos 上部署 ezBookkeeping？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个界面提供 ezBookkeeping 所需的计算、存储、网络和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、两个持久卷、Service、Ingress 和 App 入口。
- **单容器架构**：应用和 SQLite 一起运行，无需数据库集群。
- **自动 HTTPS**：为账本分配托管公网域名和 TLS 证书。
- **数据持久**：交易记录和上传图片分别保存在独立持久卷。
- **资源可控**：随着账本增长，在资源卡片中调整 CPU 和内存。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod 日志、事件和资源使用情况。

## 部署指南

1. 打开 [ezBookkeeping 模板](https://sealos.io/products/app-store/ezbookkeeping)，点击 **Deploy Now**。
2. 确认自动生成的应用名称并开始部署。
3. 等待 2-3 分钟，直到 Pod 就绪且 HTTPS 证书签发完成。
4. 打开 App 卡片，在登录页点击 **创建新账号**。
5. 填写用户名、邮箱、昵称、密码和默认货币，提交注册。
6. 打开 **设置 → 交易分类**，点击 **添加默认分类**，然后点击 **保存**。
7. 打开 **账户**，添加现金或储蓄账户，并记录第一笔交易。

### 首次登录

ezBookkeeping 没有预置管理员。第一个账号通过公开注册页创建，每个账号拥有独立账本。模板保留上游注册开关，家庭成员可以继续创建自己的账号。账号密码后续可在 **设置 → 安全** 中修改。

注册后要先添加预设分类，再记录交易。分类为空时，交易表单的分类选择器不可用。预设对话框提供英文分类名称，之后可以随时重新打开并导入更多分类。

## 使用 ezBookkeeping

**概览** 页面汇总月度支出、收入、净资产、交易热力图、分类排行和趋势图。**交易明细** 支持按月份、分类、账户、标签或关键词筛选。**统计分析** 提供更深入的图表，**洞察浏览器** 支持自定义分析维度。**账户** 管理现金、储蓄、信用卡、投资等账户类型。

所有账户、分类、标签、模板和交易都保存在 SQLite 中，上传图片写入存储卷，汇率缓存和日志保存在容器文件系统。定时交易在同一进程内执行，无需单独的工作负载。

## 扩缩容

默认 SQLite 方案运行一个副本和单个写入者。交易历史很大时纵向提高内存限制，附件或导入数据增长时扩容两个持久卷。除导入、统计和汇率刷新外，CPU 占用很低。

ezBookkeeping 支持 MySQL 和 PostgreSQL，适合更大规模部署；本模板刻意使用 SQLite 以保持自包含。切换到外部数据库需要修改 `EBK_DATABASE_*` 变量并迁移数据。SQLite 无法横向扩容，因为多个副本需要访问同一个可写数据库文件。

## 故障排查

### 找不到注册页面

模板保留上游 `enable_register = true` 默认值。如果自定义配置关闭了注册，设置 `EBK_AUTH_ENABLE_REGISTER=true` 并重启 Pod。已有账号在关闭注册时仍可登录。

### 交易表单没有可选分类

打开 **设置 → 交易分类**，点击 **添加默认分类**，然后点击 **保存**。新账号的分类列表为空，在至少存在一个分类前，分类选择器保持禁用。

### 上传图片或头像地址失效

`EBK_SERVER_DOMAIN` 和 `EBK_SERVER_ROOT_URL` 必须与实际公网主机和 HTTPS 协议一致。模板会从自动生成的 Sealos 主机推导这两个值。更换自定义域名后，需要同时更新两个变量并重启 Pod，让生成的 URL 使用新地址。

### 重新部署后无法解密已有数据

`EBK_SECURITY_SECRET_KEY` 用于加密敏感用户数据，必须在数据库存续期间保持稳定。模板在每次部署时生成一个值。替换密钥会导致已有加密字段不可读；请恢复原密钥或保留原 Instance。

### Pod 无法写入 SQLite 数据库

容器以 UID `1000` 运行，两个持久卷都必须对该用户可写，模板通过 `fsGroup: 1000` 提供该权限。若卷由其他所有权策略创建，会出现 `unable to open database file` 错误。重新创建 StatefulSet 或先修正目录所有权再重试。

### 汇率没有更新

汇率客户端需要外网 HTTPS 访问。出口被阻断时会保留最后一次缓存的汇率并记录请求失败。集群无法联网时，可以在 **设置 → 汇率数据** 中手动配置。

### 获取帮助

- [ezBookkeeping 文档](https://ezbookkeeping.mayswind.net)
- [ezBookkeeping GitHub Issues](https://github.com/mayswind/ezbookkeeping/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

ezBookkeeping 采用 [MIT 许可证](https://github.com/mayswind/ezbookkeeping/blob/main/LICENSE)。本模板是独立部署定义，与 ezBookkeeping 项目无隶属关系，也未获得其背书。本 Sealos 模板遵循 templates 仓库许可证。
