# 在 Sealos 上部署和托管 FOSSBilling

FOSSBilling 是面向主机与托管业务的免费开源账单和客户管理平台，将客户账户、产品目录、订单、发票、工单和支付适配器集成在一个 PHP 应用中。本模板将 FOSSBilling 0.8.9 部署到 Sealos Cloud，以单副本 Deployment 运行，由 KubeBlocks MySQL 8.4 保存数据，并挂载持久化应用卷和 HTTPS Ingress。

![FOSSBilling 管理后台](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/fossbilling/website-screenshot.webp)

## 关于托管 FOSSBilling

FOSSBilling 镜像同时包含 Apache 2.4 和 PHP 8.5，监听 `80` 端口。应用目录位于 `/var/www/html` 的 1Gi 持久卷中，`config.php`、主题、扩展和上传文件在 Pod 替换后继续保留。MySQL 保存客户、产品、订单、发票、交易、工单和系统设置。

模板自动完成网页安装流程。`wait-for-mysql` init 容器等待 KubeBlocks 端点可用，并创建 `fossbilling` 数据库。`seed-app-data` init 容器在首次启动时把镜像中的应用目录复制到持久卷，并将属主设置为 `www-data`。随后 `installer` sidecar 使用管理员输入、数据库凭据、USD 币种、公网地址和可信代理范围提交本地安装表单。`config.php` 生成后，安装器进入空闲状态，主容器提供应用服务。

镜像会同时启动 cron 守护进程。`www-data` 的 crontab 每五分钟执行一次 `/usr/local/bin/php /var/www/html/cron.php`，用于发票生成、周期性服务和定时任务。

## 常见使用场景

- **主机计费**：销售共享主机、VPS、域名和周期服务，并自动生成账单。
- **客户管理**：在一个客户中心统一维护联系方式、服务、余额和账户历史。
- **订单处理**：发布产品页、接收订单，并转换为发票和服务。
- **工单支持**：在同一管理后台运行工单、预设回复和知识库。
- **支付说明**：使用内置 Custom 网关处理银行转账和人工付款，也可以启用 PayPal。
- **小型主机业务**：用自托管计费系统替代表格和分散的发票流程。

## 托管 FOSSBilling 的依赖项

模板包含 FOSSBilling Deployment、1Gi 应用卷、单副本 KubeBlocks MySQL 8.4 集群及其 1Gi 数据卷、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。

### 部署依赖

- [FOSSBilling 官网](https://fossbilling.org/) - 产品介绍和功能列表
- [FOSSBilling 文档](https://docs.fossbilling.org/) - 管理、扩展和配置说明
- [FOSSBilling 安装指南](https://docs.fossbilling.org/getting-started/installation) - 上游环境要求和安装器行为
- [FOSSBilling GitHub 仓库](https://github.com/FOSSBilling/FOSSBilling) - 源码、Issue 和版本记录
- [FOSSBilling 版本发布](https://github.com/FOSSBilling/FOSSBilling/releases) - 版本说明和升级记录
- [FOSSBilling Docker Hub 镜像](https://hub.docker.com/r/fossbilling/fossbilling) - 已发布镜像标签和镜像信息

## 实现细节

**架构组件：**

- **FOSSBilling Deployment**：单副本运行 `fossbilling/fossbilling:0.8.9`，使用 `Recreate` 更新策略。
- **应用卷**：1Gi PersistentVolumeClaim 挂载到 `/var/www/html`，保存应用目录、`config.php` 和运行时文件。
- **应用数据初始化**：init 容器在首次启动时把镜像应用目录复制到持久卷，并设置 `www-data` 属主。
- **MySQL 等待 init**：`mysql:8.4.2` init 容器等待 KubeBlocks 端点可用，并创建 `fossbilling` 数据库。
- **安装器 sidecar**：使用管理员输入、数据库凭据、公网地址和代理设置执行一次网页安装，随后进入空闲状态。
- **KubeBlocks MySQL 集群**：MySQL `8.4.2`，单副本，1Gi 数据卷，数据库名为 `fossbilling`。
- **Cron 守护进程**：镜像启动 cron，`www-data` 的 crontab 每五分钟执行一次 `cron.php`。
- **Service 与 Ingress**：ClusterIP Service 暴露 `80` 端口，HTTPS Ingress 将生成的 Sealos 域名转发到容器。
- **App 入口**：在 Sealos 桌面创建指向公网 HTTPS 地址的快捷入口。
- **健康检查**：启动、就绪和存活探针使用 exec 检查 `config.php` 并请求本地 `/admin/`，避开 HTTP 探针跟随 HTTPS 跳转的问题。

**配置：**

- **镜像**：`fossbilling/fossbilling:0.8.9`
- **管理员输入**：`admin_name`、`admin_email` 和 `admin_password` 在安装时创建首个员工账号。
- **密码策略**：至少 8 个字符，并包含大写字母、小写字母和数字。
- **计费币种**：安装器将系统初始化为 USD。
- **公网地址**：安装器把 `https://<app_host>.<Sealos 域名>/` 写入系统地址。
- **代理信任**：安装器为 `10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16` 和 `127.0.0.1` 启用可信代理，并使用 `x_forwarded` 请求头。
- **数据库凭据**：Deployment 从 `fossbilling-<后缀>-mysql-conn-credential` 读取主机、端口、用户名和密码。
- **时区**：`TZ=Asia/Shanghai`，可在 Deployment 中修改。
- **运行时安全**：容器以 root 启动以绑定 `80` 端口并管理持久卷，仅保留 Apache 所需 capability，Apache 工作进程以 `www-data` 运行。
- **端口**：容器暴露 `80`，Service 暴露 `80`，HTTPS 在 Sealos Ingress 终止。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| FOSSBilling Deployment | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| MySQL 等待 init | 50m | 500m | 12Mi | 128Mi | 无 |
| 应用数据初始化 | 50m | 500m | 12Mi | 128Mi | 无 |
| 安装器 sidecar | 50m | 500m | 12Mi | 128Mi | 无 |
| MySQL 集群 | 50m | 500m | 51Mi | 512Mi | 1Gi |

线上验证覆盖管理员登录、客户创建、USD 5.00 一次性产品、产品公开页、客户登录、购物车结算、发票 `FOSS00001`、Custom 网关付款说明、Cron 执行，以及两次 Pod 替换。Pod 替换后管理员、客户、产品、发票、网关配置和 `config.php` 均保持可用。存活探针修复后，稳定运行的应用 Pod 使用约 `12-16m` CPU 和 `23-52Mi` 内存，重启次数为零。全新部署约在 2-3 分钟内达到 Pod Ready。

## 为什么在 Sealos 上部署 FOSSBilling？

- **一键部署**：同时创建应用、MySQL 集群、持久卷、Service、Ingress 和 App 入口。
- **托管 HTTPS**：直接获得公网 TLS 域名，无需配置证书和反向代理。
- **持久化应用数据**：将 `config.php`、主题、扩展和上传文件保存在独立应用卷中。
- **托管数据库**：使用带自动生成凭据和持久数据卷的 KubeBlocks MySQL 集群。
- **自动安装**：只需提供管理员信息，安装器即创建数据库结构并写入 `config.php`。
- **Kubernetes 运维**：通过 Canvas 或 Sealos AI 对话框查看日志、Pod、数据库、存储和资源使用。
- **资源可控**：随着业务增长，在资源卡片中调整应用和数据库的 CPU、内存与存储。

## 部署指南

1. 打开 [FOSSBilling 模板](https://sealos.io/products/app-store/fossbilling)，点击 **Deploy Now**。
2. 输入管理员显示名称、真实邮箱地址和符合密码策略的密码。
3. 保留自动生成的应用名称和域名，或按实际环境调整。
4. 启动部署，等待 2-3 分钟，直到 MySQL 集群、安装器和应用进入 Ready。
5. 打开公网地址并进入 `/admin/`。
6. 使用部署时填写的管理员邮箱和密码登录。
7. 打开 **Payment Gateways**，编辑 **Custom** 适配器，填写银行转账或人工付款说明。
8. 打开 **Products** 创建产品，并设置价格和启用状态。
9. 在隐私窗口打开 `/order`，确认产品已出现在商店页面。

## 登录与访问

管理后台位于 `/admin/`，使用部署时填写的 `admin_email` 和 `admin_password` 登录。客户中心位于 `/login`，公开商店位于 `/order`。

安装器会使用显示名称输入创建首个员工账号，并赋予 `Sealos Administrator` 角色。客户账号可以在管理后台创建，也可以通过商店注册页创建。会话、客户、产品、订单、发票和设置保存在 MySQL 中，在 Pod 替换后继续可用。

## 支付网关设置

FOSSBilling 自带 **Custom** 和 **PayPal** 支付适配器。模板默认启用 Custom 适配器，使商店在部署后具备可用的付款方式。该适配器初始没有付款说明，结算时会提示适配器尚未完整配置，保存单次付款说明后即可使用。

打开 `/admin/invoice/gateways`，编辑 **Custom**，在 **Enter Your Text for Single Payment Information** 中填写银行转账或人工付款说明并保存。客户在未付款发票上选择该适配器后，会在付款页看到这些说明。需要使用在线支付时，可以启用 PayPal 适配器并填写 PayPal 商家邮箱。

## 扩缩容

模板将 FOSSBilling 固定为单副本，因为应用卷使用 `ReadWriteOnce` 访问模式，cron 也运行在应用容器内。可以在资源卡片中提高 FOSSBilling Deployment 和 MySQL 集群的 CPU 与内存，实现纵向扩容。上传文件或账单数据增长后，可以通过持久卷声明扩大应用卷和 MySQL 存储。

横向扩容需要共享的 `ReadWriteMany` 应用卷以及唯一的 cron 执行者。普通主机业务保持一个副本即可，默认资源预算可以支撑数百个客户。多名员工同时使用管理后台或执行大型 CSV 导入时，可以提高内存上限。

## 故障排查

### Pod 每三分钟重启一次

FOSSBilling 启用了 `force_https`，访问 `/` 的 HTTP 请求会跳转到 HTTPS。Kubernetes `httpGet` 存活探针会跟随该跳转到 `443` 端口，而 Pod 不在该端口提供服务，连续六次失败后 kubelet 会重启容器。请保留基于 exec 的存活探针，在容器内检查 `config.php` 并请求 `http://127.0.0.1/admin/`。

### `config.php` 生成前安装器退出

查看 `installer` sidecar 日志和 `wait-for-mysql` init 日志。确认 MySQL 集群处于 `Running`，`fossbilling` 数据库已创建，连接 Secret 中的主机、端口、用户名和密码正确。安装器会重试安装页面约四分钟；数据库就绪后重新滚动部署即可再次执行安装。

### 创建管理员时提示 `电子邮件地址 无效`

FOSSBilling 生产模式会通过 DNS 校验邮箱域名，`example.com` 地址会返回 HTTP `503`。请为管理员账号使用具备有效 DNS 记录的真实域名，或在安装前切换到开发模式。

### 结算提示 Custom 支付适配器未完整配置

打开 `/admin/invoice/gateways`，编辑 **Custom**，在 **Enter Your Text for Single Payment Information** 中保存付款说明。适配器保持启用状态，配置保存后结算提示会消失。

### 产品菜单返回 404

FOSSBilling 0.8.9 的导航可能指向 `/admin/products`，产品管理器实际监听 `/admin/product`。直接打开 `/admin/product` 即可管理产品和价格。

### Cron 任务没有执行

容器会启动 cron 守护进程，`www-data` 的 crontab 每五分钟执行一次 `cron.php`。确认 cron 进程存在，查看 `/var/log/cron.log`，并在系统活动日志中确认定时任务执行记录。应用保持单副本可以为 cron 提供唯一执行者。

### `/var/www/html` 出现权限错误

应用数据初始化容器会把应用目录和 `data` 目录的属主设置为 `www-data`（UID 和 GID `33`）。从备份恢复卷时，请保留该属主，或在同一卷上重新运行初始化容器。

### 获取帮助

- [FOSSBilling 文档](https://docs.fossbilling.org/)
- [FOSSBilling GitHub Issue](https://github.com/FOSSBilling/FOSSBilling/issues)
- [FOSSBilling Discord](https://fossbilling.org/discord)

## 许可证

本 Sealos 模板供 Sealos Cloud 使用。FOSSBilling 使用 Apache-2.0 许可证；完整文本见 [FOSSBilling 仓库](https://github.com/FOSSBilling/FOSSBilling/blob/main/LICENSE)。
