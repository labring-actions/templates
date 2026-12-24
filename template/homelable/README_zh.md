# 在 Sealos 上部署和托管 Homelable

Homelable 是一个自托管的家庭实验室可视化工具，用于绘制网络拓扑、记录设备文档、扫描网段并监控服务状态。本 Sealos 模板运行 Homelable `3.8.0`，配套 React 前端、FastAPI 后端、持久化 SQLite 存储、由部署输入提供的管理员凭据、公网 HTTPS 访问和 1Gi 数据卷。

![Homelable 网络拓扑图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/homelable/website-screenshot.webp)

## 托管 Homelable

Homelable 为基础设施维护者提供一个画布，统一管理网络图、机架、设备、文档和实时状态。节点可表示路由器、交换机、服务器、Proxmox 主机、VM、容器、NAS、无线接入点、IoT 设备以及 Zigbee 或 Z-Wave 设备。设备详情、链路、状态检查和文档都与拓扑关联。

本模板运行一个包含两个容器的 StatefulSet。后端在 `8000` 端口提供 FastAPI API、SQLite 数据库、扫描器、调度器和状态检查。前端在 `80` 端口运行 nginx，提供 React 应用，并将 `/api`、WebSocket、OpenAPI 和文档路由代理到后端。Service 发布前端端口，Ingress 通过 HTTPS 对外提供访问。

管理员凭据来自部署输入。启动时，后端从运行时 ConfigMap 读取初始密码，将其转换为 bcrypt hash，再启动 uvicorn。数据库和上传媒体保存在 `/app/data` 的 1Gi ReadWriteOnce 卷中，因此管理员账号、画布、设备清单、文档、设置和媒体都能在 Pod 重启后继续使用。

扫描器使用 `nmap`，因此只能检查集群网络可达的目标。当工作区通过路由、VPN 或对等连接访问某个私有网段时，扫描器可以检查该网段。对于其他网络，可继续使用手工节点、导入、画布编辑、清单管理和可访问 IP 的状态检查。

## 常见使用场景

- **家庭实验室拓扑**：在同一个交互式画布中绘制路由器、交换机、虚拟化主机、容器、存储和无线设备。
- **设备清单**：在可搜索清单中保存 IP、主机名、服务、类型、备注和状态。
- **网络发现**：扫描 CIDR 网段，审核发现的设备，并将设备批准为画布节点。
- **运维文档**：将运行手册、事件记录、网络规划和设备页面放在拓扑图旁边。
- **服务监控**：检查 ping、HTTP、HTTPS、TCP、SSH、Prometheus 或健康端点，并查看在线和离线统计。

## Homelable 托管依赖

- 一个 Sealos 工作区，并为 SQLite 和上传媒体准备一个 1Gi ReadWriteOnce 卷。
- 可访问 `ghcr.io` 下载 `homelable-backend` 和 `homelable-frontend` 镜像。
- 集群网络可访问的 CIDR 网段，用于网络扫描；远程网络可使用手工设备录入。
- 后端到每台监控主机和服务之间的网络可达性。
- 一个现代浏览器，用于画布、设备清单、扫描历史、文档和设置页面。

### 部署依赖

- [Homelable 官网](https://homelable.net/) - 产品介绍、截图与功能演示
- [Homelable Docker 安装指南](https://github.com/Pouzor/homelable/blob/main/INSTALLATION.md) - 容器镜像、环境变量、网络和升级说明
- [Homelable 功能说明](https://github.com/Pouzor/homelable/blob/main/FEATURES.md) - 画布、清单、导入、监控和文档流程
- [Homelable 环境变量参考](https://github.com/Pouzor/homelable/blob/main/.env.example) - 认证、扫描器、状态检查和可选集成设置
- [Homelable GitHub 仓库](https://github.com/Pouzor/homelable) - 源代码与问题追踪
- [Homelable v3.8.0 版本](https://github.com/Pouzor/homelable/releases/tag/v3.8.0) - 当前镜像的发布说明
- [Homelable Issues](https://github.com/Pouzor/homelable/issues) - 支持与问题反馈
- [Sealos 文档](https://sealos.io/docs) - 平台概念、存储、网络与运维指南

## 实现细节

**架构组件：**

- **Homelable StatefulSet**：一个 Pod 同时运行后端和前端容器，共用同一个网络命名空间。
- **后端容器**：运行 `ghcr.io/pouzor/homelable-backend:3.8.0`，通过 uvicorn 在 `8000` 端口启动 FastAPI，并管理 SQLite、扫描、状态检查、计划任务和 REST API。
- **前端容器**：运行 `ghcr.io/pouzor/homelable-frontend:3.8.0`，通过 nginx 在 `80` 端口提供 React 应用，并将 API 与 WebSocket 流量代理到 `127.0.0.1:8000`。
- **运行时 ConfigMap**：`${{ defaults.app_name }}-env` 保存 `AUTH_USERNAME`、`AUTH_PASSWORD`、自动生成的 `SECRET_KEY`、本地认证模式、SQLite 路径、CORS 来源、扫描网段和 60 秒状态检查间隔。
- **启动脚本 ConfigMap**：`${{ defaults.app_name }}` 将 `start.sh` 挂载到 `/opt/homelable/start.sh`。后端包装命令执行该脚本，在 uvicorn 启动前将初始密码转换为 bcrypt hash。
- **应用卷**：名为 `vn-appvn-data` 的 1Gi ReadWriteOnce 卷挂载到 `/app/data`，保存 `homelab.db` 和上传媒体。
- **Service**：ClusterIP 端口 `80` 指向前端 HTTP 端口，提供稳定的集群内入口。
- **Ingress**：根 Ingress 通过 HTTPS 发布生成的 Sealos 域名，允许 32 MB 请求体，并为 WebSocket 流量设置 300 秒代理超时。
- **App 入口**：在 Sealos 仪表盘中创建生成的公网 HTTPS 地址快捷入口。
- **健康检查**：后端检查 `8000` 端口的 `/api/v1/health`；前端检查 `80` 端口的 `/`。启动、就绪和存活探针会等到两个服务响应后再放行 Pod。

**配置：**

- **后端镜像**：`ghcr.io/pouzor/homelable-backend:3.8.0`
- **前端镜像**：`ghcr.io/pouzor/homelable-frontend:3.8.0`
- **后端端口**：`8000`，名称为 `api`；通过前端 nginx 代理访问。
- **前端端口**：`80`，名称为 `http`；由 Service 和 Ingress 发布。
- **公网地址**：`CORS_ORIGINS` 设置为 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **管理员用户名**：必需输入 `admin_username`，模板默认值为 `admin`。
- **管理员密码**：必需输入 `admin_password`，建议至少 12 个字符。
- **扫描网段**：必需输入 `scanner_ranges`，使用 JSON 数组；默认值为 `["192.168.1.0/24"]`。
- **会话密钥**：通过 `${{ random(64) }}` 生成，并保存在运行时 ConfigMap 中。
- **数据库**：SQLite，路径为 `/app/data/homelab.db`。
- **上传文件**：保存在持久化卷的 `/app/data` 下。
- **状态检查**：默认每 60 秒运行一次。
- **Ingress 请求体限制**：32 MB。
- **持久化存储**：`/app/data` 使用 1Gi ReadWriteOnce 卷。
- **运行时安全**：Pod 使用 `RuntimeDefault` seccomp，并丢弃全部 Linux capability。扫描器以非 root 进程运行，在无法使用原始套接字时采用 `nmap` 的 TCP connect 模式。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Homelable 后端 | 100m | 1 | 51Mi | 512Mi | 共享 1Gi |
| Homelable 前端 | 50m | 200m | 12Mi | 128Mi | 无 |

最终部署达到 `2/2` Ready，重启次数为零。管理员通过公网 HTTPS 地址登录，保存了包含 11 台设备和图示标注的画布，打开了包含 11 台设备的清单，在扫描历史中完成了一次扫描记录，并查看了在线与离线统计。Pod 重启后，账号会话、画布、设备清单和扫描历史继续保留。测试扫描约 4 秒完成，返回 0 台主机，原因是集群无法访问配置的 `192.168.1.0/24` 网段；已保存的画布和设备清单仍完整覆盖了审核与持久化路径。

## 为什么在 Sealos 上部署 Homelable？

- **一键拓扑工作区**：通过一个模板部署前端、后端、认证、存储、HTTPS 路由和 App 入口。
- **持久保存家庭实验室记录**：将画布、设备清单、文档和设置保存在同一个持久化卷中。
- **浏览器运维**：使用任意现代浏览器管理拓扑并查看服务状态。
- **Kubernetes 可见性**：在 Sealos Canvas 中查看日志、健康状态、CPU、内存和存储。
- **资源可控**：从经过验证的配置起步，随着设备数量增长调整 CPU、内存或存储。
- **按量付费容量**：根据设备数量和扫描、检查频率配置资源。

## 部署指南

1. 打开 [Homelable 模板](https://sealos.io/products/app-store/homelable)，点击 **Deploy Now**。
2. 设置管理员用户名和强度足够的密码。
3. 将 `scanner_ranges` 设置为一个或多个集群可达的 CIDR 网段，例如 `["10.0.0.0/24"]`。
4. 保留生成的应用名称和域名，确认 1Gi 持久化卷配置，然后开始部署。
5. 等待 2-3 分钟，直到 StatefulSet、PVC、Service、Ingress 和 TLS 证书就绪。
6. 打开生成的 URL，填写管理员用户名和密码并登录。
7. 查看初始画布，然后使用 **Add Node**、**Add Zone** 或 **Add Text** 构建拓扑。
8. 编辑后点击 **Save Canvas**，然后打开 **Device Inventory** 查看设备记录。
9. 打开 **Scan Network**，扫描已配置网段，或为本次扫描填写覆盖范围。
10. 打开 **Scan History**，查看扫描状态、耗时、网段和发现的设备数量。

### 登录与访问

公网 URL 打开 Homelable 登录页。使用部署时填写的 `admin_username` 和 `admin_password` 登录。模板默认用户名为 `admin`；密码为必需输入，建议至少 12 个字符。

后端会在启动 uvicorn 前使用 bcrypt 处理初始密码。`SECRET_KEY` 保存在运行时 ConfigMap 中，因此已有会话可以在 Pod 重启后继续使用。需要轮换密码时，更新 `${{ defaults.app_name }}-env` ConfigMap 中的 `AUTH_PASSWORD`，并重启 StatefulSet，让后端生成新的 hash。

## 使用 Homelable

初始画布支持设备节点、区域、分组、文本标注、链路、主题、导出和多画布。修改后点击 **Save Canvas**；保存动作由用户显式触发。Device Inventory 显示所有节点和导入设备，并提供搜索、来源筛选、类型筛选、服务和隐藏设备管理。

使用 **Scan Network** 提交本次扫描的 CIDR 网段。后端会在 Scan History 中记录扫描，并将发现结果加入审核流程。使用 **Settings** 查看扫描配置、状态检查设置、主题和可选集成。侧边栏统计会显示在线、离线和未知状态，并随状态检查更新。

## 扩缩容

本模板运行单副本 StatefulSet，因为 SQLite 数据库和上传媒体共用同一个 ReadWriteOnce 卷。前端和后端容器位于同一个 Pod，因此一起扩缩容，并保持简单的本地 `127.0.0.1:8000` 代理路径。

大型设备清单、文档搜索或扫描处理使后端内存接近 `512Mi` 时，提高内存限制。并发扫描或大量状态检查造成持续限流时，提高后端 CPU 限制。前端属于轻量静态站点，只有在请求并发超出已验证配置时才需要提高限制。

设备数量、文档版本、上传平面图和扫描历史增长后，可从 Sealos 资源卡扩展 1Gi 卷。运行多个应用副本需要共享数据库存储和协调的调度器；当前模板提供经过验证的单副本配置。

## 故障排查

### 修改密码后无法登录

确认 `${{ defaults.app_name }}-env` ConfigMap 中存在 `AUTH_PASSWORD`，然后重启 StatefulSet。后端在容器启动阶段读取密码并生成 bcrypt hash，再启动 uvicorn。登录用户名需要与 `AUTH_USERNAME` 保持一致。

### 网络扫描返回零台设备

确认 CIDR 网段可从集群路由访问。云工作区通常无法直接访问家庭 `192.168.x.x` 网络，需要 VPN、对等连接或专用路由网段。在 Scan Network 窗口填写可达网段，并在 Scan History 中查看状态、耗时和发现数量。

### 刷新页面后画布修改消失

移动节点、编辑设备或添加链路后点击 **Save Canvas**。确认 `vn-appvn-data` PVC 状态为 Bound，并已挂载到 StatefulSet 的 `/app/data`。替换或升级工作负载时保留该卷。

### 页面提示 API 错误

确认两个容器均为 Ready。前端将 `/api`、`/ws`、`/docs`、`/redoc` 和 `/openapi.json` 代理到 `127.0.0.1:8000`；后端健康端点为 `/api/v1/health`。在 Sealos Canvas 中查看前端 nginx 日志和后端 uvicorn 日志。

### 所有设备都显示离线

确认监控 IP 和端口可从集群访问。打开 Settings，查看状态检查间隔和已启用检查。远程网络需要先建立路由或 VPN 连接，再依赖实时状态统计。

### 获取帮助

- [Homelable 安装指南](https://github.com/Pouzor/homelable/blob/main/INSTALLATION.md)
- [Homelable 环境变量参考](https://github.com/Pouzor/homelable/blob/main/.env.example)
- [Homelable Issues](https://github.com/Pouzor/homelable/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Homelable 使用 [MIT License](https://github.com/Pouzor/homelable/blob/main/LICENSE)。本 Sealos 模板是独立部署定义，按 templates 仓库的模板许可证分发。
