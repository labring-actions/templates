# 在 Sealos 上部署和托管 RustDesk

RustDesk Server 为开源 RustDesk 远程桌面客户端提供自托管 ID/会合服务和中继服务。本模板在 Sealos 上运行 RustDesk Server 1.1.16，包含持久化密钥存储和公网 TCP 访问。

![RustDesk 网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/rustdesk/website-screenshot.webp)

## 关于 RustDesk Server 托管

官方 S6 镜像在一个 supervisor 中运行 `hbbs` 和 `hbbr`。`hbbs` 负责 ID 注册、心跳、NAT 测试和会合流量，`hbbr` 在无法建立直连时中继桌面会话。

本模板以单个 StatefulSet 运行 supervisor，并通过 NodePort Service 发布 RustDesk 端口。Sealos 使用区域 TCP 网关提供公网访问，入口主机为 `tcp.<SEALOS_CLOUD_DOMAIN>`。

服务器密钥对和 SQLite 数据库保存在 `/data` 持久卷中。Pod 重启后公钥保持稳定，已配置的客户端继续使用同一服务器身份。

## 常见使用场景

- **私有远程支持**：通过自己控制的基础设施承载远程支持会话。
- **团队设备管理**：为受管工作站和服务器提供共享的自托管 ID 与中继服务。
- **加密客户端接入**：要求客户端使用 RustDesk 服务器公钥完成认证。
- **隔离测试网络**：为实验、演示和临时环境提供专用中继。
- **自托管远程桌面**：为个人设备替换第三方中继基础设施。

## RustDesk Server 托管依赖

模板包含 RustDesk Server StatefulSet、面向客户端流量的 NodePort Service、挂载到 `/data` 的持久化存储，以及指向区域 TCP 网关的 Sealos App 入口。

### 部署依赖

- [RustDesk 官网](https://rustdesk.com/) - 产品概览和客户端下载
- [RustDesk Server 文档](https://rustdesk.com/docs/en/self-host/rustdesk-server-oss/docker/) - 官方 Docker 部署与端口说明
- [RustDesk Server 仓库](https://github.com/rustdesk/rustdesk-server) - 服务器源码和发布说明
- [RustDesk Server S6 镜像](https://hub.docker.com/r/rustdesk/rustdesk-server-s6) - 本模板使用的容器镜像
- [Sealos 应用商店](https://sealos.io/products/app-store/rustdesk) - 一键部署入口

## 实现细节

**架构组件：**

- **RustDesk Server StatefulSet**：单副本运行 `rustdesk/rustdesk-server-s6:1.1.16`，同时启动 `hbbs` 和 `hbbr`。
- **NodePort Service**：通过 Sealos TCP 网关发布 `21115/TCP`、`21116/TCP`、`21116/UDP`、`21117/TCP`、`21118/TCP` 和 `21119/TCP`。
- **持久卷**：256Mi 卷挂载到 `/data`，保存 `id_ed25519`、`id_ed25519.pub` 和 `db_v2.sqlite3`。
- **Sealos App 入口**：从 Canvas 打开区域 TCP 网关 `tcp.<SEALOS_CLOUD_DOMAIN>`。
- **运行时数据库**：内嵌 SQLite 保存 ID 和节点元数据，开源服务器使用本地数据文件。

**配置：**

- **镜像**：`rustdesk/rustdesk-server-s6:1.1.16`
- **客户端端口**：`21115/TCP` 用于 NAT 测试，`21116/TCP` 和 `21116/UDP` 用于 ID 与会合，`21117/TCP` 用于中继
- **可选 WebSocket 端口**：`21118/TCP` 用于会合，`21119/TCP` 用于中继
- **公网主机**：`tcp.<SEALOS_CLOUD_DOMAIN>`，每个 Service 端口对应一个自动分配的 NodePort
- **加密选项**：`ENCRYPTED_ONLY=1` 要求客户端使用公钥，`ENCRYPTED_ONLY=0` 允许无公钥连接，适用于隔离测试
- **持久化数据**：256Mi 卷挂载到 `/data`
- **健康检查**：官方 `/usr/bin/healthcheck.sh` 用作启动、就绪和存活探针
- **运行用户**：S6 supervisor 以 root 运行，用于初始化和保护服务器密钥对

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| RustDesk Server | 50m | 500m | 12Mi | 128Mi | 256Mi |

Sealos 在线验证完成了冷启动、RustDesk 1.5.3 真实客户端注册、TCP 与 UDP 协议检查、WebSocket 升级、60 秒稳定性观察，以及 Pod 重启后的密钥持久化，应用重启次数为零。稳定运行时 CPU 约 7m，内存约 7Mi。

## 为什么在 Sealos 上部署 RustDesk Server？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，把部署、网络、存储和后续运维集中在一个界面。在 Sealos 上部署 RustDesk Server 可以获得：

- **一键部署**：无需手动拼装 StatefulSet、Service 和 TCP 网关资源。
- **持久化服务器身份**：密钥对和 SQLite 元数据保存在独立数据卷。
- **区域 TCP 访问**：通过 Sealos 网关访问 RustDesk 客户端端口，无需暴露集群节点。
- **已验证基线**：以实测通过的 500m CPU 和 128Mi 内存配置满足个人使用。
- **Canvas 运维**：从 Canvas 或 Sealos AI 对话查看 StatefulSet、Service、日志和存储。
- **按需扩容**：在中继流量或并发会话增长时提高 CPU 和内存上限。

## 部署指南

1. 打开 [RustDesk 模板](https://sealos.cn/products/app-store/rustdesk)（[国际站](https://sealos.io/products/app-store/rustdesk)）并点击 **Deploy Now**。
2. 公网使用保持 `ENCRYPTED_ONLY=1`，隔离测试可以设置为 `ENCRYPTED_ONLY=0`。
3. 等待部署完成，通常需要 2-3 分钟。在 Canvas 中确认 StatefulSet Pod 已就绪。
4. 打开 RustDesk Server Pod 日志，复制 `Key:` 后面的值。这是客户端使用的服务器公钥。
5. 打开 Service 资源，记录各端口分配的 NodePort：
   - `heartbeat`：`21115/TCP`
   - `rendezvous-tcp` 和 `rendezvous-udp`：`21116`
   - `relay`：`21117/TCP`
   - `rendezvous-ws`：`21118/TCP`
   - `relay-ws`：`21119/TCP`
6. 打开 RustDesk 桌面端或移动端，进入 **设置 → 网络 → ID/中继服务器**。
7. 填写 TCP 网关主机和对应 NodePort：
   - **ID 服务器**：`tcp.<SEALOS_CLOUD_DOMAIN>:<21116 NodePort>`
   - **中继服务器**：`tcp.<SEALOS_CLOUD_DOMAIN>:<21117 NodePort>`
   - **Key**：从 Pod 日志复制的公钥
8. 保存设置，等待客户端显示就绪状态。

## 客户端访问与登录

接入过程在 RustDesk 桌面端或移动端内完成：填写服务器地址和公钥，保存后即可连接。

每台受控设备都需要在 RustDesk 客户端中配置相同的 ID 服务器、中继服务器和公钥。从控制端输入远程 RustDesk ID，点击连接，并在受控设备上批准会话。受控设备可以在 **设置 → 安全** 中配置固定密码。

公网设备建议使用 `ENCRYPTED_ONLY=1`，并为每台设备设置独立且强度足够的固定密码。

## 扩缩容

RustDesk Server 以单副本运行。`hbbs` 和 `hbbr` 共用同一密钥对和 ReadWriteOnce 卷上的 SQLite 数据库，官方开源部署使用单一服务器身份。面对更多中继会话或更高带宽，可以在 Canvas 中提高 CPU 和内存上限，同时保持单副本。`/data` 中的 SQLite 元数据或日志接近存储上限时，可以扩大持久卷，并在重大升级前备份卷。

## 故障排查

### 保存服务器配置后客户端仍显示离线

确认 ID 服务器字段包含 `21116` 对应的 NodePort，主机使用 `tcp.<SEALOS_CLOUD_DOMAIN>`。检查 Key 与当前 Pod 日志一致，并确认 `ENCRYPTED_ONLY` 使用预期值。

### RustDesk 报告 NAT 测试失败

Sealos 为各端口独立分配 NodePort，客户端无法通过 ID 端口减一推导 `21115` 的 NAT 测试端口。ID 服务器和中继服务器字段填写明确 NodePort 后，注册和中继可以正常工作，此 NAT 测试提示属于当前 NodePort 部署的预期现象。

### ID 注册成功但远程会话失败

把中继服务器设置为 `tcp.<SEALOS_CLOUD_DOMAIN>:<21117 NodePort>`，并确认 Service 仍发布 `relay` 端口、公网 TCP 网关可以访问该端口。

### 重新部署后公钥发生变化

公钥保存在 `/data` 卷中。删除 Instance 或 PVC 会创建新的服务器身份，已有客户端需要更新为新公钥。移除部署前请先备份数据卷。

### Pod 一直处于 Pending

检查命名空间是否有 256Mi 可用存储，并在 Canvas 中查看 PVC 事件。存储供应失败会阻止 StatefulSet 启动。

### 获取帮助

- [RustDesk Server 文档](https://rustdesk.com/docs/)
- [RustDesk Server GitHub Issues](https://github.com/rustdesk/rustdesk-server/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

RustDesk Server 基于 [AGPL-3.0 License](https://github.com/rustdesk/rustdesk-server/blob/master/LICENCE) 发布。本 Sealos 模板遵循 templates 仓库许可证。
