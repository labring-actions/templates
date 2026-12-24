# 在 Sealos 上部署和托管 Warpgate

Warpgate 是自托管的堡垒机与特权访问网关，统一代理 SSH、HTTPS、MySQL、PostgreSQL、Kubernetes、RDP 和 VNC 目标。本 Sealos 模板运行官方 Warpgate 0.32.0 镜像，提供持久化数据卷、自动 HTTPS、首次启动自动初始化、会话录制和 Web 管理控制台。

![Warpgate 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/warpgate/website-screenshot.webp)

## 关于 Warpgate 托管

Warpgate 为内部服务器和服务提供统一的认证入口。管理员可以定义目标、用户、角色、凭据策略和审批规则，用户继续使用原生 SSH 和数据库客户端，无需在目标机器上安装代理。管理控制台集中展示活动会话、连接历史、录制文件、登录保护、网络状态和 GitOps 状态。

本模板运行一个 StatefulSet，包含一个 `setup` 初始化容器和一个监听 `8888` 端口的主应用容器。`/data` 挂载 1Gi ReadWriteOnce 数据卷，保存生成的 `warpgate.yaml`、SQLite 数据库、TLS 证书、录制文件和运行时数据。初始化容器在每次 Pod 启动时执行 `unattended-setup`，并传入 `--if-config-exists=bootstrap`；首次启动创建 `admin` 账号，后续启动复用现有配置和凭据。

公网 HTTPS Ingress 发布管理控制台和 HTTP 网关监听器。`2222` 端口的 SSH 监听器和 `33306` 端口的 MySQL 监听器通过应用 Service 在集群内提供。若要从公网访问原生协议，需要在 Service 前增加支持 TCP 的负载均衡器或私有网络通路。

## 常见使用场景

- **SSH 堡垒机**：按用户和角色分配内部 Linux 主机访问权限，无需分发共享 SSH 密钥。
- **数据库访问网关**：让 MySQL 和 PostgreSQL 客户端通过统一审计入口连接，使用独立用户凭据。
- **Web 应用代理**：为内部 HTTP 服务增加 SSO、角色校验、临时票据和会话录制。
- **远程桌面访问**：通过浏览器访问隔离工作站和实验机的 RDP、VNC 桌面。
- **合规与审计**：录制会话、查看连接历史，并为敏感目标配置管理员审批。
- **小团队身份网关**：在自托管服务中组合本地密码、OTP、LDAP 和 OpenID Connect SSO。

## Warpgate 托管依赖

本模板创建 Warpgate StatefulSet、`setup` 初始化容器、主应用容器、1Gi 数据卷、多端口 ClusterIP Service、HTTPS Ingress 和 Sealos 应用入口。镜像内置 Web 控制台、HTTP 网关、SSH 服务、MySQL 代理、PostgreSQL 代理、SQLite 数据库、录制存储和命令行恢复工具。单副本部署无需外部数据库、缓存或对象存储。

### 部署依赖

- [Warpgate 官方网站](https://warpgate.null.page/) - 产品概览、支持的协议和功能说明
- [Warpgate 官方文档](https://warpgate.null.page/docs/) - 目标、用户、角色、SSO、OTP、录制和运维指南
- [官方 Docker 指南](https://warpgate.null.page/getting-started-on-docker/) - Docker 镜像、`/data` 卷、端口和首次初始化
- [官方 Kubernetes 指南](https://warpgate.null.page/getting-started-on-kubernetes/) - Kubernetes 部署模型和 Service 结构
- [官方 Helm Chart](https://github.com/warp-tech/warpgate/tree/v0.32.0/helm/warpgate) - 无人值守初始化、探针、持久化和可选 PostgreSQL
- [Warpgate GitHub 仓库](https://github.com/warp-tech/warpgate) - 源代码、版本、问题和安全策略
- [Warpgate GHCR 镜像](https://github.com/warp-tech/warpgate/pkgs/container/warpgate) - 已发布容器镜像
- [Warpgate 版本说明](https://github.com/warp-tech/warpgate/releases) - 版本历史和升级说明
- [Warpgate 管理员恢复指南](https://warpgate.null.page/recovering-access/) - 重置管理员密码和 HTTP 认证策略
- [Warpgate 备份指南](https://warpgate.null.page/backup/) - 配置、数据库、TLS、加密密钥和录制文件备份要求

## 实现细节

**架构组件：**

- **Warpgate StatefulSet**：一个副本，运行官方 `ghcr.io/warp-tech/warpgate:0.32.0` 镜像，包含一个主应用容器。
- **`setup` 初始化容器**：执行 `warpgate unattended-setup`，设置管理员密码、HTTP 端口 `8888`、SSH 端口 `2222`、MySQL 端口 `33306`、会话录制和公网外部主机。
- **主应用容器**：执行 `warpgate run`，提供管理控制台、HTTP 网关、SSH 监听器、MySQL 监听器、SQLite 数据库、会话录制和后台会话管理。
- **持久化数据卷**：`/data` 挂载 1Gi ReadWriteOnce 卷，保存 `warpgate.yaml`、`db/db.sqlite3`、TLS 证书和私钥、录制文件及运行时状态。
- **Service**：ClusterIP Service 提供命名端口 `http`（`8888`）、`ssh`（`2222`）和 `mysql`（`33306`），指向相同容器端口。
- **HTTPS Ingress**：发布生成的公网主机名，在边缘终止公共证书，以 HTTPS 连接 Pod 并关闭证书校验，转发 WebSocket 升级，接受 32Mi 请求体，代理超时为 3600 秒。
- **Sealos 应用入口**：在桌面和 Launchpad 中创建快捷方式，打开生成的公网 HTTPS 地址。
- **安全上下文**：Pod 以 UID/GID `1000` 运行，启用 `RuntimeDefault` seccomp，禁止提权并丢弃全部 Linux capabilities。

**配置：**

- **镜像**：`ghcr.io/warp-tech/warpgate:0.32.0`
- **容器和 Service 端口**：`8888` HTTP/HTTPS 网关和管理控制台，`2222` SSH，`33306` MySQL
- **公网入口**：`https://<app_host>.<Sealos 域名>/@warpgate/admin`
- **外部主机**：初始化命令使用 `--external-host=<app_host>.<Sealos 域名>`，确保登录 Cookie 和跳转地址使用公网主机
- **管理员输入**：`admin_password` 为必填项；内置用户名为 `admin`
- **首次启动**：初始化容器生成 `warpgate.yaml`、自签名 TLS 证书、SSH 主机和客户端密钥、根 CA、SQLite 数据库和管理员账号
- **后续启动**：`--if-config-exists=bootstrap` 保留现有配置和密码，并在数据库为空时执行引导
- **TLS 路径**：`/data/tls.certificate.pem` 和 `/data/tls.key.pem`；证书为自签名，因此 Ingress 使用 `proxy-ssl-verify: off`
- **数据库路径**：`/data/db/db.sqlite3`，使用 WAL 模式，保存用户、角色、目标、凭据、策略、临时票据、审批和会话状态
- **录制路径**：`/data/recordings`，启用磁盘录制和会话记录
- **健康检查**：启动、就绪和存活探针执行 `warpgate -c /data/warpgate.yaml healthcheck`；启动探针允许 60 次、每次间隔 5 秒
- **时区**：`TZ=Asia/Shanghai`
- **运行身份**：固定 UID/GID `1000`，`fsGroup: 1000`
- **代理行为**：Ingress 转发 `Host`、`X-Forwarded-Proto`、`Upgrade` 和 `Connection` 头，确保浏览器会话、SSO 跳转和 Web 终端使用公网源

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Warpgate | 50m | 500m | 12Mi | 128Mi | `/data` 处 1Gi ReadWriteOnce PVC |
| `setup` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 共享 `/data` PVC |

Sealos 线上验证覆盖首次启动、管理员登录、创建非管理员用户、添加密码凭据、用户页面、目标页面、会话状态、SSH Banner 握手、MySQL 握手、缺失静态资源返回 HTTP `404`、60 秒稳定性观察，以及 Pod 替换后配置、管理员密码和浏览器会话保持，主容器重启次数为零。最终 `500m/128Mi` 档位采样为 `27m` CPU 和 `19Mi` 内存；同一档位也完成了首次初始化和全部密钥、证书生成，未发生重启。

## 为什么在 Sealos 上部署 Warpgate？

- **一键堡垒机栈**：通过一个模板创建应用、持久化数据卷、自动初始化、Service、HTTPS Ingress 和桌面入口。
- **托管公网 HTTPS**：无需单独维护反向代理和证书流程即可发布管理控制台与 HTTP 网关。
- **持久化身份与审计状态**：用户、目标、角色、凭据、票据、审批、会话历史和录制文件在 Pod 替换后保留。
- **自动引导**：首次启动自动生成配置、TLS 证书、SSH 密钥、数据库和管理员账号。
- **Kubernetes 运维**：在 Canvas 或 Sealos AI 对话中查看 Pod、日志、卷、资源卡和事件。
- **命名空间隔离**：网关和凭据数据库运行在独立命名空间，通过集群网络连接私有目标。
- **按量使用资源**：从实测 `500m/128Mi` 档位开始，录制量或并发会话增长时再提升 CPU、内存或存储。

## 部署指南

1. 打开 [Warpgate 模板](https://sealos.io/products/app-store/warpgate)，点击 **Deploy Now**。
2. 输入 12-64 个字符且不含双引号的强管理员密码，保留生成的应用程序名称和主机名。
3. 提交部署。典型部署在 2-3 分钟内完成，首次拉取镜像可能更久。
4. StatefulSet 就绪后，打开 `https://<app_host>.<Sealos 域名>/@warpgate/admin`。
5. 使用用户名 `admin` 和第 2 步输入的密码登录。
6. 打开 **Manage > Users > Add a user** 创建非管理员用户，再添加密码、公钥、OTP、证书或 SSO 凭据。
7. 打开 **Manage > Targets > Add a target**，选择协议、内部主机、端口和允许访问的角色。
8. 打开 **Status > Sessions**，确认管理员会话可见且连接历史正常记录。
9. 生产使用前，为自定义域名安装正式证书，或继续使用 Sealos TLS 主机名和 Ingress 证书。

## 登录与访问

公网入口为 `https://<app_host>.<Sealos 域名>/@warpgate/admin`。内置管理员用户名固定为 `admin`，密码来自必填的 `admin_password` 部署输入。

根路径 `/` 是 HTTP 网关监听器；在建立用户会话或请求主机匹配某个 HTTP 目标前，它会返回 HTTP `401`。管理控制台位于 `/@warpgate/admin`，浏览器中直接使用该路径。

登录后，在 **Manage > Users** 中为每位使用者创建独立账号，避免共享管理员账号。用户可以获得密码、SSH 公钥、X.509 证书、OTP 或 SSO 身份。访问角色和管理角色分别控制可连接的目标和可访问的管理页面。

如果管理员密码丢失，在 Pod 内执行交互式恢复命令：

```bash
kubectl exec -it -n <namespace> <app-name>-0 -c <app-name> -- \
  /usr/local/bin/warpgate -c /data/warpgate.yaml recover-access
```

命令会提示选择用户并输入新密码，随后把该账号的 HTTP 认证策略设置为仅密码。镜像为 distroless，需直接调用二进制；Pod 必须分配交互式 TTY。

在已有部署中修改模板输入 `admin_password` 不会重置已保存的密码。初始化容器保留现有数据库和凭据；已有安装请使用 `recover-access`。

## 使用 Warpgate

- **目标**：添加 SSH、HTTP、MySQL、PostgreSQL、Kubernetes、RDP 或 VNC 目标，选择目标主机、端口、协议选项和允许访问的角色。
- **用户与凭据**：创建用户后添加密码、公钥、证书、OTP 或 SSO 提供商；访问角色和管理角色分开分配。
- **访问角色**：按角色组织目标和用户，用户只能看到已授权角色中的目标。
- **临时票据**：为指定目标签发限时访问凭据，无需创建永久账号。
- **会话审批**：要求管理员在连接到达目标前批准指定会话。
- **录制**：在状态页面回放 SSH、HTTP、RDP、VNC、MySQL 和 PostgreSQL 会话；本模板将录制文件保存在 `/data` 卷。
- **登录保护**：在 **Status > Login protection** 查看被封禁的 IP 和被锁定的账号。
- **审计日志**：在 **Log** 页面查看认证、管理和连接事件。
- **GitOps**：需要可复现的目标和角色管理时，通过命令行或 GitOps 集成应用版本化资源文件。

## 原生端口、录制与备份

Service 在命名空间内暴露 `8888`、`2222` 和 `33306`。SSH 客户端连接 `<app-name>:2222`，MySQL 客户端连接 `<app-name>:33306`，管理控制台通过 HTTPS Ingress 发布。公网 SSH 或 MySQL 访问需要支持 TCP 的负载均衡器或私有网络路由；HTTP Ingress 只发布 Web 监听器。需要 PostgreSQL、RDP、VNC 或 Kubernetes 监听器时，在初始化命令中启用对应端口，并在 Service 中增加同名端口后再对外暴露。

录制使用 `/data/recordings` 磁盘存储。完整备份包括 `warpgate.yaml`、整个 `/data` 目录、`db/db.sqlite3`、TLS 证书和私钥、生成的 SSH 与 CA 材料以及全部录制文件。需要一致副本时，先暂停 StatefulSet 再复制完整数据卷：

```bash
kubectl scale -n <namespace> statefulset/<app-name> --replicas=0
# 对 /data 卷做快照或复制。
kubectl scale -n <namespace> statefulset/<app-name> --replicas=1
```

卷支持时优先使用 Sealos 卷快照。未配置 `WARPGATE_ENCRYPTION_KEY` 静态加密时，数据库中的目标凭据为明文，需要妥善保护备份。恢复时使用相同 Warpgate 版本和完整数据目录。

## 扩缩容

本模板固定一个 StatefulSet 副本，并将 Sealos 最小和最大副本数都设为 `1`。SQLite 和 ReadWriteOnce `/data` 卷采用单写模型。运行多个 Warpgate 副本需要外部 PostgreSQL 或 MySQL 数据库、S3 或 Azure Blob 等共享录制存储、所有节点一致的静态加密密钥，以及 HTTP 监听器之间的集群网络。该拓扑应使用官方 Helm Chart 或自定义部署。

当前支持的扩缩容路径是纵向调整。登录页面、录制回放或大量并发会话增加时，在资源卡中提高 CPU 和内存。实测档位为 `500m` CPU 和 `128Mi` 内存，采样为 `27m` 和 `19Mi`。录制库较大、同时在线用户较多或回放会话较长时，可将内存限制提升到 `256Mi` 或 `512Mi`。

`/data` 卷初始为 1Gi，可在 StatefulSet 卷声明或 Sealos 卷资源卡中扩容。录制文件是主要增长来源。为高流量目标启用录制前先扩容，并保留足够的 SQLite WAL 和临时文件空间。

## 故障排查

### 公网地址返回 HTTP 401

HTTP 监听器的根路径是网关，管理控制台不在这里。直接打开 `https://<app_host>.<Sealos 域名>/@warpgate/admin`。控制台页面返回 HTTP `200`，无会话时跳转到 `#/login`。在用户完成认证或请求主机匹配 HTTP 目标前，`/` 返回 `401` 属于预期行为。

### 管理员密码失效

初始化容器不会重置已有数据库。执行交互式恢复命令：

```bash
kubectl exec -it -n <namespace> <app-name>-0 -c <app-name> -- \
  /usr/local/bin/warpgate -c /data/warpgate.yaml recover-access
```

选择 `admin`，输入新密码并确认重置 HTTP 策略。修改模板输入只影响全新的 `/data` 卷。

### Ingress 返回 HTTP 502 或 TLS 错误

Warpgate 在 `8888` 端口使用自签名证书提供 HTTPS。Ingress 必须保留 `nginx.ingress.kubernetes.io/backend-protocol: HTTPS` 和 `nginx.ingress.kubernetes.io/proxy-ssl-verify: off`。在 `/data` 安装自定义证书后替换 TLS 文件并重启 StatefulSet，或在 Ingress 终止 TLS，Pod 到 Ingress 之间继续使用生成证书。

### 公网 SSH 或 MySQL 客户端无法连接

模板只通过 Ingress 发布 HTTP 监听器。SSH 和 MySQL 端口由命名空间内的 ClusterIP Service 暴露。可从同命名空间的其他 Pod 连接，使用私有网络通路，或在 Service 前增加支持 TCP 的负载均衡器。集群没有可用的负载均衡实现时，不要将 Service 改为 `LoadBalancer`。

### 复用数据卷后 setup 初始化容器失败

模板使用 `--if-config-exists=bootstrap` 保留现有配置并初始化空数据库。数据卷包含不完整或版本不兼容的配置时，检查初始化容器日志：

```bash
kubectl logs -n <namespace> <app-name>-0 -c setup
```

恢复一致的 `/data` 备份，或使用全新数据卷。删除数据卷前先备份数据库、录制文件和 TLS 材料。

### Pod 被 `OOMKilled` 终止

实测档位为 `128Mi`。录制库较大、活动会话较多或多人同时回放时可能超出该预算。将内存限制提升到 `256Mi` 或 `512Mi`，并检查重启次数：

```bash
kubectl describe pod -n <namespace> <app-name>-0
```

录制回放通过 Pod 流式传输文件，内存占用会随并发观看人数增长。

### Pod 替换后会话丢失

浏览器会话和历史记录保存在 SQLite 数据库和 `/data` 卷。会话消失时，确认 PersistentVolumeClaim 为 Bound、Pod 使用同一个卷，且 `/data/db/db.sqlite3` 存在。以新应用名重新部署会创建新数据卷和新数据库。

### 获取帮助

- [Warpgate 官方文档](https://warpgate.null.page/docs/)
- [Warpgate Docker 指南](https://warpgate.null.page/getting-started-on-docker/)
- [Warpgate Kubernetes 指南](https://warpgate.null.page/getting-started-on-kubernetes/)
- [Warpgate 反向代理指南](https://warpgate.null.page/reverse-proxy/)
- [Warpgate 管理员恢复指南](https://warpgate.null.page/recovering-access/)
- [Warpgate GitHub Issues](https://github.com/warp-tech/warpgate/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Warpgate 使用 [Apache License 2.0](https://github.com/warp-tech/warpgate/blob/v0.32.0/LICENSE) 许可。本 Sealos 模板使用 templates 仓库许可证。
