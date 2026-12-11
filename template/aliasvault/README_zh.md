# 在 Sealos 上部署和托管 AliasVault

AliasVault 是注重隐私的密码管理器，内置邮箱别名、端到端加密密码库、TOTP、Passkey，以及浏览器和移动客户端。本 Sealos 模板运行官方 AliasVault 0.32.0 all-in-one 镜像，提供自动 HTTPS、四个持久化数据目录、内置 PostgreSQL、Nginx、SMTP、管理应用和任务运行器。

![AliasVault 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/aliasvault/website-screenshot.webp)

## 关于 AliasVault 托管

AliasVault 为每个网站生成独立身份和邮箱别名，同时把解密密钥保存在客户端密码库中。服务器保存加密后的密码库版本、账户元数据、邮件路由状态和收到的邮件。Web 客户端提供登录项目、别名、银行卡、备注、文件夹、导入导出、双因素认证和主密码锁定模型。

all-in-one 镜像通过 s6-overlay 集成 PostgreSQL、Nginx、Web 客户端、ASP.NET API、Blazor 管理应用、SMTP 收件服务和后台任务运行器。本模板用一个 StatefulSet 运行这组服务。上游项目针对大型生产部署推荐多容器架构；all-in-one 镜像保持 Sealos 模板紧凑，并沿用官方单容器部署路径。

公网 HTTPS Ingress 发布客户端应用和 `/admin` 管理应用。ClusterIP Service 同时在命名空间内提供 SMTP `25` 和提交端口 `587`。公网收件需要在 Service 端口前增加支持 TCP 的通路，并为自有域名配置 MX、A、PTR、防火墙和 TLS。

## 常见使用场景

- **个人隐私管理**：使用一个密码库，并为每个在线账户创建不同邮箱别名。
- **密码迁移**：从 KeePass、Bitwarden、Chrome、Firefox 及其他受支持的管理器导入凭据。
- **邮箱隔离**：在密码库内管理别名和邮件，同时保持主邮箱地址私密。
- **自托管身份数据**：在自有基础设施上保存加密密码库和账户元数据。
- **跨设备访问**：把 Web 应用与官方浏览器扩展、iOS 或 Android 客户端配合使用。
- **恢复演练**：在受控命名空间中验证导出、恢复、锁定解锁、SMTP 和持久卷行为。

## AliasVault 托管依赖

模板创建 AliasVault StatefulSet、主应用容器、四个 1Gi ReadWriteOnce 数据卷、三端口 ClusterIP Service、HTTPS Ingress 和 Sealos 应用入口。PostgreSQL、Nginx、SMTP、API、管理服务、客户端服务和任务运行器都在容器内运行。只有启用自有入站邮件域名时，才需要额外配置外部 DNS 和 TCP 转发。

### 部署依赖

- [AliasVault 官方网站](https://www.aliasvault.com/) - 产品概览、安全模型、客户端和自托管说明
- [AliasVault 官方文档](https://docs.aliasvault.com/) - 安装、配置、邮箱域名、安全和运维指南
- [all-in-one Docker Compose 指南](https://docs.aliasvault.com/installation/docker-compose/) - 官方单容器部署、端口、数据卷和 SMTP 配置
- [Docker 故障排查指南](https://docs.aliasvault.com/installation/docker-compose/troubleshooting/) - PostgreSQL、邮件投递、管理端和证书故障
- [私有与公共邮箱域名](https://docs.aliasvault.com/installation/docs/private-vs-public-email/) - SpamOK 域名和自有域名的差异
- [安全白皮书](https://docs.aliasvault.com/security-whitepaper) - 零知识架构、加密和威胁模型
- [AliasVault GitHub 仓库](https://github.com/aliasvault/aliasvault) - 源代码、版本、问题和安全策略
- [AliasVault GHCR 镜像](https://github.com/aliasvault/aliasvault/pkgs/container/aliasvault) - 本模板使用的官方容器镜像
- [自托管资源配置](https://github.com/aliasvault/aliasvault/tree/1f454e6/dockerfiles) - 上游 all-in-one compose 文件和部署说明

## 实现细节

**架构组件：**

- **AliasVault StatefulSet**：一个副本运行 `ghcr.io/aliasvault/aliasvault:0.32.0`，主容器名称与应用名称一致。
- **内置应用栈**：PostgreSQL、Nginx、Web 客户端、ASP.NET API、Blazor 管理服务、SMTP 收件服务和任务运行器由同一容器内的 s6-overlay 管理。
- **`/database` 数据卷**：一个 1Gi ReadWriteOnce 声明，保存 PostgreSQL 数据、用户、加密密码库、邮件元数据和后台任务状态。
- **`/logs` 数据卷**：一个 1Gi ReadWriteOnce 声明，保存应用、各服务、Nginx 和 PostgreSQL 日志。
- **`/secrets` 数据卷**：一个 1Gi ReadWriteOnce 声明，保存生成的 PostgreSQL 密码、JWT 签名密钥和数据保护证书密码。
- **`/certificates` 数据卷**：一个 1Gi ReadWriteOnce 声明，保存生成的证书和 SMTP 证书材料。
- **Service**：ClusterIP Service 提供命名端口 `http`（`80`）、`smtp`（`25`）和 `submission`（`587`）。
- **HTTPS Ingress**：发布生成的 Sealos 主机名，在边缘终止公共 TLS，以 HTTP 转发到 `80`，接受 32Mi 请求体并设置 300 秒代理超时。
- **Sealos 应用入口**：从桌面和 Launchpad 打开公网 HTTPS 地址。
- **Pod 安全上下文**：启用 `RuntimeDefault` seccomp，禁用服务账号令牌，并为四个持久卷设置固定组所有权。

**配置：**

- **镜像**：`ghcr.io/aliasvault/aliasvault:0.32.0`
- **公网入口**：`https://<app_host>.<Sealos 域名>/`
- **管理入口**：`https://<app_host>.<Sealos 域名>/admin`
- **API 健康端点**：`/api`，API 就绪后返回 `OK`
- **端口**：HTTP `80`、SMTP `25`、提交 `587`
- **公网主机名**：`HOSTNAME=<app_host>.<Sealos 域名>`，确保生成的链接使用 Sealos 地址
- **TLS 卸载**：Sealos Ingress 终止公网 TLS；容器继续在 `80` 提供 HTTP，并设置 `FORCE_HTTPS_REDIRECT=false`
- **注册开关**：`PUBLIC_REGISTRATION_ENABLED=true`；首次访问即可创建密码库账户
- **密钥目录**：`SECRETS_PATH=/secrets`；数据卷为空时，启动流程生成数据库密码、JWT 密钥和数据保护密码
- **邮箱域名**：`PRIVATE_EMAIL_DOMAINS` 为空，客户端使用公共 SpamOK 域名池；配置自有入站域名后切换到私有模式
- **上传上限**：`MAX_UPLOAD_SIZE_MB=32`；更大的请求体会在 Nginx 或 Ingress 返回 HTTP `413`
- **时区**：`TZ=Asia/Shanghai`
- **启动探针**：每五秒请求一次 HTTP `GET /api`，为 PostgreSQL 初始化、证书生成和数据库迁移预留 180 秒
- **就绪与存活探针**：HTTP `GET /api`，请求超时为五秒
- **运行用户**：UID 和 GID 为 `0`；内置 PostgreSQL、Nginx 和 s6-overlay 进程管理需要 root 文件权限及镜像内的本地用户管理能力
- **首次启动**：初始化 PostgreSQL，生成运行时密钥和自签名证书，执行迁移，再启动全部六个服务
- **持久化**：四个 1Gi ReadWriteOnce 声明，分别挂载到 `/database`、`/logs`、`/secrets` 和 `/certificates`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| AliasVault all-in-one 容器 | 400m | 4 | 102Mi | 1024Mi | `/database`、`/logs`、`/secrets`、`/certificates` 各一个 1Gi ReadWriteOnce PVC |

Sealos 线上验证覆盖首用户注册、欢迎向导、带用户名和密码的登录项目、SpamOK 域名邮箱别名、密码库锁定解锁、退出与密码登录、管理登录页、`25` 和 `587` 的 SMTP 监听，以及连续 60 秒在密码库和邮件页面之间的导航操作。最终采样峰值为 `55m` CPU 和 `642Mi` 内存，重启次数为零。冷启动采样选择 4 CPU，因为 3 CPU 档位出现约 19.8% 的 CFS 节流；4 CPU 档位完成 60 秒窗口且没有新增节流周期。

## 为什么在 Sealos 上部署 AliasVault？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，把部署、网络、存储和运维集中在一个界面。在 Sealos 上部署 AliasVault 可以获得：

- **一键应用栈**：通过一个模板创建 AliasVault、内置数据库、反向代理、邮件服务、数据卷、Service 和 Ingress。
- **托管公网 HTTPS**：使用 Sealos 证书发布密码库和管理应用，同时保持内部服务私有。
- **持久化加密状态**：数据库、生成密钥、日志和证书在 Pod 替换与应用滚动后保留。
- **弹性 CPU 突发**：从较低请求起步，允许迁移密集的 all-in-one 镜像在冷启动期间使用最多 4 CPU。
- **私有邮件扩展路径**：需要加密入站别名时，增加 TCP 负载均衡、DNS 记录和自有域名。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话查看 Pod、事件、日志、数据卷和资源卡。
- **按量使用资源**：密码库流量、邮件历史和保留数据增长时，再提高请求、内存限制或持久卷容量。

## 部署指南

1. 打开 [AliasVault 模板](https://sealos.io/products/app-store/aliasvault)，点击 **Deploy Now**。
2. 保留生成的应用名称和域名，检查四个 1Gi 数据卷，然后提交部署。
3. 等待 StatefulSet 就绪。典型部署在 2-3 分钟内完成，首次拉取镜像和初始 PostgreSQL 迁移可能更久。
4. 打开公网 HTTPS 地址，在起始页点击 **创建新密码库** 或 **设置**。
5. 输入用户名和邮箱地址，然后创建强主密码。
6. 完成或跳过欢迎向导，再创建第一个登录项目、别名、银行卡或备注。
7. 打开 `/admin` 检查管理登录页。需要服务器统计、用户管理、日志、维护和邀请功能时再配置管理员访问。

## 登录与首次设置

客户端入口为 `https://<app_host>.<Sealos 域名>/`。首个账户通过 `/user/start` 或登录页的 **创建新密码库** 建立。注册流程收集用户名、用于账户联系的邮箱地址和主密码。主密码在浏览器内加密密码库，并发送到服务器。添加数据前，请把主密码保存到密码管理器或实体恢复记录。

注册完成后，AliasVault 打开欢迎向导，介绍别名生成方式并显示主密码警告。点击 **入门** 进入项目主视图，再通过 **新建** 添加登录、别名、银行卡或备注。

管理应用位于 `/admin`。新容器会显示 **Admin User Not Configured**，本模板把管理员密码留到首次设置。在 Pod 内生成管理员密码：

```bash
kubectl exec -it -n <namespace> <app-name>-0 -- /usr/local/bin/aliasvault reset-admin-password
kubectl delete pod -n <namespace> <app-name>-0
```

命令会打印生成的管理员密码。保存密码，等待替换 Pod 就绪，打开 `/admin`，使用用户名 `admin` 和生成的密码登录。

密码库主密码没有服务端恢复路径。主密码丢失后，加密密码库无法打开。请在密码库解锁状态下使用 **设置 > 导入 / 导出** 维护加密或完整导出。管理员密码独立于密码库主密码，可通过 `aliasvault reset-admin-password` 重新生成。

## 使用 AliasVault

- **创建登录项目**：打开 **新建 > 登录**，填写服务名称、URL、用户名和密码。密码字段旁提供生成器。
- **生成密码**：使用密码生成按钮，或调整每个凭据的长度设置。
- **创建邮箱别名**：打开 **新建 > 别名**，填写名称和网站 URL 后保存。`PRIVATE_EMAIL_DOMAINS` 为空时，AliasVault 使用 `<name>@spamok.com` 一类 SpamOK 地址。
- **查看别名邮件**：打开别名项目或 **邮件** 页面。详情页会刷新收件箱，并展示发送到别名地址的邮件。
- **保存备注和银行卡**：使用相应项目类型管理安全备注、支付卡、身份和其他凭据。
- **整理密码库**：创建文件夹，使用搜索，并在项目编辑器中把项目归入文件夹。
- **导入现有数据**：打开 **设置 > 导入 / 导出**，选择 KeePass、Bitwarden、Chrome、Firefox 或其他受支持来源。
- **启用双因素认证**：打开 **设置 > 双因素认证**，注册 TOTP 身份验证器。
- **锁定密码库**：打开账户菜单并选择 **锁定密码库**，或使用 `g+l` 快捷键。解锁时输入主密码。
- **退出登录**：打开账户菜单并确认 **退出登录**。下次登录需要账户邮箱或用户名和账户密码，随后再输入主密码解锁。
- **使用官方客户端**：打开 **设置 > 扩展与应用** 获取 Chrome、Firefox、Edge、Safari、iOS 和 Android 客户端，再把客户端服务器地址设置为公网 HTTPS URL。

## 邮箱别名、SMTP 与自有域名

本模板保持 `PRIVATE_EMAIL_DOMAINS` 为空。该模式无需控制 DNS，通过 SpamOK 运营的公共域名提供服务，创建别名和读取收件箱都可以直接使用。SpamOK 域名适用于测试、一次性注册和低敏感别名；知道别名地址的人可以读取对应邮件。

容器监听 SMTP `25` 和提交端口 `587`，Service 在命名空间内发布这两个端口。HTTP Ingress 只发布 Web 流量。要让自有域名收件，需要为 Service 提供支持 TCP 的负载均衡器或私有网络通路，发布邮件域名的 MX 记录和 SMTP 主机名的 A 记录，配置反向 DNS，在网络防火墙放行 `25` 和 `587`，并把 `PRIVATE_EMAIL_DOMAINS` 设置为逗号分隔的域名列表。

本模板关闭 SMTP TLS。启用 STARTTLS 时，把包含证书和私钥的 PEM 文件放到 `/certificates/smtp`，设置 `SMTP_TLS_ENABLED=true` 和 `SMTP_ADVERTISED_HOSTNAME` 为公网邮件主机名，然后重启 StatefulSet。证书 SAN 需要覆盖全部私有邮件域名。

## 存储、备份与恢复

四个数据卷的挂载路径如下：

| 路径 | 内容 | 初始容量 |
| --- | --- | ---: |
| `/database` | PostgreSQL 数据、用户、加密密码库版本、别名、邮件元数据和邮件正文 | 1Gi |
| `/logs` | 应用、API、管理端、SMTP、任务运行器、Nginx 和 PostgreSQL 日志 | 1Gi |
| `/secrets` | 生成的 PostgreSQL 密码、JWT 密钥和数据保护证书密码 | 1Gi |
| `/certificates` | 生成的 HTTP 证书和可选 SMTP 证书材料 | 1Gi |

上游自托管要求至少 5GB 可用磁盘，并建议为持续使用预留 16GB。Sealos 模板把每个声明从 1Gi 起步。邮件附件、密码库版本或统计增长时，优先扩容 `/database`；日志保留量增加时，扩容 `/logs`。

需要一致备份时，先停止工作负载，再复制四个数据卷：

```bash
kubectl scale -n <namespace> statefulset/<app-name> --replicas=0
# 对四个持久卷做快照或复制。
kubectl scale -n <namespace> statefulset/<app-name> --replicas=1
```

卷支持时优先使用 Sealos 卷快照。完整恢复需要四个路径。`/secrets` 与 `/database` 必须来自同一备份时间点，因为数据库密码和应用加密材料是一并生成的。密码库导出是用户数据层面的恢复路径，适合与卷快照配合使用。

## 扩缩容

以单个 StatefulSet 副本运行。内置 PostgreSQL、root 运行的运行时文件、ReadWriteOnce 声明和本地进程监督共同构成单写入栈。多副本会创建互相独立的数据卷和数据库。更大规模部署可以迁向上游多容器架构，并使用托管 PostgreSQL 和外部 SMTP 或反向代理层。

Sealos 支持的扩缩容路径是纵向调整。邮件历史、大型密码库导入或较多并发会话提高工作集时，把内存限制提升到 `2048Mi`。冷启动变慢或持续节流时，再把 CPU 限制提高到 `4` 以上。命名空间需要更高的保证份额时，CPU 请求可以随下一档资源阶梯一起提高。

加密版本和邮件附件累积时扩容 `/database`。日志保留窗口增长时扩容 `/logs`。数据库和日志声明保持至少 20% 空闲，为 PostgreSQL checkpoint、WAL 文件和日志轮转留出余量。

## 故障排查

### Pod 启动持续数分钟

首次冷启动需要初始化 PostgreSQL、生成 `/secrets`、创建证书、执行 26 个迁移，并等待 API、SMTP、任务运行器、管理端和客户端服务。通过日志跟踪启动：

```bash
kubectl logs -n <namespace> <app-name>-0 --follow
kubectl get pod -n <namespace> <app-name>-0 -o wide
```

保持至少 4Gi 可用存储，并允许 180 秒启动探针窗口。首次拉取镜像会在容器启动前额外增加时间。

### 公网页面正常，但 `/admin` 提示管理员用户未配置

在 Pod 内生成管理员密码，然后重启 Pod：

```bash
kubectl exec -it -n <namespace> <app-name>-0 -- /usr/local/bin/aliasvault reset-admin-password
kubectl delete pod -n <namespace> <app-name>-0
```

保存打印的密码，等待新 Pod 就绪，在 `/admin` 使用用户名 `admin` 登录。

### 主密码丢失

使用保持解锁状态的现有客户端，或恢复此前导出的密码库备份。服务器保存加密后的密码库版本，没有主密码恢复密钥。请把加密导出和卷快照作为两条独立恢复路径。

### 别名返回 SpamOK 地址或邮件没有送达

默认公共域名模式依赖 SpamOK 服务和出站互联网连接。检查任务运行器和 SMTP 日志，再重新创建别名。使用自有域名时，核对 MX 和 A 记录、反向 DNS、防火墙、到 `25` 和 `587` 的公网 TCP 通路，以及 `PRIVATE_EMAIL_DOMAINS` 的逗号分隔值。

### 大型导入或上传返回 HTTP 413

模板设置 `MAX_UPLOAD_SIZE_MB=32`，并把 Ingress 请求体上限对齐到 32Mi。需要更大的导出文件或邮件附件时，同时提高环境变量和 Ingress `proxy-body-size` 注解，然后滚动 StatefulSet。

### PostgreSQL 或应用报告数据卷已满

检查声明，并从 Sealos 数据卷资源卡扩容对应卷：

```bash
kubectl get pvc -n <namespace>
kubectl exec -n <namespace> <app-name>-0 -- df -h /database /logs /secrets /certificates
```

加密数据和邮件增长时扩容 `/database`，日志文件保留增长时扩容 `/logs`。块卷扩容期间保持 Pod 运行；文件系统容量提示未更新时再重启 Pod。

### 自定义反向代理下管理页面失效

管理应用使用 WebSocket 连接。请转发 `Upgrade` 和 `Connection` 请求头，使用 HTTP/1.1 连接上游，并设置较长的 WebSocket 读取超时。Sealos Ingress 和内置 Nginx 已提供这条通路。

### 恢复备份后密码库为空或无法访问

从同一快照一起恢复 `/database`、`/logs`、`/secrets` 和 `/certificates`。确认 `/secrets` 仍包含生成的数据库密码和 JWT 密钥，PostgreSQL 文件可由 root 运行时读取。只需要恢复用户数据时，可以使用客户端导出。

### 获取帮助

- [AliasVault 官方文档](https://docs.aliasvault.com/)
- [AliasVault Docker Compose 指南](https://docs.aliasvault.com/installation/docker-compose/)
- [AliasVault 故障排查](https://docs.aliasvault.com/installation/docker-compose/troubleshooting/)
- [AliasVault 邮箱域名指南](https://docs.aliasvault.com/installation/docs/private-vs-public-email/)
- [AliasVault GitHub Issues](https://github.com/aliasvault/aliasvault/issues)
- [AliasVault Discord](https://discord.gg/DsaXMTEtpF)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

AliasVault 使用 [GNU Affero General Public License v3.0](https://github.com/aliasvault/aliasvault/blob/1f454e6/LICENSE) 发布，商标权利另有说明。本 Sealos 模板遵循 templates 仓库许可证。
