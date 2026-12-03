# 在 Sealos 上部署并托管 CrossDesk Server

CrossDesk Server 是 CrossDesk 远程桌面生态的自托管信令、设备认证与 TURN 中继服务。本模板会在 Sealos Cloud 上部署服务端、Coturn 中继、SQLite 持久化、加密 WebSocket 信令和 Web 管理后台。

![CrossDesk 截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/crossdesk/website-screenshot.webp)

## CrossDesk Server 托管说明

CrossDesk 通过自托管信令服务器连接桌面端、移动端和网页端客户端。服务端负责设备注册、密码鉴权、在线状态、远控会话协商，并按需签发短期 TURN 凭证。内置的 Coturn 服务提供 STUN 与 TURN 中继，在点对点直连受限时保障连接可用。

Sealos 模板保留上游的单服务端拓扑。一个 StatefulSet 同时运行 CrossDesk 信令进程与 Coturn 边车，1 GiB 持久卷保存 SQLite 数据库、生成的证书、共享密钥和日志。一次性 Job 会分配 4 个连续的 NodePort，包含 2 个 UDP 中继端口以及信令与 TURN 端口，并把最终端口配置写回工作负载。

Sealos 为管理后台、状态接口和 WebSocket 信令提供公网 HTTPS 域名与托管证书。模板在首次启动时生成 TURN 共享密钥，并在后续重启中持续保留。

## 常见使用场景

- **私有远程支持**：为自有 CrossDesk 设备搭建专属连接服务。
- **跨平台设备访问**：通过一个自托管入口连接 Windows、macOS、Linux、移动端和浏览器客户端。
- **受限网络环境**：直连失败时，使用 UDP 或 TCP TURN 中继完成连接。
- **小团队集中管理**：在管理后台查看在线设备、活动会话、设备活跃度、风控规则和公告。
- **自主运维**：将设备元数据与会话状态保存在自己掌控的持久卷中。

## CrossDesk Server 托管依赖

模板已包含服务端运行时、Coturn、SQLite 存储、内部 TLS 证书生成、持久化存储和公网 Ingress 路由。

### 部署依赖

- [CrossDesk 官网](https://www.crossdesk.cn/) - 产品介绍与客户端下载
- [CrossDesk Server 仓库](https://github.com/kunkundi/crossdesk-server) - 服务端源码与发布记录
- [自托管指南](https://github.com/kunkundi/crossdesk-server/blob/main/docs/DEPLOYMENT.md) - 端口、TURN 与客户端配置说明
- [管理后台指南](https://github.com/kunkundi/crossdesk-server/blob/main/docs/ADMIN.md) - 后台功能与风控说明

### 实现细节

**架构组件：**

- **CrossDesk Server**：提供安全 WebSocket 信令、设备身份、在线状态、会话协商、状态接口和管理后台。
- **Coturn 中继**：通过 UDP 与 TCP 提供 STUN/TURN 服务，并使用动态生成的临时凭证。
- **SQLite**：在持久卷中保存设备、在线状态、会话、活跃度与风控记录。
- **初始化容器**：生成持久化的 TURN 密钥和信令进程使用的内部 TLS 证书。
- **网络分配 Job**：选择 4 个连续可用 NodePort，并把 2 个 TURN 媒体端口范围写入运行中的工作负载。
- **持久卷**：提供 1 GiB 存储，挂载到 `/var/lib/crossdesk` 和应用日志目录。

**公网入口：**

- 自动生成的应用域名通过 443 端口提供 `/admin`、`/api/*`、`/stats` 和 WebSocket 信令。
- Coturn 使用 `tcp.<云域名>` 及模板分配的 NodePort。
- 管理后台地址为 `https://<应用域名>/admin`。

**资源配额：**

- CrossDesk、初始化与网络分配容器：经实测采用 `500m` CPU、`128Mi` 内存上限，请求为 `50m` CPU、`12Mi` 内存。
- Coturn 边车：经实测采用 `200m` CPU、`128Mi` 内存上限，请求为 `50m` CPU、`12Mi` 内存。
- 持久化存储：`1Gi`。

**管理方式：**

- 管理员会话保存在内存中，有效期最长 8 小时。
- 服务端重启后，管理员需要重新登录。
- 设备数据与生成的密钥保存在持久卷中，可跨重启保留。

**许可证信息：**

CrossDesk Server 使用 [GNU Lesser General Public License v3.0](https://github.com/kunkundi/crossdesk-server/blob/main/LICENSE)。

## 在 Sealos 上部署 CrossDesk Server 的优势

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，统一覆盖应用部署、扩缩容与日常运维。部署 CrossDesk Server 后，你可以获得：

- **一键部署**：无需手工拼装 Kubernetes 清单，即可启动信令服务与 TURN 中继。
- **公网 HTTPS 与 WSS 接入**：通过托管域名访问管理后台和信令服务。
- **持久状态支持**：工作负载重启后，SQLite 数据、生成密钥和证书继续保留。
- **Canvas 运维**：通过 Canvas、AI 对话和资源卡片检查服务、修改参数。
- **精简资源配置**：默认采用本工作负载经实测的 Sealos 最低资源档位。
- **Kubernetes 基础能力**：在 Sealos 界面中使用容器编排、健康探针和声明式存储。
- **按量使用资源**：业务增长后可随时调整 CPU、内存和存储。

在 Sealos 上部署 CrossDesk Server，为远程桌面客户端提供专属连接服务。

## 部署指南

1. 打开 [CrossDesk Server 模板](https://sealos.cn/products/app-store/crossdesk)，点击 **立即部署**。
2. 配置管理员凭据：
   - `admin_username`：管理后台用户名，默认值为 `admin`。
   - `admin_password`：至少 12 个字符的唯一密码。
3. 等待部署完成，通常需要 2-3 分钟。部署结束后会进入 Canvas；后续调整可通过 AI 对话或对应资源卡片完成。
4. 打开生成的 CrossDesk Server 应用地址，模板会进入 `/admin`。
5. 使用部署时填写的 `admin_username` 和 `admin_password` 登录。
6. 在每个 CrossDesk 客户端中打开 **设置 → 通用 → 自托管配置**，填写生成的应用域名和信令端口 `443`，勾选启用并保存。
7. 让两台远程桌面设备连接同一个服务器，并按照客户端流程完成设备配对或密码验证。

首次部署时，网络分配 Job 需要先确定 TURN 端口，StatefulSet 随后会以最终配置重启，因此启动时间会稍长一些。

## 登录与注册

CrossDesk Server 使用模板输入中的单一管理员账户。服务端提供管理后台，未开放用户自助注册或公开注册页面。

- **后台地址**：`https://<应用域名>/admin`
- **用户名**：部署时填写的 `admin_username`
- **密码**：部署时填写的 `admin_password`
- **会话有效期**：最长 8 小时；服务端重启后，所有管理员会话失效

管理后台提供运行概览、设备在线状态、活动会话、数据管理、风控管理、公告管理和服务端信息。

如需在部署后修改管理员密码，请在 Canvas 中打开 StatefulSet 资源卡片，修改 `ADMIN_PASSWORD` 环境变量并重启工作负载。修改账户名时，同步更新 `ADMIN_USERNAME`。

## 客户端配置

CrossDesk 客户端通过公网应用域名建立 WSS 信令连接：

- **信令主机**：`<应用域名>`
- **信令端口**：`443`
- **协议**：`wss://`

客户端使用生成的应用域名与 `443` 端口。模板中的内部自签名证书负责 Ingress 到 Pod 的连接，客户端通过 Sealos 托管的 HTTPS 入口访问服务。

客户端登录和会话建立期间，服务端会自动下发 STUN/TURN 地址与临时凭证。Coturn 主机使用 `tcp.<云域名>`，中继端口来自 Service 的动态分配。排查中继连接时，可在 Canvas 中查看生成的 Service。

## 配置

部署完成后，可通过以下方式管理应用：

- **Canvas AI 对话**：描述所需配置或资源调整。
- **资源卡片**：查看 StatefulSet、Service、Ingress、Job 和持久卷。
- **管理后台**：管理设备、活动会话、活跃度数据和访问限制。

### 输入参数

- **`admin_username`**：`/admin` 的管理员用户名，默认值为 `admin`。
- **`admin_password`**：`/admin` 的管理员密码，请使用至少 12 个字符的唯一值。

### 持久化数据

1 GiB 持久卷保存以下内容：

- SQLite 数据库：`/var/lib/crossdesk/db/crossdesk-server.db`
- 生成的证书与 TURN 密钥：`/var/lib/crossdesk`
- 应用与 Coturn 日志：`/var/log/crossdesk`

执行重大升级或后台数据清理前，请先备份持久卷。

## 扩缩容

StatefulSet 应保持单副本运行。CrossDesk Server 使用本地 SQLite 状态，并为单个 Coturn 实例分配固定 NodePort 范围；多副本部署需要共享数据库和协同的 TURN 端口分配方案。

模板固定分配 2 个 UDP 中继端口，最多支持 2 个并发 TURN 中继分配。请保持该中继端口上限不变。

如需承载更多设备或非中继流量：

1. 打开当前部署的 Canvas。
2. 选择 CrossDesk StatefulSet 资源卡片。
3. 根据实际负载提高 CPU 与内存上限。
4. 应用修改，并观察启动探针、连接数量和内存使用情况。

## 故障排查

### 管理后台返回 503

确认 `ADMIN_USERNAME` 和 `ADMIN_PASSWORD` 均非空。两个值同时存在时，后台才会启用。

### 登录失败

请使用部署时填写的准确用户名和密码。同一来源 15 分钟内连续失败 5 次，或所有来源合计失败 20 次，会触发临时登录冷却。

### 客户端无法连接

使用生成的应用域名与 `443` 端口，并确认两台客户端指向同一个服务器。检查 Ingress 与 StatefulSet 是否已经就绪。

### 媒体流量异常

在 Canvas 中检查 CrossDesk Service，确认 TURN 与中继 NodePort 已存在。查看 `/var/log/crossdesk/coturn/turn.log`，并确认对端能够访问公网 TURN 域名。

### 网络分配 Job 失败

在 Canvas 中查看 `<应用名>-network` Job 日志。该 Job 使用的 ServiceAccount 与 RoleBinding 需要读取、修改 Service 和 StatefulSet，并可重建 CrossDesk Pod。

### 重启后管理会话丢失

管理员会话保存在内存中，服务端重启后重新登录即可。设备与会话记录保存在持久卷的 SQLite 数据库中。

### 获取帮助

- [CrossDesk Server 文档](https://github.com/kunkundi/crossdesk-server/tree/main/docs)
- [CrossDesk GitHub Issues](https://github.com/kunkundi/crossdesk-server/issues)
- [Sealos Discord](https://discord.gg/wdUn538zVP)

## 更多资源

- [CrossDesk 产品官网](https://www.crossdesk.cn/)
- [CrossDesk Server 发布版本](https://github.com/kunkundi/crossdesk-server/releases)
- [CrossDesk 桌面端源码](https://github.com/kunkundi/crossdesk)

## 许可证

本 Sealos 模板遵循 Sealos templates 项目的仓库许可证政策。CrossDesk Server 本身使用 GNU Lesser General Public License v3.0。
