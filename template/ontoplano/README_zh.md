# 在 Sealos 上部署和托管 Ontoplano

Ontoplano 是一款开源个人规划应用，将日历、任务、笔记本、习惯、健康记录、财务、物品库存和回顾集中到一个私有工作区。本 Sealos 模板运行一个 Ontoplano 0.186.15 StatefulSet 副本，在 1Gi 持久卷上使用内嵌 SQLite 数据库，并自动生成 HTTPS 主机名和首个账户所有者权限。

![Ontoplano 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ontoplano/website-screenshot.webp)

## 关于托管 Ontoplano

模板会创建一套 StatefulSet、一个 Service、一个 TLS Ingress、一个 Sealos 应用入口和一个持久卷声明。Ontoplano 监听 `1493` 端口，在同一容器中提供 Web 界面、认证流程、健康检查和内部提醒任务。官方镜像包含 Node.js、已构建的 Svelte 应用、SQLite 支持，以及每分钟运行提醒任务、每小时运行每周回顾邮件的伴随循环。

全部持久化应用数据位于 `/data`：SQLite 数据库位于 `/data/ontoplano.db`，升级快照保存在数据库旁，运维配置位于 `/data/config`。容器启动时会自动执行数据库迁移，并在改变结构的升级前创建快照。使用相同应用标识替换 Pod 时会复用原持久卷，保留账户和应用数据。

部署没有预设管理员。在全新数据库上，通过 `/login?register` 创建的首个账户将成为实例所有者；随后注册关闭，直到所有者在 **Settings → Instance** 中修改注册模式。模板生成 `BETTER_AUTH_SECRET` 用于签名会话，并把公网 HTTPS 主机名作为 `ORIGIN` 提供给应用，以确保表单通过来源检查。

## 常见使用场景

- **个人规划**：在一个账户中管理周日历、一次性与重复时间块、未排期任务、目标、提醒和每周回顾。
- **项目与生活笔记本**：在旅行、装修、课程或其他主题笔记本中集中保存笔记、任务、购物清单、账单和目标。
- **家庭事务管理**：使用库存、购物、食谱、习惯、锻炼、账本和账单功能管理小型家庭事务。
- **私有数据托管**：把账户、SQLite 数据库和图片保存在自己控制的 Kubernetes 存储中。
- **计算机辅助整理**：需要受控自动化流程时，可通过 Ontoplano 的可选限定范围 MCP 密钥连接助手。

## 托管 Ontoplano 的依赖

- 能够调度一个副本的 Sealos 工作区，该副本使用 `500m` CPU 上限、`256Mi` 内存上限和一个 `1Gi` 持久卷声明。
- 名为 `openebs-backup` 的 StorageClass，模板用它创建 ReadWriteOnce 数据卷。
- 浏览器访问和安全会话 Cookie 所需的公网 HTTPS 主机名。Sealos 自动生成 Ingress 主机名和证书。
- 现代桌面或移动浏览器。Ontoplano 也提供官方 Android 安装包，本 Sealos 模板托管 Web 服务。
- 邮件发送、日历订阅、Webhook 或外部 AI 客户端等可选集成所需的出站网络。账户、任务、日历和笔记本核心功能使用本地存储。
- 官方镜像已包含 SQLite 与后台任务循环。模板无需外部数据库、Redis 缓存、消息代理、对象存储桶或 Sidecar。

### 部署依赖

- [Ontoplano 官方网站](https://ontoplano.com) - 产品概览、托管实例、在线演示和文档入口。
- [Ontoplano 文档](https://docs.ontoplano.com) - 用户指南、配置参考、备份说明和集成文档。
- [Ontoplano GitHub 仓库](https://github.com/ontoplano/ontoplano) - 源代码、发行版本、问题跟踪和路线图。
- [Ontoplano Docker 指南](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docs/DOCKER.md) - 单容器拓扑、必需的来源和密钥设置、升级、任务与备份。
- [Ontoplano Dockerfile](https://github.com/ontoplano/ontoplano/blob/v0.186.15/Dockerfile) - 官方镜像构建、运行用户、默认路径、端口和健康检查。
- [Ontoplano Compose 示例](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docker-compose.yml) - 官方单服务部署、数据卷、环境变量和健康检查。
- [Ontoplano 配置参考](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docs/reference/configuration.md) - 运维设置、环境变量和账户偏好。
- [Ontoplano GitHub 问题跟踪](https://github.com/ontoplano/ontoplano/issues) - 上游缺陷报告与支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/ontoplano`）**：定义中英文标题、官网和仓库、双语描述、README 链接、图标、截图、自动生成的 `app_name`、`app_host` 和 `better_auth_secret`。
- **Ontoplano StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，使用 `revisionHistoryLimit: 1` 和固定 `serviceName`，Launchpad 最小与最大副本数固定为 `1`。Pod 禁止挂载 ServiceAccount 令牌，以 UID/GID `1000` 运行，启用 `RuntimeDefault` seccomp，禁止提权并移除全部 Linux capabilities。
- **Ontoplano 容器（`${{ defaults.app_name }}`）**：运行固定版本的 Ontoplano 0.186.15 镜像，监听名为 `http` 的 `1493/tcp` 端口，提供 Web 应用、认证端点、`/healthz` 和内部提醒调度器。
- **持久化数据卷（`vn-data`）**：在 `openebs-backup` 上创建 1Gi ReadWriteOnce 声明，标注 `path: /data` 并挂载到 `/data`，保存 SQLite 数据库、WAL 文件、迁移快照和实例配置。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp` 端口 `http`，将流量转发到容器 `1493/tcp`。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：发布自动生成的 HTTPS 主机名，配置托管 TLS、HTTP 到 HTTPS 跳转、`32m` 请求体上限、64k 请求和代理缓冲区、300 秒读写超时，以及常见脚本、样式和图片资源的 30 天缓存。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：在 Launchpad 和 Sealos Desktop 中打开自动生成的 HTTPS 地址。
- **运行时清单**：渲染后的模板包含一个 StatefulSet、一个数据卷声明、一个 Service、一个 Ingress 和一个应用入口，不创建初始化容器、Job、Sidecar、外部数据库、Redis 实例、对象存储桶或应用 ConfigMap。

**配置：**

- **镜像与端口**：`ontoplano/ontoplano:0.186.15@sha256:bfd9f21fe855d8e6038175c270b9c2550d35dc6666c0b802fdcbe9da57234992`，版本 `0.186.15`，`imagePullPolicy: IfNotPresent`。服务监听 `1493/tcp`。
- **运行时**：`NODE_ENV=production`、`HOST=0.0.0.0`、`PORT=1493`、`ONTOPLANO_CONFIG_DIR=/data/config`、`ONTOPLANO_SELF_HOST=true` 和 `TZ=Asia/Shanghai`。
- **公网来源**：`ORIGIN` 根据 Ingress 主机名生成，格式为 `https://<app-host>.<Sealos domain>`。Ontoplano 用该值校验浏览器表单，作为 CSRF 防护的一部分；修改公网主机名时必须同步更新。
- **会话密钥**：`BETTER_AUTH_SECRET` 由模板生成 32 字节随机数据的 Base64 值，用于签名会话。替换密钥会使现有登录全部失效，丢失密钥会导致已有会话 Cookie 无法通过验证。
- **上传限制**：`BODY_SIZE_LIMIT=12M` 与上游 Docker 部署一致，可在应用配置的媒体上限内接收图片和批量导入请求。Ingress 允许最高 `32m` 请求体，为请求开销留出空间。
- **持久化布局**：SQLite 以 WAL 模式在 `/data/ontoplano.db` 保存应用状态，升级快照保存在 `/data`，运维配置保存在 `/data/config`。
- **数据库生命周期**：SQLite 内嵌在应用中，容器启动时自动执行迁移。入口脚本会在应用结构迁移前创建数据库快照，无需独立数据库服务或手工迁移命令。
- **首个账户所有权**：模板没有固定管理员凭据。空数据库上的首个完整注册账户拥有实例。所有者未在 **Settings → Instance** 中修改模式时，后续自助注册保持关闭。
- **伴随任务**：容器内循环每分钟调用提醒端点，每小时调用每周回顾端点。未配置运维令牌时，容器使用内部随机健康令牌，无需 CronJob 或 systemd 服务。
- **健康探针**：启动探针每 5 秒调用 `GET /healthz`，超时 3 秒，失败阈值为 `60`。就绪探针每 10 秒调用一次，阈值为 `6`；存活探针每 30 秒调用一次，阈值为 `3`。该端点验证 SQLite 访问，数据库不可用时返回 HTTP 503。
- **运行身份与安全**：Pod 以非 root UID/GID `1000` 运行，使用 `fsGroup: 1000` 和 `OnRootMismatch`，启用 `RuntimeDefault` seccomp，禁止提权，移除全部 capabilities，并禁止自动挂载 ServiceAccount 令牌。
- **代理服务**：容器在 TLS Ingress 后使用明文 HTTP。应用收到的公网来源为 HTTPS，300 秒代理超时可支持常规浏览器和导入请求。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ontoplano 应用 | 50m | 500m | 25Mi | 256Mi | 1Gi ReadWriteOnce |

2026-12-17 的 Sealos 线上验证覆盖了首个账户注册、七步欢迎流程、任务块创建、带描述的笔记本创建、Pod 替换、账户与数据持久化、健康检查和 Pod 日志。`500m / 256Mi` 基线记录到 `0.1227` 核 CPU 峰值、`152.7MiB` 内存峰值、`1.37%` CFS 限流周期、零重启和零 OOM Kill。`200m` CPU 上限导致注册耗时约 10 秒并触发探针超时，`128Mi` 内存上限在注册后造成一次 `OOMKilled`，因此保留的上限为 `500m / 256Mi`。把请求降至 `50m / 25Mi` 后，新实例 60 秒采样记录到 `0.1334` 核 CPU 峰值、`72.9MiB` 内存峰值、`0.73%` CFS 限流周期，并保持持续就绪、零重启和零 OOM Kill。

## 为什么在 Sealos 上部署 Ontoplano？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管 Ontoplano 实例提供计算、存储、HTTPS 和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久卷声明、Service、TLS Ingress 和应用入口。
- **托管公网 HTTPS**：使用自动生成的证书和主机名支持浏览器会话及安全表单提交。
- **持久化应用存储**：把 SQLite、升级快照和配置保存在可跨 Pod 替换保留的 Kubernetes 卷上。
- **Kubernetes 运维**：在 Canvas 中查看 Pod 状态、日志、事件、资源使用、发布状态和 PVC。
- **按量使用资源**：从经过验证的 `500m / 256Mi` 上限配置起步，在媒体、导入或账户并发增长时提高 CPU 或内存。
- **Canvas 与 AI 对话**：在同一 Sealos 工作区中跟踪部署健康状态并获取运维建议。

## 部署指南

1. 打开 [Ontoplano 模板](https://sealos.io/products/app-store/ontoplano) 并点击 **Deploy Now**。
2. 保留自动生成的应用名、公网主机和会话密钥，然后提交部署。模板会自动配置持久卷、Service、TLS Ingress 和应用入口。
3. 典型部署在 2-3 分钟内完成。首次拉取镜像可能更久；可在 Canvas 中查看 StatefulSet、Pod、PVC、Service、Ingress 和应用入口。
4. 等待 Ontoplano Pod 显示 `1/1 Running`、重启次数为零，并确认 `1Gi` 声明处于 `Bound` 状态。
5. 打开应用卡片或自动生成的 HTTPS 地址。全新实例会显示首个账户注册流程。
6. 输入显示名、电子邮箱和密码，首个完成的注册账户将成为实例所有者。
7. 完成或跳过七步欢迎指南，然后创建任务块和笔记本，确认账户可以读写应用数据。
8. 打开 `/healthz`，确认响应包含 `"ok":true` 和 `"database":"ok"`，并检查 Pod 日志中没有持续报错。
9. 替换一次 Pod 并重新登录，确认账户和测试记录仍然存在。删除闲置部署前检查 PVC；移除应用或 Instance 后，StatefulSet 声明仍可能保留。

## 登录与首次设置

访问入口为 `https://<app-host>.<Sealos domain>/`。全新数据库没有账户，登录页会进入注册模式，直接注册地址为 `/login?register`。模板没有预设管理员账户、默认邮箱或固定密码。

1. 打开 `/login?register`。
2. 输入显示名、电子邮箱和密码并提交。
3. Ontoplano 把首个账户设为实例所有者。作为首个账户，它无需邀请即可进入应用。
4. 账户进入七步 `/welcome` 指南。可完成问题设置，也可选择 **Skip — I'll set this up later** 进入日历。
5. 创建一个定时任务或重复时间块，再创建一个笔记本并查看活动记录。退出后重新登录一次，确认所选凭据有效。

所有者在 **Settings → Instance** 中控制注册。初始账户拥有实例，未修改该设置前，新的自助注册保持关闭。所有者配置后可在应用中管理邀请和其他账户。

登录使用注册邮箱和密码。未配置 SMTP 时，Ontoplano 把密码重置链接写入 Pod 日志。可在登录页选择密码重置操作，再从当前 Pod 日志中找到链接。该链接使用公网来源，错误的 `ORIGIN` 同样会破坏恢复链接。

请保持自动生成的 `BETTER_AUTH_SECRET` 稳定。替换密钥会使所有账户退出。Pod 替换后若发现账户缺失，先确认 StatefulSet 仍挂载原始 `/data` 声明。

## 使用 Ontoplano

### 规划和日常工作

日历是主要入口。创建定时任务块或重复时间块，填写详情，并确认它出现在所选日期和活动记录中。任务可以保持未排期，直到分配到某一天；目标也可根据关联任务自动计算进度。

本次验证创建了名为 `Sealos smoke task` 的任务块，确认它显示在日历和 **Activities** 中，随后创建了带描述的笔记本 `Sealos QA Notebook`。替换 Pod 并重新登录后，两条记录仍然存在。

### 笔记本与个人记录

在 **Notebooks** 中创建主题笔记本，集中保存笔记、任务、购物条目、账单或目标。文件夹、卡片、标签、日记、人物和笔记本专属上下文共用同一账户和 SQLite 数据库。图片与导入内容计入账户媒体配额和可用 `/data` 容量。

习惯、锻炼、库存、食谱、账本、预算和账单导入分别位于对应功能区域。它们使用同一持久化数据库，因此一次数据卷备份可以同时保护这些记录。

### 健康与运行检查

`GET /healthz` 无需登录，会验证能否查询 SQLite。健康响应返回 HTTP 200，并包含 `"ok":true` 和 `"database":"ok"`。数据库不可用时，端点返回 HTTP 503，使 Kubernetes 就绪检查把 Pod 移出服务。资源详情和构建信息仅在调用方提供内部健康令牌时返回。

启动日志记录数据库迁移、快照、监听状态和任务活动。容器的伴随循环每分钟调用提醒任务，每小时调用每周回顾任务；没有待处理工作时保持安静。升级或异常重启后查看当前和前一个容器日志。

## 数据持久化与备份

StatefulSet 把 1Gi `vn-data` 声明挂载到 `/data`。主数据库位于 `/data/ontoplano.db`，SQLite WAL 和共享内存文件保存在旁边。迁移快照与 `/data/config` 也位于同一声明。

一致备份应停止容器后复制，或使用 SQLite 在线备份 API。容器运行时仅复制 `ontoplano.db` 可能漏掉仍保存在 WAL 中的事务。Ontoplano Docker 指南提供在线备份命令，并说明可用于持续恢复的 Litestream 复制方案。

使用相同应用标识替换 Pod 会复用原声明，保留账户、笔记本和日历数据、设置以及迁移快照。新的应用名会创建新声明和空数据库。删除 Instance 或应用后，StatefulSet PVC 可能保留；停用部署时应在 Canvas 中检查并删除闲置声明。

## 扩缩容

模板通过 `spec.replicas` 和 Launchpad 的最小、最大副本注解把 StatefulSet 固定为一个副本。Ontoplano 使用内嵌 SQLite 数据库和 ReadWriteOnce `/data` 声明，因此单活跃写入者是本模板支持的拓扑。

可通过 StatefulSet 资源卡片进行纵向扩缩容。经过验证的低负载配置使用 `50m` CPU、`25Mi` 内存请求，以及 `500m` CPU、`256Mi` 内存上限。每次只调整一个资源档位，创建新的发布，并重新验证首个账户或所有者登录、任务创建、笔记本创建、`/healthz`、OOM 检查、CFS 限流检查和 60 秒稳定性采样。保留 `256Mi` 内存上限：测试中的 `128Mi` 配置在注册后出现 OOM Kill。请为首次注册保留至少 `500m` CPU；`200m` 会导致约 10 秒注册耗时和探针超时。

`/data` 声明初始为 `1Gi`。在数据库、图片、快照和配置占满容量前，通过 Canvas 监控 PVC 使用率，并使用 StorageClass 扩容。迁移到更大数据卷时要完整保留 `/data` 目录。

如需水平扩展 Web 副本或提高可用性，应围绕共享数据库访问和共享会话状态设计拓扑。这需要超出本单副本 SQLite 模板的外部架构。

## 故障排查

### 修改主机名后所有表单都被拒绝

Ontoplano 使用 `ORIGIN` 校验表单提交。主机名或协议不匹配会导致正常表单在缺少明确应用错误的情况下失败。确认 `ORIGIN` 与浏览器中的公网地址完全一致，包含 `https://` 且不带尾部斜杠。修改路由或生成的主机名后，同步更新 `app_host` 或 StatefulSet 环境变量，再重启 Pod。

### 会话消失或收不到重置链接

修改 `BETTER_AUTH_SECRET` 会使现有会话失效。账户存续期间应保持模板生成的密钥稳定。未配置 SMTP 服务时，Ontoplano 把密码重置和邮箱确认链接写入 Pod 日志。可从登录页发起重置，查看当前 Pod 日志，并在自动生成的 HTTPS 主机名下打开链接。错误的 `ORIGIN` 可能导致链接使用错误的协议或主机。

### 注册缓慢、Pod 被限流或容器重启

先检查实时用量和终止原因，再逐档提高 CPU 或内存上限：

```bash
kubectl top pod -n <namespace> <ontoplano-pod>
kubectl exec -n <namespace> <ontoplano-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <ontoplano-pod> -- cat /sys/fs/cgroup/memory.events
kubectl describe pod -n <namespace> <ontoplano-pod>
```

经过验证的上限为 `500m` CPU 和 `256Mi` 内存。Sealos 测试中，`200m` 造成注册延迟和就绪超时，`128Mi` 在注册后造成一次 OOM Kill。每次发布后重新执行注册、任务创建、笔记本创建、`/healthz` 和 60 秒稳定性检查。

### `/healthz` 返回 HTTP 503

健康端点查询 SQLite，数据库访问失败时返回 HTTP 503。确认 Pod 正在运行、`vn-data` 声明处于 `Bound`、UID/GID `1000` 可写入 `/data`，并检查剩余磁盘空间：

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <ontoplano-pod> --previous --tail=300
```

请勿通过删除声明处理临时错误。恢复或还原快照前，应保留 `/data/ontoplano.db` 及其 WAL 文件。

### 重建后账户或记录消失

新的应用名会创建新的 ReadWriteOnce 声明和空数据库。确认 StatefulSet 仍使用原部署创建的声明：

```bash
kubectl get statefulset,pod,pvc -n <namespace> | grep <app-name>
```

把完整数据库和配置恢复到具有原应用标识的声明中。从运行中的容器直接复制数据库时，如果未执行检查点或在线备份，也可能因近期写入仍位于 WAL 而导致副本不完整。

### 获取帮助

- [Ontoplano Docker 与运维指南](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docs/DOCKER.md)
- [Ontoplano 备份指南](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docs/BACKUP.md)
- [Ontoplano 配置参考](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docs/reference/configuration.md)
- [Ontoplano GitHub 问题跟踪](https://github.com/ontoplano/ontoplano/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Ontoplano 使用 [GNU Affero General Public License v3.0](https://github.com/ontoplano/ontoplano/blob/v0.186.15/LICENSE) 授权。本 Sealos 模板遵循 templates 仓库许可证。
