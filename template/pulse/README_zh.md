# 在 Sealos 上部署和托管 Pulse

Pulse 是面向 Proxmox、Docker、Kubernetes、TrueNAS 和 Linux 主机的自托管监控与告警仪表盘。本 Sealos 模板运行 Pulse 6.10.0，提供持久化 SQLite 数据目录、预置管理员账号和公网 HTTPS 访问入口。

![Pulse 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/pulse/website-screenshot.webp)

## 关于托管 Pulse

Pulse 将基础设施清单、资源图表、备份覆盖、可用性探测和告警投递整合在一个 Go 应用中。它通过 API 连接 Proxmox，通过 Pulse Agent 接收 Docker、Kubernetes 和独立主机的数据，并把指标历史保存在内置 SQLite 数据库中。界面同时展示节点、虚拟机、容器、集群和端点的当前状态与诊断所需的历史记录。

本模板运行一个 StatefulSet，容器端口为 `7655`，并在 `/data` 挂载 1Gi 持久卷。该卷保存认证配置、加密密钥、系统设置、告警定义、通知队列、审计事件和指标数据库。Pod 替换后，管理员会话、可用性检查和已采集的历史记录继续保留。

部署包含 ClusterIP Service、HTTPS Ingress、Sealos App 入口，以及一个把数据卷属主设置为 UID/GID `1000` 的初始化容器。主容器以非 root 用户运行，并丢弃全部 Linux 能力。Pulse 在启动时对明文部署密码执行哈希，再把结果写入持久化配置。

## 常见使用场景

- **Proxmox 运维**：在一个仪表盘中查看节点、虚拟机、容器、存储、备份、复制和 Ceph 健康状态。
- **Docker 与 Kubernetes 监控**：通过 Pulse Agent 收集主机和集群清单，包括工作负载、Pod、Service、存储和事件。
- **可用性监控**：探测 ICMP、TCP、UDP、DNS、HTTP 和 HTTPS 端点，并记录可用率与延迟历史。
- **备份治理**：识别备份过期或缺失的虚拟机，并查看 Proxmox Backup Server 的备份覆盖情况。
- **告警统一**：把阈值、可用性和证书到期通知发送到邮件、聊天工具、事件平台或 Webhook。
- **家庭实验室历史**：保留 CPU、内存、磁盘、网络和文件系统图表，无需部署 Prometheus、Grafana 或外部数据库。

## Pulse 托管依赖

模板包含一个 Pulse StatefulSet、一个数据权限初始化容器、一个 1Gi 持久卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。被监控的 Proxmox、Docker、Kubernetes、TrueNAS 和 Linux 系统需要提供各自的 API 凭据，或运行 Pulse Agent。

### 部署依赖

- [Pulse 官网](https://pulserelay.pro/) - 产品概览、功能对比和在线演示
- [Pulse 文档](https://github.com/rcourtman/Pulse/tree/v6.10.0/docs) - 安装、配置、安全、API 和故障排查指南
- [Pulse GitHub 仓库](https://github.com/rcourtman/Pulse) - 源代码、版本发布和问题跟踪
- [Pulse 安装指南](https://github.com/rcourtman/Pulse/blob/v6.10.0/docs/INSTALL.md) - 系统要求和首次运行说明
- [Pulse Kubernetes 指南](https://github.com/rcourtman/Pulse/blob/v6.10.0/docs/KUBERNETES.md) - Agent、RBAC 和 DaemonSet 参考
- [Pulse 容器镜像](https://hub.docker.com/r/rcourtman/pulse) - 本模板使用的已发布镜像
- [Pulse 版本发布](https://github.com/rcourtman/Pulse/releases) - 版本历史和发布资产

## 实现细节

**架构组件：**

- **Pulse StatefulSet**：一个副本，运行 `rcourtman/pulse:v6.10.0`，容器端口为 `7655`。
- **数据权限初始化容器**：使用相同镜像以 UID `0` 运行，把 `/data` 属主设置为 UID/GID `1000` 后退出，主容器随后启动。
- **持久卷**：1Gi 的 `/data` 卷保存 SQLite 数据库、加密凭据、系统设置、会话、告警状态和指标历史。
- **Pulse Web 应用**：提供仪表盘、REST API、WebSocket 实时更新，并在 `127.0.0.1:9091` 提供内部指标监听。
- **可用性监控器**：在 Pulse 容器内执行 ICMP、TCP、UDP、DNS、HTTP 和 HTTPS 探测，并把结果写入指标数据库。
- **Service**：ClusterIP 端口 `80` 转发到 Pulse HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，配置 32Mi 请求体上限、300 秒代理超时、更大的请求头和 30 天静态资源缓存。
- **App 入口**：从 Sealos 桌面打开 Pulse 仪表盘。
- **可选 Pulse Agent**：在被监控的 Docker、Kubernetes 和独立主机上运行，并向公网 Pulse 地址上报数据。

**配置：**

- **镜像**：`rcourtman/pulse:v6.10.0`
- **Web 端口**：`7655`
- **Service 端口**：`80`
- **部署标签**：`PULSE_DEPLOYMENT_METHOD=container_other`
- **公开地址**：`PULSE_PUBLIC_URL` 使用生成的 Sealos HTTPS 域名，供界面链接、通知和 OIDC 回调使用
- **可信代理**：`PULSE_TRUSTED_PROXY_CIDRS=10.0.0.0/8,172.16.0.0/12` 允许 Ingress Controller 传递客户端地址和协议
- **遥测**：通过 `PULSE_TELEMETRY=false` 关闭
- **管理员用户名**：通过 `PULSE_AUTH_USER` 固定为 `admin`
- **管理员密码**：必填输入 `admin_password`，默认自动生成，启动时通过 `PULSE_AUTH_PASS` 哈希
- **时区**：`Asia/Shanghai`
- **运行用户**：非 root UID/GID `1000`，配置 `fsGroup: 1000`、`allowPrivilegeEscalation: false`、丢弃全部能力，并使用 `RuntimeDefault` seccomp 配置
- **持久化**：1Gi ReadWriteOnce 卷挂载到 `/data`
- **健康检查**：HTTP 启动、就绪和存活探针访问 `/api/health`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pulse | 50m | 500m | 51Mi | 512Mi | 1Gi 数据卷 |
| 数据权限初始化容器 | 10m | 100m | 12Mi | 128Mi | 共享数据卷 |

该配置通过冷启动、管理员登录、HTTP 可用性检查创建、指标历史读取和 Pod 替换验证，重启次数为零。空闲内存稳定在约 19Mi，浏览器操作期间约 27Mi，CPU 保持在 10m 以下。512Mi 上限高于上游对典型家庭实验室 200-250Mi 的估算；更大规模环境可在 StatefulSet 资源设置中把上限提升到 1Gi。

## 为什么在 Sealos 上部署 Pulse？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，把部署、网络、存储和运维集中在同一界面。在 Sealos 上部署 Pulse 可以获得：

- **一键部署**：无需手动组装 StatefulSet、Service、Ingress 和持久卷。
- **自动 HTTPS**：获得托管的公网域名和 TLS 证书，用于仪表盘、API 和 Agent 连接。
- **持久历史**：把指标图表、可用性结果、会话和告警状态保存在专用卷中。
- **托管凭据**：通过部署输入预置首个管理员账号，并用同一输入轮换密码。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话框查看 Pod、日志、存储和资源使用情况。
- **默认私密**：首次启动即关闭遥测，并以非 root 用户运行应用容器。

## 部署指南

1. 打开 [Pulse 模板](https://sealos.io/products/app-store/pulse) 并点击 **立即部署**。
2. 把 `admin_password` 输入设置为强密码。保留字段默认值时，模板会自动生成密码。
3. 等待部署完成，通常需要 2-3 分钟。初始化容器先准备数据卷，随后 Pulse 初始化数据库并启动仪表盘。
4. 打开公网地址，使用用户名 `admin` 和部署输入中的密码登录。
5. 在 **Settings → Infrastructure** 添加被监控系统，或在 **Availability** 创建端点检查。
6. 需要主机、容器、集群或传感器遥测时，在对应 Docker、Kubernetes 或独立主机上安装 Pulse Agent。

## 登录与访问

公网地址打开 Pulse 登录页。用户名固定为 `admin`，密码来自 `admin_password` 部署输入，默认值为自动生成的 16 位字符串。本模板直接预置账号，因此浏览器 bootstrap token 流程只适用于未设置 `PULSE_AUTH_USER` 和 `PULSE_AUTH_PASS` 的安装。

Pulse 在启动时对明文 `PULSE_AUTH_PASS` 执行哈希，并把凭据写入持久化配置。部署环境在每次重启时保持权威。修改 `admin_password` 并滚动 StatefulSet 即可更换密码；当前密码不可用时，也用同一输入恢复。`/data` 卷会在凭据变更期间保留被监控系统、可用性检查、会话和历史记录。

密码存在于 Pod 环境变量中，拥有 Pod 规格读取权限的集群用户可以查看该值。请把命名空间访问权限限制在负责监控部署的运维人员范围内。

## 使用 Pulse

### 连接 Proxmox、Docker 和 Kubernetes

- **Proxmox VE、PBS 和 PMG**：在 **Settings → Infrastructure** 添加 API 地址和只读 API Token。
- **Docker 和 Podman 主机**：在主机上安装 Pulse Agent。模板通过 HTTPS 暴露 Pulse，可直接使用 **Settings → Infrastructure → Install on a host** 生成的安装命令。
- **Kubernetes 集群**：以 Kubernetes 模块运行统一 Agent，并使用上游指南中的 RBAC 示例。DaemonSet 使用共享的 `PULSE_AGENT_ID`，同时授予所需资源以及 `metrics.k8s.io` API 的读取权限，用于 CPU 和内存使用率。
- **TrueNAS 和 Linux 主机**：使用对应 Agent 模块或 API 集成，并确认主机可以向外访问 Pulse 公网地址。

### 创建可用性检查

打开 **Availability**，点击 **Add check**。选择 ICMP ping、TCP、UDP、DNS、HTTP 或 HTTPS，然后设置地址、轮询间隔、超时、失败阈值和响应契约。HTTP 与 HTTPS 检查可以校验状态码范围、响应文本、JSON 字段、认证、请求头、TLS 到期时间和证书指纹。仪表盘展示当前状态、延迟、最近成功时间和可用率历史。

### 配置告警

Pulse 支持 CPU、内存、磁盘、磁盘 I/O、网络、虚拟机电源状态、可用性和证书到期阈值。可以添加邮件、Discord、Slack、Telegram、ntfy、Gotify、Pushover、PagerDuty、Apprise 或 Webhook 通知渠道。私有地址的 Webhook 默认被阻止；需要投递到内网接收端时，把对应私有网段加入 Pulse 的 Webhook 白名单。

### 查看历史与备份

内置指标数据库在 `/data` 下保存原始样本、分钟聚合、小时聚合和天级聚合。打开资源详情即可查看 CPU、内存、磁盘、网络和文件系统图表。请用 Sealos 备份策略或快照流程保护 `/data` 卷；恢复实例所需的认证配置、加密密钥、仪表盘和历史记录都位于该卷。

## 扩缩容

Pulse 运行一个副本。应用使用本地 SQLite 数据库和 ReadWriteOnce 卷，每个副本都需要独立状态。一个副本即可提供仪表盘、API、WebSocket 更新、可用性探测和告警调度，无需额外协调层。

被监控系统数量、历史保留周期或同时访问仪表盘的用户增加时，在 StatefulSet 资源设置中提高 CPU 和内存。上游建议典型家庭实验室使用 1-2 vCPU 和 1GiB 内存；本模板从 512Mi 起步，可在不改变存储和网络的情况下提升到 1Gi。

指标保留和审计历史增长后，在 Sealos 资源视图中扩容 `/data` 卷。不同团队、环境或安全边界应部署独立的 Pulse 实例，并分别使用独立卷和公网域名。

## 故障排查

### 登录页拒绝管理员密码

使用用户名 `admin` 和当前 `admin_password` 输入值。检查 StatefulSet 环境变量中的 `PULSE_AUTH_PASS`；Pulse 会在启动时对明文值执行哈希。密码未知或需要轮换时，更新输入并滚动 Pod。持久卷会在凭据变更期间保留检查和历史记录。

### 重启后公网地址返回 503 `no healthy upstream`

替换 Pod 就绪后，Ingress 可能仍会短暂路由到旧端点。确认 Pod 为 `1/1 Ready`，集群内 `/api/health` 返回 HTTP 200，Service 已出现就绪端点。端点列表更新后刷新地址；本次验证的部署在约十秒内恢复。

### 历史为空或返回 `availability_history_unavailable`

确认 `/data` 属主为 UID `1000`，且 `/data/metrics.db` 存在。模板的初始化容器会在每次 Pod 启动时完成属主修复。若数据卷来自自定义部署，请确认初始化容器存在，并确认主容器以 UID/GID `1000` 运行。新卷需要至少一个已完成的探测周期，并经过 15 分钟聚合周期后，图表才会显示有效覆盖。

### 被监控主机或集群持续不可用

检查被监控主机或 Agent 到 Pulse 公网地址的出站连接。Proxmox 需要确认 API Token、权限和端点可达。Kubernetes 需要确认 Agent Token、`PULSE_AGENT_ID`、RBAC 以及 `metrics.k8s.io` 访问权限。Docker 需要确认 Agent 已安装在主机上且服务正在运行。

### 告警通知未送达

在 Pulse 中执行渠道测试，确认集群到服务商网络的出站访问，并查看 **Alerts → Delivery History**。私有 Webhook 目标需要显式加入白名单。检查 `PULSE_PUBLIC_URL`；Pulse 使用该地址生成通知中的链接和 Agent 安装命令。

### Pod 达到内存上限

把 Pulse 内存上限提升到 1Gi，并检查被监控系统数量、指标保留周期和同时在线用户。512Mi 上限覆盖本次验证的单实例负载；更大的 Proxmox 或 Kubernetes 环境适合采用上游 1GiB 基线。

### 获取帮助

- [Pulse 文档](https://github.com/rcourtman/Pulse/tree/v6.10.0/docs)
- [Pulse 故障排查指南](https://github.com/rcourtman/Pulse/blob/v6.10.0/docs/TROUBLESHOOTING.md)
- [Pulse GitHub Issues](https://github.com/rcourtman/Pulse/issues)
- [Pulse GitHub Discussions](https://github.com/rcourtman/Pulse/discussions)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Pulse 使用 [MIT License](https://github.com/rcourtman/Pulse/blob/v6.10.0/LICENSE)。本 Sealos 模板按 templates 仓库许可证分发。
